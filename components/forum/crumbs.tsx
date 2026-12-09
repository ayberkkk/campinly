import Link from "next/link"

/** Forum konum yolu. Son öğe (href yok) geçerli sayfadır. */
export function ForumCrumbs({ items }: { items: { label: string; href?: string }[] }) {
  const sep = (
    <span aria-hidden="true" className="text-muted-foreground/60">
      /
    </span>
  )
  return (
    <nav aria-label="Konum yolu">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        {items.map((it, i) => (
          <li key={it.label} className="flex min-w-0 items-center gap-x-2">
            {i > 0 ? sep : null}
            {it.href ? (
              <Link href={it.href} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
                {it.label}
              </Link>
            ) : (
              <span aria-current="page" className="inline-flex min-h-9 items-center truncate">
                {it.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
