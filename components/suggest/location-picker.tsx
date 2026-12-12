"use client"

import "maplibre-gl/dist/maplibre-gl.css"

import { useEffect, useId, useRef, useState } from "react"
import type { Map as MapLibreMap, Marker } from "maplibre-gl"
import { Crosshair, LocateFixed } from "lucide-react"

import { MapAttribution } from "@/components/map/map-bits"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { buildMapStyle } from "@/lib/map/map-style"
import { loadMapLibre, MAX_BOUNDS, TURKEY_CENTER } from "@/lib/map/maplibre-setup"
import { drawPin, PIN_H, PIN_TIP_FROM_BOTTOM, PIN_W } from "@/lib/map/map-images"
import { SUGGEST_BOUNDS } from "@/lib/validation/suggest"
import { cn } from "@/lib/utils"

/** Türkiye'yi kabaca kapsayan sınır (sunucu asıl doğrulamayı yapar; aynı sabit). */
const LAT_RANGE = [SUGGEST_BOUNDS.south, SUGGEST_BOUNDS.north] as const
const LNG_RANGE = [SUGGEST_BOUNDS.west, SUGGEST_BOUNDS.east] as const

const num = (v: string): number | null => {
  const n = Number(v.trim().replace(",", "."))
  return v.trim() !== "" && Number.isFinite(n) ? n : null
}

function check(lat: string, lng: string) {
  const la = num(lat)
  const lo = num(lng)
  return {
    la,
    lo,
    latError: lat.trim() && (la === null || la < LAT_RANGE[0] || la > LAT_RANGE[1]) ? `Enlem ${LAT_RANGE[0]} ile ${LAT_RANGE[1]} arasında olmalı (Türkiye).` : null,
    lngError: lng.trim() && (lo === null || lo < LNG_RANGE[0] || lo > LNG_RANGE[1]) ? `Boylam ${LNG_RANGE[0]} ile ${LNG_RANGE[1]} arasında olmalı (Türkiye).` : null,
  }
}

type Props = {
  defaultLat?: number | null
  defaultLng?: number | null
  /** Yalnızca önizleme: harita tıklanmaz, alanlar gösterilmez. */
  readOnly?: boolean
  /** Sunucu doğrulama hataları */
  latErrors?: string[]
  lngErrors?: string[]
  onChange?: (lat: number | null, lng: number | null) => void
  className?: string
  mapClassName?: string
}

/**
 * Konum seçici: haritaya dokunarak/tıklayarak iğne koy ya da enlem/boylamı yaz (klavye ve ekran okuyucu yolu bu alanlardır).
 * OpenFreeMap stili, openstreetmap.org döşemesi yok; atıf her zaman görünür. Alan adları: `lat`, `lng`.
 */
export function LocationPicker({ defaultLat, defaultLng, readOnly, latErrors, lngErrors, onChange, className, mapClassName }: Props) {
  const [lat, setLat] = useState(defaultLat != null ? String(defaultLat) : "")
  const [lng, setLng] = useState(defaultLng != null ? String(defaultLng) : "")
  const [geoMsg, setGeoMsg] = useState<string | null>(null)
  const [mapFailed, setMapFailed] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const markerRef = useRef<Marker | null>(null)
  const readyRef = useRef<Promise<void> | null>(null)
  const idLat = useId()
  const idLng = useId()
  const hint = useId()
  const v = check(lat, lng)
  const valid = v.la !== null && v.lo !== null && !v.latError && !v.lngError

  const setFromMap = (la: number, lo: number) => {
    setLat(la.toFixed(6))
    setLng(lo.toFixed(6))
    onChange?.(la, lo)
  }
  const latest = useRef({ readOnly, setFromMap })
  useEffect(() => {
    latest.current = { readOnly, setFromMap }
  })

  // Harita kurulumu (bir kez)
  useEffect(() => {
    const el = boxRef.current
    if (!el) return
    let disposed = false
    let map: MapLibreMap | null = null
    readyRef.current = (async () => {
      const {
        maplibre: { Map: MLMap, Marker: MLMarker },
        base,
      } = await loadMapLibre()
      if (disposed) return
      const start = check(String(defaultLat ?? ""), String(defaultLng ?? ""))
      const has = start.la !== null && start.lo !== null
      map = new MLMap({
        container: el,
        style: buildMapStyle(structuredClone(base), "light", PIN_TIP_FROM_BOTTOM) as never,
        center: has ? [start.lo!, start.la!] : TURKEY_CENTER,
        zoom: has ? 13 : 5.4,
        minZoom: 4,
        maxZoom: 18,
        maxBounds: MAX_BOUNDS,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      })
      map.touchZoomRotate.disableRotation()
      mapRef.current = map
      // Ana haritadaki logo iğnesinin aynısı; ucu tam seçilen noktaya gelir
      const img = drawPin("light", "tent", "paid", Math.max(window.devicePixelRatio || 1, 2))
      const pin = document.createElement("canvas")
      pin.setAttribute("aria-hidden", "true")
      pin.width = img.width
      pin.height = img.height
      pin.style.width = `${PIN_W}px`
      pin.style.height = `${PIN_H}px`
      pin.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0)
      markerRef.current = new MLMarker({ element: pin, anchor: "bottom", offset: [0, PIN_TIP_FROM_BOTTOM] })
      if (has) markerRef.current.setLngLat([start.lo!, start.la!]).addTo(map)
      map.on("click", (e) => {
        if (latest.current.readOnly) return
        latest.current.setFromMap(e.lngLat.lat, e.lngLat.lng)
      })
      // Döşeme/stil yüklenemezse alanlar çalışmaya devam eder
      map.on("error", (e) => {
        if (!disposed && !map?.loaded() && (e as { error?: { status?: number } }).error?.status !== undefined) setMapFailed(true)
      })
      if (!readOnly) map.getCanvas().style.cursor = "crosshair"
    })().catch(() => {
      if (!disposed) setMapFailed(true)
    })
    return () => {
      disposed = true
      map?.remove()
      mapRef.current = null
    }
    // yalnızca ilk değerlerle kurulur
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Alanlar/ tıklama değişince iğneyi ve kamerayı güncelle
  useEffect(() => {
    void readyRef.current?.then(() => {
      const map = mapRef.current
      const marker = markerRef.current
      if (!map || !marker) return
      if (valid) {
        marker.setLngLat([v.lo!, v.la!]).addTo(map)
        const c = map.getCenter()
        if (Math.abs(c.lat - v.la!) > 0.0005 || Math.abs(c.lng - v.lo!) > 0.0005) map.easeTo({ center: [v.lo!, v.la!], zoom: Math.max(map.getZoom(), 13), duration: 400 })
      } else marker.remove()
    })
  }, [valid, v.la, v.lo])

  const locate = () => {
    setGeoMsg(null)
    if (!navigator.geolocation) return setGeoMsg("Bu tarayıcı konum vermiyor; enlem ve boylamı elle yaz.")
    navigator.geolocation.getCurrentPosition(
      (p) => setFromMap(p.coords.latitude, p.coords.longitude),
      () => setGeoMsg("Konum alınamadı; haritaya dokun ya da enlem ve boylamı elle yaz."),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const onInput = (nextLat: string, nextLng: string) => {
    const c = check(nextLat, nextLng)
    onChange?.(c.la !== null && !c.latError ? c.la : null, c.lo !== null && !c.lngError ? c.lo : null)
  }

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className={cn("relative overflow-hidden rounded-xl border bg-secondary", mapClassName ?? "h-72 sm:h-80")}>
        {mapFailed ? (
          <p role="alert" className="absolute inset-0 z-10 grid place-items-center bg-secondary p-4 text-center text-[0.9375rem] font-medium">
            {readOnly ? "Harita yüklenemedi." : "Harita yüklenemedi. Enlem ve boylamı aşağıdaki alanlara yaz."}
          </p>
        ) : null}
        <div ref={boxRef} role="application" aria-label={readOnly ? "Konum önizlemesi haritası" : "Konum haritası: iğneyi koymak için dokun ya da tıkla. Klavye kullanıyorsan enlem ve boylam alanlarını doldur."} className="size-full" />
        <MapAttribution className="absolute bottom-1.5 left-1.5" />
      </div>
      {readOnly ? null : (
        <>
          <p id={hint} className="text-sm text-muted-foreground">
            Haritaya dokunarak iğneyi koy, iğneyi taşımak için yeniden dokun. Haritayı kullanamıyorsan enlem ve boylamı yaz (ör. 36.8512, 30.6417).
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              { id: idLat, name: "lat", label: "Enlem", value: lat, set: (s: string) => (setLat(s), onInput(s, lng)), err: v.latError ?? latErrors?.join(" ") },
              { id: idLng, name: "lng", label: "Boylam", value: lng, set: (s: string) => (setLng(s), onInput(lat, s)), err: v.lngError ?? lngErrors?.join(" ") },
            ].map((f) => (
              <div key={f.name} className="flex flex-col gap-1.5">
                <Label htmlFor={f.id} className="text-[0.9375rem]">
                  {f.label}
                </Label>
                <Input
                  id={f.id}
                  name={f.name}
                  inputMode="decimal"
                  autoComplete="off"
                  value={f.value}
                  onChange={(e) => f.set(e.currentTarget.value)}
                  onBlur={(e) => {
                    const n = num(e.currentTarget.value)
                    if (n !== null) f.set(String(n))
                  }}
                  aria-invalid={f.err ? true : undefined}
                  aria-describedby={f.err ? `${f.id}-err ${hint}` : hint}
                  className="h-11 font-mono text-base md:text-sm"
                />
                {f.err ? (
                  <p id={`${f.id}-err`} className="text-sm font-medium text-destructive">
                    {f.err}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" variant="outline" onClick={locate}>
              <LocateFixed aria-hidden="true" data-icon="inline-start" />
              Konumumu kullan
            </Button>
            <p aria-live="polite" className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {geoMsg ?? (valid ? (
                <>
                  <Crosshair className="size-4 text-primary" aria-hidden="true" />
                  İğne yerinde.
                </>
              ) : "Henüz konum seçmedin.")}
            </p>
          </div>
        </>
      )}
    </div>
  )
}
