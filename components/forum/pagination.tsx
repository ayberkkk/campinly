import Link from "next/link"
import { ArrowLeft, ArrowRight } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

/** Sayfalama: `base` yola `?sayfa=` eklenir (1. sayfada parametre yok). `base` zaten sorgu taşıyorsa `&` kullanılır. */
export function pageHref(base: string, page: number): string {
  return page > 1 ? `${base}${base.includes("?") ? "&" : "?"}sayfa=${page}` : base
}

/** İlk, son ve geçerli sayfanın komşuları; aradaki boşluk null. */
export function pageWindow(page: number, pages: number): (number | null)[] {
  const keep = [...new Set([1, page - 1, page, page + 1, pages])].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  return keep.flatMap((n, i) => {
    const gap = i > 0 ? n - keep[i - 1] : 1
    return gap === 2 ? [n - 1, n] : gap > 2 ? [null, n] : [n]
  })
}

const item = "inline-flex h-11 min-w-11 items-center justify-center rounded-full px-3 text-[0.9375rem] font-semibold tabular-nums"

export function ForumPagination({ base, page, pages, anchor = "" }: { base: string; page: number; pages: number; anchor?: string }) {
  if (pages <= 1) return null
  const step = cn(buttonVariants({ variant: "ghost", size: "default" }), "rounded-full bg-card")
  return (
    <nav aria-label="Sayfalama" className="mt-6 flex items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={`${pageHref(base, page - 1)}${anchor}`} rel="prev" className={step}>
          <ArrowLeft aria-hidden="true" data-icon="inline-start" />
          Önceki
        </Link>
      ) : (
        <span />
      )}
      <p className="text-sm text-muted-foreground tabular-nums sm:hidden">
        {page} / {pages}
      </p>
      <ul className="hidden items-center gap-1 sm:flex">
        {pageWindow(page, pages).map((n, i) => (
          <li key={n ?? `bosluk-${i}`}>
            {n === null ? (
              <span aria-hidden="true" className={item}>
                …
              </span>
            ) : n === page ? (
              <span aria-current="page" className={cn(item, "bg-(--forum-ink) text-white")}>
                <span className="sr-only">Sayfa </span>
                {n}
              </span>
            ) : (
              <Link href={`${pageHref(base, n)}${anchor}`} className={cn(item, "outline-none transition-[background-color,scale] duration-150 ease-out-strong hover:bg-card active:scale-[0.97] focus-visible:ring-3 focus-visible:ring-ring/50")}>
                <span className="sr-only">Sayfa </span>
                {n}
              </Link>
            )}
          </li>
        ))}
      </ul>
      {page < pages ? (
        <Link href={`${pageHref(base, page + 1)}${anchor}`} rel="next" className={step}>
          Sonraki
          <ArrowRight aria-hidden="true" data-icon="inline-end" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}
