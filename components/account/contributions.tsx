import Link from "next/link"
import { ArrowRight } from "lucide-react"

import type { UserContributionCounts } from "@/lib/services/campsites"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

const TILES: { key: keyof UserContributionCounts; label: string; href?: string }[] = [
  { key: "reviews", label: "Yorum" },
  { key: "photos", label: "Fotoğraf" },
  { key: "topics", label: "Forum konusu" },
  { key: "posts", label: "Forum iletisi" },
  { key: "favorites", label: "Favori", href: "/hesap/favoriler" },
  { key: "stayed", label: "Kamp yaptığın yer", href: "/hesap/kamp-yaptiklarim" },
]

/** Landing'deki sayı plakasının sakin hâli: solda patika işareti, sayı ve etiket. Liste sayfası olan plakalar bağlantıdır. */
function Tile({ value, label, href }: { value: number; label: string; href?: string }) {
  const body = (
    <>
      <span aria-hidden="true" className="relative my-0.5 w-2 shrink-0 overflow-hidden rounded-[3px] bg-primary">
        <span className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 bg-background" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-display text-3xl leading-none font-bold text-primary tabular-nums">{formatCount(value)}</p>
        <p className="flex items-center gap-1 text-[0.8125rem] leading-tight text-muted-foreground">
          {label}
          {href ? <ArrowRight aria-hidden="true" className="size-3.5 shrink-0 text-primary" /> : null}
        </p>
      </div>
    </>
  )
  const base = "flex h-full items-stretch gap-3 rounded-xl border bg-card p-3"
  return href ? (
    <Link
      href={href}
      className={cn(base, "outline-none [transition-property:color,background-color,border-color,transform,translate,scale] duration-150 ease-out-strong hover:border-primary/50 hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.98]")}
    >
      {body}
    </Link>
  ) : (
    <div className={base}>{body}</div>
  )
}

/** `suggestionCount`: yalnızca kendi hesap sayfasında verilir (herkese açık profilde gösterilmez). */
export function Contributions({ counts, suggestionCount }: { counts: UserContributionCounts; suggestionCount?: number }) {
  return (
    <section aria-labelledby="katki-baslik" className="mt-8">
      <h2 id="katki-baslik" className="text-xl font-semibold">
        Katkıların
      </h2>
      <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {TILES.map((t) => (
          <div key={t.key} className="min-w-0">
            {/* Sıra: etiket önce, sayı sonra okunsun */}
            <dt className="sr-only">{t.label}</dt>
            <dd className="h-full">
              <Tile value={counts[t.key]} label={t.label} href={t.href} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-muted-foreground">
        Haritada olmayan bir kamp alanı mı biliyorsun?{" "}
        <Link href="/kamp-oner" className="font-semibold text-primary underline underline-offset-4">
          Kamp alanı öner
        </Link>
        {suggestionCount ? (
          <>
            {" · "}
            <Link href="/kamp-oner#onerilerim" className="font-semibold text-primary underline underline-offset-4">
              {suggestionCount} önerini gör
            </Link>
          </>
        ) : null}
      </p>
    </section>
  )
}

/** Kamp yaptığı ama yorum yazmadığı alanlar: en çok üçü, doğrudan yorum bölümüne. */
export function ReviewNudge({ camps }: { camps: { slug: string; title: string }[] }) {
  if (camps.length === 0) return null
  const shown = camps.slice(0, 3)
  return (
    <section aria-labelledby="yorum-davet-baslik" className="mt-6 rounded-xl border bg-card p-4 sm:p-5">
      <h2 id="yorum-davet-baslik" className="text-base font-semibold">
        Kamp yaptığın {camps.length} alana henüz yorum yazmadın
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">Deneyimin, bir sonraki kampçının yolunu kolaylaştırır.</p>
      <ul className="mt-3 divide-y divide-border border-y">
        {shown.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/kamp/${c.slug}#yorum-baslik`}
              className="group/link flex min-h-11 items-center justify-between gap-3 rounded-sm py-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="min-w-0 truncate font-medium group-hover/link:underline">{c.title}</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
                Yorum yaz
                <ArrowRight aria-hidden="true" className="size-4" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
