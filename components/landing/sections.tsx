import Link from "next/link"
import { ArrowRight, Navigation, PenLine, Search, ScanText } from "lucide-react"

import { ContourLines } from "@/components/brand/contour"
import { contourPeaks } from "@/components/campsite/camp-art"
import type { LandingData } from "@/components/landing/data"
import { buttonVariants } from "@/components/ui/button"
import type { LandingContent } from "@/content/landing"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/** Nirengi plakası: çift çerçeveli sayı (kamp detayındaki koordinat plakasıyla aynı dil). */
function Plate({ value, label }: { value: number; label: string }) {
  return (
    <div className="h-full rounded-lg border-2 border-foreground/70 bg-card p-1 shadow-[0_2px_0_0_oklch(0.2_0.03_160/0.12)]">
      <div className="flex h-full flex-col justify-between gap-1 rounded-md border border-foreground/30 px-3 py-2.5">
        <p className="font-display text-[clamp(2rem,1.4rem+2.6vw,3.25rem)] leading-none font-bold text-primary tabular-nums">{formatCount(value)}</p>
        <p className="font-mono text-[0.75rem] leading-tight text-muted-foreground">{label}</p>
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
      <p className="mt-2 font-mono text-[0.75rem] text-muted-foreground">{c.heading}. {c.note}</p>
    </section>
  )
}

const STEP_ICONS = [Search, ScanText, Navigation, PenLine]

/** "Nasıl çalışır": patika üzerinde dört durak. Kesik çizgi patikadır, işaretler parkur boyası gibi. */
export function Trail({ c }: { c: LandingContent["how"] }) {
  return (
    <section aria-labelledby="nasil-baslik">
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
              key={s.title}
              className={cn(
                "relative grid grid-cols-[2.75rem_1fr] gap-x-4 pb-9 last:pb-0 md:block md:pb-0",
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
                <p className="mt-1.5 max-w-[40ch] text-muted-foreground">{s.body}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function ProvinceSheets({ c, data }: { c: LandingContent["provinces"]; data: LandingData }) {
  if (data.topProvinces.length === 0) return null
  return (
    <section aria-labelledby="iller-baslik">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="iller-baslik" className="text-title font-semibold">
            {c.heading}
          </h2>
          <p className="mt-1.5 text-muted-foreground">{c.lead}</p>
        </div>
        <Link href={c.allLink.href} className="inline-flex h-11 items-center gap-1.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
          {c.allLink.label}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {data.topProvinces.map((p, i) => (
          <li key={p.slug} className={cn(i === 0 && "col-span-2 md:col-span-2")}>
            <Link
              href={`/kamp-alanlari?il=${p.slug}`}
              className="group/il relative isolate flex h-32 flex-col justify-end overflow-hidden rounded-xl border bg-secondary p-3.5 outline-none transition-[border-color,transform] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98] hover:border-primary/60"
            >
              <ContourLines peaks={contourPeaks(p.slug)} animate={false} className="absolute inset-0 -z-10 size-full opacity-90 transition-transform duration-300 ease-out-strong group-hover/il:scale-105" />
              <span className="font-display text-[2.25rem] leading-none font-bold text-primary tabular-nums">{formatCount(p.count)}</span>
              <span className="mt-1 flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold">{p.name}</span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">{c.countSuffix}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function CommunityTeaser({ c }: { c: LandingContent["community"] }) {
  return (
    <section aria-labelledby="topluluk-baslik" className="grid gap-8 md:grid-cols-[1fr_1.4fr] md:gap-14">
      <div>
        <h2 id="topluluk-baslik" className="text-title font-semibold">
          {c.heading}
        </h2>
        <p className="mt-3 max-w-[40ch] text-muted-foreground">{c.lead}</p>
        <Link href={c.cta.href} className={buttonVariants({ size: "lg", className: "mt-6 w-full sm:w-auto" })}>
          {c.cta.label}
        </Link>
      </div>
      <dl className="divide-y divide-border border-y">
        {c.items.map((p) => (
          <div key={p.title} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-6">
            <dt className="font-display text-lg font-semibold">
              {p.title}
              <span className="mt-1 block w-fit rounded-full border border-dashed border-input px-2 py-0.5 font-sans text-xs font-medium text-muted-foreground">{c.soonLabel}</span>
            </dt>
            <dd className="text-muted-foreground">{p.body}</dd>
          </div>
        ))}
      </dl>
    </section>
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
