import Link from "next/link"
import { ArrowLeft, ArrowRight } from "lucide-react"

import { buttonVariants } from "@/components/ui/button"

/** Sayfalama; süzgeç parametreleri korunur (`params`), 1. sayfada `sayfa` yoktur. */
export function AdminPagination({ base, params, page, pages }: { base: string; params?: Record<string, string | undefined>; page: number; pages: number }) {
  if (pages <= 1) return null
  const href = (p: number) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params ?? {})) if (v) q.set(k, v)
    if (p > 1) q.set("sayfa", String(p))
    const s = q.toString()
    return s ? `${base}?${s}` : base
  }
  return (
    <nav aria-label="Sayfalama" className="mt-6 flex items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={href(page - 1)} rel="prev" className={buttonVariants({ variant: "outline" })}>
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
        <Link href={href(page + 1)} rel="next" className={buttonVariants({ variant: "outline" })}>
          Sonraki
          <ArrowRight aria-hidden="true" data-icon="inline-end" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  )
}
