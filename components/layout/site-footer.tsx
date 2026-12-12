import Link from "next/link"

import { Logo } from "@/components/brand/logo"

const COLUMNS = [
  {
    title: "Keşfet",
    links: [
      { href: "/harita", label: "Harita" },
      { href: "/kamp-alanlari", label: "Kamp alanları" },
    ],
  },
  {
    title: "Topluluk",
    links: [
      { href: "/forum", label: "Forum" },
      { href: "/kamp-oner", label: "Kamp alanı öner" },
      { href: "/hesap", label: "Hesabım" },
    ],
  },
  {
    title: "Yasal",
    links: [
      { href: "/yasal/aydinlatma-metni", label: "Aydınlatma metni" },
      { href: "/yasal/acik-riza", label: "Açık rıza metni" },
      { href: "/yasal/kullanim-sartlari", label: "Kullanım şartları" },
      { href: "/yasal/veri-kaynaklari", label: "Veri kaynakları" },
    ],
  },
]

export function SiteFooter() {
  return (
    <footer className="pb-tabbar border-t bg-secondary/50 md:pb-0">
      <div className="px-safe mx-auto grid max-w-6xl grid-cols-2 gap-x-6 gap-y-8 py-10 md:grid-cols-[1.6fr_1fr_1fr_1fr] md:gap-x-10 md:py-12">
        <div className="col-span-2 flex max-w-xs flex-col gap-2 md:col-span-1">
          <Logo href={null} />
          <p className="text-sm text-pretty text-muted-foreground">
            Türkiye&apos;deki kamp ve karavan alanları için kampçılardan kampçılara rehber.
          </p>
        </div>
        {COLUMNS.map((col, i) => (
          <nav key={col.title} aria-labelledby={`footer-nav-${i}`} className="min-w-0">
            <h2 id={`footer-nav-${i}`} className="font-display text-[0.9375rem] font-semibold">
              {col.title}
            </h2>
            <ul className="mt-1 flex flex-col">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link
                    href={l.href}
                    className="-mx-1 inline-flex min-h-11 items-center rounded-sm px-1 text-sm text-muted-foreground underline decoration-transparent underline-offset-4 outline-none transition-colors hover:text-foreground hover:decoration-current focus-visible:ring-3 focus-visible:ring-ring/50 md:min-h-9"
                  >
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t">
        <p className="px-safe mx-auto max-w-6xl py-4 text-xs text-muted-foreground">
          Harita verisi{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline underline-offset-4"
          >
            © OpenStreetMap katkıcıları
          </a>
          , ODbL lisansıyla kullanılır.
        </p>
      </div>
    </footer>
  )
}
