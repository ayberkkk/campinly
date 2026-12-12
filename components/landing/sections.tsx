import Image from "next/image"
import Link from "next/link"
import { Bookmark, Camera, MessagesSquare, Star } from "lucide-react"

import { CampIcon } from "@/components/icons/camp-icons"
import type { LandingData } from "@/components/landing/data"
import { CountUp } from "@/components/landing/count-up"
import { Reveal } from "@/components/landing/reveal"
import { FaqPanes } from "@/components/landing/faq-panes"
import { PrepList } from "@/components/landing/prep-list"
import { STEP_SCENES } from "@/components/landing/step-scenes"
import { Waymark } from "@/components/landing/waymark"
import type { LandingContent } from "@/content/landing"
import { numberPossessive } from "@/lib/services/places"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/** Türkiye'deki il sayısı */
const PROVINCE_TOTAL = 81

/** Haritadaki noktaların dili: `of` noktadan `on` tanesi dolu. Sütun sayısı son satırda tek nokta kalmayacak biçimde; tek path, yuvarlak uç = nokta. */
function DotShare({ on, of, tone }: { on: number; of: number; tone: "ember" | "primary" }) {
  const cols = of === PROVINCE_TOTAL ? 21 : 20
  const dots = (from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, k) => `M${((from + k) % cols) * 10 + 5} ${Math.floor((from + k) / cols) * 10 + 5}h0`).join("")
  return (
    <svg viewBox={`0 0 ${cols * 10} 50`} aria-hidden="true" fill="none" strokeWidth="6.5" strokeLinecap="round" className="w-full max-w-72">
      <path d={dots(on, of)} className="stroke-primary/15" />
      <path d={dots(0, on)} className={tone === "ember" ? "stroke-ember" : "stroke-primary"} />
    </svg>
  )
}

/** Canlı sayılar: solda toplam, sağda payları haritanın nokta diliyle (100 alanın kaçı, 81 ilin kaçı). */
export function Figures({ c, data }: { c: LandingContent["figures"]; data: LandingData }) {
  const share = (n: number) => (data.total > 0 ? Math.round((n / data.total) * 100) : 0)
  const part = (on: number, of: string) => `${of} ${on}${numberPossessive(on)}`
  const rows = [
    { n: data.free, label: c.labels.free, on: share(data.free), of: 100, tone: "ember", note: part(share(data.free), "Her 100 alanın") },
    { n: data.caravans, label: c.labels.caravans, on: share(data.caravans), of: 100, tone: "primary", note: part(share(data.caravans), "Her 100 alanın") },
    { n: data.provinceCount, label: c.labels.provinces, on: data.provinceCount, of: PROVINCE_TOTAL, tone: "primary", note: part(data.provinceCount, `${PROVINCE_TOTAL} ilin`) },
  ] as const
  return (
    <section aria-labelledby="sayilar-baslik" className="grid gap-x-14 gap-y-10 rounded-3xl bg-card px-6 py-8 md:px-10 md:py-11 lg:grid-cols-[auto_1fr] lg:items-center">
      <div>
        <h3 id="sayilar-baslik" className="text-base font-semibold">
          {c.heading}
        </h3>
        <p className="mt-2 font-display font-bold text-primary">
          <span className="block text-[clamp(4.25rem,2.6rem+6.4vw,7.5rem)] leading-[0.9] tracking-[-0.045em] tabular-nums">
            <CountUp value={data.total} />
          </span>{" "}
          <span className="mt-3 block text-xl leading-tight">{c.labels.camps}</span>
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{c.note}</p>
      </div>
      <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-3">
        {rows.map((r) => (
          <li key={r.label} className="min-w-0">
            <DotShare on={r.on} of={r.of} tone={r.tone} />
            <p className="mt-4 leading-tight">
              <span className="font-display text-3xl font-bold tabular-nums">{formatCount(r.n)}</span> <span className="font-semibold">{r.label}</span>
            </p>
            {r.on > 0 ? <p className="mt-1 text-sm text-muted-foreground">{r.note}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

/** "Nasıl çalışır": dört sıralı adım, her birinde arayüzün küçük bir sahnesi. Sahneler süstür, bilgi metindedir. */
export function Trail({ c }: { c: LandingContent["how"] }) {
  return (
    <Reveal as="section" kind="stagger" aria-labelledby="nasil-baslik">
      <h2 id="nasil-baslik" className="text-title font-semibold">
        {c.heading}
      </h2>
      <p className="mt-1.5 text-muted-foreground">{c.lead}</p>
      <ol className="mt-8 grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {c.steps.map((s, i) => {
          const Scene = STEP_SCENES[i % STEP_SCENES.length]
          return (
            <li key={i} style={{ "--i": i } as React.CSSProperties} className="rv min-w-0">
              <div aria-hidden="true" className="h-44 overflow-hidden rounded-3xl lg:h-52">
                <Scene />
              </div>
              <h3 className="mt-5 flex items-baseline gap-2.5 font-display text-xl font-semibold">
                <span aria-hidden="true" className="text-3xl leading-none font-bold text-primary tabular-nums">
                  {i + 1}
                </span>
                {s.title}
                {s.soon ? <span className="inline-flex h-6 items-center self-center rounded-full bg-ember px-2 font-sans text-xs font-semibold text-ember-foreground">Yakında</span> : null}
              </h3>
              <p className="mt-2 max-w-[44ch] text-pretty text-muted-foreground">{s.body}</p>
            </li>
          )
        })}
      </ol>
    </Reveal>
  )
}

const COMMUNITY_ICONS = [Star, Camera, MessagesSquare, Bookmark]

/** Topluluk: tam genişlikte yeşil alan. Solda çağrı, sağda forumun son konuları konuşma balonu olarak; altta neler yapabileceğin. */
export function CommunityTeaser({ c, actions, forum }: { c: LandingContent["community"]; actions: React.ReactNode; forum: React.ReactNode }) {
  return (
    <section aria-labelledby="topluluk-baslik" className="overflow-hidden bg-primary text-primary-foreground">
      <div className="px-safe mx-auto max-w-6xl py-16 md:py-24">
        <div className="grid gap-x-14 gap-y-12 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <h2 id="topluluk-baslik" className="max-w-[12ch] font-display text-[clamp(2.375rem,1.6rem+3.2vw,4.25rem)] leading-[1.03] font-bold tracking-[-0.028em]">
              {c.heading}
            </h2>
            <p className="mt-5 max-w-[38ch] text-lg text-pretty text-primary-foreground/90">{c.lead}</p>
            {actions}
          </div>
          {forum}
        </div>
        <ul className="mt-14 grid gap-x-8 gap-y-8 sm:grid-cols-2 md:mt-20 lg:grid-cols-4">
          {c.items.map((p, i) => {
            const Icon = COMMUNITY_ICONS[i % COMMUNITY_ICONS.length]
            return (
              <li key={i}>
                <Icon aria-hidden="true" className="size-7 text-ember" />
                <h3 className="mt-3 font-display text-xl font-semibold">
                  {p.href ? (
                    <Link href={p.href} className="rounded-sm underline decoration-primary-foreground/40 underline-offset-4 outline-none hover:decoration-current focus-visible:ring-3 focus-visible:ring-ember">
                      {p.title}
                    </Link>
                  ) : (
                    p.title
                  )}
                </h3>
                <p className="mt-1.5 max-w-[44ch] text-pretty text-primary-foreground/85">{p.body}</p>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export function SourcesNote({ c }: { c: LandingContent["sources"] }) {
  return (
    <aside aria-labelledby="kaynak-baslik" className="rounded-3xl bg-secondary p-6 md:p-8">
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

/** Hero altındaki güven şeridi: üç dürüst not, site işaretiyle. */
export function Assurances({ items }: { items: string[] }) {
  return (
    <div>
      <ul className="px-safe mx-auto grid max-w-6xl gap-3.5 py-6 text-[0.9375rem] font-medium md:grid-cols-3 md:gap-x-8 md:py-8">
        {items.map((t, i) => (
          <li key={i} className="flex items-center gap-3">
            <Waymark className="size-7" />
            {t}
          </li>
        ))}
      </ul>
    </div>
  )
}

type ExploreIcon = LandingContent["explore"]["items"][number]["icon"]

/** İhtiyaç karolarının doğa görselleri (belirli bir kamp alanı değildir; bölüm açıklaması bunu yazar) */
const EXPLORE_PHOTO: Record<ExploreIcon, string> = {
  free: "/foto/il/bitlis.jpg",
  tent: "/foto/gece.jpg",
  caravan: "/foto/karavan.jpg",
  electricity: "/foto/il/gaziantep.jpg",
  shower: "/foto/aile.jpg",
  water: "/foto/il/adana.jpg",
  nearSea: "/foto/hero.jpg",
  forested: "/foto/il/giresun.jpg",
  pets: "/foto/il/sakarya.jpg",
}

/** Dört sütunlu bento: ilk karo büyük, 2., 5., 8. ve 9. geniş. Dokuz karoda boşluk kalmaz; sayı değişirse sıkışarak dolar. */
const BENTO_WIDE = new Set([1, 4, 7, 8])

/** İhtiyaca göre göz at: fotoğraflı bento (Vengeance UI "Bento Grid" deseni); her karo süzülmüş listeye gider. */
export function Explore({ c }: { c: LandingContent["explore"] }) {
  return (
    <Reveal as="section" kind="stagger" aria-labelledby="ara-baslik">
      <h2 id="ara-baslik" className="text-title font-semibold">
        {c.heading}
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-pretty text-muted-foreground">{c.lead}</p>
      <ul className="mt-6 grid auto-rows-[11rem] grid-flow-dense grid-cols-2 gap-3 sm:auto-rows-[13rem] lg:grid-cols-4">
        {c.items.map((it, i) => {
          const big = i === 0
          const wide = BENTO_WIDE.has(i)
          return (
            <li key={i} style={{ "--i": i % 4 } as React.CSSProperties} className={cn("rv min-w-0", big && "col-span-2 lg:row-span-2", wide && "lg:col-span-2")}>
              <Link
                href={it.href}
                className="group/ara relative isolate flex size-full flex-col justify-between overflow-hidden rounded-3xl bg-primary p-4 text-white outline-none transition-[scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-[0.985] sm:p-5"
              >
                <Image
                  src={EXPLORE_PHOTO[it.icon]}
                  alt=""
                  fill
                  sizes={big || wide ? "(min-width: 1152px) 560px, (min-width: 1024px) 50vw, 100vw" : "(min-width: 1152px) 280px, (min-width: 1024px) 25vw, 50vw"}
                  className="-z-20 object-cover transition-[scale] duration-300 ease-out-strong group-hover/ara:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover/ara:scale-100"
                />
                <span aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/45 to-black/5" />
                <span className="flex size-10 items-center justify-center rounded-full bg-ember text-ember-foreground">
                  <CampIcon name={it.icon} className="size-5" />
                </span>
                <span>
                  <span className={cn("block font-display leading-tight font-semibold text-balance", big ? "text-2xl md:text-4xl" : "text-lg sm:text-xl")}>{it.title}</span>
                  <span className={cn("mt-1 block max-w-[38ch] leading-snug text-pretty text-white/90", big ? "text-base" : "text-sm max-sm:hidden")}>{it.body}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Reveal>
  )
}

/** Yola çıkmadan önce: solda kaydırırken yerinde kalan fotoğraf, sağda işaretlenebilen kontrol listesi. */
export function Prep({ c }: { c: LandingContent["prep"] }) {
  return (
    <section aria-labelledby="hazirlik-baslik" className="grid gap-8 lg:grid-cols-[1fr_1.25fr] lg:gap-16">
      <div className="relative isolate flex min-h-72 flex-col justify-end self-start overflow-hidden rounded-3xl p-6 text-white md:p-9 lg:sticky lg:top-24 lg:min-h-[36rem]">
        <Image src="/foto/il/bolu.jpg" alt="" fill sizes="(min-width: 1024px) 500px, 100vw" className="-z-20 object-cover object-center" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent" />
        <h2 id="hazirlik-baslik" className="font-display text-[clamp(2.25rem,1.6rem+2.4vw,3.5rem)] leading-[1.05] font-bold tracking-[-0.025em]">
          {c.heading}
        </h2>
        <p className="mt-3 max-w-[40ch] text-lg text-pretty text-white/95">{c.lead}</p>
      </div>
      <PrepList items={c.items} />
    </section>
  )
}

/** Sorular ve cevaplar. Cevaplar kısa olduğu için geniş ekranda seçili cevap büyük yazılır. */
export function Faq({ c }: { c: LandingContent["faq"] }) {
  if (!c.items.length) return null
  return (
    <Reveal as="section" kind="rise" aria-labelledby="sss-baslik">
      <h2 id="sss-baslik" className="text-title font-semibold">
        {c.heading}
      </h2>
      <p className="mt-1.5 max-w-[60ch] text-muted-foreground">{c.lead}</p>
      <FaqPanes items={c.items} />
    </Reveal>
  )
}
