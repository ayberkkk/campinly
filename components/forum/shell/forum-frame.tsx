import { Suspense, type ReactNode } from "react"
import { Layers } from "lucide-react"

import { CategoryTile } from "@/components/forum/category-tile"
import { RailLinks, RailLinksView } from "@/components/forum/shell/rail-links"
import { listCategories } from "@/lib/services/forum"
import { cn } from "@/lib/utils"

/** Forum sayfa iskeleti: solda kategori kanalları (dar ekranda yatay şerit), ortada içerik, istenirse sağda yan sütun. */
export async function ForumFrame({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  const categories = await listCategories()
  const items = [
    {
      href: "/forum",
      label: "Tüm konular",
      count: categories.reduce((n, c) => n + c.topicCount, 0),
      tile: (
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-md bg-[oklch(0.34_0.04_165)] text-white">
          <Layers className="size-4" />
        </span>
      ),
    },
    ...categories.map((c) => ({ href: `/forum/${c.slug}`, label: c.name, count: c.topicCount, tile: <CategoryTile slug={c.slug} /> })),
  ]
  return (
    <div
      className={cn(
        "px-safe mx-auto grid w-full max-w-[82rem] flex-1 grid-cols-[minmax(0,1fr)] content-start gap-x-8 gap-y-6 py-5 lg:grid-cols-[15.5rem_minmax(0,1fr)] lg:py-8",
        aside && "xl:grid-cols-[15.5rem_minmax(0,1fr)_18.5rem]"
      )}
    >
      <nav aria-label="Forum kategorileri" className="-mx-4 [--rail-bleed:1rem] lg:sticky lg:top-24 lg:mx-0 lg:self-start">
        <Suspense fallback={<RailLinksView items={items} pathname={null} />}>
          <RailLinks items={items} />
        </Suspense>
      </nav>
      <div id="forum-icerik" tabIndex={-1} className="min-w-0 scroll-mt-20 outline-none">
        {children}
      </div>
      {aside ? <aside className="min-w-0 lg:col-start-2 xl:col-start-auto">{aside}</aside> : null}
    </div>
  )
}
