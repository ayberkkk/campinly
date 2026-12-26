"use client"

import "maplibre-gl/dist/maplibre-gl.css"

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { useRouter } from "next/navigation"
import type { FeatureCollection, Geometry } from "geojson"
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl"

import { MapAttribution } from "@/components/map/map-bits"
import { useRouteMapData } from "@/components/route/map-context"
import { RouteMapLegend } from "@/components/route/map-legend"
import { nightElement, nightPopup } from "@/components/route/map-night-marker"
import { MapPickMenu } from "@/components/route/map-pick-menu"
import { useActiveCamp, useRouteNav } from "@/components/route/route-shell"
import { PALETTES } from "@/lib/map/colors"
import { loadMapLibre, MAX_BOUNDS, TURKEY_CENTER } from "@/lib/map/maplibre-setup"
import { drawCairn, drawPin, drawSelectedPin, PIN_TIP_FROM_BOTTOM } from "@/lib/map/map-images"
import { buildMapStyle, LYR_CLUSTERS, LYR_PINS, pinImageExpr, SRC_CAMPS } from "@/lib/map/map-style"
import type { Corridor } from "@/lib/services/route"
import { kmTicks } from "@/lib/services/route-geometry"

export type RouteMapCamp = { slug: string; name: string; kind: "CAMP_SITE" | "CARAVAN_SITE"; fee: "FREE" | "PAID" | "UNKNOWN"; rating: number | null; lng: number; lat: number; /** İçinde olduğu km diliminin başlangıcı */ seg: number }
export type RouteMapProps = {
  line: [number, number][]
  corridor: Corridor
  stops: { name: string; lng: number; lat: number }[]
  camps: RouteMapCamp[]
}

export type RouteMapViewProps = RouteMapProps & {
  onPick: (slug: string) => void
  /** Listede okunan dilimin başlangıç km'si; yoksa hattın tamamı eşit çizilir */
  activeSegment: number | null
}

const LONG_PRESS_MS = 500
/** Bundan alçak haritada açılır kutu sığmaz; menü haritanın altına yanaşır. */
const DOCK_BELOW_PX = 400

const feature = (geometry: Geometry, properties: Record<string, unknown> = {}) => ({ type: "Feature" as const, geometry, properties })
const collection = (features: ReturnType<typeof feature>[]): FeatureCollection => ({ type: "FeatureCollection", features })
const campFeature = (c: RouteMapCamp) => feature({ type: "Point", coordinates: [c.lng, c.lat] }, { ...c, id: c.slug })

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Hat boyunca akan kesik çizgi: A'dan B'ye yön gösterir (MapLibre "animate a line" dizisi). */
const FLOW_DASHES: number[][] = [
  [0, 4, 3], [0.5, 4, 2.5], [1, 4, 2], [1.5, 4, 1.5], [2, 4, 1], [2.5, 4, 0.5], [3, 4, 0],
  [0, 0.5, 3, 3.5], [0, 1, 3, 3], [0, 1.5, 3, 2.5], [0, 2, 3, 2], [0, 2.5, 3, 1.5], [0, 3, 3, 1], [0, 3.5, 3, 0.5],
]
const FLOW_STEP_MS = 50

/** Başlangıç (A), uğrak ve varış (B) işareti: harf + il adı. */
function stopElement(mark: string, name: string, end: boolean) {
  const el = document.createElement("div")
  el.className = "pointer-events-none flex flex-col items-center gap-1"
  const dot = document.createElement("span")
  dot.className = `flex size-8 items-center justify-center rounded-full border-2 border-background text-sm font-bold shadow-md ${end ? "bg-ember text-ember-foreground" : "bg-primary text-primary-foreground"}`
  dot.textContent = mark
  const label = document.createElement("span")
  label.className = "rounded-full bg-background px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-foreground shadow-sm ring-1 ring-border"
  label.textContent = name
  el.append(dot, label)
  return el
}

/**
 * Rota haritası: büyük daire hattı (kenarlıklı), koridor bandı, 100 km işaretleri, A/uğrak/B durakları ve
 * /harita ile aynı kamp pinleri (kümeli). Vurgulanan kamp aynı "seçili pin" ile gösterilir.
 */
export function RouteMap({ line, corridor, stops, camps, onPick, activeSegment }: RouteMapViewProps) {
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [active, setActive] = useActiveCamp()

  const handlers = useRef({ onPick, setActive })
  useEffect(() => {
    handlers.current = { onPick, setActive }
  })
  const markers = useRef<Marker[]>([])
  const libRef = useRef<typeof import("maplibre-gl") | null>(null)
  const fitted = useRef("")
  const router = useRouter()
  const { pending } = useRouteNav()
  const { segments, days, widthKm } = useRouteMapData()
  const [pick, setPick] = useState<{ lat: number; lng: number; el: HTMLDivElement; docked: boolean } | null>(null)
  const pickPopup = useRef<{ remove: () => void } | null>(null)
  // Rota değişirken açık menü eski rotaya ait kalmasın
  useEffect(() => {
    if (pending) pickPopup.current?.remove()
  }, [pending])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let disposed = false
    let cleanup: (() => void) | undefined
    let stopPress: (() => void) | undefined
    ;(async () => {
      try {
        const { maplibre, base } = await loadMapLibre()
        if (disposed) return
        libRef.current = maplibre
        const c = PALETTES.light
        const dpr = Math.min(window.devicePixelRatio || 1, 3)
        const map = new maplibre.Map({
          container: el,
          style: buildMapStyle(structuredClone(base), "light", PIN_TIP_FROM_BOTTOM) as never,
          center: TURKEY_CENTER,
          zoom: 5,
          minZoom: 4,
          maxBounds: MAX_BOUNDS,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          // Sayfa kaydırması haritaya takılmasın
          cooperativeGestures: true,
          locale: {
            "CooperativeGesturesHandler.WindowsHelpText": "Yakınlaştırmak için Ctrl + kaydır",
            "CooperativeGesturesHandler.MacHelpText": "Yakınlaştırmak için ⌘ + kaydır",
            "CooperativeGesturesHandler.MobileHelpText": "Haritayı iki parmakla kaydır",
            "NavigationControl.ZoomIn": "Yakınlaştır",
            "NavigationControl.ZoomOut": "Uzaklaştır",
            "Map.Title": "Harita",
          },
        })
        map.touchZoomRotate.disableRotation()
        map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right")

        const family = getComputedStyle(document.body).getPropertyValue("--font-display-src").trim() || "serif"
        map.setMissingStyleImageResolver(async (id) => {
          const [kind, , a, b] = id.split("-")
          if (map.hasImage(id)) return
          if (kind === "cairn") {
            await document.fonts.load(`700 16px ${family}`).catch(() => undefined)
            map.addImage(id, drawCairn("light", a ?? "?", family, dpr), { pixelRatio: dpr })
          } else if (kind === "pin" || kind === "pinsel") {
            const draw = kind === "pin" ? drawPin : drawSelectedPin
            map.addImage(id, draw("light", a as "tent" | "van", b as "free" | "paid" | "unk", dpr), { pixelRatio: dpr })
          }
        })

        map.on("load", () => {
          if (disposed) return
          const empty = collection([])
          for (const id of ["route-corridor", "route-line", "route-segment", "route-ticks", "route-active"]) map.addSource(id, { type: "geojson", data: empty })
          const round = { "line-cap": "round", "line-join": "round" } as const
          // Hat ve bant pinlerin altında
          map.addLayer({ id: "route-corridor", type: "fill", source: "route-corridor", paint: { "fill-color": c.primary, "fill-opacity": 0.11 } }, LYR_CLUSTERS)
          map.addLayer({ id: "route-corridor-edge", type: "line", source: "route-corridor", layout: round, paint: { "line-color": c.primary, "line-width": 1, "line-opacity": 0.45, "line-dasharray": [3, 3] } }, LYR_CLUSTERS)
          // Okunan dilim: hattın üstünde daha kalın; geçiş azaltılmış harekette anında
          const fade = { duration: reducedMotion() ? 0 : 250 }
          map.addLayer({ id: "route-casing", type: "line", source: "route-line", layout: round, paint: { "line-color": c.paper, "line-width": 8 } }, LYR_CLUSTERS)
          map.addLayer({ id: "route-line", type: "line", source: "route-line", layout: round, paint: { "line-color": c.primary, "line-width": 3.5 } }, LYR_CLUSTERS)
          map.addLayer({ id: "route-flow", type: "line", source: "route-line", layout: { "line-join": "round" }, paint: { "line-color": c.paper, "line-width": 2, "line-opacity": 0.9, "line-dasharray": FLOW_DASHES[0] } }, LYR_CLUSTERS)
          map.setPaintProperty("route-flow", "line-opacity-transition", fade)
          map.setPaintProperty("route-line", "line-opacity-transition", fade)
          map.addLayer({ id: "route-segment-casing", type: "line", source: "route-segment", layout: round, paint: { "line-color": c.paper, "line-width": 12 } }, LYR_CLUSTERS)
          map.addLayer({ id: "route-segment", type: "line", source: "route-segment", layout: round, paint: { "line-color": c.primary, "line-width": 7 } }, LYR_CLUSTERS)
          map.addLayer({ id: "route-tick-dot", type: "circle", source: "route-ticks", paint: { "circle-radius": 4, "circle-color": c.paper, "circle-stroke-width": 2, "circle-stroke-color": c.primary } }, LYR_CLUSTERS)
          map.addLayer({
            id: "route-tick-label",
            type: "symbol",
            source: "route-ticks",
            layout: { "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 11, "text-anchor": "left", "text-offset": [0.7, 0] },
            paint: { "text-color": c.primary, "text-halo-color": c.halo, "text-halo-width": 2 },
          })
          map.addLayer({
            id: "route-active",
            type: "symbol",
            source: "route-active",
            layout: { "icon-image": pinImageExpr("pinsel-l") as never, "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-anchor": "center" },
          })

          // İl seçme menüsü: sağ tık ya da dokunmatikte basılı tutma
          let timer: ReturnType<typeof setTimeout> | undefined
          let start = { x: 0, y: 0 }
          let openedAt = 0
          const cancel = () => clearTimeout(timer)
          const openPick = (lngLat: { lat: number; lng: number }) => {
            cancel()
            // Android basılı tutmada ayrıca contextmenu yollar
            if (Date.now() - openedAt < 700) return
            openedAt = Date.now()
            pickPopup.current?.remove()
            const host = document.createElement("div")
            const closed = () => setPick((p) => (p?.el === host ? null : p))
            const docked = map.getContainer().clientHeight < DOCK_BELOW_PX
            if (docked) {
              // Harita kabına eklenir (tuval kabına değil): menüdeki dokunuşlar harita olayı sayılmaz
              host.className = "absolute inset-x-2 bottom-2 z-20"
              map.getContainer().appendChild(host)
              const dot = document.createElement("span")
              dot.className = "size-4 rounded-full border-2 border-background bg-foreground shadow-md"
              const marker = new maplibre.Marker({ element: dot }).setLngLat(lngLat).addTo(map)
              pickPopup.current = {
                remove: () => {
                  marker.remove()
                  host.remove()
                  closed()
                },
              }
            } else {
              const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, focusAfterOpen: false, maxWidth: "none", className: "rota-popup" })
                .setLngLat(lngLat)
                .setDOMContent(host)
                .addTo(map)
              popup.on("close", closed)
              pickPopup.current = popup
            }
            setPick({ lat: lngLat.lat, lng: lngLat.lng, el: host, docked })
          }
          const dismiss = () => {
            if (Date.now() - openedAt < 700) return
            pickPopup.current?.remove()
          }
          map.on("contextmenu", (e) => {
            e.originalEvent.preventDefault()
            openPick(e.lngLat)
          })
          map.on("touchstart", (e) => {
            cancel()
            if (e.originalEvent.touches.length !== 1) return
            start = e.point
            const at = e.lngLat
            timer = setTimeout(() => openPick(at), LONG_PRESS_MS)
          })
          map.on("touchmove", (e) => {
            if (Math.hypot(e.point.x - start.x, e.point.y - start.y) > 8) cancel()
          })
          for (const type of ["touchend", "touchcancel", "movestart"] as const) map.on(type, cancel)
          map.on("click", dismiss)
          window.addEventListener("scroll", cancel, { passive: true })
          stopPress = () => {
            cancel()
            window.removeEventListener("scroll", cancel)
          }

          map.on("click", LYR_CLUSTERS, async (e) => {
            const f = e.features?.[0]
            if (!f || f.geometry.type !== "Point") return
            const center = f.geometry.coordinates as [number, number]
            const zoom = await (map.getSource(SRC_CAMPS) as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id as number).catch(() => map.getZoom() + 2)
            map.easeTo({ center, zoom: zoom + 0.3, duration: reducedMotion() ? 0 : 450 })
          })
          map.on("click", LYR_PINS, (e) => {
            // Basılı tutmanın ardından gelen ya da pinin üstündeki bir işarete (Gece) yapılan tıklama kartı açmasın
            if (Date.now() - openedAt < 700 || e.originalEvent.target !== map.getCanvas()) return
            const slug = e.features?.[0]?.properties.slug
            if (!slug) return
            handlers.current.setActive(String(slug))
            handlers.current.onPick(String(slug))
          })
          if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
            map.on("mouseenter", LYR_PINS, (e) => {
              map.getCanvas().style.cursor = "pointer"
              handlers.current.setActive(String(e.features?.[0]?.properties.slug))
            })
            map.on("mouseleave", LYR_PINS, () => {
              map.getCanvas().style.cursor = ""
              handlers.current.setActive(null)
            })
          }
          map.on("mouseenter", LYR_CLUSTERS, () => (map.getCanvas().style.cursor = "pointer"))
          map.on("mouseleave", LYR_CLUSTERS, () => (map.getCanvas().style.cursor = ""))
          mapRef.current = map
          setReady(true)
        })

        const ro = new ResizeObserver(() => map.resize())
        ro.observe(el)
        cleanup = () => {
          ro.disconnect()
          stopPress?.()
          markers.current.forEach((m) => m.remove())
          pickPopup.current?.remove()
          map.remove()
          mapRef.current = null
          // Yeniden kurulan harita (Activity: geri dönüş) tekrar sığdırılsın
          fitted.current = ""
        }
      } catch {
        if (!disposed) setFailed(true)
      }
    })()
    return () => {
      disposed = true
      cleanup?.()
      setReady(false)
    }
  }, [])

  // Kamp pinleri (süzgeçle değişir; kamera oynamaz)
  useEffect(() => {
    if (!ready) return
    ;(mapRef.current?.getSource(SRC_CAMPS) as GeoJSONSource | undefined)?.setData(
      collection(camps.map((c) => feature({ type: "Point", coordinates: [c.lng, c.lat] }, { ...c, id: c.slug })))
    )
  }, [camps, ready])

  // Okunan dilim: o parça kalın, hattın kalanı ve diğer dilimlerin pinleri soluk (kamera oynamaz)
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map) return
    const part = segments.length > 1 ? segments.find((s) => s.fromKm === activeSegment) : undefined
    ;(map.getSource("route-segment") as GeoJSONSource | undefined)?.setData(collection(part ? [feature({ type: "LineString", coordinates: part.line })] : []))
    map.setPaintProperty("route-line", "line-opacity", part ? 0.35 : 1)
    map.setPaintProperty("route-flow", "line-opacity", part ? 0.3 : 0.9)
    map.setPaintProperty(LYR_PINS, "icon-opacity", part ? ["case", ["==", ["get", "seg"], part.fromKm], 1, 0.45] : 1)
  }, [activeSegment, segments, ready])

  // Akış: hat boyunca kesik çizgi kayar. Hareket azaltmada durağan; harita görünmezken ve sekme arkadayken durur.
  useEffect(() => {
    const map = mapRef.current
    if (!ready || !map || reducedMotion()) return
    let raf = 0
    let last = -1
    let visible = true
    const tick = (t: number) => {
      raf = 0
      if (!visible) return
      const step = Math.floor(t / FLOW_STEP_MS) % FLOW_DASHES.length
      if (step !== last) {
        last = step
        map.setPaintProperty("route-flow", "line-dasharray", FLOW_DASHES[step])
      }
      raf = requestAnimationFrame(tick)
    }
    const io = new IntersectionObserver(([e]) => {
      visible = !!e?.isIntersecting
      if (visible && !raf) raf = requestAnimationFrame(tick)
    })
    io.observe(map.getContainer())
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      io.disconnect()
    }
  }, [ready])

  // Gece işaretleri
  useEffect(() => {
    const map = mapRef.current
    const lib = libRef.current
    if (!ready || !map || !lib) return
    const nights = days.flatMap((d) => {
      const stop = d.stop
      if (!stop) return []
      const popup = new lib.Popup({ closeButton: false, offset: 68, maxWidth: "none", className: "rota-popup" }).setDOMContent(nightPopup(d.day, stop, (href) => router.push(href)))
      // Etiket kamp pininin üstünde dursun
      const element = nightElement(d.day, stop)
      const marker = new lib.Marker({ element, anchor: "bottom", offset: [0, -30] }).setLngLat([stop.lng, stop.lat]).setPopup(popup).addTo(map)
      element.addEventListener("keydown", (e) => {
        const open = e.key === "Enter" || e.key === " "
        if (!open && !(e.key === "Escape" && popup.isOpen())) return
        // preventDefault: MapLibre'nin keypress açıcısı ikinci kez çalışmasın, Boşluk sayfayı kaydırmasın
        e.preventDefault()
        marker.togglePopup()
      })
      popup.on("open", () => {
        const el = popup.getElement()
        if (el) el.onkeydown = (e) => e.key === "Escape" && (popup.remove(), element.focus({ preventScroll: true }))
      })
      return [marker]
    })
    return () => nights.forEach((m) => m.remove())
  }, [days, ready, router])

  // Rota (hat, bant, duraklar) ve kamera
  useEffect(() => {
    const map = mapRef.current
    const lib = libRef.current
    if (!ready || !map || !lib) return
    const set = (id: string, data: FeatureCollection) => (map.getSource(id) as GeoJSONSource | undefined)?.setData(data)
    set("route-line", collection([feature({ type: "LineString", coordinates: line })]))
    set("route-corridor", collection([feature(corridor as Geometry)]))
    set("route-ticks", collection(kmTicks(line).map((t) => feature({ type: "Point", coordinates: [t.lng, t.lat] }, { label: `${t.km} km` }))))
    markers.current.forEach((m) => m.remove())
    markers.current = stops.map((s, i) => {
      const last = i === stops.length - 1
      const mark = i === 0 ? "A" : last ? "B" : String(i)
      // Harfli dairenin merkezi il noktasında
      return new lib.Marker({ element: stopElement(mark, s.name, last), anchor: "top", offset: [0, -16] }).setLngLat([s.lng, s.lat]).addTo(map)
    })

    const polys = corridor.type === "Polygon" ? [corridor.coordinates] : corridor.coordinates
    const pts = polys.flatMap((p) => p[0] ?? [])
    const key = JSON.stringify([stops.map((s) => s.name), pts.length, pts[0]])
    if (key === fitted.current) return
    const first = fitted.current === ""
    const bounds = new lib.LngLatBounds()
    for (const p of pts) bounds.extend(p as [number, number])
    const fit = () => {
      fitted.current = key
      map.resize()
      map.fitBounds(bounds, { padding: { top: 40, bottom: 56, left: 32, right: 48 }, duration: first || reducedMotion() ? 0 : 600 })
    }
    // Harita gizliyken (dar ekranda kapalı) sığdırma görünür olunca yapılır
    if (map.getContainer().clientWidth > 0) return fit()
    const ro = new ResizeObserver(() => {
      if (map.getContainer().clientWidth === 0) return
      ro.disconnect()
      fit()
    })
    ro.observe(map.getContainer())
    return () => ro.disconnect()
  }, [line, corridor, stops, ready])

  // Vurgulanan kamp
  useEffect(() => {
    if (!ready) return
    const camp = camps.find((c) => c.slug === active)
    ;(mapRef.current?.getSource("route-active") as GeoJSONSource | undefined)?.setData(collection(camp ? [campFeature(camp)] : []))
  }, [active, camps, ready])

  return (
    <div className="flex size-full flex-col overflow-hidden rounded-2xl border">
      {pick ? createPortal(<MapPickMenu key={`${pick.lat},${pick.lng}`} lat={pick.lat} lng={pick.lng} docked={pick.docked} onClose={() => {
        pickPopup.current?.remove()
        mapRef.current?.getCanvas().focus({ preventScroll: true })
      }} />, pick.el) : null}
      <div className="min-h-0 flex-1 bg-secondary select-none [-webkit-touch-callout:none]">
        {failed ? (
          <p role="alert" className="flex h-full items-center justify-center p-4 text-center text-muted-foreground">
            Harita şu an yüklenemedi. Kamplar listede.
          </p>
        ) : (
          <div ref={ref} role="region" aria-label="Rota haritası: kuş uçuşu hat, koridor bandı ve çevresindeki kamp alanları. İl seçmek için sağ tıkla ya da basılı tut." className="size-full [&_.rota-popup]:z-10 [&_.rota-popup]:font-sans! [&_.rota-popup_.maplibregl-popup-content]:bg-transparent! [&_.rota-popup_.maplibregl-popup-content]:p-0! [&_.rota-popup_.maplibregl-popup-content]:shadow-none! [&_.rota-popup_.maplibregl-popup-tip]:hidden" />
        )}
      </div>
      <div className="border-t bg-card px-2 py-1">
        <RouteMapLegend widthKm={widthKm} hasVia={stops.length > 2} hasNights={days.some((d) => d.stop)} />
        <MapAttribution className="w-full ring-0" />
      </div>
    </div>
  )
}
