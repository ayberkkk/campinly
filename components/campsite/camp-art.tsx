import { ContourLines } from "@/components/brand/contour"
import { CampIcon } from "@/components/icons/camp-icons"
import type { CampsiteKind } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Tohumdan deterministik kot tepeleri (ContourLines girdisi). */
export function contourPeaks(seed: string) {
  const h = hash(seed)
  return [
    { cx: 90 + (h % 220), cy: 110 + ((h >> 5) % 180), rings: 9 + (h % 4), r0: 10, step: 14 + ((h >> 9) % 5), seed: (h % 628) / 100 },
    { cx: 40 + ((h >> 3) % 320), cy: 60 + ((h >> 11) % 280), rings: 5 + ((h >> 4) % 4), r0: 8, step: 12 + ((h >> 13) % 4), seed: ((h >> 7) % 628) / 100 },
  ]
}

/**
 * Fotoğrafı olmayan kamp için yer tutucu: kamp adından türetilen (deterministik) kot haritası + tür ikonu.
 * Her kampın "arazisi" farklı görünür; boş durum bir hata gibi değil, bir harita gibi okunur.
 */
export function CampArt({ seed, kind, className, animate = false }: { seed: string; kind: CampsiteKind; className?: string; animate?: boolean }) {
  const peaks = contourPeaks(seed)
  return (
    <div className={cn("relative isolate overflow-hidden bg-secondary", className)} aria-hidden="true">
      <ContourLines peaks={peaks} animate={animate} className="absolute inset-0 -z-10 size-full opacity-90" />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-background/90 text-primary ring-1 ring-border">
          <CampIcon name={kind === "CARAVAN_SITE" ? "caravan" : "tent"} className="size-6" />
        </span>
      </span>
    </div>
  )
}
