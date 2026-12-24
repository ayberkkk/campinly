"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Drawer } from "@base-ui/react/drawer"
import { X } from "lucide-react"

import { AMENITY_ICON, CampIcon } from "@/components/icons/camp-icons"
import { apiParams, fetchCampsites } from "@/components/map/campsite-api"
import { Button } from "@/components/ui/button"
import { REGIONS, regionBySlug, regionOfProvince } from "@/lib/geo/regions"
import { MONTH_NAMES } from "@/lib/open-months"
import { AMENITY_META, AMENITY_ORDER, formatCount } from "@/lib/ui/campsite-format"
import type { Amenity, Bbox, ProvinceCount } from "@/lib/ui/campsite-types"
import { activeFilterCount, EMPTY_FILTERS, type FilterState } from "@/lib/ui/filter-params"
import { cn } from "@/lib/utils"

const MD = "(min-width: 48rem)"

const withCounts = (p: URLSearchParams) => (p.set("puansayilari", "1"), p)

type RatingCounts = Partial<Record<3 | 4 | 5, number>>

/** "En az puan" seçeneklerinin sayıları: sunucu sonucunda varsa okunur, yoksa seçenekler sayısız kalır. */
function readRatingCounts(r: unknown): RatingCounts | null {
  const rc = (r as { ratingCounts?: Record<string, unknown> } | null)?.ratingCounts
  if (!rc) return null
  const out: RatingCounts = {}
  for (const k of [3, 4, 5] as const) if (typeof rc[k] === "number") out[k] = rc[k] as number
  return Object.keys(out).length ? out : null
}

/** Dokunulabilir seçim karosu: gizli gerçek input (klavye/ekran okuyucu) + görsel karo. */
function Tile({
  type,
  name,
  checked,
  onChange,
  children,
  className,
  disabled,
  describedBy,
}: {
  type: "checkbox" | "radio"
  name?: string
  checked: boolean
  onChange: () => void
  children: React.ReactNode
  className?: string
  /** Seçilemez ama odaklanabilir kalır (aria-disabled); açıklama `describedBy` ile bağlanır. */
  disabled?: boolean
  describedBy?: string
}) {
  return (
    <label className={cn("group/tile relative block cursor-pointer", disabled && "cursor-not-allowed", className)}>
      <input
        type={type}
        name={name}
        checked={checked}
        onChange={disabled ? () => undefined : onChange}
        aria-disabled={disabled || undefined}
        aria-describedby={disabled ? describedBy : undefined}
        className="peer sr-only"
      />
      <span
        className={cn(
          "flex min-h-12 w-full items-center gap-2.5 rounded-xl border bg-card px-3 py-2 text-[0.9375rem] font-medium transition-[background-color,border-color,transform,translate,scale,box-shadow] duration-150 ease-out-strong",
          "group-active/tile:scale-[0.97] peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-focus-visible:border-ring",
          "peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:shadow-[inset_0_0_0_1px_var(--primary)]",
          disabled && "border-dashed bg-muted/50 text-muted-foreground group-active/tile:scale-100"
        )}
      >
        {children}
      </span>
    </label>
  )
}

function Section({ legend, children, hint }: { legend: string; children: React.ReactNode; hint?: string }) {
  return (
    <fieldset className="border-t pt-4 first:border-t-0 first:pt-0">
      <legend className="mb-2.5 font-display text-lg font-semibold">{legend}</legend>
      {hint ? <p className="-mt-1.5 mb-2.5 text-sm text-muted-foreground">{hint}</p> : null}
      {children}
    </fieldset>
  )
}

export function FilterDrawer({
  open,
  onOpenChange,
  value,
  onApply,
  provinces,
  bbox,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  value: FilterState
  onApply: (f: FilterState) => void
  provinces: ProvinceCount[]
  /** Haritanın şu anki görünümü: "bu görünümde N" sayısı için */
  bbox?: Bbox | null
}) {
  const [desktop, setDesktop] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia(MD)
    const u = () => setDesktop(mq.matches)
    u()
    mq.addEventListener("change", u)
    return () => mq.removeEventListener("change", u)
  }, [])

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} swipeDirection={desktop ? "right" : "down"}>
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-0 z-50 bg-foreground/35 opacity-[calc(1-var(--drawer-swipe-progress,0))] transition-opacity duration-300 data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:transition-none" />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end md:justify-end">
          <Drawer.Popup
            className={cn(
              "relative flex max-h-[min(92dvh,46rem)] w-full flex-col overflow-hidden rounded-t-2xl border-t bg-popover text-popover-foreground shadow-[0_-12px_40px_-12px_oklch(0.2_0.03_160/0.5)] outline-none",
              "transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] [transform:translateY(var(--drawer-swipe-movement-y,0px))] data-swiping:transition-none data-ending-style:translate-y-full data-starting-style:translate-y-full",
              "md:h-dvh md:max-h-none md:w-[26rem] md:rounded-none md:border-t-0 md:border-l md:duration-300 md:[transform:translateX(var(--drawer-swipe-movement-x,0px))] md:data-ending-style:translate-x-full md:data-starting-style:translate-x-full md:data-ending-style:translate-y-0 md:data-starting-style:translate-y-0"
            )}
          >
            <FilterForm value={value} onApply={(f) => (onApply(f), onOpenChange(false))} provinces={provinces} bbox={bbox} />
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

function FilterForm({ value, onApply, provinces, bbox }: { value: FilterState; onApply: (f: FilterState) => void; provinces: ProvinceCount[]; bbox?: Bbox | null }) {
  const id = useId()
  const [draft, setDraft] = useState<FilterState>(value)
  const [count, setCount] = useState<number | null>(null)
  const [viewCount, setViewCount] = useState<number | null>(null)
  const [ratingCounts, setRatingCounts] = useState<RatingCounts | null>(null)
  const [counting, setCounting] = useState(true)
  const [countError, setCountError] = useState(false)
  const first = useRef(true)

  // Canlı sonuç sayıları (taslak üzerinden): tüm Türkiye ve açık harita görünümü
  useEffect(() => {
    const ctl = new AbortController()
    const t = setTimeout(
      async () => {
        setCounting(true)
        setCountError(false)
        try {
          const base = { ...draft, sort: undefined }
          const [r, v] = await Promise.all([
            fetchCampsites(withCounts(apiParams(base, { size: 1 })), ctl.signal),
            bbox ? fetchCampsites(apiParams(base, { bbox, size: 1 }), ctl.signal) : Promise.resolve(null),
          ])
          setCount(r.total)
          setViewCount(v ? v.total : null)
          setRatingCounts(readRatingCounts(r))
        } catch {
          if (!ctl.signal.aborted) setCountError(true)
        } finally {
          if (!ctl.signal.aborted) setCounting(false)
        }
      },
      first.current ? 0 : 250
    )
    first.current = false
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
    // bbox açılışta sabit (panel açıkken harita kımıldamaz)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])

  const set = (patch: Partial<FilterState>) => setDraft((d) => ({ ...d, ...patch }))
  const toggleAmenity = (a: Amenity) =>
    setDraft((d) => ({
      ...d,
      amenities: d.amenities.includes(a) ? d.amenities.filter((x) => x !== a) : AMENITY_ORDER.filter((x) => x === a || d.amenities.includes(x)),
    }))
  const n = activeFilterCount(draft)
  const region = regionBySlug(draft.region) ?? regionOfProvince(draft.il)

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onApply(draft)
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex shrink-0 items-center gap-2 px-4 pt-3 pb-2 md:pt-4">
        <span aria-hidden="true" className="absolute top-2 left-1/2 h-1.5 w-11 -translate-x-1/2 rounded-full bg-input/70 md:hidden" />
        <Drawer.Title className="mt-2 font-display text-2xl font-semibold md:mt-0">Filtreler</Drawer.Title>
        <button
          type="button"
          onClick={() => setDraft({ ...EMPTY_FILTERS, sort: draft.sort })}
          disabled={n === 0}
          className="mt-2 ml-auto inline-flex h-11 items-center rounded-lg px-3 text-[0.9375rem] font-semibold text-primary underline decoration-primary/40 underline-offset-4 outline-none hover:decoration-primary focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40 md:mt-0"
        >
          Hepsini temizle
        </button>
        <Drawer.Close
          aria-label="Filtreleri kapat"
          className="mt-2 flex size-11 items-center justify-center rounded-full outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 md:mt-0"
        >
          <X aria-hidden="true" className="size-5" />
        </Drawer.Close>
      </div>

      <div data-base-ui-swipe-ignore className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-2 pb-4">
        <Section legend="Alan türü" hint="İkisini de seçersen ikisine de uyan alanlar gelir.">
          <div className="grid grid-cols-2 gap-2">
            <Tile type="checkbox" checked={!!draft.tents} onChange={() => set({ tents: draft.tents ? undefined : true })}>
              <CampIcon name="tent" className="size-6" />
              Çadır
            </Tile>
            <Tile type="checkbox" checked={!!draft.caravans} onChange={() => set({ caravans: draft.caravans ? undefined : true })}>
              <CampIcon name="caravan" className="size-6" />
              Karavan
            </Tile>
          </div>
        </Section>

        <Section legend="Ücret">
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Ücret">
            {(
              [
                [undefined, "Hepsi"],
                ["free", "Ücretsiz"],
                ["paid", "Ücretli"],
              ] as const
            ).map(([v, label]) => (
              <Tile key={label} type="radio" name={`${id}-fee`} checked={draft.fee === v} onChange={() => set({ fee: v })} className="">
                {v === "free" ? <CampIcon name="free" className="size-5" /> : null}
                {label}
              </Tile>
            ))}
          </div>
        </Section>

        <Section legend="Sezon" hint="Yalnızca açık olduğu aylar bilinen alanlar listelenir; çoğu alanın sezon bilgisi henüz yok.">
          <Tile type="checkbox" checked={!!draft.openMonth} onChange={() => set({ openMonth: draft.openMonth ? undefined : "now" })}>
            {typeof draft.openMonth === "number" ? `${MONTH_NAMES[draft.openMonth - 1]} ayında açık olduğu bilinenler` : "Bu ay açık olduğu bilinenler"}
          </Tile>
        </Section>

        <Section legend="Olanaklar" hint="Seçtiklerinin hepsi olan alanlar listelenir.">
          <div className="grid grid-cols-2 gap-2">
            {AMENITY_ORDER.map((a) => (
              <Tile key={a} type="checkbox" checked={draft.amenities.includes(a)} onChange={() => toggleAmenity(a)}>
                <CampIcon name={AMENITY_ICON[a]} className="size-5" />
                {AMENITY_META[a].label}
              </Tile>
            ))}
          </div>
        </Section>

        <Section legend="En az puan" hint="Değerlendirmeler henüz az; bu yüzden yüksek puanlarda az alan çıkabilir.">
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="En az puan">
            {(
              [
                [undefined, "Hepsi"],
                [3, "3+"],
                [4, "4+"],
                [5, "5"],
              ] as const
            ).map(([v, label]) => {
              const n = v === undefined ? count : (ratingCounts?.[v] ?? null)
              const off = v !== undefined && n === 0 && draft.minRating !== v
              return (
                <Tile
                  key={label}
                  type="radio"
                  name={`${id}-rating`}
                  checked={draft.minRating === v}
                  onChange={() => set({ minRating: v })}
                  disabled={off}
                  describedBy={`${id}-rating-off`}
                  className=""
                >
                  <span className="flex w-full flex-col items-center leading-tight">
                    <span className="font-display text-lg font-semibold tabular-nums">{label}</span>
                    {n !== null ? <span className="text-xs font-normal tabular-nums opacity-80">{formatCount(n)} alan</span> : null}
                  </span>
                </Tile>
              )
            })}
          </div>
          {ratingCounts && [3, 4, 5].some((k) => ratingCounts[k as 3 | 4 | 5] === 0) ? (
            <p id={`${id}-rating-off`} className="mt-2 text-sm text-muted-foreground">
              Soluk seçeneklerde, bu filtrelerle o puana ulaşan alan yok.
            </p>
          ) : null}
        </Section>

        <Section legend="Bölge ve il">
          <label htmlFor={`${id}-bolge`} className="sr-only">
            Bölge
          </label>
          <select
            id={`${id}-bolge`}
            value={region?.slug ?? ""}
            onChange={(e) => set({ region: regionBySlug(e.target.value)?.slug, il: undefined, ilce: undefined })}
            className="mb-2 h-12 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="">Tüm bölgeler</option>
            {REGIONS.map((r) => (
              <option key={r.slug} value={r.slug}>
                {r.name}
              </option>
            ))}
          </select>
          <label htmlFor={`${id}-il`} className="sr-only">
            İl
          </label>
          <select
            id={`${id}-il`}
            value={draft.il ?? ""}
            onChange={(e) => set({ il: e.target.value || undefined, ilce: undefined, region: e.target.value ? undefined : region?.slug })}
            className="h-12 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="">{region ? `Tüm ${region.name}` : "Tüm iller"}</option>
            {provinces.filter((p) => !region || (region.provinces as readonly string[]).includes(p.slug)).map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name} ({p.count})
              </option>
            ))}
          </select>
        </Section>
      </div>

      <div className="shrink-0 border-t bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <p aria-live="polite" aria-atomic="true" className="mb-2 min-h-5 text-center text-sm text-muted-foreground tabular-nums">
          {count === null || countError ? null : (
            <>
              Türkiye&apos;de <strong className="font-semibold text-foreground">{formatCount(count)}</strong>
              {viewCount !== null ? (
                <>
                  {" · "}bu görünümde <strong className="font-semibold text-foreground">{formatCount(viewCount)}</strong>
                </>
              ) : null}
            </>
          )}
        </p>
        <Button type="submit" size="lg" className="w-full" disabled={count === 0 && !counting}>
          {countError ? "Sonuçları göster" : count === null ? "Sayılıyor…" : count === 0 ? "Eşleşen alan yok" : "Alanları göster"}
        </Button>
      </div>
    </form>
  )
}
