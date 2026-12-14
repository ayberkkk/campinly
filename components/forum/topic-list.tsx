import Link from "next/link"
import { Lock, MapPin, MessageCircle, Pin } from "lucide-react"

import { CategoryTile } from "@/components/forum/category-tile"
import { initialOf } from "@/components/forum/format"
import { RelativeTime } from "@/components/forum/relative-time"
import { AuthorName, TeamBadge } from "@/components/profile/author-link"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import type { ForumTopicListItem } from "@/lib/services/forum"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/**
 * Konu akışı. Satırın tamamı konuya gider (kaplama bağlantı); yazar ve kamp alanı bağlantıları üstte kalır.
 * `showCategory`: kategori dışı listelerde kategori de yazılır. Başlıklar h3'tür; sayfa üstte bir h2 vermelidir.
 */
export function TopicList({ items, showCategory = false }: { items: ForumTopicListItem[]; showCategory?: boolean }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((t) => {
        const name = t.author.displayName || t.author.username
        return (
          <li
            key={t.id}
            className="relative flex items-start gap-3 rounded-2xl bg-card p-4 transition-[background-color,scale] duration-150 ease-out-strong has-[h3_a:active]:scale-[0.995] sm:gap-4 sm:p-5 [@media(hover:hover)]:hover:bg-[oklch(0.985_0.012_155)]"
          >
            {/* Dar ekranda yazar adı alt satırda zaten yazılı; avatar yer açmak için gizlenir */}
            <Avatar className="mt-0.5 hidden size-11 sm:flex">
              {t.author.image ? <AvatarImage src={t.author.image} alt="" /> : null}
              <AvatarFallback className="bg-accent font-semibold text-accent-foreground">{initialOf(name)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-[1.1875rem] leading-snug font-semibold text-pretty">
                <Link
                  href={`/forum/${t.categorySlug}/${t.slug}`}
                  className="break-words outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
                >
                  {t.title}
                </Link>
              </h3>
              {t.excerpt ? <p className="mt-1 line-clamp-2 max-w-[68ch] text-[0.9375rem] text-muted-foreground">{t.excerpt}</p> : null}
              <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                {t.pinned ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-primary">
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
                {showCategory ? (
                  <span className="inline-flex items-center gap-1.5 text-foreground">
                    <CategoryTile slug={t.categorySlug} className="size-5 rounded" />
                    {t.categoryName}
                  </span>
                ) : null}
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <AuthorName username={t.author.username} name={name} />
                  <TeamBadge username={t.author.username} />
                </span>
                <span>
                  son ileti <RelativeTime iso={t.lastPostAt} />
                </span>
                {t.campsite ? (
                  <Link
                    href={`/kamp/${t.campsite.slug}`}
                    className="relative z-10 inline-flex items-center gap-1 rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <MapPin aria-hidden="true" className="size-3.5" />
                    {t.campsite.name}
                  </Link>
                ) : null}
              </div>
            </div>
            {t.cover ? (
              <span className="relative block size-16 shrink-0 overflow-hidden rounded-xl bg-muted sm:size-20">
                {/* eslint-disable-next-line @next/next/no-img-element -- hazır küçük WebP */}
                <img src={t.cover.thumbUrl} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                {t.cover.count > 1 ? (
                  <span className="absolute right-1 bottom-1 rounded-full bg-black/75 px-1.5 text-xs font-semibold text-white tabular-nums">
                    {t.cover.count}
                    <span className="sr-only"> fotoğraf</span>
                  </span>
                ) : null}
              </span>
            ) : null}
            <span
              className={cn(
                "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-semibold tabular-nums",
                t.replyCount > 0 ? "bg-accent text-accent-foreground" : "bg-ember/35 text-ember-foreground"
              )}
            >
              <MessageCircle aria-hidden="true" className="size-4" />
              {formatCount(t.replyCount)}
              <span className="sr-only"> yanıt</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
