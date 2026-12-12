import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { Waymark } from "@/components/landing/waymark"
import { cn } from "@/lib/utils"

/** Sayı kutusu: başında patika işareti (DESIGN.md). `href` verilirse tüm kutu bağlantıdır. */
export function StatTile({ label, value, hint, href, className }: { label: string; value: number | string; hint?: string; href?: string; className?: string }) {
  const body = (
    <>
      <div className="flex items-center gap-2.5">
        <Waymark className="size-5" />
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
      </div>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums">{typeof value === "number" ? value.toLocaleString("tr-TR") : value}</p>
      {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
      {href ? <ArrowRight className="absolute top-4 right-4 size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" /> : null}
    </>
  )
  const base = "relative block rounded-xl border bg-card p-4"
  return href ? (
    <Link href={href} className={cn(base, "group outline-none transition-colors hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50", className)}>
      {body}
    </Link>
  ) : (
    <div className={cn(base, className)}>{body}</div>
  )
}
