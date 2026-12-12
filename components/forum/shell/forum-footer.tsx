import Link from "next/link"
import { SquarePen } from "lucide-react"

import { LogoMark } from "@/components/brand/logo"
import { buttonVariants } from "@/components/ui/button"
import { SUPPORT_EMAIL } from "@/lib/contact"
import { listCategories } from "@/lib/services/forum"

const SITE = [
  { href: "/", label: "Ana sayfa" },
  { href: "/harita", label: "Kamp haritası" },
  { href: "/kamp-alanlari", label: "Kamp alanları" },
  { href: "/kamp-oner", label: "Kamp alanı öner" },
]
const LEGAL = [
  { href: "/yasal/kullanim-sartlari", label: "Kullanım şartları" },
  { href: "/yasal/aydinlatma-metni", label: "Aydınlatma metni" },
  { href: "/yasal/acik-riza", label: "Açık rıza metni" },
  { href: "/yasal/veri-kaynaklari", label: "Veri kaynakları" },
  { href: `mailto:${SUPPORT_EMAIL}`, label: "Destek: " + SUPPORT_EMAIL },
]

function Column({ id, title, links }: { id: string; title: string; links: { href: string; label: string }[] }) {
  return (
    <nav aria-labelledby={id} className="min-w-0">
      <h2 id={id} className="font-display text-lg font-semibold">
        {title}
      </h2>
      <ul className="mt-2 flex flex-col">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="-mx-1 inline-flex min-h-11 items-center rounded-sm px-1 text-[0.9375rem] text-muted-foreground underline decoration-transparent underline-offset-4 outline-none transition-colors duration-150 hover:text-foreground hover:decoration-current focus-visible:ring-3 focus-visible:ring-ring/60 md:min-h-9"
            >
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export async function ForumFooter() {
  const categories = await listCategories()
  return (
    <footer role="contentinfo" className="forum-night pb-tabbar mt-auto md:pb-0">
      <div className="px-safe mx-auto max-w-[82rem]">
        <div className="flex flex-col items-start justify-between gap-5 pt-12 pb-10 sm:flex-row sm:items-center md:pt-16">
          <p className="max-w-[18ch] font-display text-[clamp(1.75rem,1.2rem+2.2vw,2.75rem)] leading-[1.08] font-bold tracking-tight text-balance">Yolda aklına takılanı burada sor.</p>
          <Link href="/forum/yeni" className={buttonVariants({ variant: "ember", size: "lg", className: "rounded-full" })}>
            <SquarePen aria-hidden="true" />
            Konu aç
          </Link>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-9 pb-12 md:grid-cols-3">
          {categories.length > 0 ? <Column id="forum-alt-kategori" title="Kategoriler" links={categories.map((c) => ({ href: `/forum/${c.slug}`, label: c.name }))} /> : null}
          <Column id="forum-alt-site" title="Campinly" links={SITE} />
          <Column id="forum-alt-yasal" title="Yasal" links={LEGAL} />
        </div>
        <p className="flex items-center gap-2.5 pb-8 text-sm text-muted-foreground">
          <LogoMark className="size-6 text-foreground" />
          Campinly Forum, Türkiye&apos;nin kamp rehberi Campinly&apos;nin topluluğudur.
        </p>
      </div>
    </footer>
  )
}
