import { ChevronDown } from "lucide-react"

import { JsonLd } from "@/components/seo/json-ld"
import type { FaqItem } from "@/lib/services/places"

/** Sık sorulan sorular + FAQPage JSON-LD. Yerel `details`: JS'siz, klavyeyle çalışır, cevaplar HTML'de. */
export function PlaceFaq({ items }: { items: FaqItem[] }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="sik-sorulan-sorular" className="px-safe mx-auto w-full max-w-6xl pb-10">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: items.map((it) => ({ "@type": "Question", name: it.q, acceptedAnswer: { "@type": "Answer", text: it.a } })),
        }}
      />
      <h2 id="sik-sorulan-sorular" className="text-lg font-semibold">
        Sık sorulan sorular
      </h2>
      <div className="mt-3 max-w-3xl space-y-2">
        {items.map((it) => (
          <details key={it.q} className="group rounded-2xl border bg-card">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-3 font-semibold text-pretty outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              <h3 className="text-base">{it.q}</h3>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-open:rotate-180" />
            </summary>
            <p className="max-w-[62ch] px-4 pb-4 text-pretty text-muted-foreground">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}
