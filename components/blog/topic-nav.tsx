import Link from "next/link"

import { BLOG_TOPICS } from "@/lib/content/blog"
import { listBlogPosts } from "@/lib/services/blog"
import { cn } from "@/lib/utils"

/** Konu süzgeci: gerçek bağlantılar. Yazısı olmayan konu gösterilmez (sayfası da yoktur). */
export async function TopicNav({ current }: { current?: string }) {
  const used = new Set((await listBlogPosts()).map((p) => p.topic.slug))
  const items = [
    { href: "/blog", name: "Tümü", on: !current },
    ...BLOG_TOPICS.filter((t) => used.has(t.slug)).map((t) => ({ href: `/blog/konu/${t.slug}`, name: t.name, on: t.slug === current })),
  ]
  if (items.length < 3) return null
  return (
    <nav aria-label="Blog konuları" className="mt-7">
      <ul className="flex flex-wrap gap-2">
        {items.map((t) => (
          <li key={t.href}>
            <Link
              href={t.href}
              aria-current={t.on ? "page" : undefined}
              className={cn(
                "inline-flex h-11 items-center rounded-full px-4.5 font-semibold outline-none transition-[background-color,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97]",
                t.on ? "bg-primary text-primary-foreground" : "bg-secondary hover:bg-accent"
              )}
            >
              {t.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
