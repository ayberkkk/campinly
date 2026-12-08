import { ICON_PATHS, type IconName } from "@/lib/ui/icon-paths"
import type { Amenity } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

/** Campinly'ye özgü, tek çizgi ağırlıklı ikon seti (bkz. lib/ui/icon-paths.ts). */
export function CampIcon({
  name,
  className,
  title,
}: {
  name: IconName
  className?: string
  /** Verilirse ekran okuyucuya okunur; yoksa dekoratiftir. */
  title?: string
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn("size-5 shrink-0", className)}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {ICON_PATHS[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  )
}

export const AMENITY_ICON: Record<Amenity, IconName> = {
  water: "water",
  electricity: "electricity",
  shower: "shower",
  toilet: "toilet",
  pets: "pets",
  nearSea: "nearSea",
  forested: "forested",
}
