"use client"

import "maplibre-gl/dist/maplibre-gl.css"

import { useEffect, useRef, useState } from "react"
import type { FeatureCollection, Geometry } from "geojson"
import type { GeoJSONSource, Map as MapLibreMap, Marker } from "maplibre-gl"

import { MapAttribution } from "@/components/map/map-bits"
import { useActiveCamp } from "@/components/route/route-shell"
import { PALETTES } from "@/lib/map/colors"
import { loadMapLibre, MAX_BOUNDS, TURKEY_CENTER } from "@/lib/map/maplibre-setup"
import { drawCairn, drawPin, drawSelectedPin, PIN_TIP_FROM_BOTTOM } from "@/lib/map/map-images"
import { buildMapStyle, LYR_CLUSTERS, LYR_PINS, pinImageExpr, SRC_CAMPS } from "@/lib/map/map-style"
import type { Corridor } from "@/lib/services/route"
import { kmTicks } from "@/lib/services/route-geometry"

export type RouteMapCamp = { slug: string; name: string; kind: "CAMP_SITE" | "CARAVAN_SITE"; fee: "FREE" | "PAID" | "UNKNOWN"; rating: number | null; lng: number; lat: number }
export type RouteMapProps = {
  line: [number, number][]
  corridor: Corridor
  stops: { name: string; lng: number; lat: number }[]
  camps: RouteMapCamp[]
}

const feature = (geometry: Geometry, properties: Record<string, unknown> = {}) => ({ type: "Feature" as const, geometry, properties })
const collection = (features: ReturnType<typeof feature>[]): FeatureCollection => ({ type: "FeatureCollection", features })
const campFeature = (c: RouteMapCamp) => feature({ type: "Point", coordinates: [c.lng, c.lat] }, { ...c, id: c.slug })

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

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
export function RouteMap({ line, corridor, stops, camps, onPick }: RouteMapProps & { onPick: (slug: string) => void }) {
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

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let disposed = false
    let cleanup: (() => void) | undefined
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
          for (const id of ["route-corridor", "route-line", "route-ticks", "route-active"]) map.addSource(id, { type: "geojson", data: empty })
          const round = { "line-cap": "round", "line-join": "round" } as const
          // Hat ve bant pinlerin altında
          map.addLayer({ id: "route-corridor", type: "fill", source: "route-corridor", paint: { "fill-color": c.primary, "fill-opacity": 0.11 } }, LYR_CLUSTERS)
          map.addLayer({ id: "route-corridor-edge", type: "line", source: "route-corridor", layout: round, paint: { "line-color": c.primary, "line-width": 1, "line-opacity": 0.45, "line-dasharray": [3, 3] } }, LYR_CLUSTERS)
          map.addLayer({ id: "route-casing", type: "line", source: "route-line", layout: round, paint: { "line-color": c.paper, "line-width": 8 } }, LYR_CLUSTERS)
          map.addLayer({ id: "route-line", type: "line", source: "route-line", layout: round, paint: { "line-color": c.primary, "line-width": 3.5 } }, LYR_CLUSTERS)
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

          map.on("click", LYR_CLUSTERS, async (e) => {
            const f = e.features?.[0]
            if (!f || f.geometry.type !== "Point") return
            const center = f.geometry.coordinates as [number, number]
            const zoom = await (map.getSource(SRC_CAMPS) as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id as number).catch(() => map.getZoom() + 2)
            map.easeTo({ center, zoom: zoom + 0.3, duration: reducedMotion() ? 0 : 450 })
          })
          map.on("click", LYR_PINS, (e) => {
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
          markers.current.forEach((m) => m.remove())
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
    ;(mapRef.current?.getSource(SRC_CAMPS) as GeoJSONSource | undefined)?.setData(collection(camps.map(campFeature)))
  }, [camps, ready])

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
      <div className="min-h-0 flex-1 bg-secondary">
        {failed ? (
          <p role="alert" className="flex h-full items-center justify-center p-4 text-center text-muted-foreground">
            Harita şu an yüklenemedi. Kamplar listede.
          </p>
        ) : (
          <div ref={ref} role="region" aria-label="Rota haritası: kuş uçuşu hat, koridor bandı ve çevresindeki kamp alanları" className="size-full" />
        )}
      </div>
      <div className="border-t bg-card px-2 py-1">
        <MapAttribution className="w-full ring-0" />
      </div>
    </div>
  )
}
