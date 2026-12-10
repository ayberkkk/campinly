import Link from "next/link"

export type Crumb = { name: string; href?: string }

/** Görünür ekmek kırıntısı. Son öğe (href yok) geçerli sayfadır. JSON-LD için sayfa `breadcrumbJsonLd` ile ayrıca yazar. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Konum yolu">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
        {items.map((it, i) => (
          <li key={`${i}-${it.name}`} className="flex min-w-0 items-center gap-x-2">
            {i > 0 ? (
              <span aria-hidden="true" className="text-muted-foreground/60">
                /
              </span>
            ) : null}
            {it.href ? (
              <Link href={it.href} className="inline-flex min-h-9 items-center underline-offset-4 hover:text-foreground hover:underline">
                {it.name}
              </Link>
            ) : (
              <span aria-current="page" className="inline-flex min-h-9 items-center truncate">
                {it.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
