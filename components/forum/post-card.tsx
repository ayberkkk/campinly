import { Suspense } from "react"
import { Quote } from "lucide-react"

import { initialOf } from "@/components/forum/format"
import { AuthorName } from "@/components/profile/author-link"
import { RelativeTime } from "@/components/forum/relative-time"
import { Markdown } from "@/components/forum/markdown"
import { PostActions } from "@/components/forum/post-actions"
import { LikeCount } from "@/components/forum/post-buttons"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { plainExcerpt, type ForumPostItem } from "@/lib/services/forum"
import { cn } from "@/lib/utils"

export function PostCard({
  post,
  topic,
  pagePostIds,
  path,
}: {
  post: ForumPostItem
  topic: { id: string; locked: boolean; title: string }
  pagePostIds: string[]
  path: string
}) {
  const name = post.author.displayName || post.author.username
  const q = post.quoted
  return (
    <li id={`g-${post.id}`} className={cn("scroll-mt-20 rounded-xl border bg-card p-4 target:border-primary target:ring-2 target:ring-primary/20", post.isFirstPost && "border-primary/30")}>
      <div className="flex items-start gap-3">
        <Avatar className="size-10">
          {post.author.image ? <AvatarImage src={post.author.image} alt="" /> : null}
          <AvatarFallback className="bg-secondary font-semibold text-secondary-foreground">{initialOf(name)}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words">
            <AuthorName username={post.author.username} name={name} />
          </p>
          <p className="text-sm text-muted-foreground">
            <a href={`#g-${post.id}`} className="underline-offset-4 hover:underline">
              <RelativeTime iso={post.createdAt} withTime />
            </a>
            {post.editedAt ? (
              <>
                {" · "}
                <span>düzenlendi</span>
              </>
            ) : null}
          </p>
        </div>
      </div>

      {q ? (
        "removed" in q ? (
          <p className="mt-3 flex items-center gap-2 rounded-lg border bg-secondary/50 px-3 py-2 text-sm text-muted-foreground"><Quote aria-hidden="true" className="size-4 shrink-0" />Bu ileti kaldırıldı.</p>
        ) : (
          <blockquote className="mt-3 rounded-lg border bg-secondary/50 px-3 py-2 text-sm break-words">
            <p className="flex items-center gap-2 font-semibold">
              <Quote aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <a href={`#g-${q.id}`} className="underline-offset-4 hover:underline">
                {q.author.displayName || q.author.username} yazdı
              </a>
            </p>
            <p className="mt-0.5 text-muted-foreground">{q.excerpt}</p>
          </blockquote>
        )
      ) : null}

      <Markdown className="mt-3">{post.body}</Markdown>

      <div className="mt-2">
        <Suspense fallback={<LikeCount count={post.likeCount} />}>
          <PostActions
            post={{ id: post.id, authorId: post.authorId, authorName: name, likeCount: post.likeCount, isFirstPost: post.isFirstPost, body: post.body, excerpt: plainExcerpt(post.body, 120) }}
            topic={topic}
            pagePostIds={pagePostIds}
            path={path}
          />
        </Suspense>
      </div>
    </li>
  )
}
