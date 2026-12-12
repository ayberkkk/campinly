import Link from "next/link"

/** Forum konum yolu. Son öğe (href yok) geçerli sayfadır. */
export function ForumCrumbs({ items }: { items: { label: string; href?: string }[] }) {
  // Tek satır: son öğe (geçerli sayfa) kırpılır; ayırıcı satır başında yetim kalmaz
  const sep = (
    <span aria-hidden="true" className="text-muted-foreground/60">
      /
    </span>
  )
  return (
    <nav aria-label="Konum yolu">
      <ol className="flex items-center gap-x-2 text-sm text-muted-foreground">
        {items.map((it, i) => (
          <li key={it.href ?? "gecerli"} className={i < items.length - 1 ? "flex shrink-0 items-center gap-x-2" : "flex min-w-0 items-center gap-x-2"}>
            {it.href ? (
              <Link href={it.href} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="block min-w-0 truncate py-2">
                {it.label}
              </span>
            )}
            {i < items.length - 1 ? sep : null}
          </li>
        ))}
      </ol>
    </nav>
  )
}
