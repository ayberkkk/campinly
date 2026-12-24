"use client"

import "maplibre-gl/dist/maplibre-gl.css"

import { useEffect, useRef, useState } from "react"
import type { FeatureCollection } from "geojson"

import { MapAttribution } from "@/components/map/map-bits"
import { PALETTES } from "@/lib/map/colors"
import { loadMapLibre, MAX_BOUNDS, TURKEY_CENTER } from "@/lib/map/maplibre-setup"
import { PIN_TIP_FROM_BOTTOM } from "@/lib/map/map-images"
import { buildMapStyle } from "@/lib/map/map-style"

export type RouteMapProps = {
  line: [number, number][]
  stops: { name: string; lng: number; lat: number }[]
  camps: { slug: string; title: string; lng: number; lat: number; free: boolean }[]
}

/** Rota haritası: hat, il durakları ve koridordaki kamp noktaları. Noktaya dokununca ad bağlantısı açılır. */
export function RouteMap({ line, stops, camps }: RouteMapProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let disposed = false
    let remove: (() => void) | undefined
    ;(async () => {
      try {
        const { maplibre, base } = await loadMapLibre()
        if (disposed) return
        const c = PALETTES.light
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
          // Sayfa kaydırması haritaya takılmasın
          cooperativeGestures: true,
          locale: {
            "CooperativeGesturesHandler.WindowsHelpText": "Yakınlaştırmak için Ctrl + kaydır",
            "CooperativeGesturesHandler.MacHelpText": "Yakınlaştırmak için ⌘ + kaydır",
            "CooperativeGesturesHandler.MobileHelpText": "Haritayı iki parmakla kaydır",
            "NavigationControl.ZoomIn": "Yakınlaştır",
            "NavigationControl.ZoomOut": "Uzaklaştır",
            "Popup.Close": "Kapat",
          },
        })
        remove = () => map.remove()
        map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right")

        const lngs = [...line.map((p) => p[0]), ...camps.map((p) => p.lng)]
        const lats = [...line.map((p) => p[1]), ...camps.map((p) => p.lat)]
        map.fitBounds(
          [
            [Math.min(...lngs), Math.min(...lats)],
            [Math.max(...lngs), Math.max(...lats)],
          ],
          { padding: 32, duration: 0 }
        )

        const points = (list: { lng: number; lat: number }[]): FeatureCollection => ({
          type: "FeatureCollection",
          features: list.map((p) => ({ type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] }, properties: { ...p } })),
        })

        map.on("load", () => {
          map.addSource("route-line", { type: "geojson", data: { type: "Feature", geometry: { type: "LineString", coordinates: line }, properties: {} } })
          map.addSource("route-camps", { type: "geojson", data: points(camps) })
          map.addSource("route-stops", { type: "geojson", data: points(stops) })
          map.addLayer({ id: "route-line", type: "line", source: "route-line", layout: { "line-cap": "round" }, paint: { "line-color": c.primary, "line-width": 3, "line-dasharray": [1.5, 1.5] } })
          map.addLayer({
            id: "route-camps",
            type: "circle",
            source: "route-camps",
            paint: { "circle-radius": 6, "circle-color": ["case", ["get", "free"], c.ember, c.primary], "circle-stroke-width": 1.5, "circle-stroke-color": c.paper },
          })
          map.addLayer({ id: "route-stops", type: "circle", source: "route-stops", paint: { "circle-radius": 8, "circle-color": c.paper, "circle-stroke-width": 4, "circle-stroke-color": c.ink } })
          map.addLayer({
            id: "route-stop-labels",
            type: "symbol",
            source: "route-stops",
            layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"], "text-size": 13, "text-anchor": "top", "text-offset": [0, 0.9], "text-allow-overlap": true },
            paint: { "text-color": c.ink, "text-halo-color": c.halo, "text-halo-width": 2 },
          })

          map.on("click", "route-camps", (e) => {
            const f = e.features?.[0]
            if (!f || f.geometry.type !== "Point") return
            const a = document.createElement("a")
            a.href = `/kamp/${String(f.properties.slug)}`
            a.textContent = String(f.properties.title)
            a.className = "block py-1 pr-5 text-sm font-semibold underline underline-offset-4"
            new maplibre.Popup({ maxWidth: "16rem" }).setLngLat(f.geometry.coordinates as [number, number]).setDOMContent(a).addTo(map)
          })
          map.on("mouseenter", "route-camps", () => (map.getCanvas().style.cursor = "pointer"))
          map.on("mouseleave", "route-camps", () => (map.getCanvas().style.cursor = ""))
        })
      } catch {
        if (!disposed) setFailed(true)
      }
    })()
    return () => {
      disposed = true
      remove?.()
    }
  }, [line, stops, camps])

  return (
    <div className="overflow-hidden rounded-2xl border">
      <div className="h-72 bg-secondary md:h-[26rem]">
        {failed ? (
          <p className="flex h-full items-center justify-center p-4 text-center text-muted-foreground">Harita şu an yüklenemedi. Kamplar aşağıda listeleniyor.</p>
        ) : (
          <div ref={ref} role="region" aria-label="Rota haritası: kuş uçuşu hat ve çevresindeki kamp alanları" className="size-full" />
        )}
      </div>
      <div className="border-t bg-card p-2">
        <MapAttribution className="w-full ring-0" />
      </div>
    </div>
  )
}
