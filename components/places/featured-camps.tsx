import Link from "next/link"

import type { FeaturedCamp } from "@/lib/services/places"
import { campTitle } from "@/lib/ui/display-name"

/** "Bu ilde öne çıkan alanlar": kaynaklı editör notu olan kamplar. Liste boşsa bölüm hiç çizilmez. */
export function FeaturedCamps({ camps }: { camps: FeaturedCamp[] }) {
  if (camps.length === 0) return null
  return (
    <section aria-labelledby="one-cikan-alanlar" className="mt-8">
      <h2 id="one-cikan-alanlar" className="text-lg font-semibold">
        Bu ilde öne çıkan alanlar
      </h2>
      <p className="mt-1 max-w-[62ch] text-[0.9375rem] text-pretty text-muted-foreground">Herkese açık kaynaklardan derlenen notlar. Koşullar değişebilir; gitmeden teyit et.</p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {camps.map((c) => {
          const { title } = campTitle({ name: c.name, kind: c.kind, district: c.district ? { name: c.district } : null, province: { name: c.province } })
          return (
            <li key={c.slug} className="flex min-w-0">
              <article className="relative w-full rounded-2xl bg-card p-4 text-card-foreground shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.05),0_8px_24px_-12px_oklch(0.2_0.03_160/0.22)] has-[a:focus-visible]:ring-3 has-[a:focus-visible]:ring-ring/50">
                {c.district ? <p className="text-[0.8125rem] text-muted-foreground">{c.district}</p> : null}
                <h3 className="mt-1 font-display text-xl leading-tight font-semibold text-balance break-words">
                  <Link href={`/kamp/${c.slug}`} className="rounded-sm outline-none after:absolute after:inset-0 hover:underline focus-visible:underline">
                    {title}
                  </Link>
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[0.9375rem] leading-relaxed text-muted-foreground marker:text-primary">
                  {c.notes.map((note, i) => (
                    <li key={i}>
                      <span className="line-clamp-3 break-words">{note}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
