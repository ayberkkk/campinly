import { cacheLife, cacheTag } from "next/cache"
import Link from "next/link"
import { ChevronDown } from "lucide-react"

import { Logo } from "@/components/brand/logo"
import { FooterRidge } from "@/components/layout/footer-ridge"
import { degradeCache } from "@/lib/cache/read-fallback"
import { INFO_EMAIL, SUPPORT_EMAIL } from "@/lib/contact"
import { PLACES_TAG } from "@/lib/seo/tags"
import { listProvincesWithCounts } from "@/lib/services/campsites"
import { listCategories } from "@/lib/services/forum"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/** Büyük yazılı dizindeki il sayısı; kalanlar "Bütün iller" altında */
const TOP = 16

/*
 * Ağırlık dizine giren sayfalarda (il sayfaları, forum kategorileri, blog, ana sayfalar); form sayfaları (öneri, kayıt) ziyaretçi için durur.
 * Süzülmüş listeler (?ucret=, ?karavan=) `noindex` olduğu için her sayfadan onlara bağlantı verilmez.
 */
const FIND = [
  { href: "/harita", label: "Türkiye kamp haritası" },
  { href: "/kamp-alanlari", label: "Tüm kamp alanları" },
  { href: "/rota", label: "Rota üzerinde kamp" },
  { href: "/blog", label: "Kamp blogu" },
  { href: "/kamp-oner", label: "Kamp alanı öner" },
  { href: "/kayit", label: "Ücretsiz üye ol" },
  { href: "/hakkimizda", label: "Hakkımızda ve iletişim" },
]
const LEGAL = [
  { href: "/yasal/aydinlatma-metni", label: "Aydınlatma metni" },
  { href: "/yasal/acik-riza", label: "Açık rıza metni" },
  { href: "/yasal/kullanim-sartlari", label: "Kullanım şartları" },
  { href: "/yasal/veri-kaynaklari", label: "Veri kaynakları" },
]

type Province = { name: string; slug: string; count: number }

async function getFooterProvinces(): Promise<Province[]> {
  "use cache"
  cacheTag(PLACES_TAG)
  try {
    const out = (await listProvincesWithCounts()).filter((p) => p.count > 0).map(({ name, slug, count }) => ({ name, slug, count }))
    cacheLife("hours")
    return out
  } catch (err) {
    degradeCache("footer-provinces", err)
    return []
  }
}

const focus = "rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/60"
const line = `inline-flex min-h-11 items-center underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-current md:min-h-9 ${focus}`

/** Yazı boyu kamp sayısıyla büyür (dört basamak) */
const sizeOf = (n: number) =>
  n >= 300 ? "text-[clamp(2.5rem,1.6rem+3.6vw,4.5rem)]" : n >= 70 ? "text-[clamp(1.875rem,1.4rem+1.9vw,2.875rem)]" : n >= 30 ? "text-[clamp(1.5rem,1.25rem+1vw,2rem)]" : "text-[clamp(1.25rem,1.15rem+0.4vw,1.5rem)]"

function Column({ id, title, links }: { id: string; title: string; links: { href: string; label: string }[] }) {
  return (
    <nav aria-labelledby={id} className="min-w-0">
      <h2 id={id} className="font-display text-lg font-semibold">
        {title}
      </h2>
      <ul className="mt-1.5 flex flex-col">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className={cn(line, "text-foreground/85")}>
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export async function SiteFooter() {
  const [provinces, categories] = await Promise.all([getFooterProvinces(), listCategories()])
  const byName = (a: Province, b: Province) => a.name.localeCompare(b.name, "tr")
  const top = provinces.slice(0, TOP).sort(byName)
  const rest = provinces.slice(TOP).sort(byName)
  return (
    <footer className="mt-auto bg-secondary">
      <div className="px-safe mx-auto max-w-6xl pt-14 md:pt-20">
        {top.length > 0 ? (
          <nav aria-labelledby="alt-iller">
            <h2 id="alt-iller" className="text-title font-semibold text-balance">
              İllere göre kamp alanları
            </h2>
            <p className="mt-1.5 max-w-[56ch] text-muted-foreground">
              {provinces.length} ilin kamp ve karavan alanları. Ad büyüdükçe alan sayısı artar.
            </p>
            <ul className="mt-7 flex flex-wrap items-baseline gap-x-6 gap-y-1 md:gap-x-8">
              {top.map((p) => (
                <li key={p.slug}>
                  <Link
                    href={`/kamp-alanlari/${p.slug}`}
                    className={cn("inline-flex min-h-11 items-baseline gap-1.5 font-display leading-[1.15] font-bold tracking-[-0.025em] text-primary underline decoration-transparent decoration-[0.06em] underline-offset-[0.14em] transition-colors duration-150 hover:decoration-ember", focus, sizeOf(p.count))}
                  >
                    {p.name}
                    <span className="font-sans text-sm font-semibold tracking-normal text-muted-foreground tabular-nums">
                      {formatCount(p.count)}
                      <span className="sr-only"> kamp alanı</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {rest.length > 0 ? (
              <details className="group/iller mt-5">
                <summary className="inline-flex h-11 cursor-pointer list-none items-center gap-2 rounded-full bg-card px-4 text-[0.9375rem] font-semibold outline-none transition-[scale] duration-150 ease-out-strong select-none focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] [&::-webkit-details-marker]:hidden">
                  Diğer {rest.length} il
                  <ChevronDown aria-hidden="true" className="size-4 transition-[rotate] duration-200 ease-out-strong group-open/iller:rotate-180" />
                </summary>
                <ul className="mt-4 columns-2 gap-x-6 sm:columns-3 lg:columns-5">
                  {rest.map((p) => (
                    <li key={p.slug} className="break-inside-avoid">
                      <Link href={`/kamp-alanlari/${p.slug}`} className={cn(line, "gap-1.5")}>
                        {p.name}
                        <span className="text-sm text-muted-foreground tabular-nums">{formatCount(p.count)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </nav>
        ) : null}

        <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-10 md:mt-20 md:grid-cols-[1.5fr_1fr_1fr]">
          <div className="col-span-2 max-w-sm md:col-span-1">
            <Logo href={null} size="lg" />
            <p className="mt-3 text-pretty text-foreground/85">
              Campinly, Türkiye&apos;deki kamp ve karavan alanlarını tek haritada toplar. Ücreti, olanakları ve kampçı yorumlarını yola çıkmadan gör.
            </p>
            <dl className="mt-5 flex flex-col">
              {[
                { label: "Destek", mail: SUPPORT_EMAIL },
                { label: "Genel", mail: INFO_EMAIL },
              ].map((c) => (
                <div key={c.mail} className="flex items-center gap-3">
                  <dt className="w-16 text-muted-foreground">{c.label}</dt>
                  <dd>
                    <a href={`mailto:${c.mail}`} className={cn(line, "font-semibold text-primary")}>
                      {c.mail}
                    </a>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <Column id="alt-bul" title="Kamp yeri bul" links={FIND} />
          <Column id="alt-forum" title="Kamp forumu" links={[{ href: "/forum", label: "Son konuşulanlar" }, ...categories.map((k) => ({ href: `/forum/${k.slug}`, label: k.name }))]} />
        </div>
      </div>

      <FooterRidge className="mt-4 h-[clamp(7.5rem,13.75vw,20rem)]" />
      {/* -mt-px: sırt ile zemin arasında kılcal boşluk kalmasın */}
      <div className="pb-tabbar -mt-px bg-primary text-primary-foreground md:pb-0">
        <div className="px-safe mx-auto flex max-w-6xl flex-col gap-3 pt-2 pb-6 text-sm lg:flex-row lg:items-center lg:justify-between">
          <p>
            Harita verisi{" "}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className={`underline underline-offset-4 ${focus}`}>
              © OpenStreetMap katkıcıları
            </a>
            , ODbL lisansıyla.
          </p>
          <nav aria-label="Yasal bağlantılar">
            <ul className="flex flex-wrap gap-x-5">
              {LEGAL.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={line}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </footer>
  )
}
