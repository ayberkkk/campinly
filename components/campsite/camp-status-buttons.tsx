"use client"

import { useState, useTransition } from "react"
import { Bookmark, Tent } from "lucide-react"

import { toggleFavoriteAction, toggleStayAction } from "@/lib/actions/camp-status"
import { initialActionState } from "@/lib/actions/types"
import { cn } from "@/lib/utils"

function Toggle({
  slug, initial, action, onLabel, offLabel, Icon,
}: {
  slug: string
  initial: boolean
  action: typeof toggleFavoriteAction
  onLabel: string
  offLabel: string
  Icon: typeof Bookmark
}) {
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
  return (
    <div className="flex flex-wrap gap-2">
      <Toggle slug={slug} initial={stayed} action={toggleStayAction} Icon={Tent} onLabel="Burada kamp yaptın" offLabel="Burada kamp yaptım" />
      <Toggle slug={slug} initial={favorite} action={toggleFavoriteAction} Icon={Bookmark} onLabel="Favorilerde" offLabel="Favoriye ekle" />
    </div>
  )
}
