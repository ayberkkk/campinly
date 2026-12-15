"use client"

import "maplibre-gl/dist/maplibre-gl.css"

import { useEffect, useImperativeHandle, useRef, useState } from "react"
import type { Feature, MultiPolygon, Point } from "geojson"
import type { Map as MapLibreMap } from "maplibre-gl"

import { baseStyleUrl, loadMapLibre, MAX_BOUNDS, TURKEY_CENTER } from "@/lib/map/maplibre-setup"
import { drawCairn, drawPin, drawSelectedPin, PIN_TIP_FROM_BOTTOM } from "@/lib/map/map-images"
import {
  buildMapStyle,
  EMPTY_FC,
  LYR_CLUSTERS,
  LYR_PINS,
  LYR_REGIONS,
  LYR_SELECTED,
  loadBaseStyle,
  SRC_AREA,
  SRC_AREA_MASK,
  SRC_CAMPS,
  SRC_ME,
  SRC_REGION_LABELS,
  SRC_REGIONS,
} from "@/lib/map/map-style"
import { areaMask } from "@/lib/map/area-mask"
import type { MapTheme } from "@/lib/map/colors"
import type { AreaProps, AreasFC } from "@/lib/services/map-areas"
import type { Bbox, MapPointProps, PointsFC } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

export type ViewportChange = { bbox: Bbox; zoom: number; user: boolean }

export type CampsiteMapHandle = {
  flyTo: (lng: number, lat: number, opts?: { zoom?: number; offsetY?: number }) => void
  fitBounds: (bbox: Bbox, opts?: { maxZoom?: number; bottom?: number }) => void
  zoomBy: (delta: number) => void
  getCamera: () => Camera | null
  restoreCamera: (cam: Camera) => void
}

export type Camera = { lng: number; lat: number; zoom: number }

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

/** Yalnızca açık tema (kullanıcı kararı); koyu palet `colors.ts` içinde hazır duruyor. */
function useSystemTheme(): MapTheme {
  return "light"
}

type Area = Feature<MultiPolygon, AreaProps>

type Props = {
  ref?: React.Ref<CampsiteMapHandle>
  data: PointsFC | null
  selectedId: string | null
  user: { lat: number; lng: number } | null
  /** Etkileşimsiz küçük harita (detay sayfası) */
  interactive?: boolean
  initialCenter?: [number, number]
  initialZoom?: number
  /** Açılışta bu alanı üst/alt katmanların arasına sığdır (kalıcı iç boşluk değil); yalnızca tarayıcıda, kurulumda bir kez çağrılır */
  initialFit?: () => { bbox: Bbox; maxZoom: number; padding: { top: number; bottom: number; left: number; right: number } } | null
  /** Dokunulabilir bölge sınırları (uzak görünüm) */
  regions?: AreasFC | null
  /** Çizilecek seçili alan (bölge/il/ilçe): dışı soluklaşır, değişince harita ona sığar */
  area?: Area | null
  onSelectRegion?: (slug: string) => void
  label: string
  className?: string
  onSelect?: (props: MapPointProps | null, lngLat?: [number, number]) => void
  onViewport?: (v: ViewportChange) => void
  /** Kullanıcı haritayı kendi eliyle kaydırdı/yakınlaştırdı (programatik hareketler sayılmaz) */
  onUserMove?: () => void
  onReady?: () => void
}

/**
 * MapLibre sarmalayıcı: stil çalışma zamanında Campinly paletine boyanır (lib/map/map-style.ts).
 * Küme/pin durumu tamamen harita içinde; React yalnızca veri, seçili kimlik ve konumu verir.
 */
/**
 * Kamera süreleri (ms) tek yerde. Seçim en sık iş: kısa tutulur.
 * Hareket azaltılmışsa çağıranlar 0 verir.
 */
const CAMERA_MS = { select: 400, cluster: 450, fit: 600, restore: 600, area: 600, zoomStep: 250 } as const
/** Seçili alanın dışını soluklaştıran maske: hedef opaklık (lib/map/map-style.ts "area-mask") ve giriş solması */
const MASK_OPACITY = 0.62
const MASK_FADE_MS = 200

export function CampsiteMap({
  ref,
  data,
  selectedId,
  user,
  interactive = true,
  initialCenter = TURKEY_CENTER,
  initialZoom = 5.4,
  initialFit,
  regions = null,
  area = null,
  onSelectRegion,
  label,
  className,
  onSelect,
  onViewport,
  onUserMove,
  onReady,
}: Props) {
  const theme = useSystemTheme()
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)

  // Her zaman güncel değerler (olay işleyicileri kapanışta eskimesin)
  const latest = useRef({ data, selectedId, user, regions, area, onSelectRegion, onSelect, onViewport, onUserMove, onReady, theme })
  useEffect(() => {
    latest.current = { data, selectedId, user, regions, area, onSelectRegion, onSelect, onViewport, onUserMove, onReady, theme }
  })
  const unmounted = useRef(false)
  useEffect(() => {
    unmounted.current = false
    return () => {
      unmounted.current = true
    }
  }, [])

  useImperativeHandle(ref, () => ({
    flyTo: (lng, lat, opts) => {
      const map = mapRef.current
      if (!map) return
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      // Seçimde bağlam kaybolmasın: en çok `zoom` (varsayılan 11) ve en çok 3 kademe yakınlaş; asla uzaklaşma.
      const cur = map.getZoom()
      map.easeTo({
        center: [lng, lat],
        zoom: Math.max(cur, Math.min(opts?.zoom ?? 11, cur + 3)),
        offset: [0, -(opts?.offsetY ?? 0)],
        duration: reduce ? 0 : CAMERA_MS.select,
        essential: true,
      })
    },
    fitBounds: (bbox, opts) => {
      const map = mapRef.current
      if (!map) return
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      map.fitBounds(
        [
          [bbox[0], bbox[1]],
          [bbox[2], bbox[3]],
        ],
        { padding: { top: 90, left: 40, right: 40, bottom: opts?.bottom ?? 40 }, maxZoom: opts?.maxZoom ?? 12, duration: reduce ? 0 : CAMERA_MS.fit }
      )
    },
    getCamera: () => {
      const map = mapRef.current
      if (!map) return null
      const c = map.getCenter()
      return { lng: c.lng, lat: c.lat, zoom: map.getZoom() }
    },
    restoreCamera: (cam) => {
      const map = mapRef.current
      if (!map) return
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      map.easeTo({ center: [cam.lng, cam.lat], zoom: cam.zoom, duration: reduce ? 0 : CAMERA_MS.restore, essential: true })
    },
    zoomBy: (delta) => {
      const map = mapRef.current
      if (!map) return
      map.easeTo({ zoom: map.getZoom() + delta, duration: CAMERA_MS.zoomStep })
    },
  }))

  // Harita kurulumu (bir kez)
  useEffect(() => {
    let disposed = false
    let cleanup: (() => void) | undefined
    const el = containerRef.current
    if (!el) return

    ;(async () => {
      try {
        const {
          maplibre: { Map: MLMap },
          base,
        } = await loadMapLibre()
        if (disposed) return
        const dpr = Math.min(window.devicePixelRatio || 1, 3)
        const style = buildMapStyle(structuredClone(base), latest.current.theme, PIN_TIP_FROM_BOTTOM)
        const map = new MLMap({
          container: el,
          style: style as never,
          center: initialCenter,
          zoom: initialZoom,
          minZoom: 4,
          maxZoom: 18,
          maxBounds: MAX_BOUNDS,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          interactive,
          fadeDuration: 150,
          canvasContextAttributes: { antialias: true },
        })
        map.touchZoomRotate.disableRotation()
        mapRef.current = map

        const family = getComputedStyle(document.body).getPropertyValue("--font-display-src").trim() || "serif"
        map.setMissingStyleImageResolver(async (id) => {
          // Kimlik biçimleri: cairn-<l|d>-<etiket>, pin-<l|d>-<tent|van>-<free|paid|unk>, pinsel-...
          const [kind, t, a, b] = id.split("-")
          const th: MapTheme = t === "d" ? "dark" : "light"
          if (map.hasImage(id)) return
          if (kind === "cairn") {
            await document.fonts.load(`700 16px ${family}`).catch(() => undefined)
            map.addImage(id, drawCairn(th, a ?? "?", family, dpr), { pixelRatio: dpr })
          } else if (kind === "pin" || kind === "pinsel") {
            const draw = kind === "pin" ? drawPin : drawSelectedPin
            map.addImage(id, draw(th, a as "tent" | "van", b as "free" | "paid" | "unk", dpr), { pixelRatio: dpr })
          }
        })

        const emit = (user: boolean) => {
          const b = map.getBounds()
          latest.current.onViewport?.({
            bbox: [
              clamp(b.getWest(), MAX_BOUNDS[0][0], MAX_BOUNDS[1][0]),
              clamp(b.getSouth(), MAX_BOUNDS[0][1], MAX_BOUNDS[1][1]),
              clamp(b.getEast(), MAX_BOUNDS[0][0], MAX_BOUNDS[1][0]),
              clamp(b.getNorth(), MAX_BOUNDS[0][1], MAX_BOUNDS[1][1]),
            ],
            zoom: map.getZoom(),
            user,
          })
        }

        map.on("load", () => {
          if (disposed) return
          // Ölçü kesinleşince sığdır (kurucuda kap boyutu henüz oturmamış olabilir)
          const fit = initialFit?.()
          if (fit) {
            map.resize()
            const [w, s, e, n] = fit.bbox
            map.fitBounds([[w, s], [e, n]], { padding: fit.padding, maxZoom: fit.maxZoom, duration: 0 })
          }
          setReady(true)
          latest.current.onReady?.()
          emit(false)
        })
        // Tek tek karo hataları geçicidir (konsola yazılır); stil alınamazsa yukarıdaki catch "failed" yapar.
        map.on("error", (e) => console.warn("[harita]", e.error?.message ?? e))

        if (interactive) {
          map.on("moveend", (e) => emit(Boolean((e as { originalEvent?: unknown }).originalEvent)))
          // Yalnızca kullanıcı hareketlerinde originalEvent vardır; seçim yakınlaşması (easeTo) taşımaz
          map.on("movestart", (e) => {
            if ((e as { originalEvent?: unknown }).originalEvent) latest.current.onUserMove?.()
          })

          map.on("click", LYR_CLUSTERS, async (e) => {
            const f = e.features?.[0]
            if (!f) return
            const src = map.getSource(SRC_CAMPS) as unknown as { getClusterExpansionZoom: (id: number) => Promise<number> }
            latest.current.onUserMove?.()
            try {
              const zoom = await src.getClusterExpansionZoom(f.properties.cluster_id as number)
              map.easeTo({ center: (f.geometry as Point).coordinates as [number, number], zoom: zoom + 0.3, duration: CAMERA_MS.cluster })
            } catch {
              map.easeTo({ center: e.lngLat, zoom: map.getZoom() + 2 })
            }
          })
          const pick = (e: { features?: { properties: Record<string, unknown>; geometry: unknown }[] }) => {
            const f = e.features?.[0]
            if (!f) return
            const p = f.properties as Record<string, unknown>
            const coords = (f.geometry as Point).coordinates as [number, number]
            latest.current.onSelect?.(
              {
                id: String(p.id),
                slug: String(p.slug),
                name: String(p.name),
                kind: p.kind as MapPointProps["kind"],
                fee: p.fee as MapPointProps["fee"],
                rating: p.rating === null || p.rating === undefined || p.rating === "null" ? null : Number(p.rating),
              },
              coords
            )
          }
          map.on("click", LYR_PINS, pick)
          map.on("click", LYR_SELECTED, pick)
          map.on("click", (e) => {
            const hit = map.queryRenderedFeatures(e.point, { layers: [LYR_PINS, LYR_CLUSTERS, LYR_SELECTED] })
            if (hit.length) return
            const hadSelection = latest.current.selectedId !== null
            latest.current.onSelect?.(null)
            // Boşluğa dokunmak önce açık kartı kapatır; kart yoksa dokunulan bölge seçilir
            const region = hadSelection ? undefined : map.queryRenderedFeatures(e.point, { layers: [LYR_REGIONS] })[0]
            if (region) latest.current.onSelectRegion?.(String(region.properties.slug))
          })
          // Dokunmatikte sahte "üzerinde" durumu kalmasın
          if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
            let hovered: string | number | undefined
            const hover = (id: string | number | undefined) => {
              if (id === hovered) return
              if (hovered !== undefined) map.setFeatureState({ source: SRC_REGIONS, id: hovered }, { hover: false })
              if (id !== undefined) map.setFeatureState({ source: SRC_REGIONS, id }, { hover: true })
              hovered = id
            }
            map.on("mousemove", LYR_REGIONS, (e) => hover(e.features?.[0]?.id))
            map.on("mouseleave", LYR_REGIONS, () => hover(undefined))
          }
          for (const l of [LYR_PINS, LYR_CLUSTERS, LYR_SELECTED]) {
            map.on("mouseenter", l, () => (map.getCanvas().style.cursor = "pointer"))
            map.on("mouseleave", l, () => (map.getCanvas().style.cursor = ""))
          }
        }

        const ro = new ResizeObserver(() => map.resize())
        ro.observe(el)
        cleanup = () => {
          ro.disconnect()
          map.remove()
          mapRef.current = null
        }
      } catch (err) {
        console.warn("[harita]", err)
        if (!disposed) setFailed(true)
      }
    })()

    return () => {
      disposed = true
      cleanup?.()
      setReady(false)
    }
    // Harita bir kez kurulur; sonraki değişimler aşağıdaki etkilerle aktarılır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Tema değişimi: stili yeniden uygula, veriyi geri yükle
  const appliedTheme = useRef<MapTheme | null>(null)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    if (appliedTheme.current === null) {
      appliedTheme.current = theme
      return
    }
    if (appliedTheme.current === theme) return
    appliedTheme.current = theme
    loadBaseStyle(baseStyleUrl())
      .then((base) => {
        if (unmounted.current || mapRef.current !== map) return
        map.setStyle(buildMapStyle(structuredClone(base), theme, PIN_TIP_FROM_BOTTOM) as never, { diff: false })
        map.once("style.load", () => {
          pushState(map, latest.current)
          pushAreas(map, latest.current)
        })
      })
      .catch((err) => console.warn("[harita] tema stili yüklenemedi", err))
  }, [theme, ready])

  // Veri / seçili / konum aktarımı
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    pushState(map, { data, selectedId, user })
  }, [data, selectedId, user, ready])

  // Alan yokken seçilince dış maske bir anda kararmasın: kamera giderken kısa bir solmayla gelir
  const hadArea = useRef(false)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    const appearing = Boolean(area) && !hadArea.current
    hadArea.current = Boolean(area)
    if (appearing) fadeInMask(map)
    pushAreas(map, { regions, area })
  }, [regions, area, ready])

  // Seçili alan değişince ona sığ (harita hazır değilse hazır olunca)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready || !area) return
    const [w, s, e, n] = area.properties.bbox
    const wide = window.matchMedia("(min-width: 64rem)").matches
    map.fitBounds([[w, s], [e, n]], {
      padding: wide ? { top: 130, bottom: 48, left: 48, right: 72 } : { top: 124, bottom: 136, left: 16, right: 16 },
      maxZoom: 12,
      duration: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : CAMERA_MS.area,
      essential: true,
    })
  }, [area, ready])


  return (
    <div className={cn("relative size-full overflow-hidden bg-secondary", className)}>
      <div ref={containerRef} role="region" aria-label={label} className="size-full" />
      {!ready && !failed ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="rounded-full bg-background/90 px-3 py-1.5 text-sm text-muted-foreground shadow-sm ring-1 ring-border">
            Harita hazırlanıyor
          </span>
        </div>
      ) : null}
      {failed ? (
        <div role="alert" className="absolute inset-0 flex items-center justify-center p-6 text-center">
          <p className="max-w-[28ch] text-sm text-muted-foreground">
            Harita yüklenemedi. Bağlantını kontrol edip sayfayı yenile; liste yine de çalışır.
          </p>
        </div>
      ) : null}
    </div>
  )
}

function fadeInMask(map: MapLibreMap) {
  if (!map.getLayer("area-mask") || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  map.setPaintProperty("area-mask", "fill-opacity-transition", { duration: 0, delay: 0 })
  map.setPaintProperty("area-mask", "fill-opacity", 0)
  // Opaklık 0 bir karede uygulansın, sonra hedefe geçiş başlasın
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (!map.getLayer("area-mask")) return
      map.setPaintProperty("area-mask", "fill-opacity-transition", { duration: MASK_FADE_MS, delay: 0 })
      map.setPaintProperty("area-mask", "fill-opacity", MASK_OPACITY)
    })
  )
}

function pushAreas(map: MapLibreMap, s: { regions: AreasFC | null; area: Area | null }) {
  const set = (id: string, data: unknown) => (map.getSource(id) as unknown as { setData: (d: unknown) => void } | undefined)?.setData(data ?? EMPTY_FC)
  set(SRC_REGIONS, s.regions)
  set(
    SRC_REGION_LABELS,
    s.regions && {
      type: "FeatureCollection",
      features: s.regions.features.map((f) => ({ type: "Feature", properties: { name: f.properties.name }, geometry: { type: "Point", coordinates: f.properties.label } })),
    }
  )
  set(SRC_AREA, s.area)
  set(SRC_AREA_MASK, s.area && areaMask(s.area.geometry))
}

function pushState(
  map: MapLibreMap,
  s: { data: PointsFC | null; selectedId: string | null; user: { lat: number; lng: number } | null }
) {
  const camps = map.getSource(SRC_CAMPS) as unknown as { setData: (d: unknown) => void } | undefined
  if (camps && s.data) camps.setData(s.data)
  if (map.getLayer(LYR_SELECTED)) map.setFilter(LYR_SELECTED, ["==", ["get", "id"], s.selectedId ?? ""])
  const me = map.getSource(SRC_ME) as unknown as { setData: (d: unknown) => void } | undefined
  me?.setData(
    s.user
      ? { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [s.user.lng, s.user.lat] } }
      : { type: "FeatureCollection", features: [] }
  )
}
