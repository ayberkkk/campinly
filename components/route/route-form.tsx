"use client"

import { useRef, useState } from "react"
import { ArrowUpDown, Plus, Trash2 } from "lucide-react"

import { ProvinceCombobox } from "@/components/route/province-combobox"
import { useRouteNav } from "@/components/route/route-shell"
import { Button } from "@/components/ui/button"
import type { RouteProvince } from "@/lib/services/route"
import { routeHref } from "@/lib/services/route-geometry"
import { ROUTE_WIDTHS, type RouteForm as Values } from "@/lib/services/route-params"
import { cn } from "@/lib/utils"

const quiet =
  "inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[0.9375rem] font-semibold text-primary outline-none transition-[background-color] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"

/** `applied`: ekranda bu değerlerin rotası var; yer değiştirme ve genişlik hemen uygulanır. */
export function RouteForm({ provinces, values, applied }: { provinces: RouteProvince[]; values: Values; applied: boolean }) {
  const { navigate, pending } = useRouteNav()
  const [draft, setDraft] = useState(values)
  const [viaOpen, setViaOpen] = useState(Boolean(values.via))
  const [missing, setMissing] = useState<{ from?: boolean; to?: boolean }>({})
  const [swaps, setSwaps] = useState(0)
  const fromRef = useRef<HTMLInputElement>(null)
  const toRef = useRef<HTMLInputElement>(null)

  // Adres değişince (öneri, geri/ileri) alanlar yeni değerleri alır; bileşen yeniden kurulmadığından odak kalır
  const key = JSON.stringify(values)
  const [seen, setSeen] = useState(key)
  if (seen !== key) {
    setSeen(key)
    setDraft(values)
    setViaOpen(Boolean(values.via))
    setMissing({})
  }

  const set = (patch: Partial<Values>) => {
    setDraft((d) => ({ ...d, ...patch }))
    setMissing({})
  }
  const apply = (next: Values) => {
    if (applied && next.from && next.to) navigate(routeHref(next), "route")
  }

  return (
    <form
      noValidate
      aria-label="Rota planla"
      onSubmit={(e) => {
        e.preventDefault()
        if (!draft.from || !draft.to) {
          setMissing({ from: !draft.from, to: !draft.to })
          ;(draft.from ? toRef : fromRef).current?.focus()
          return
        }
        navigate(routeHref({ ...draft, via: viaOpen ? draft.via : undefined }), "route")
      }}
      className="rounded-2xl bg-card p-4 shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.05),0_8px_24px_-12px_oklch(0.2_0.03_160/0.22)] md:p-6"
    >
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:gap-3">
        <ProvinceCombobox label="Nereden" provinces={provinces} value={draft.from} onChange={(from) => set({ from })} invalid={missing.from} inputRef={fromRef} className="md:flex-1" />
        {viaOpen ? (
          <div className="flex min-w-0 items-end gap-1 md:flex-1">
            <ProvinceCombobox label="Uğrak" provinces={provinces} value={draft.via} onChange={(via) => set({ via })} className="flex-1" />
            <button
              type="button"
              aria-label="Uğrağı kaldır"
              onClick={() => {
                setViaOpen(false)
                const next = { ...draft, via: undefined }
                setDraft(next)
                if (draft.via) apply(next)
              }}
              className="mb-0.5 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Trash2 aria-hidden="true" className="size-4" />
            </button>
          </div>
        ) : null}
        <button
          type="button"
          aria-label="Başlangıç ve varışı yer değiştir"
          onClick={() => {
            const next = { ...draft, from: draft.to, to: draft.from }
            setDraft(next)
            setSwaps((n) => n + 1)
            apply(next)
          }}
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center self-center rounded-full border bg-background text-primary outline-none transition-[background-color,scale] duration-150 ease-out-strong hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-90 max-md:-mb-1 md:mb-0.5 md:self-end"
        >
          <ArrowUpDown aria-hidden="true" className="size-4 transition-transform duration-200 ease-out-strong motion-reduce:transition-none md:rotate-90" style={{ rotate: `${swaps * 180}deg` }} />
        </button>
        <ProvinceCombobox label="Nereye" provinces={provinces} value={draft.to} onChange={(to) => set({ to })} invalid={missing.to} inputRef={toRef} className="md:flex-1" />
      </div>

      {missing.from || missing.to ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-destructive">
          {missing.from && missing.to ? "Başlangıç ve varış illerini seç." : missing.from ? "Başlangıç ilini seç." : "Varış ilini seç."}
        </p>
      ) : null}

      <div className="mt-2">
        {viaOpen ? null : (
          <button type="button" onClick={() => setViaOpen(true)} className={cn(quiet, "-ml-2")}>
            <Plus aria-hidden="true" className="size-4" />
            Uğrak ekle
          </button>
        )}
      </div>

      <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Hattın her iki yanında</legend>
          <div className="flex w-full rounded-full bg-secondary p-1 sm:w-fit">
            {ROUTE_WIDTHS.map((w) => (
              <label
                key={w}
                className="flex h-11 flex-1 cursor-pointer items-center justify-center rounded-full px-5 text-[0.9375rem] font-semibold whitespace-nowrap has-[:checked]:bg-primary has-[:checked]:text-primary-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"
              >
                <input
                  type="radio"
                  name="genislik"
                  value={w}
                  checked={draft.widthKm === w}
                  onChange={() => {
                    const next = { ...draft, widthKm: w }
                    setDraft(next)
                    apply(next)
                  }}
                  className="sr-only"
                />
                {w} km
              </label>
            ))}
          </div>
        </fieldset>
        <Button type="submit" size="lg" className="h-12 rounded-full px-6" aria-busy={pending === "route" || undefined}>
          {pending === "route" ? "Yükleniyor…" : "Kampları göster"}
        </Button>
      </div>
    </form>
  )
}
