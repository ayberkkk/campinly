import "server-only"

import { cacheLife } from "next/cache"

import { degradeCache } from "@/lib/cache/read-fallback"
import { loadProvinceMaps, PM_VB, type ProvinceMap } from "@/components/landing/data"

async function getMap(slug: string): Promise<ProvinceMap | null> {
  "use cache"
  try {
    const out = (await loadProvinceMaps([slug]))[slug] ?? null
    cacheLife("hours")
    return out
  } catch (err) {
    degradeCache("province-map", err)
    return null
  }
}

/** İlin sınırı ve gerçek kamp noktaları (ücretsizler sarı). Dekoratif; veri yoksa hiç çizilmez. */
export async function PlaceProvinceMap({ slug }: { slug: string }) {
  const map = await getMap(slug).catch(() => null)
  if (!map) return null
  return (
    <svg viewBox={`0 0 ${PM_VB.w} ${PM_VB.h}`} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet" className="h-32 w-full max-w-64 md:h-40">
      <path d={map.outline} fill="var(--accent)" fillOpacity="0.7" stroke="var(--contour)" strokeWidth="1.2" strokeLinejoin="round" />
      <path d={map.dots} fill="none" stroke="var(--primary)" strokeWidth="3.4" strokeLinecap="round" opacity="0.9" />
      <path d={map.free} fill="none" stroke="var(--ember)" strokeWidth="4.2" strokeLinecap="round" />
    </svg>
  )
}
