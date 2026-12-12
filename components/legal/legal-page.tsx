import { TriangleAlert } from "lucide-react"

export type LegalSection = { id: string; label: string }

/** Yasal sayfa çerçevesi: başlık, isteğe bağlı özet ve içindekiler, taslak uyarısı, okuma ölçüsünde metin. */
export function LegalPage({
  title,
  intro,
  draft = true,
  updated,
  summary,
  sections,
  children,
}: {
  title: string
  intro?: string
  draft?: boolean
  /** Görünen "Son güncelleme" tarihi, ör. "12 Aralık 2026" */
  updated?: string
  /** Metnin başında kısa, sade özet maddeleri */
  summary?: React.ReactNode[]
  /** İçindekiler: h2 kimlikleriyle eşleşir */
  sections?: LegalSection[]
  children: React.ReactNode
}) {
  return (
    <article className={`px-safe mx-auto w-full py-8 md:py-14 ${sections?.length ? "max-w-5xl" : "max-w-3xl"}`}>
      <header className="max-w-3xl">
        <h1 className="text-title font-bold text-balance text-primary">{title}</h1>
        {intro ? <p className="mt-3 max-w-[60ch] text-lg text-muted-foreground">{intro}</p> : null}
        {updated ? <p className="mt-3 text-sm text-muted-foreground">Son güncelleme: {updated}</p> : null}
      </header>

      {draft ? (
        <div
          role="note"
          className="mt-6 flex max-w-3xl items-start gap-3 rounded-lg border border-ember/60 bg-ember/15 px-4 py-3 text-[0.9375rem] leading-snug"
        >
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p>
            <strong className="font-semibold">Taslak: hukuki inceleme gerekir.</strong> Bu metin yer tutucudur, bir
            avukat tarafından gözden geçirilmeden yayına alınmamalıdır. Köşeli parantezli alanlar doldurulmalıdır.
          </p>
        </div>
      ) : null}

      <div className={sections?.length ? "mt-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12" : "mt-8"}>
        {sections?.length ? (
          <nav aria-label="İçindekiler" className="mb-8 lg:mb-0">
            <div className="lg:sticky lg:top-24">
              <p className="text-sm font-semibold text-foreground">İçindekiler</p>
              <ol className="mt-2 flex flex-wrap gap-2 text-[0.9375rem] lg:grid lg:gap-0.5">
                {sections.map((s, i) => (
                  <li key={s.id}>
                    <a
                      href={`#${s.id}`}
                      className="flex min-h-11 items-center gap-2 rounded-full border bg-card px-3.5 text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 lg:min-h-9 lg:rounded-md lg:border-0 lg:bg-transparent lg:px-2"
                    >
                      <span className="hidden w-5 shrink-0 text-right text-xs tabular-nums text-muted-foreground/80 lg:inline">{i + 1}.</span>
                      {s.label}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>
        ) : null}

        <div className="min-w-0">
          {summary?.length ? (
            <section aria-labelledby="kisaca" className="max-w-[68ch] rounded-xl border border-primary/15 bg-secondary/60 p-5">
              <h2 id="kisaca" className="font-semibold text-primary">
                Kısaca
              </h2>
              <ul className="mt-2 grid gap-1.5 text-[0.9875rem] leading-relaxed">
                {summary.map((item, i) => (
                  <li key={i} className="flex gap-2.5">
                    <span aria-hidden="true" className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-primary/60" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          <div className="legal-prose break-words [&_a]:[overflow-wrap:anywhere] [&_h2]:scroll-mt-24 [&>h2:first-child]:mt-8">
            {children}
          </div>
        </div>
      </div>
    </article>
  )
}
