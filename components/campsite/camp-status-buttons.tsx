"use client"

import { createContext, useContext, useState, useTransition, type ReactNode } from "react"
import { Bookmark, Tent } from "lucide-react"

import { toggleFavoriteAction, toggleStayAction } from "@/lib/actions/camp-status"
import { initialActionState } from "@/lib/actions/types"
import { cn } from "@/lib/utils"

function useToggle(slug: string, initial: boolean, action: typeof toggleFavoriteAction) {
  const [on, setOn] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function toggle() {
    const next = !on
    setOn(next)
    setError(null)
    const fd = new FormData()
    fd.set("slug", slug)
    fd.set("on", next ? "1" : "0")
    startTransition(async () => {
      const res = await action(initialActionState, fd)
      if (!res.ok) {
        setOn(!next)
        setError(res.message ?? "Kaydedilemedi.")
      }
    })
  }
  return { on, error, pending, toggle }
}

type FavoriteCtx = { override: boolean | null; error: string | null; pending: boolean; toggle: (current: boolean) => void }
const FavoriteContext = createContext<FavoriteCtx | null>(null)

/**
 * Detay sayfasındaki favori durumu tek yerde tutulur: başlıktaki hap ve mobil eylem çubuğu aynı kaynaktan okur.
 * Sunucudan gelen başlangıç değeri her düğmenin kendisinde; kullanıcı dokununca `override` ikisini birden günceller.
 */
export function FavoriteProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const [override, setOverride] = useState<boolean | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  function toggle(current: boolean) {
    const next = !current
    setOverride(next)
    setError(null)
    const fd = new FormData()
    fd.set("slug", slug)
    fd.set("on", next ? "1" : "0")
    startTransition(async () => {
      const res = await toggleFavoriteAction(initialActionState, fd)
      if (!res.ok) {
        setOverride(current)
        setError(res.message ?? "Kaydedilemedi.")
      }
    })
  }
  return <FavoriteContext.Provider value={{ override, error, pending, toggle }}>{children}</FavoriteContext.Provider>
}

function useFavorite(initial: boolean) {
  const ctx = useContext(FavoriteContext)
  if (!ctx) throw new Error("FavoriteProvider gerekli")
  const on = ctx.override ?? initial
  return { on, error: ctx.error, pending: ctx.pending, toggle: () => ctx.toggle(on) }
}

function Toggle({
  state, onLabel, offLabel, Icon,
}: {
  state: { on: boolean; error: string | null; pending: boolean; toggle: () => void }
  onLabel: string
  offLabel: string
  Icon: typeof Bookmark
}) {
  const { on, error, pending, toggle } = state

  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={on}
        className={cn(
          "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-70",
          on ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
        )}
      >
        <Icon className="size-4" aria-hidden fill={on ? "currentColor" : "none"} />
        {on ? onLabel : offLabel}
      </button>
      {error ? <p role="alert" className="mt-1 text-xs text-destructive">{error}</p> : null}
    </div>
  )
}

export function CampStatusButtons({ slug, favorite, stayed }: { slug: string; favorite: boolean; stayed: boolean }) {
  const stay = useToggle(slug, stayed, toggleStayAction)
  const fav = useFavorite(favorite)
  return (
    <div className="flex flex-wrap gap-2">
      <Toggle state={stay} Icon={Tent} onLabel="Burada kamp yaptın" offLabel="Burada kamp yaptım" />
      <Toggle state={fav} Icon={Bookmark} onLabel="Favorilerde" offLabel="Favoriye ekle" />
    </div>
  )
}

/** Mobil eylem çubuğundaki favori düğmesi: simge üstte, kısa etiket altta. Hata, ekran okuyucuya ve etikete yansır. */
export function BarFavoriteButton({ initial }: { initial: boolean }) {
  const { on, error, pending, toggle } = useFavorite(initial)
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={on}
      className={cn(
        "flex h-12 w-16 shrink-0 flex-col items-center justify-center gap-1 rounded-lg text-[0.6875rem] leading-none font-medium outline-none transition-[background-color,transform] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-95 disabled:opacity-70",
        on ? "text-primary" : "text-muted-foreground"
      )}
    >
      <Bookmark aria-hidden="true" className="size-5" fill={on ? "currentColor" : "none"} />
      {error ? <span role="alert" className="text-destructive">Kaydedilemedi</span> : on ? "Favoride" : "Favori"}
    </button>
  )
}
