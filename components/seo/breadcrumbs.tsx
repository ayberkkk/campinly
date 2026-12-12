import Link from "next/link"

export type Crumb = { name: string; href?: string }

/** Görünür ekmek kırıntısı. Son öğe (href yok) geçerli sayfadır. JSON-LD için sayfa `breadcrumbJsonLd` ile ayrıca yazar. */
export function Breadcrumbs({ items }: { items: Crumb[] }) {
  return (
    <nav aria-label="Konum yolu">
      <ol className="-my-1 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        {items.map((it, i) => (
          <li key={`${i}-${it.name}`} className="flex min-w-0 items-center gap-x-2">
            {i > 0 ? (
              <span aria-hidden="true" className="text-muted-foreground/60">
                /
              </span>
            ) : null}
            {it.href ? (
              <Link href={it.href} className="inline-flex min-h-11 items-center rounded-sm underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:text-foreground focus-visible:underline focus-visible:decoration-ember focus-visible:decoration-2">
                {it.name}
              </Link>
            ) : (
              <span aria-current="page" className="inline-flex min-h-11 items-center break-words">
                {it.name}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
