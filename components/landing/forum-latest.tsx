import Link from "next/link"
import { ArrowRight, MessageSquare } from "lucide-react"

import { RelativeTime } from "@/components/forum/relative-time"
import type { LandingContent } from "@/content/landing"
import { listLatestTopics } from "@/lib/services/forum"
import { formatCount } from "@/lib/ui/campsite-format"

/** Topluluk bölümünün sağ paneli: forumun son konuları (önbellekli liste), göreli zaman istemcide. */
export async function ForumLatest({ c }: { c: LandingContent["forum"] }) {
  let topics: Awaited<ReturnType<typeof listLatestTopics>> = []
  try {
    topics = await listLatestTopics(4)
  } catch {
    topics = []
  }
  return (
    <div role="region" aria-label={c.panelLabel} className="rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-semibold">{c.heading}</h3>
          <p className="mt-1 max-w-[40ch] text-[0.9375rem] text-pretty text-muted-foreground">{c.lead}</p>
        </div>
        <Link href={c.allLink.href} className="inline-flex h-11 shrink-0 items-center gap-1.5 font-semibold text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary">
          {c.allLink.label}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
      {topics.length === 0 ? (
        <div className="mt-5 flex flex-col items-start gap-3 rounded-xl border border-dashed p-5">
          <p className="text-muted-foreground">{c.emptyBody}</p>
          <Link href={c.emptyLink.href} className="prose-link inline-flex min-h-11 items-center">
            {c.emptyLink.label}
          </Link>
        </div>
      ) : (
        <ol className="mt-3 divide-y">
          {topics.map((t) => (
            <li key={t.id}>
              <Link
                href={`/forum/${t.categorySlug}/${t.slug}`}
                className="group/topic -mx-3 flex min-h-[4.5rem] flex-col gap-1 rounded-lg px-3 py-3 outline-none transition-colors hover:bg-accent/60 focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <span className="flex items-center gap-2 text-[0.8125rem]">
                  <span className="inline-flex h-6 items-center rounded-md bg-secondary px-2 font-medium text-secondary-foreground">{t.categoryName}</span>
                </span>
                <span className="font-display text-lg leading-snug font-semibold text-balance group-hover/topic:underline group-hover/topic:underline-offset-4">{t.title}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[0.8125rem] text-muted-foreground">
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

export function ForumLatestSkeleton({ c }: { c: LandingContent["forum"] }) {
  return (
    <div aria-hidden="true" className="min-h-[26rem] rounded-2xl border bg-card p-5 md:p-6">
      <h3 className="font-display text-xl font-semibold">{c.heading}</h3>
      <div className="mt-6 space-y-5">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="space-y-2">
            <div className="h-5 w-24 rounded bg-secondary" />
            <div className="h-6 w-4/5 rounded bg-secondary" />
          </div>
        ))}
      </div>
    </div>
  )
}
