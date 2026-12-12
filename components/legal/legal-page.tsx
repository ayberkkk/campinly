import { TriangleAlert } from "lucide-react"

/** Yasal sayfa çerçevesi: taslak uyarısı + okuma ölçüsünde metin. */
export function LegalPage({
  title,
  intro,
  draft = true,
  children,
}: {
  title: string
  intro?: string
  draft?: boolean
  children: React.ReactNode
}) {
  return (
    <article className="px-safe mx-auto w-full max-w-3xl py-8 md:py-14">
      <h1 className="text-title font-bold text-primary">{title}</h1>
      {intro ? <p className="mt-3 max-w-[60ch] text-lg text-muted-foreground">{intro}</p> : null}
      {draft ? (
        <div
          role="note"
          className="mt-6 flex items-start gap-3 rounded-lg border border-ember/60 bg-ember/15 px-4 py-3 text-[0.9375rem] leading-snug"
        >
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <p>
            <strong className="font-semibold">Taslak: hukuki inceleme gerekir.</strong> Bu metin yer tutucudur, bir
            avukat tarafından gözden geçirilmeden yayına alınmamalıdır. Köşeli parantezli alanlar doldurulmalıdır.
          </p>
        </div>
      ) : null}
      <div className="legal-prose mt-8 break-words [&_a]:[overflow-wrap:anywhere] [&_h2]:scroll-mt-24">{children}</div>
    </article>
  )
}
