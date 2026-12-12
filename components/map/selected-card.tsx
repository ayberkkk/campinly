"use client"

import Image from "next/image"
import Link from "next/link"
import { Navigation, X } from "lucide-react"

import { AmenityRow } from "@/components/campsite/amenity-row"
import { RatingStamp } from "@/components/campsite/rating-stamp"
import { CampIcon } from "@/components/icons/camp-icons"
import { buttonVariants } from "@/components/ui/button"
import { campTitle } from "@/lib/ui/display-name"
import { FEE_LABEL, formatCoords, formatDistance, KIND_LABEL, placeLabel } from "@/lib/ui/campsite-format"
import { googleMapsUrl } from "@/lib/ui/directions"
import type { CampsiteListItem, MapPointProps } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

export type SelectedPoint = MapPointProps & { lat: number; lng: number }

/** Haritada seçilen pinin kompakt saha rehberi kartı. Ayrıntı yüklenene dek hafif veriyle çizilir (yükseklik sabit). */
export function SelectedCard({
  point,
  item,
  onClose,
  className,
}: {
  point: SelectedPoint
  item?: CampsiteListItem
  onClose: () => void
  className?: string
}) {
  const place = item ? placeLabel(item) : ""
  const cover = item?.coverPhotoUrl ?? point.cover ?? null
  const { title, unnamed } = campTitle({ name: point.name, kind: point.kind, district: item?.district, province: item?.province })
  return (
    <div
      key={point.id}
      role="group"
      data-selected-card
      aria-label={`Seçili kamp alanı: ${title}`}
      className={cn(
        "pointer-events-auto relative rounded-xl border bg-card p-3.5 text-card-foreground shadow-[0_10px_30px_-10px_oklch(0.2_0.03_160/0.5)]",
        "animate-in fade-in-0 slide-in-from-bottom-2 duration-200 ease-out-strong",
        className
      )}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Seçimi kapat"
        className="absolute top-1 right-1 flex size-11 items-center justify-center rounded-full text-muted-foreground transition-[background-color,color,transform,translate,scale] duration-150 ease-out-strong outline-none hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-90"
      >
        <X aria-hidden="true" className="size-5" />
      </button>
      <div className="flex items-start gap-3 pr-9">
        {cover ? (
          <Image src={cover} alt="" width={88} height={88} sizes="88px" className="size-[5.5rem] shrink-0 rounded-lg object-cover ring-1 ring-border" />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
            <CampIcon name={point.kind === "CARAVAN_SITE" ? "caravan" : "tent"} className="size-4 text-primary" />
            <span className="truncate">{[KIND_LABEL[point.kind], place, unnamed ? "adı kayıtlı değil" : null].filter(Boolean).join(" · ")}</span>
          </p>
          <h2 className="mt-0.5 font-display text-xl leading-tight font-semibold text-balance">{title}</h2>
          <p className="mt-1 font-mono text-[0.6875rem] leading-tight tracking-tight text-muted-foreground">
            {formatCoords(point.lat, point.lng)}
          </p>
        </div>
      </div>
      <div className="mt-2.5 flex min-h-8 items-center gap-2">
        <RatingStamp avg={point.rating} count={item?.ratingCount} size="sm" />
        <div className="min-w-0 flex-1">
          {item ? <AmenityRow item={item} max={5} /> : <div aria-hidden="true" className="h-7 w-40 animate-pulse rounded-md bg-muted" />}
        </div>
        <span
          className={cn(
            "inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-[0.8125rem] font-semibold",
            point.fee === "FREE" ? "bg-ember text-ember-foreground" : "bg-secondary text-secondary-foreground"
          )}
        >
          {FEE_LABEL[point.fee]}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Link href={`/kamp/${point.slug}`} className={buttonVariants({ className: "flex-1" })}>
          Ayrıntılar
        </Link>
        <a
          href={googleMapsUrl({ lat: point.lat, lng: point.lng })}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline", className: "flex-1" })}
        >
          <Navigation aria-hidden="true" data-icon="inline-start" />
          Yol tarifi
          <span className="sr-only"> (yeni sekmede açılır)</span>
        </a>
      </div>
      {item?.distanceKm !== undefined ? (
        <p className="sr-only">Konumuna uzaklık {formatDistance(item.distanceKm)}</p>
      ) : null}
    </div>
  )
}
