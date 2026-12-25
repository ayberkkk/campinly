import Image from "next/image"
import Link from "next/link"
import { Navigation } from "lucide-react"

import { AMENITY_ICON, CampIcon } from "@/components/icons/camp-icons"
import type { RouteCamp } from "@/lib/services/route"
import { directionsUrl } from "@/lib/services/route-days"
import { AMENITY_META, FEE_LABEL, KIND_LABEL } from "@/lib/ui/campsite-format"
import type { Amenity } from "@/lib/ui/campsite-types"
import { campTitle } from "@/lib/ui/display-name"
import { cn } from "@/lib/utils"

const kmFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 })
const ratingFmt = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Yolda en çok bakılan olanaklar; yalnızca "var" olanlar, en çok 4. */
const PRIORITY: Amenity[] = ["water", "electricity", "shower", "toilet", "nearSea", "forested", "pets"]

/** Zaman çizelgesindeki sıkı kamp kartı. Tüm yüzey kamp sayfasına gider; "Yol tarifi" ayrı bağlantıdır. */
export function RouteCampCard({ camp }: { camp: RouteCamp }) {
  const { item } = camp
  const { title, unnamed } = campTitle(item)
  const place = [item.district?.name, item.province?.name].filter(Boolean).join(", ")
  const amenities = PRIORITY.filter((a) => item.amenities[a] === true).slice(0, 4)
  return (
    <article className="relative flex w-full flex-1 flex-col gap-2 rounded-2xl bg-card p-3 shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.05),0_8px_24px_-12px_oklch(0.2_0.03_160/0.22)] transition-[box-shadow] duration-150 ease-out-strong has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50 [@media(hover:hover)]:has-[a:hover]:shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.07),0_14px_32px_-12px_oklch(0.2_0.03_160/0.34)]">
      <p className="text-[0.8125rem] text-muted-foreground tabular-nums">
        <span className="font-semibold text-foreground">{kmFmt.format(camp.alongKm)}. km</span> · hattan {camp.offKm < 1 ? "1 km'den yakın" : `${kmFmt.format(camp.offKm)} km uzakta`}
      </p>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="mb-1 flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
            <CampIcon name={item.kind === "CARAVAN_SITE" ? "caravan" : "tent"} className="size-4 text-primary" />
            {KIND_LABEL[item.kind]}
          </p>
          <h4 className="font-display text-[1.0625rem] leading-tight font-semibold text-balance">
            <Link href={`/kamp/${item.slug}`} prefetch={false} className="rounded-sm outline-none after:absolute after:inset-0 after:content-[''] hover:underline">
              {title}
            </Link>
          </h4>
          <p className="mt-1 text-sm leading-snug text-muted-foreground">{[place, unnamed ? "adı kayıtlı değil" : null].filter(Boolean).join(" · ")}</p>
          {item.ratingAvg !== null ? (
            <p className="mt-0.5 text-[0.8125rem] text-muted-foreground tabular-nums">
              <span className="font-semibold text-foreground">{ratingFmt.format(item.ratingAvg)}</span> puan · {item.ratingCount} değerlendirme
            </p>
          ) : null}
        </div>
        {item.coverPhotoUrl ? <Image src={item.coverPhotoUrl} alt="" width={64} height={64} sizes="64px" className="size-16 shrink-0 rounded-lg object-cover" /> : null}
      </div>
      <div className="mt-auto flex items-center gap-2">
        {amenities.length ? (
          <ul aria-label="Olanaklar" className="flex min-w-0 flex-1 gap-1">
            {amenities.map((a) => (
              <li key={a} title={AMENITY_META[a].label} className="flex size-7 shrink-0 items-center justify-center rounded-md bg-secondary">
                <CampIcon name={AMENITY_ICON[a]} title={AMENITY_META[a].label} className="size-4 text-primary" />
              </li>
            ))}
          </ul>
        ) : (
          <p className="min-w-0 flex-1 text-[0.8125rem] text-muted-foreground">Olanak bilgisi yok</p>
        )}
        <span
          className={cn(
            "inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-[0.8125rem] font-semibold",
            item.fee === "FREE" ? "bg-ember text-ember-foreground" : "bg-secondary text-secondary-foreground",
          )}
        >
          {FEE_LABEL[item.fee]}
        </span>
      </div>
      <a
        href={directionsUrl(item)}
        target="_blank"
        rel="noopener noreferrer"
        className="relative z-10 inline-flex h-11 items-center justify-center gap-1.5 rounded-full border text-sm font-semibold text-primary outline-none transition-[background-color,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]"
      >
        <Navigation aria-hidden="true" className="size-4" />
        Yol tarifi
        <span className="sr-only">: {title} (Google Haritalar, yeni sekmede)</span>
      </a>
    </article>
  )
}
