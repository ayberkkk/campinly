"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Drawer } from "@base-ui/react/drawer"
import { X } from "lucide-react"

import { AMENITY_ICON, CampIcon } from "@/components/icons/camp-icons"
import { apiParams, fetchCampsites } from "@/components/map/campsite-api"
import { Button } from "@/components/ui/button"
import { AMENITY_META, AMENITY_ORDER, formatCount } from "@/lib/ui/campsite-format"
import type { Amenity, ProvinceCount } from "@/lib/ui/campsite-types"
import { activeFilterCount, EMPTY_FILTERS, type FilterState } from "@/lib/ui/filter-params"
import { cn } from "@/lib/utils"

const MD = "(min-width: 48rem)"

/** Dokunulabilir seçim karosu: gizli gerçek input (klavye/ekran okuyucu) + görsel karo. */
function Tile({
  type,
  name,
  checked,
  onChange,
  children,
  className,
}: {
  type: "checkbox" | "radio"
  name?: string
  checked: boolean
  onChange: () => void
  children: React.ReactNode
  className?: string
}) {
  return (
    <label className={cn("group/tile relative block cursor-pointer", className)}>
      <input type={type} name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        className={cn(
          "flex min-h-12 w-full items-center gap-2.5 rounded-xl border bg-card px-3 py-2 text-[0.9375rem] font-medium transition-[background-color,border-color,transform,box-shadow] duration-150 ease-out-strong",
          "group-active/tile:scale-[0.97] peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-focus-visible:border-ring",
          "peer-checked:border-primary peer-checked:bg-primary peer-checked:text-primary-foreground peer-checked:shadow-[inset_0_0_0_1px_var(--primary)]"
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
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  value: FilterState
  onApply: (f: FilterState) => void
  provinces: ProvinceCount[]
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
            <FilterForm value={value} onApply={(f) => (onApply(f), onOpenChange(false))} provinces={provinces} />
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

function FilterForm({ value, onApply, provinces }: { value: FilterState; onApply: (f: FilterState) => void; provinces: ProvinceCount[] }) {
  const id = useId()
  const [draft, setDraft] = useState<FilterState>(value)
  const [count, setCount] = useState<number | null>(null)
  const [counting, setCounting] = useState(true)
  const [countError, setCountError] = useState(false)
  const first = useRef(true)

  // Canlı sonuç sayısı (taslak üzerinden, tüm Türkiye)
  useEffect(() => {
    const ctl = new AbortController()
    const t = setTimeout(
      async () => {
        setCounting(true)
        setCountError(false)
        try {
          const r = await fetchCampsites(apiParams({ ...draft, sort: undefined }, { size: 1 }), ctl.signal)
          setCount(r.total)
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
  }, [draft])

  const set = (patch: Partial<FilterState>) => setDraft((d) => ({ ...d, ...patch }))
  const toggleAmenity = (a: Amenity) =>
    setDraft((d) => ({
      ...d,
      amenities: d.amenities.includes(a) ? d.amenities.filter((x) => x !== a) : AMENITY_ORDER.filter((x) => x === a || d.amenities.includes(x)),
    }))
  const n = activeFilterCount(draft)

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

        <Section legend="En az puan">
          <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="En az puan">
            {(
              [
                [undefined, "Hepsi"],
                [3, "3+"],
                [4, "4+"],
                [5, "5"],
              ] as const
            ).map(([v, label]) => (
              <Tile key={label} type="radio" name={`${id}-rating`} checked={draft.minRating === v} onChange={() => set({ minRating: v })} className="">
                <span className="w-full text-center font-display text-lg font-semibold tabular-nums">{label}</span>
              </Tile>
            ))}
          </div>
        </Section>

        <Section legend="İl">
          <label htmlFor={`${id}-il`} className="sr-only">
            İl
          </label>
          <select
            id={`${id}-il`}
            value={draft.il ?? ""}
            onChange={(e) => set({ il: e.target.value || undefined, ilce: undefined })}
            className="h-12 w-full rounded-xl border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <option value="">Tüm Türkiye</option>
            {provinces.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.name} ({p.count})
              </option>
            ))}
          </select>
        </Section>
      </div>

      <div className="shrink-0 border-t bg-popover px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Button type="submit" size="lg" className="w-full" disabled={count === 0 && !counting}>
          <span aria-live="polite" aria-atomic="true">
            {countError
              ? "Sonuçları göster"
              : count === null
                ? "Sayılıyor…"
                : count === 0
                  ? "Eşleşen alan yok"
                  : `${formatCount(count)} kamp alanını göster`}
          </span>
        </Button>
      </div>
    </form>
  )
}
