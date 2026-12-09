import Image from "next/image"
import Link from "next/link"
import { ArrowRight, Navigation, PenLine, Search, ScanText } from "lucide-react"

import { CampIcon } from "@/components/icons/camp-icons"
import { PM_VB, type LandingData, type ProvinceMap } from "@/components/landing/data"
import type { LandingContent } from "@/content/landing"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/**
 * İl kartı: bu listedeki illerde doğa görseli (public/foto/il/<slug>.jpg, yapay zekâ ile üretilmiş dekor), diğerlerinde
 * ilin nokta haritası. Eski turistik şehir fotoğrafları (antalya, mugla, izmir, istanbul, isparta, canakkale, rize)
 * bilerek listede yok; dosyalar duruyor ama kullanılmıyor. Yeni görsel için slug'ı buraya ekle.
 */
const PROVINCE_PHOTOS = new Set([
  "adana", "ankara", "artvin", "aydin", "balikesir", "bitlis", "bolu", "burdur", "denizli", "erzurum", "eskisehir", "gaziantep",
  "giresun", "kars", "kirklareli", "konya", "manisa", "mardin", "mersin", "nevsehir", "sakarya", "sanliurfa", "trabzon", "van",
])

/** İlin kendi sınırı ve gerçek kamp noktaları: beyaz zemin, ladin yeşili nokta, ücretsizler sarı. */
function ProvinceDotMap({ map }: { map: ProvinceMap }) {
  return (
    <svg viewBox={`0 0 ${PM_VB.w} ${PM_VB.h}`} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMid meet" className="absolute inset-x-0 top-0 h-[calc(100%-2.75rem)] w-full px-2 pt-2">
      <path d={map.outline} fill="var(--accent)" fillOpacity="0.55" stroke="var(--contour)" strokeWidth="1.2" strokeLinejoin="round" />
      <path d={map.dots} fill="none" stroke="var(--primary)" strokeWidth="3.4" strokeLinecap="round" opacity="0.9" />
      <path d={map.free} fill="none" stroke="var(--ember)" strokeWidth="4.2" strokeLinecap="round" />
    </svg>
  )
}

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
                <p className="mt-1.5 max-w-[40ch] text-pretty text-muted-foreground">{s.body}</p>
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
              className={cn(
                "group/il relative isolate flex h-36 flex-col justify-end overflow-hidden rounded-xl border p-3.5 outline-none transition-[border-color,transform] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98] hover:border-primary/60 md:h-40",
                PROVINCE_PHOTOS.has(p.slug) ? "bg-primary text-white" : "bg-card"
              )}
            >
              {PROVINCE_PHOTOS.has(p.slug) ? (
                <>
                  <Image
                    src={`/foto/il/${p.slug}.jpg`}
                    alt=""
                    fill
                    sizes={i === 0 ? "(min-width: 1152px) 560px, 100vw" : "(min-width: 1152px) 280px, 50vw"}
                    className="-z-10 object-cover transition-transform duration-500 ease-out-strong group-hover/il:scale-105"
                  />
                  <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 via-black/25 to-black/5" />
                </>
              ) : p.map ? (
                <ProvinceDotMap map={p.map} />
              ) : null}
              <span className="flex items-baseline justify-between gap-2">
                <span className={cn("truncate font-semibold", !PROVINCE_PHOTOS.has(p.slug) && "text-foreground")}>{p.name}</span>
                <span className="flex shrink-0 items-baseline gap-1">
                  <span className={cn("font-display text-[1.75rem] leading-none font-bold tabular-nums", !PROVINCE_PHOTOS.has(p.slug) && "text-primary")}>{formatCount(p.count)}</span>
                  <span className={cn("text-xs", PROVINCE_PHOTOS.has(p.slug) ? "text-white/80" : "text-muted-foreground")}>{c.countSuffix}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function CommunityTeaser({ c, actions }: { c: LandingContent["community"]; actions: React.ReactNode }) {
  return (
    <section aria-labelledby="topluluk-baslik" className="grid gap-8 md:grid-cols-[1fr_1.4fr] md:gap-14">
      <div>
        <h2 id="topluluk-baslik" className="text-title font-semibold">
          {c.heading}
        </h2>
        <p className="mt-3 max-w-[40ch] text-pretty text-muted-foreground">{c.lead}</p>
        {actions}
      </div>
      <dl className="divide-y divide-border border-y">
        {c.items.map((p) => (
          <div key={p.title} className="grid gap-1 py-4 sm:grid-cols-[9rem_1fr] sm:gap-6">
            <dt className="font-display text-lg font-semibold">
              {p.href ? (
                <Link href={p.href} className="rounded-sm outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
                  {p.title}
                </Link>
              ) : (
                p.title
              )}
            </dt>
            <dd className="max-w-[56ch] text-pretty text-muted-foreground">{p.body}</dd>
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

/** Küçük patika işareti: madde imi olarak da kullanılır. */
export function Waymark({ className }: { className?: string }) {
  return (
    <span aria-hidden="true" className={cn("relative inline-block h-5 w-2 shrink-0 overflow-hidden rounded-[3px] bg-primary", className)}>
      <span className="waymark-bar absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 bg-background" />
    </span>
  )
}

export function Assurances({ items }: { items: string[] }) {
  return (
    <ul className="mt-6 flex flex-col gap-2 text-[0.9375rem] text-muted-foreground sm:flex-row sm:flex-wrap sm:gap-x-6">
      {items.map((t) => (
        <li key={t} className="flex items-center gap-2.5">
          <Waymark />
          {t}
        </li>
      ))}
    </ul>
  )
}

export function Explore({ c }: { c: LandingContent["explore"] }) {
  return (
    <section aria-labelledby="ara-baslik">
      <h2 id="ara-baslik" className="text-title font-semibold">
        {c.heading}
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{c.lead}</p>
      <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3" aria-hidden="true">
        {[
          { src: "/foto/karavan.jpg", pos: "object-center" },
          { src: "/foto/aile.jpg", pos: "object-center" },
          { src: "/foto/gece.jpg", pos: "object-center" },
        ].map((f) => (
          <div key={f.src} className="relative h-32 overflow-hidden rounded-xl bg-secondary sm:h-44 md:h-56">
            <Image src={f.src} alt="" fill sizes="(min-width: 1152px) 380px, 33vw" className={cn("object-cover", f.pos)} />
          </div>
        ))}
      </div>
      <ul className="mt-6 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {c.items.map((it) => (
          <li key={it.title} className="border-b">
            <Link
              href={it.href}
              className="group/ara -mx-2 flex min-h-[4.5rem] items-center gap-3.5 rounded-lg px-2 py-3 outline-none transition-colors hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50"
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
    </section>
  )
}

export function Prep({ c }: { c: LandingContent["prep"] }) {
  return (
    <section aria-labelledby="hazirlik-baslik" className="rounded-2xl bg-secondary px-5 py-8 md:px-10 md:py-12">
      <div aria-hidden="true" className="relative mb-7 h-36 overflow-hidden rounded-xl md:h-52">
        <Image src="/foto/baslangic.jpg" alt="" fill sizes="(min-width: 1152px) 1050px, 100vw" className="object-cover object-center" />
      </div>
      <h2 id="hazirlik-baslik" className="text-title font-semibold">
        {c.heading}
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{c.lead}</p>
      <ul className="mt-7 grid gap-x-10 gap-y-6 md:grid-cols-2">
        {c.items.map((it) => (
          <li key={it.title} className="flex gap-4">
            <Waymark className="mt-1" />
            <div>
              <h3 className="font-display text-lg font-semibold">{it.title}</h3>
              <p className="mt-1 max-w-[52ch] text-pretty text-muted-foreground">{it.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Faq({ c }: { c: LandingContent["faq"] }) {
  return (
    <section aria-labelledby="sss-baslik" className="grid gap-8 md:grid-cols-[1fr_1.6fr] md:gap-14">
      <div>
        <h2 id="sss-baslik" className="text-title font-semibold">
          {c.heading}
        </h2>
        <p className="mt-3 max-w-[36ch] text-muted-foreground">{c.lead}</p>
      </div>
      <div className="divide-y border-y">
        {c.items.map((it) => (
          <details key={it.q} className="group/sss py-1">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-2.5 font-display text-lg font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              {it.q}
              <span aria-hidden="true" className="relative size-4 shrink-0 text-primary">
                <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 rounded bg-current" />
                <span className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 rounded bg-current transition-transform duration-200 group-open/sss:scale-y-0" />
              </span>
            </summary>
            <p className="max-w-[60ch] pb-4 text-pretty text-muted-foreground">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
