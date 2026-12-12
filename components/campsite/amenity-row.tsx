import { AMENITY_ICON, CampIcon } from "@/components/icons/camp-icons"
import { AMENITY_META, AMENITY_ORDER } from "@/lib/ui/campsite-format"
import type { CampsiteListItem } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

/** Kampta en çok işe yarayanlar: önce bunlar etiketle görünür (su, elektrik, duş/WC). */
const PRIORITY = ["water", "electricity", "shower", "toilet"] as const

/**
 * Kart üstündeki olanaklar: yalnızca "var" olanlar; bilinmeyen/yok gösterilmez.
 * En önemli 2-3 olanak simge + kısa etiketle, kalanlar "+n" olarak özetlenir.
 * `max` küçükse (dar kart, harita paneli) etiketli sayı 2'ye iner; arayüz eskisiyle uyumlu.
 */
export function AmenityRow({ item, max = 7, className }: { item: Pick<CampsiteListItem, "amenities">; max?: number; className?: string }) {
  const present = AMENITY_ORDER.filter((a) => item.amenities[a] === true)
  if (present.length === 0) {
    return <p className={cn("text-[0.8125rem] text-muted-foreground", className)}>Olanak bilgisi eklenmemiş</p>
  }
  const rank = (a: (typeof present)[number]) => {
    const i = (PRIORITY as readonly string[]).indexOf(a)
    return i === -1 ? PRIORITY.length + AMENITY_ORDER.indexOf(a) : i
  }
  const sorted = [...present].sort((x, y) => rank(x) - rank(y))
  const shown = sorted.slice(0, max > 5 ? 3 : 2)
  const hidden = sorted.slice(shown.length)
  const chip = (a: (typeof present)[number]) => (
    <span className="flex h-7 items-center gap-1.5 rounded-md bg-secondary px-2 text-[0.8125rem] leading-none font-medium text-secondary-foreground">
      <CampIcon name={AMENITY_ICON[a]} className="size-4 text-primary" />
      {AMENITY_META[a].label}
    </span>
  )
  const last = shown[shown.length - 1]
  return (
    <ul aria-label="Olanaklar" className={cn("flex flex-wrap items-center gap-1", className)}>
      {shown.slice(0, -1).map((a) => (
        <li key={a} className="flex">
          {chip(a)}
        </li>
      ))}
      {/* Son etiket ve "+n" aynı kırılmaz grupta: "+n" hiçbir genişlikte alt satırda yalnız kalmaz */}
      <li key={last} className="flex items-center gap-1 whitespace-nowrap">
        {chip(last)}
        {hidden.length > 0 ? (
          <span className="px-1 text-[0.8125rem] font-medium text-muted-foreground tabular-nums" title={hidden.map((a) => AMENITY_META[a].label).join(", ")}>
            <span aria-hidden="true">+{hidden.length}</span>
            <span className="sr-only">ve {hidden.length} olanak daha: {hidden.map((a) => AMENITY_META[a].label).join(", ")}</span>
          </span>
        ) : null}
      </li>
    </ul>
  )
}
