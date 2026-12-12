import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { cn } from "@/lib/utils"

type Entry = { type: "page"; n: number; wide: boolean } | { type: "gap"; key: string; wide: boolean }

/** İlk, son ve geçerli sayfanın çevresi; çevre telefonda ±1, geniş ekranda ±2 (uzak sayfalar `wide`). */
function buildEntries(page: number, pages: number): Entry[] {
  const shown = new Map<number, boolean>() // sayfa -> yalnızca geniş ekranda mı
  for (let n = 1; n <= pages; n++) {
    const d = Math.abs(n - page)
    if (n === 1 || n === pages || d <= 1) shown.set(n, false)
    else if (d === 2) shown.set(n, true)
  }
  const nums = [...shown.keys()].sort((a, b) => a - b)
  const out: Entry[] = []
  nums.forEach((n, i) => {
    const prev = nums[i - 1]
    if (prev !== undefined && n - prev > 1) {
      // Boşluk tek sayfaysa üç nokta yerine sayfanın kendisi
      if (n - prev === 2) out.push({ type: "page", n: prev + 1, wide: true })
      else out.push({ type: "gap", key: `g${prev}`, wide: false })
    }
    out.push({ type: "page", n, wide: shown.get(n) ?? false })
  })
  return out
}

const cell =
  "inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-2.5 text-[0.9375rem] font-medium tabular-nums outline-none transition-[background-color,color,transform,translate,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.96]"

/** Sayfa numaralı gezinme. Bağlantılar sunucuda üretilir (`hrefFor`), süzgeç ve sıralama parametreleri korunur. */
export function ListPagination({ page, pages, hrefFor }: { page: number; pages: number; hrefFor: (n: number) => string }) {
  if (pages <= 1) return null
  const entries = buildEntries(page, pages)
  return (
    <nav aria-label="Sayfalama" className="mt-8 flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} rel="prev" className={cn(cell, "gap-1 border pr-3 hover:bg-accent")}>
          <ChevronLeft aria-hidden="true" className="size-4" />
          <span className="max-sm:sr-only">Önceki</span>
          <span className="sr-only sm:hidden"> sayfa</span>
        </Link>
      ) : null}
      <ul className="flex items-center gap-0.5 sm:gap-1">
        {entries.map((e) =>
          e.type === "gap" ? (
            <li key={e.key} aria-hidden="true" className="px-0.5 text-muted-foreground">
              …
            </li>
          ) : (
            <li key={e.n} className={cn(e.wide && "max-sm:hidden")}>
              {e.n === page ? (
                <span aria-current="page" className={cn(cell, "bg-primary font-semibold text-primary-foreground")}>
                  <span className="sr-only">Sayfa </span>
                  {e.n}
                </span>
              ) : (
                <Link href={hrefFor(e.n)} className={cn(cell, "text-muted-foreground hover:bg-accent hover:text-foreground")}>
                  <span className="sr-only">Sayfa </span>
                  {e.n}
                </Link>
              )}
            </li>
          )
        )}
      </ul>
      {page < pages ? (
        <Link href={hrefFor(page + 1)} rel="next" className={cn(cell, "gap-1 border pl-3 hover:bg-accent")}>
          <span className="max-sm:sr-only">Sonraki</span>
          <span className="sr-only sm:hidden"> sayfa</span>
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      ) : null}
    </nav>
  )
}
