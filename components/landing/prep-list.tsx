"use client"

import { useSyncExternalStore } from "react"
import { Check } from "lucide-react"

import { cn } from "@/lib/utils"

const KEY = "campinly:hazirlik"
const EVENT = "campinly:hazirlik"

const read = () => {
  try {
    return localStorage.getItem(KEY) ?? ""
  } catch {
    return ""
  }
}
const subscribe = (cb: () => void) => {
  window.addEventListener("storage", cb)
  window.addEventListener(EVENT, cb)
  return () => {
    window.removeEventListener("storage", cb)
    window.removeEventListener(EVENT, cb)
  }
}
const write = (v: string) => {
  try {
    if (v) localStorage.setItem(KEY, v)
    else localStorage.removeItem(KEY)
  } catch {
    // Gizli sekme ya da dolu depo: işaretler tutulamaz, liste okunur kalır
  }
  window.dispatchEvent(new Event(EVENT))
}

/**
 * Yola çıkmadan önceki kontrol listesi. İşaretler yalnızca bu tarayıcıda (localStorage) durur, sunucuya gitmez.
 * Sunucu çıktısında hepsi işaretsizdir; metinlerin tamamı HTML'dedir.
 */
export function PrepList({ items }: { items: { title: string; body: string }[] }) {
  const raw = useSyncExternalStore(subscribe, read, () => "")
  const done = new Set(raw.split(",").filter(Boolean).map(Number).filter((i) => i < items.length))
  const all = done.size === items.length

  const toggle = (i: number) => {
    const next = new Set(done)
    if (!next.delete(i)) next.add(i)
    write([...next].sort((a, b) => a - b).join(","))
  }

  return (
    <div>
      <div className="flex min-h-11 items-center gap-4">
        <div aria-hidden="true" className="flex flex-1 gap-1.5">
          {items.map((_, i) => (
            <span key={i} className={cn("h-2.5 flex-1 rounded-full transition-colors duration-200", i < done.size ? "bg-ember" : "bg-secondary")} />
          ))}
        </div>
        <p role="status" className="shrink-0 font-semibold tabular-nums">
          {all ? "Hazırsın, iyi kamplar" : `${done.size} / ${items.length} tamam`}
        </p>
        {done.size > 0 ? (
          <button type="button" onClick={() => write("")} className="-mr-2 inline-flex h-11 shrink-0 items-center rounded-full px-2 text-[0.9375rem] font-semibold text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            Sıfırla
          </button>
        ) : null}
      </div>
      <ul className="mt-3">
        {items.map((it, i) => {
          const on = done.has(i)
          return (
            <li key={i}>
              <label className="group/madde -mx-3 flex cursor-pointer gap-4 rounded-2xl px-3 py-3.5 transition-colors duration-150 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 [@media(hover:hover)]:hover:bg-secondary">
                <input type="checkbox" checked={on} onChange={() => toggle(i)} aria-describedby={`hazirlik-${i}`} className="sr-only" />
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full transition-[background-color,scale] duration-150 ease-out-strong group-active/madde:scale-90",
                    on ? "bg-primary text-primary-foreground" : "bg-card shadow-[inset_0_0_0_2px_var(--input)]"
                  )}
                >
                  <Check strokeWidth={3} className={cn("size-4.5 transition-[opacity,scale] duration-150 ease-out-strong", on ? "scale-100 opacity-100" : "scale-75 opacity-0")} />
                </span>
                <span className="min-w-0">
                  <span className={cn("block font-display text-xl leading-9 font-semibold transition-colors duration-150", on && "text-muted-foreground line-through decoration-2")}>{it.title}</span>
                  <span id={`hazirlik-${i}`} className="block max-w-[52ch] text-pretty text-muted-foreground">
                    {it.body}
                  </span>
                </span>
              </label>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
