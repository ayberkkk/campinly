import Link from "next/link"
import { ArrowRight, MessageSquare } from "lucide-react"

import { RelativeTime } from "@/components/forum/relative-time"
import type { LandingContent } from "@/content/landing"
import { listLatestTopics } from "@/lib/services/forum"
import { formatCount } from "@/lib/ui/campsite-format"
import { cn } from "@/lib/utils"

/** Topluluk bölümünün sağı: forumun son konuları konuşma balonu olarak (önbellekli liste), göreli zaman istemcide. */
export async function ForumLatest({ c }: { c: LandingContent["forum"] }) {
  let topics: Awaited<ReturnType<typeof listLatestTopics>> = []
  try {
    topics = await listLatestTopics(3)
  } catch {
    topics = []
  }
  return (
    <div role="region" aria-label={c.panelLabel} className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h3 className="font-display text-xl font-semibold">{c.heading}</h3>
        <Link href={c.allLink.href} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-sm font-semibold text-ember underline decoration-ember/50 underline-offset-4 outline-none hover:decoration-ember focus-visible:ring-3 focus-visible:ring-ember">
          {c.allLink.label}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {topics.length === 0 ? (
        <div className="mt-3 flex flex-col items-start gap-2 rounded-3xl rounded-bl-md bg-card p-5 text-foreground">
          <p>{c.emptyBody}</p>
          <Link href={c.emptyLink.href} className="prose-link inline-flex min-h-11 items-center">
            {c.emptyLink.label}
          </Link>
        </div>
      ) : (
        <ol className="mt-3 flex flex-col gap-3.5">
          {topics.map((t, i) => (
            <li key={t.id} className={BUBBLE_SIDE[i % 2]}>
              <Link
                href={`/forum/${t.categorySlug}/${t.slug}`}
                className={cn("block rounded-3xl bg-card px-5 py-4 text-foreground outline-none transition-[scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ember active:scale-[0.985]", i % 2 ? "rounded-br-md" : "rounded-bl-md")}
              >
                <span className="block text-sm font-semibold text-primary">{t.categoryName}</span>
                <span className="mt-0.5 block font-display text-xl leading-snug font-semibold text-pretty">{t.title}</span>
                <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                  <span className="truncate">{t.author.displayName}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <MessageSquare aria-hidden="true" className="size-3.5" />
                    {t.replyCount > 0 ? `${formatCount(t.replyCount)} ${c.replies}` : c.noReplies}
                  </span>
                  <RelativeTime iso={t.lastPostAt} />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/** Balonlar sohbet gibi sağa sola yaslanır */
const BUBBLE_SIDE = ["mr-6 sm:mr-16", "ml-6 sm:ml-16"]

export function ForumLatestSkeleton({ c }: { c: LandingContent["forum"] }) {
  return (
    <div aria-hidden="true">
      <h3 className="flex h-11 items-center font-display text-xl font-semibold">{c.heading}</h3>
      <div className="mt-3 flex flex-col gap-3.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn("h-[7.25rem] rounded-3xl bg-card/25", BUBBLE_SIDE[i % 2])} />
        ))}
      </div>
    </div>
  )
}
