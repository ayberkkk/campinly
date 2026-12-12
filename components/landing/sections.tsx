import Image from "next/image"
import Link from "next/link"
import { ArrowRight, Navigation, PenLine, Search, ScanText } from "lucide-react"

import { CampIcon } from "@/components/icons/camp-icons"
import type { LandingData } from "@/components/landing/data"
import { Reveal } from "@/components/landing/reveal"
import { Waymark } from "@/components/landing/waymark"
import type { LandingContent } from "@/content/landing"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/** Sayı kartı: beyaz zemin, solda küçük patika işareti (yeşil levha, beyaz bant). */
function Plate({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex h-full items-stretch gap-3 rounded-xl border bg-card p-3">
      <span aria-hidden="true" className="relative my-0.5 w-2.5 shrink-0 overflow-hidden rounded-[4px] bg-primary">
        <span className="absolute inset-x-0 top-1/2 h-3.5 -translate-y-1/2 bg-background" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5">
        <p className="font-display text-[clamp(2rem,1.4rem+2.6vw,3.25rem)] leading-none font-bold text-primary tabular-nums">{formatCount(value)}</p>
        <p className="text-[0.8125rem] leading-tight text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}

export function Figures({ c, data }: { c: LandingContent["figures"]; data: LandingData }) {
  return (
    <section aria-labelledby="sayilar-baslik">
      <h2 id="sayilar-baslik" className="sr-only">
        {c.heading}
      </h2>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(
          [
            [data.total, c.labels.camps],
            [data.provinceCount, c.labels.provinces],
            [data.free, c.labels.free],
            [data.caravans, c.labels.caravans],
          ] as const
        ).map(([n, label]) => (
          <div key={label} className="min-w-0">
            <dt className="sr-only">{label}</dt>
            <dd className="h-full">
              <Plate value={n} label={label} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-[0.8125rem] text-muted-foreground">{c.heading}. {c.note}</p>
    </section>
  )
}

const STEP_ICONS = [Search, ScanText, Navigation, PenLine]

/** "Nasıl çalışır": patika üzerinde dört durak. Kesik çizgi patikadır, işaretler parkur boyası gibi. */
export function Trail({ c }: { c: LandingContent["how"] }) {
  return (
    <Reveal as="section" kind="stagger" aria-labelledby="nasil-baslik">
      <h2 id="nasil-baslik" className="text-title font-semibold">
        {c.heading}
      </h2>
      <p className="mt-1.5 text-muted-foreground">{c.lead}</p>
      <ol className="mt-8 md:grid md:grid-cols-4 md:gap-6">
        {c.steps.map((s, i) => {
          const Icon = STEP_ICONS[i] ?? Search
          const last = i === c.steps.length - 1
          return (
            <li
              key={i}
              style={{ "--i": i } as React.CSSProperties}
              className={cn(
                "rv relative grid grid-cols-[2.75rem_1fr] gap-x-4 pb-9 last:pb-0 md:block md:pb-0",
                // patika: mobilde dikey, masaüstünde yatay kesik çizgi
                !last &&
                  "before:absolute before:top-12 before:bottom-1 before:left-[1.3125rem] before:border-l-2 before:border-dashed before:border-contour before:content-[''] md:before:top-[1.3125rem] md:before:right-[-1.5rem] md:before:bottom-auto md:before:left-14 md:before:h-0 md:before:border-t-2 md:before:border-l-0"
              )}
            >
              <span
                className={cn(
                  "relative z-10 flex size-[2.75rem] items-center justify-center rounded-full ring-4 ring-background",
                  s.soon ? "border-2 border-dashed border-input bg-background text-muted-foreground" : "bg-primary text-primary-foreground"
                )}
              >
                <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
              </span>
              <div className="md:mt-4">
                <h3 className="font-display text-xl font-semibold">
                  {s.title}
                  {s.soon ? <span className="ml-2 inline-flex h-6 items-center rounded-full bg-ember px-2 align-middle font-sans text-xs font-semibold text-ember-foreground">Yakında</span> : null}
                </h3>
                <p className="mt-1.5 max-w-[40ch] text-pretty text-muted-foreground">{s.body}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </Reveal>
  )
}

/** Topluluk: solda ne yapabileceğin + oturuma duyarlı çağrı, sağda forumun son konuları. */
export function CommunityTeaser({ c, actions, forum }: { c: LandingContent["community"]; actions: React.ReactNode; forum: React.ReactNode }) {
  return (
    <Reveal as="section" kind="rise" aria-labelledby="topluluk-baslik" className="grid gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
      <div>
        <h2 id="topluluk-baslik" className="text-title font-semibold">
          {c.heading}
        </h2>
        <p className="mt-3 max-w-[40ch] text-pretty text-muted-foreground">{c.lead}</p>
        <ul className="mt-6 flex flex-col gap-4">
          {c.items.map((p, i) => (
            <li key={i} className="flex gap-4">
              <Waymark className="mt-1" />
              <div>
                <h3 className="font-display text-lg font-semibold">
                  {p.href ? (
                    <Link href={p.href} className="rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                      {p.title}
                    </Link>
                  ) : (
                    p.title
                  )}
                </h3>
                <p className="mt-0.5 max-w-[52ch] text-pretty text-muted-foreground">{p.body}</p>
              </div>
            </li>
          ))}
        </ul>
        {actions}
      </div>
      {forum}
    </Reveal>
  )
}

export function SourcesNote({ c }: { c: LandingContent["sources"] }) {
  return (
    <aside aria-labelledby="kaynak-baslik" className="rounded-xl border border-dashed p-5">
      <h2 id="kaynak-baslik" className="font-display text-xl font-semibold">
        {c.heading}
      </h2>
      <p className="mt-2 max-w-[68ch] text-muted-foreground">{c.body}</p>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
        <Link href={c.link.href} className="prose-link inline-flex min-h-9 items-center">
          {c.link.label}
        </Link>
        <a href={c.osmLink.href} target="_blank" rel="noopener noreferrer" className="prose-link inline-flex min-h-9 items-center">
          {c.osmLink.label}
          <span className="sr-only"> (yeni sekmede açılır)</span>
        </a>
      </p>
    </aside>
  )
}

export { Waymark }

/** Hero altındaki güven şeridi: üç dürüst not, patika işaretiyle. */
export function Assurances({ items }: { items: string[] }) {
  return (
    <div className="border-b">
      <ul className="px-safe mx-auto grid max-w-6xl gap-2.5 py-5 text-[0.9375rem] text-muted-foreground md:grid-cols-3 md:gap-x-8">
        {items.map((t, i) => (
          <li key={i} className="flex items-center gap-2.5">
            <Waymark />
            {t}
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Explore({ c }: { c: LandingContent["explore"] }) {
  return (
    <Reveal as="section" kind="stagger" aria-labelledby="ara-baslik">
      <h2 id="ara-baslik" className="text-title font-semibold">
        {c.heading}
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{c.lead}</p>
      <ul className="mt-6 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {c.items.map((it, i) => (
          <li key={i} style={{ "--i": i % 3 } as React.CSSProperties} className="rv border-b">
            <Link
              href={it.href}
              className="group/ara -mx-2 flex min-h-[4.5rem] items-center gap-3.5 rounded-lg px-2 py-3 outline-none transition-[background-color,transform,translate,scale] duration-150 ease-out-strong hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.985] active:bg-accent"
            >
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary transition-colors group-hover/ara:bg-primary group-hover/ara:text-primary-foreground">
                <CampIcon name={it.icon} className="size-6" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg leading-tight font-semibold">{it.title}</span>
                <span className="mt-0.5 block text-[0.9375rem] leading-snug text-pretty text-muted-foreground">{it.body}</span>
              </span>
              <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-hover/ara:translate-x-0.5 group-hover/ara:text-primary" />
            </Link>
          </li>
        ))}
      </ul>
    </Reveal>
  )
}

export function Prep({ c }: { c: LandingContent["prep"] }) {
  return (
    <Reveal as="section" kind="fade" aria-labelledby="hazirlik-baslik" className="rounded-2xl bg-secondary px-5 py-8 md:px-10 md:py-12">
      <div aria-hidden="true" className="relative mb-7 h-36 overflow-hidden rounded-xl md:h-52">
        <Image src="/foto/baslangic.jpg" alt="" fill sizes="(min-width: 1152px) 1050px, 100vw" className="object-cover object-center" />
      </div>
      <h2 id="hazirlik-baslik" className="text-title font-semibold">
        {c.heading}
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{c.lead}</p>
      <ul className="mt-7 grid gap-x-10 gap-y-6 md:grid-cols-2">
        {c.items.map((it, i) => (
          <li key={i} className="flex gap-4">
            <Waymark className="mt-1" />
            <div>
              <h3 className="font-display text-lg font-semibold">{it.title}</h3>
              <p className="mt-1 max-w-[52ch] text-pretty text-muted-foreground">{it.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </Reveal>
  )
}

export function Faq({ c }: { c: LandingContent["faq"] }) {
  if (!c.items.length) return null
  return (
    <Reveal as="section" kind="rise" aria-labelledby="sss-baslik" className="grid gap-8 md:grid-cols-[1fr_1.6fr] md:gap-14">
      <div>
        <h2 id="sss-baslik" className="text-title font-semibold">
          {c.heading}
        </h2>
        <p className="mt-3 max-w-[36ch] text-muted-foreground">{c.lead}</p>
      </div>
      <div className="divide-y border-y">
        {c.items.map((it, i) => (
          <details key={i} className="group/sss py-1">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-2.5 font-display text-lg font-semibold outline-none transition-colors duration-150 hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              {it.q}
              <span aria-hidden="true" className="relative size-4 shrink-0 text-primary">
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded bg-current" />
                <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 rounded bg-current transition-[transform,translate,scale,opacity] duration-200 ease-out-strong group-open/sss:rotate-90 group-open/sss:opacity-0" />
              </span>
            </summary>
            <p className="max-w-[60ch] pb-4 text-pretty whitespace-pre-line text-muted-foreground">{it.a}</p>
          </details>
        ))}
      </div>
    </Reveal>
  )
}
