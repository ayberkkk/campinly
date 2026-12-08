"use client"

import { useMemo } from "react"

import { CampsiteMap } from "@/components/map/campsite-map"
import { MapAttribution } from "@/components/map/map-bits"
import type { CampsiteKind, FeeKind, PointsFC } from "@/lib/ui/campsite-types"

/** Detay sayfası mini haritası: tek pin, etkileşimsiz (sayfa kaydırmayı yakalamaz). Sabit yükseklik, kayma yok. */
export function MiniMap({
  id,
  slug,
  name,
  kind,
  fee,
  rating,
  lat,
  lng,
}: {
  id: string
  slug: string
  name: string
  kind: CampsiteKind
  fee: FeeKind
  rating: number | null
  lat: number
  lng: number
}) {
  const data = useMemo<PointsFC>(
    () => ({
      type: "FeatureCollection",
      features: [{ type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] }, properties: { id, slug, name, kind, fee, rating } }],
    }),
    [id, slug, name, kind, fee, rating, lat, lng]
  )
  return (
    <div className="overflow-hidden rounded-xl border">
      <div className="h-60">
        <CampsiteMap
          data={data}
          selectedId={null}
          user={null}
          interactive={false}
          initialCenter={[lng, lat]}
          initialZoom={12.2}
          label={`${name} konumu, küçük harita`}
        />
      </div>
      <div className="border-t bg-card p-2">
        <MapAttribution className="w-full ring-0" />
      </div>
    </div>
  )
}
