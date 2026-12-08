import { AMENITY_ICON, CampIcon } from "@/components/icons/camp-icons"
import { AMENITY_META, AMENITY_ORDER } from "@/lib/ui/campsite-format"
import type { CampsiteListItem } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

/** Kart üstündeki olanak ikon sırası: yalnızca "var" olanlar; bilinmeyen/yok gösterilmez. */
export function AmenityRow({ item, max = 7, className }: { item: Pick<CampsiteListItem, "amenities">; max?: number; className?: string }) {
  const present = AMENITY_ORDER.filter((a) => item.amenities[a] === true)
  if (present.length === 0) {
    return <p className={cn("text-[0.8125rem] text-muted-foreground", className)}>Olanak bilgisi eklenmemiş</p>
  }
  const shown = present.slice(0, max)
  return (
    <ul aria-label="Olanaklar" className={cn("flex flex-wrap items-center gap-1", className)}>
      {shown.map((a) => (
        <li key={a} title={AMENITY_META[a].label} className="flex size-7 items-center justify-center rounded-md bg-secondary text-primary">
          <CampIcon name={AMENITY_ICON[a]} className="size-[1.0625rem]" />
          <span className="sr-only">{AMENITY_META[a].label}</span>
        </li>
      ))}
      {present.length > shown.length ? <li className="text-xs text-muted-foreground">+{present.length - shown.length}</li> : null}
    </ul>
  )
}
