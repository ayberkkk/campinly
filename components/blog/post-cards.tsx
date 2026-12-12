import Image from "next/image"
import Link from "next/link"

import type { BlogCard } from "@/lib/services/blog"
import { cn } from "@/lib/utils"

const day = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Istanbul" })
export const formatBlogDay = (iso: string) => day.format(new Date(iso))

/** Başlıktaki bağlantı kartın tamamını kaplar */
const cover = "rounded-sm outline-none after:absolute after:inset-0 after:rounded-3xl focus-visible:after:ring-3 focus-visible:after:ring-ring/60"
const zoom = "object-cover transition-[scale] duration-300 ease-out-strong motion-reduce:transition-none [@media(hover:hover)]:group-hover/yazi:scale-[1.03] motion-reduce:group-hover/yazi:scale-100"
const hover = "underline decoration-transparent decoration-[0.06em] underline-offset-[0.14em] transition-[text-decoration-color] duration-150 group-hover/yazi:decoration-ember"

function Meta({ post }: { post: BlogCard }) {
  return (
    <p className="flex flex-wrap gap-x-3 text-[0.9375rem] text-muted-foreground">
      <span className="font-semibold text-primary">{post.topic.name}</span>
      <time dateTime={post.publishedAt}>{formatBlogDay(post.publishedAt)}</time>
    </p>
  )
}

type Level = "h2" | "h3"

/** Öne çıkan yazı: büyük fotoğraf, büyük başlık, özet */
function PostLead({ post, as: H = "h2", priority }: { post: BlogCard; as?: Level; priority?: boolean }) {
  return (
    <article className="group/yazi relative">
      <div className="relative aspect-[3/2] overflow-hidden rounded-3xl bg-secondary">
        <Image src={post.coverUrl} alt={post.coverAlt} fill priority={priority} sizes="(min-width: 1152px) 600px, (min-width: 1024px) 52vw, 100vw" className={zoom} />
      </div>
      <div className="mt-5">
        <Meta post={post} />
        <H className="mt-1.5 max-w-[22ch] font-display text-[clamp(1.75rem,1.3rem+1.8vw,2.625rem)] leading-[1.1] font-bold tracking-[-0.022em] text-balance">
          <Link href={`/blog/${post.slug}`} className={cn(cover, hover)}>
            {post.title}
          </Link>
        </H>
        <p className="mt-2.5 max-w-[56ch] text-lg text-pretty text-muted-foreground">{post.excerpt}</p>
      </div>
    </article>
  )
}

/** Yan sütundaki yazı: solda kare fotoğraf, sağda başlık */
function PostRow({ post, as: H = "h2" }: { post: BlogCard; as?: Level }) {
  return (
    <article className="group/yazi relative grid grid-cols-[6.5rem_1fr] items-center gap-4 sm:grid-cols-[11rem_1fr] sm:gap-6">
      <div className="relative aspect-square overflow-hidden rounded-3xl bg-secondary">
        <Image src={post.coverUrl} alt={post.coverAlt} fill sizes="(min-width: 640px) 176px, 104px" className={zoom} />
      </div>
      <div className="min-w-0">
        <Meta post={post} />
        <H className="mt-1 font-display text-xl leading-snug font-bold tracking-[-0.015em] text-balance sm:text-2xl sm:leading-[1.2]">
          <Link href={`/blog/${post.slug}`} className={cn(cover, hover)}>
            {post.title}
          </Link>
        </H>
      </div>
    </article>
  )
}

/** Izgaradaki yazı */
export function PostTile({ post, as: H = "h2" }: { post: BlogCard; as?: Level }) {
  return (
    <article className="group/yazi relative">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-secondary">
        <Image src={post.coverUrl} alt={post.coverAlt} fill sizes="(min-width: 1152px) 352px, (min-width: 640px) 45vw, 100vw" className={zoom} />
      </div>
      <div className="mt-4">
        <Meta post={post} />
        <H className="mt-1 font-display text-xl leading-snug font-bold tracking-[-0.015em] text-balance">
          <Link href={`/blog/${post.slug}`} className={cn(cover, hover)}>
            {post.title}
          </Link>
        </H>
        <p className="mt-1.5 line-clamp-3 text-pretty text-muted-foreground">{post.excerpt}</p>
      </div>
    </article>
  )
}

/** Bir büyük, iki sıra yazı, gerisi ızgara. Liste, konu sayfası ve ana sayfa aynı düzeni kullanır. */
export function PostMosaic({ posts, as = "h2", priority }: { posts: BlogCard[]; as?: Level; priority?: boolean }) {
  const [lead, ...others] = posts
  if (!lead) return null
  const rows = others.slice(0, 2)
  const rest = others.slice(2)
  return (
    <>
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-[1.15fr_1fr]">
        <PostLead post={lead} as={as} priority={priority} />
        {rows.length > 0 ? (
          <div className="flex flex-col gap-6 sm:gap-8">
            {rows.map((p) => (
              <PostRow key={p.slug} post={p} as={as} />
            ))}
          </div>
        ) : null}
      </div>
      {rest.length > 0 ? (
        <div className="mt-14 grid gap-x-8 gap-y-12 sm:grid-cols-2 md:mt-20 lg:grid-cols-3">
          {rest.map((p) => (
            <PostTile key={p.slug} post={p} as={as} />
          ))}
        </div>
      ) : null}
    </>
  )
}
