"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Loader2, MapPin, Search, X } from "lucide-react"

import { CampIcon } from "@/components/icons/camp-icons"
import { fetchCampsites } from "@/components/map/campsite-api"
import { KIND_LABEL, placeLabel } from "@/lib/ui/campsite-format"
import { campTitle } from "@/lib/ui/display-name"
import type { CampsiteListItem, ProvinceCount } from "@/lib/ui/campsite-types"
import { cn } from "@/lib/utils"

const norm = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")

type Option =
  | { type: "camp"; key: string; item: CampsiteListItem }
  | { type: "province"; key: string; province: ProvinceCount }
  | { type: "all"; key: string; q: string }

/**
 * Arama kutusu (combobox): kamp adı önerileri + il eşleşmeleri. Enter = "tüm sonuçlar".
 * Öneri isteği yalnızca ≥2 karakterde ve 220ms bekledikten sonra gider.
 */
export function CampsiteSearch({
  provinces,
  onPickCamp,
  onPickProvince,
  onSubmit,
  defaultValue = "",
  className,
  inputClassName,
  label = "Kamp alanı veya il ara",
  placeholder = "Kamp alanı veya il ara",
}: {
  provinces?: ProvinceCount[]
  onPickCamp: (c: CampsiteListItem) => void
  onPickProvince?: (p: ProvinceCount) => void
  onSubmit: (q: string) => void
  defaultValue?: string
  className?: string
  inputClassName?: string
  label?: string
  placeholder?: string
}) {
  const id = useId()
  const [q, setQ] = useState(defaultValue)
  const [open, setOpen] = useState(false)
  const [camps, setCamps] = useState<CampsiteListItem[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)
  const boxRef = useRef<HTMLDivElement>(null)

  const trimmed = q.trim()
  const provMatches =
    provinces && trimmed.length >= 1
      ? provinces.filter((p) => norm(p.name).startsWith(norm(trimmed))).slice(0, 3)
      : []

  useEffect(() => {
    if (trimmed.length < 2) return
    const ctl = new AbortController()
    const t = setTimeout(async () => {
      setLoading(true)
      try {
        const r = await fetchCampsites(new URLSearchParams({ q: trimmed, boyut: "6", sirala: "puan" }), ctl.signal)
        setCamps(r.items.slice(0, 6))
      } catch {
        if (!ctl.signal.aborted) setCamps([])
      } finally {
        if (!ctl.signal.aborted) setLoading(false)
      }
    }, 220)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [trimmed])

  // Dışarı tıklayınca kapat
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [])

  const options: Option[] = [
    ...provMatches.map((province): Option => ({ type: "province", key: `p-${province.slug}`, province })),
    ...(trimmed.length >= 2 ? camps.map((item): Option => ({ type: "camp", key: `c-${item.id}`, item })) : []),
    ...(trimmed.length >= 1 ? [{ type: "all", key: "all", q: trimmed } as Option] : []),
  ]

  const choose = (o: Option) => {
    setOpen(false)
    if (o.type === "camp") {
      setQ(campTitle(o.item).title)
      onPickCamp(o.item)
    } else if (o.type === "province") {
      setQ("")
      onPickProvince?.(o.province)
    } else onSubmit(o.q)
  }

  const listId = `${id}-list`
  const expanded = open && options.length > 0

  return (
    <div ref={boxRef} className={cn("relative", className)}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          if (active >= 0 && options[active]) choose(options[active])
          else if (trimmed) {
            setOpen(false)
            onSubmit(trimmed)
          }
        }}
      >
        <label htmlFor={`${id}-input`} className="sr-only">
          {label}
        </label>
        <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          id={`${id}-input`}
          type="search"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined}
          enterKeyHint="search"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          value={q}
          placeholder={placeholder}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault()
              setOpen(true)
              setActive((a) => (a + 1) % Math.max(1, options.length))
            } else if (e.key === "ArrowUp") {
              e.preventDefault()
              setActive((a) => (a <= 0 ? options.length - 1 : a - 1))
            } else if (e.key === "Escape") {
              setOpen(false)
              setActive(-1)
            }
          }}
          className={cn(
            "h-11 w-full rounded-full border border-transparent bg-card pr-10 pl-10 text-base text-foreground shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.06),0_6px_18px_-6px_oklch(0.2_0.03_160/0.28)] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-search-cancel-button]:hidden",
            inputClassName
          )}
        />
        <span className="absolute top-1/2 right-1 flex size-9 -translate-y-1/2 items-center justify-center">
          {loading ? (
            <Loader2 aria-hidden="true" className="size-4 animate-spin text-muted-foreground" />
          ) : q ? (
            <button
              type="button"
              aria-label="Aramayı temizle"
              onClick={() => {
                setQ("")
                setCamps([])
                setOpen(false)
              }}
              className="flex size-9 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : null}
        </span>
      </form>

      {expanded ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Öneriler"
          className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-[min(22rem,60dvh)] overflow-y-auto rounded-xl border bg-popover p-1 text-popover-foreground shadow-[0_12px_32px_-12px_oklch(0.2_0.03_160/0.45)]"
        >
          {options.map((o, i) => (
            <li
              key={o.key}
              id={`${id}-o${i}`}
              role="option"
              aria-selected={i === active}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 text-[0.9375rem]",
                i === active ? "bg-accent text-accent-foreground" : "hover:bg-accent/60"
              )}
            >
              {o.type === "camp" ? (
                <>
                  <CampIcon name={o.item.kind === "CARAVAN_SITE" ? "caravan" : "tent"} className="size-5 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{campTitle(o.item).title}</span>
                    <span className="block truncate text-[0.8125rem] text-muted-foreground">
                      {placeLabel(o.item) || KIND_LABEL[o.item.kind]}
                    </span>
                  </span>
                </>
              ) : o.type === "province" ? (
                <>
                  <MapPin aria-hidden="true" className="size-5 text-ember-foreground" />
                  <span className="min-w-0 flex-1 truncate font-medium">{o.province.name}</span>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">{o.province.count} kamp</span>
                </>
              ) : (
                <>
                  <Search aria-hidden="true" className="size-5 text-muted-foreground" />
                  <span className="min-w-0 flex-1 truncate">
                    “{o.q}” için tüm sonuçlar
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
