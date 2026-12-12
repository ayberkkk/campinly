import Image from "next/image"
import Link from "next/link"
import { MapPin } from "lucide-react"

import { CampIcon } from "@/components/icons/camp-icons"
import { AmenityRow } from "@/components/campsite/amenity-row"
import { RatingStamp } from "@/components/campsite/rating-stamp"
import { campTitle } from "@/lib/ui/display-name"
import { FEE_LABEL, formatDistance, KIND_LABEL, placeLabel } from "@/lib/ui/campsite-format"
import type { CampsiteListItem } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

/**
 * "Kamp kartı": ruhsat/izin kartı gibi. Üstte tür + ad + yer, ortada kesik perforasyon çizgisi
 * (iki yanda çentik), altta olanak ikonları ve ücret. Sağda puan damgası.
 * `onShowOnMap` verilirse haritada göster düğmesi çıkar (harita paneli).
 */
export function CampCard({
  item,
  compact = false,
  selected = false,
  onShowOnMap,
  priority = false,
  className,
}: {
  item: CampsiteListItem
  compact?: boolean
  selected?: boolean
  onShowOnMap?: (item: CampsiteListItem) => void
  priority?: boolean
  className?: string
}) {
  const place = placeLabel(item)
  const { title, unnamed } = campTitle(item)
  const free = item.fee === "FREE"
  return (
    <article
      data-selected={selected || undefined}
      onClick={onShowOnMap ? () => onShowOnMap(item) : undefined}
      className={cn(
        "group/card relative flex flex-col rounded-xl border bg-card text-card-foreground transition-[border-color,box-shadow,transform,translate,scale] duration-150 ease-out-strong",
        "[@media(hover:hover)]:has-[a:hover]:border-primary/50 has-[a:focus-visible]:border-ring has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50",
        "data-[selected]:border-ember data-[selected]:ring-2 data-[selected]:ring-ember/40",
        // Basılı: büyük yüzeyde hafif (0.99); harita panelinde kartın kendisi de basılabilir
        onShowOnMap ? "cursor-pointer active:scale-[0.99]" : "has-[a:active]:scale-[0.99]",
        className
      )}
    >
      {/* Tam kartta fotoğraf varsa 16:9 şerit (sabit oran: kayma yok); yoksa şerit hiç yer kaplamaz */}
      {!compact && item.coverPhotoUrl ? (
        <Image
          src={item.coverPhotoUrl}
          alt=""
          width={640}
          height={360}
          sizes="(min-width: 1024px) 24rem, (min-width: 640px) 45vw, 92vw"
          priority={priority}
          className="aspect-video w-full rounded-t-xl border-b object-cover"
        />
      ) : null}
      <div className={cn("flex items-start gap-3", compact ? "p-3 pb-2.5" : "p-4 pb-3")}>
        {compact && item.coverPhotoUrl ? (
          <Image
            src={item.coverPhotoUrl}
            alt=""
            width={72}
            height={72}
            sizes="72px"
            className="size-[4.5rem] shrink-0 rounded-lg object-cover ring-1 ring-border"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
            <CampIcon name={item.kind === "CARAVAN_SITE" ? "caravan" : "tent"} className="size-4 text-primary" />
            <span className="truncate">{[KIND_LABEL[item.kind], compact ? place : null, unnamed ? "adı kayıtlı değil" : null].filter(Boolean).join(" · ")}</span>
          </p>
          <h3 className={cn("mt-1 font-display leading-tight font-semibold text-balance", compact ? "text-[1.0625rem]" : "text-xl")}>
            <Link
              href={`/kamp/${item.slug}`}
              className={cn(
                "rounded-sm outline-none hover:underline focus-visible:underline focus-visible:decoration-ember focus-visible:decoration-2 focus-visible:underline-offset-4",
                // Haritasız (liste sayfası) kartta tüm kart tıklanır; harita panelinde kart seçer, ad bağlantısı gider
                !onShowOnMap && "after:absolute after:inset-0 after:content-['']"
              )}
            >
              {title}
            </Link>
          </h3>
          {!compact && place ? <p className="mt-1.5 text-[0.9375rem] leading-tight text-muted-foreground">{place}</p> : null}
        </div>
        <RatingStamp avg={item.ratingAvg} count={item.ratingCount} size={compact ? "sm" : "md"} />
      </div>

      {/* Perforasyon: iki yanda çentik, ortada kesik çizgi */}
      <div aria-hidden="true" className="relative mx-0 h-px border-inherit">
        <span className="absolute inset-x-3 top-0 border-t border-dashed border-border" />
        <span className="absolute top-1/2 -left-[0.4375rem] size-3.5 -translate-y-1/2 rounded-full border border-inherit bg-background" style={{ clipPath: "inset(0 0 0 50%)" }} />
        <span className="absolute top-1/2 -right-[0.4375rem] size-3.5 -translate-y-1/2 rounded-full border border-inherit bg-background" style={{ clipPath: "inset(0 50% 0 0)" }} />
      </div>

      <div className={cn("flex items-center gap-2", compact ? "p-3 pt-2.5" : "p-4 pt-3")}>
        {/* En çok 2 etiketli olanak + "+n": dar kartta "+n" tek başına alt satıra düşmez */}
        <AmenityRow item={item} max={5} className="min-w-0 flex-1" />
        {item.distanceKm !== undefined ? (
          <span className="shrink-0 text-[0.8125rem] font-semibold text-foreground tabular-nums">{formatDistance(item.distanceKm)}</span>
        ) : null}
        <span
          className={cn(
            "relative z-10 inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-[0.8125rem] font-semibold",
            free ? "bg-ember text-ember-foreground" : "bg-secondary text-secondary-foreground"
          )}
        >
          {FEE_LABEL[item.fee]}
        </span>
        {onShowOnMap ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onShowOnMap(item)
            }}
            aria-label={`${title} haritada göster`}
            className="relative z-10 -my-2 -mr-1.5 flex size-11 shrink-0 items-center justify-center rounded-full text-primary transition-[background-color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-90"
          >
            <MapPin aria-hidden="true" className="size-5" />
          </button>
        ) : null}
      </div>
    </article>
  )
}

/** Kartla aynı iskelet: yer değiştirmesin diye aynı iç boşluk ve yükseklik. */
export function CampCardSkeleton({ compact = false }: { compact?: boolean }) {
  return (
    <div aria-hidden="true" className="animate-pulse rounded-xl border bg-card">
      <div className={cn("flex items-start gap-3", compact ? "p-3 pb-2.5" : "p-4 pb-3")}>
        <div className="min-w-0 flex-1">
          <div className="h-4 w-2/5 rounded bg-muted" />
          <div className={cn("mt-2 rounded bg-muted", compact ? "h-[1.3rem] w-4/5" : "h-6 w-4/5")} />
          {!compact ? <div className="mt-2 h-3 w-3/5 rounded bg-muted" /> : null}
        </div>
        <div className={cn("shrink-0 rounded-full bg-muted", compact ? "size-11" : "size-14")} />
      </div>
      <div className="mx-3 border-t border-dashed border-border" />
      <div className={cn("flex items-center gap-2", compact ? "p-3 pt-2.5" : "p-4 pt-3")}>
        <div className="h-7 flex-1 rounded-md bg-muted" />
        <div className="h-7 w-20 rounded-full bg-muted" />
      </div>
    </div>
  )
}
