"use client"

import Link from "next/link"
import { useSyncExternalStore, useState } from "react"
import { ArrowUpRight, Check, Minus, Star, X } from "lucide-react"
import type { FeaturedCamp } from "@/components/landing/featured"
import { AMENITY_META, AMENITY_ORDER, FEE_LABEL } from "@/lib/ui/campsite-format"
import type { LandingContent } from "@/content/landing"

export function Compare({ camps }: { camps: FeaturedCamp[] }) {
  const [choices, setChoices] = useState([0, 1])
  const selected = choices.map(i => camps[i])
  return (
    <div className="matchup">
      <div className="grid grid-cols-2 gap-3">
        {selected.map((camp, index) => (
          <div key={index} className="min-w-0 rounded-2xl bg-[#edf4ef] p-3 sm:p-5">
            <select className="h-11 w-full truncate border-b border-black/15 text-sm font-semibold" aria-label={`${index + 1}. kamp alanı`}
              value={choices[index]} onChange={e => setChoices(choices.map((choice, i) => i === index ? Number(e.target.value) : choice))}>
              {camps.map((c, i) => <option value={i} key={c.slug} disabled={choices[1-index] === i}>{c.title}</option>)}
            </select>
            <Link href={`/kamp/${camp.slug}`} className="mt-4 flex items-start justify-between gap-1 font-display text-base leading-tight font-bold hover:underline sm:text-xl">
              {camp.title}<ArrowUpRight className="size-4 shrink-0" />
            </Link>
            <p className="mt-2 text-sm">{camp.place}</p>
            {camp.ratingAvg !== null && <p className="mt-2 flex items-center gap-1 text-sm"><Star size={15} fill="#ffcf55" />{camp.ratingAvg.toFixed(1).replace(".", ",")} ({camp.ratingCount})</p>}
          </div>
        ))}
      </div>
      <div className="attribute">{selected.map(c => <b key={c.slug}>{FEE_LABEL[c.fee]}</b>)}</div>
      {AMENITY_ORDER.map(a => (
        <div className="attribute" key={a}>
          <span>{AMENITY_META[a].label}</span>
          {selected.map(c => {
            const value = c.amenities[a]
            const Icon = value == null ? Minus : value ? Check : X
            return <span key={c.slug} className={value ? "text-emerald-700" : "text-slate-500"}>
              <Icon size={19} aria-hidden="true" /><span className="sr-only">{value == null ? "Bilinmiyor" : value ? "Var" : "Yok"}</span>
            </span>
          })}
        </div>
      ))}
      <p className="mt-3 text-center text-sm text-muted-foreground">✓ Var　 × Yok　 − Bilinmiyor</p>
    </div>
  )
}

const storageKey = "campinly:prep:v1"
function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh)
  window.addEventListener(storageKey, refresh)
  return () => {
    window.removeEventListener("storage", refresh)
    window.removeEventListener(storageKey, refresh)
  }
}

function readChecklist() {
  try { return localStorage.getItem(storageKey) ?? "[]" } catch { return "[]" }
}

export function Checklist({ prep }: { prep: LandingContent["prep"] }) {
  const saved = useSyncExternalStore(subscribe, readChecklist, () => "[]")
  const [session, setSession] = useState<string[] | null>(null)
  let entries: unknown
  try { entries = JSON.parse(saved) } catch { entries = [] }
  const titles = Array.isArray(entries) ? entries : []
  const done = session ?? prep.items.map(item => item.title).filter(title => titles.includes(title))
  function update(next: string[]) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next))
      setSession(null)
      window.dispatchEvent(new Event(storageKey))
    } catch { setSession(next) }
  }
  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h2 className="headline">{prep.heading}</h2>
        <output className="shrink-0 font-mono text-sm">{done.length} / {prep.items.length}</output>
      </div>
      <progress aria-label="Hazırlık durumu" className="my-5 h-2 w-full overflow-hidden rounded-full accent-primary" max={prep.items.length} value={done.length} />
      <div className="divide-y">
        {prep.items.map(({ title, body }) => (
          <div key={title} className="flex items-start">
            <label className="grid size-12 shrink-0 cursor-pointer place-items-center">
              <input aria-label={title} type="checkbox" className="size-5 accent-primary" checked={done.includes(title)}
                onChange={e => update(e.target.checked ? [...done, title] : done.filter(t => t !== title))} />
            </label>
            <details className="flex-1">
              <summary className="cursor-pointer py-3 font-semibold">{title}</summary>
              <p className="pb-4 text-muted-foreground">{body}</p>
            </details>
          </div>
        ))}
      </div>
      <button type="button" className="min-h-11 text-sm underline disabled:opacity-50" disabled={!done.length} onClick={() => update([])}>Listeyi sıfırla</button>
    </div>
  )
}

