import Image from "next/image"
import { AuthTopLinks } from "@/components/auth/auth-top-links"
import { ContourLines } from "@/components/brand/contour"
import { Logo } from "@/components/brand/logo"
import { Waymark } from "@/components/landing/sections"
import { getLandingContent } from "@/lib/services/site-content"

const LEGAL = [
  { href: "/yasal/aydinlatma-metni", label: "Aydınlatma metni" },
  { href: "/yasal/acik-riza", label: "Açık rıza metni" },
  { href: "/yasal/kullanim-sartlari", label: "Kullanım şartları" },
]

/** Giriş ve kayıt: ortada tek kart. Solda tanıtım paneli (yalnızca geniş ekranda), sağda form. */
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const c = (await getLandingContent()).community
  return (
    <div data-auth-page className="flex flex-1 flex-col">
      <div className="px-safe mx-auto flex w-full max-w-5xl flex-1 flex-col justify-start py-4 sm:justify-center sm:py-12">
        <div
          data-split
          className="auth-card group/auth grid overflow-hidden bg-card max-sm:rounded-none max-sm:border-0 max-sm:shadow-none sm:rounded-2xl sm:border sm:shadow-[0_1px_2px_oklch(0.22_0.025_165/0.05),0_16px_40px_-20px_oklch(0.22_0.025_165/0.18)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
        >
          <aside className="relative isolate hidden overflow-hidden bg-secondary p-10 md:block">
            <ContourLines animate className="absolute inset-0 -z-10 size-full opacity-70" peaks={[{ cx: 120, cy: 360, rings: 12, r0: 20, step: 18, seed: 1.2 }]} />
            <div className="sticky top-24 flex flex-col gap-10">
              <div>
                <h2 className="max-w-[14ch] text-[2rem] leading-[1.1] font-bold text-primary">Kampçı topluluğuna katıl.</h2>
                <p className="mt-4 max-w-[34ch] leading-relaxed text-foreground/80">
                  Haritaya üyeliksiz de bakabilirsin. Üyelikle gittiğin yerleri puanlar, fotoğraf ekler, forumda sorular sorarsın.
                </p>
              </div>
              <ul className="flex flex-col gap-4">
                {c.items.map((it, i) => (
                  <li key={i} style={{ "--i": i } as React.CSSProperties} className="auth-item flex gap-3.5">
                    <Waymark className="mt-0.5" />
                    <div>
                      <p className="font-display font-semibold">
                        {it.title}
                        {it.live ? (
                          <span className="ml-2 rounded-full bg-primary px-2 py-0.5 align-middle font-sans text-xs font-medium text-primary-foreground">Açık</span>
                        ) : (
                          <span className="ml-2 rounded-full border border-dashed border-input bg-background/70 px-2 py-0.5 align-middle font-sans text-xs font-medium text-muted-foreground">{c.soonLabel}</span>
                        )}
                      </p>
                      <p className="mt-0.5 max-w-[40ch] text-[0.9375rem] leading-snug text-muted-foreground">{it.body}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <Image src="/cizim/giris.png" alt="" width={176} height={176} className="absolute right-6 bottom-4 size-36 mix-blend-multiply" />
          </aside>

          <div className="py-2 sm:p-8 md:p-10">
            <div className="mb-8 flex items-center justify-between gap-3">
              <Logo className="shrink-0 whitespace-nowrap" />
              <AuthTopLinks />
            </div>
            {/* Mobil tanıtım şeridi: yan panel dar ekranda gizli, özü burada kısaca */}
            <div className="relative isolate mb-7 overflow-hidden rounded-2xl bg-secondary px-5 py-5 md:hidden">
              <ContourLines className="absolute inset-0 -z-10 size-full opacity-60" peaks={[{ cx: 330, cy: 160, rings: 9, r0: 16, step: 16, seed: 1.2 }]} />
              <p className="max-w-[17ch] font-display text-[1.375rem] leading-tight font-bold text-primary">Kampçı topluluğuna katıl.</p>
              <p className="mt-1.5 max-w-[32ch] text-[0.9375rem] leading-snug text-foreground/80">
                Haritaya üyeliksiz de bakabilirsin. Ücretsiz üyelik bunları açar:
              </p>
              <ul className="mt-3.5 flex flex-wrap gap-1.5" aria-label="Üyelikle yapabildiklerin">
                {c.items.map((it, i) => (
                  <li key={i} className="inline-flex h-7 items-center gap-1.5 rounded-full bg-background/85 px-2.5 text-[0.8125rem] font-semibold">
                    <span aria-hidden="true" className="size-1.5 rounded-full bg-ember" />
                    {it.title}
                  </li>
                ))}
              </ul>
            </div>
            {children}
          </div>
        </div>
        <nav aria-label="Yasal bağlantılar" className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm text-muted-foreground">
          {LEGAL.map((l) => (
            <a key={l.href} href={l.href} className="inline-flex min-h-9 items-center underline decoration-border underline-offset-4 hover:text-foreground hover:decoration-foreground">
              {l.label}
            </a>
          ))}
        </nav>
      </div>
    </div>
  )
}
