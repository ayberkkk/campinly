import Link from "next/link"

import { Logo } from "@/components/brand/logo"

const LEGAL_LINKS = [
  { href: "/yasal/aydinlatma-metni", label: "Aydınlatma metni" },
  { href: "/yasal/acik-riza", label: "Açık rıza metni" },
  { href: "/yasal/kullanim-sartlari", label: "Kullanım şartları" },
  { href: "/yasal/veri-kaynaklari", label: "Veri kaynakları" },
]

export function SiteFooter() {
  return (
    <footer className="pb-tabbar border-t bg-secondary/50 md:pb-0">
      <div className="px-safe mx-auto flex max-w-6xl flex-col gap-6 py-8 md:flex-row md:items-start md:justify-between">
        <div className="flex max-w-xs flex-col gap-2">
          <Logo href={null} />
          <p className="text-sm text-muted-foreground">
            Türkiye&apos;deki kamp ve karavan alanları için kampçılardan kampçılara rehber.
          </p>
        </div>
        <nav aria-label="Yasal bağlantılar">
          <ul className="flex flex-col gap-1 md:items-end">
            {LEGAL_LINKS.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  className="inline-flex min-h-9 items-center text-sm text-muted-foreground underline decoration-transparent underline-offset-4 transition-colors hover:text-foreground hover:decoration-current"
                >
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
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
