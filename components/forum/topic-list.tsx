import Link from "next/link"
import { Lock, MapPin, Pin } from "lucide-react"

import { AuthorName } from "@/components/profile/author-link"
import { RelativeTime } from "@/components/forum/relative-time"
import { formatCount } from "@/lib/ui/campsite-format"
import type { ForumTopicListItem } from "@/lib/services/forum"

/** Konu listesi satırları. `showCategory`: kategori dışı listelerde (ana sayfa) kategori adı da yazılır. */
export function TopicList({ items, showCategory = false }: { items: ForumTopicListItem[]; showCategory?: boolean }) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {items.map((t) => (
        <li key={t.id} className="relative flex items-start justify-between gap-3 p-3.5 transition-colors duration-150 hover:bg-accent/40 active:bg-accent/70">
          <div className="min-w-0">
            <h3 className="font-display text-[1.0625rem] leading-snug font-semibold">
              <Link
                href={`/forum/${t.categorySlug}/${t.slug}`}
                className="break-words outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
              >
                {t.title}
              </Link>
            </h3>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
              {t.pinned ? (
                <span className="inline-flex items-center gap-1 font-medium text-primary">
                  <Pin aria-hidden="true" className="size-3.5" />
                  Sabitlenmiş
                </span>
              ) : null}
              {t.locked ? (
                <span className="inline-flex items-center gap-1">
                  <Lock aria-hidden="true" className="size-3.5" />
                  Kilitli
                </span>
              ) : null}
              {showCategory ? <span>{t.categoryName}</span> : null}
              <AuthorName username={t.author.username} name={t.author.displayName || t.author.username} className="relative z-10" />
              <span>
                son ileti <RelativeTime iso={t.lastPostAt} />
              </span>
              {t.campsite ? (
                <span className="inline-flex items-center gap-1">
                  <MapPin aria-hidden="true" className="size-3.5" />
                  {t.campsite.name}
                </span>
              ) : null}
            </p>
          </div>
          <span className="shrink-0 pt-0.5 text-sm whitespace-nowrap text-muted-foreground tabular-nums">
            {formatCount(t.replyCount)}
            <span className="sr-only"> yanıt</span>
            <span aria-hidden="true"> yanıt</span>
          </span>
        </li>
      ))}
    </ul>
  )
}
