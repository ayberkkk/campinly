import Link from "next/link"
import { ArrowLeft, ArrowRight } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"

/** Sayfalama: `base` yola `?sayfa=` eklenir (1. sayfada parametre yok). */
export function pageHref(base: string, page: number): string {
  return page > 1 ? `${base}?sayfa=${page}` : base
}

export function ForumPagination({ base, page, pages, anchor = "" }: { base: string; page: number; pages: number; anchor?: string }) {
  if (pages <= 1) return null
  return (
    <nav aria-label="Sayfalama" className="mt-8 flex items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={`${pageHref(base, page - 1)}${anchor}`} rel="prev" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <ArrowLeft aria-hidden="true" data-icon="inline-start" />
          Önceki
        </Link>
      ) : (
        <span />
      )}
      <p className="text-sm text-muted-foreground tabular-nums">
        {page} / {pages}
      </p>
      {page < pages ? (
        <Link href={`${pageHref(base, page + 1)}${anchor}`} rel="next" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Sonraki
          <ArrowRight aria-hidden="true" data-icon="inline-end" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}
