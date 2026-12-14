import { Suspense } from "react"
import { Quote } from "lucide-react"

import { initialOf } from "@/components/forum/format"
import { AuthorName, TeamBadge } from "@/components/profile/author-link"
import { RelativeTime } from "@/components/forum/relative-time"
import { Markdown } from "@/components/forum/markdown"
import { PostActions } from "@/components/forum/post-actions"
import { PostPhotos } from "@/components/forum/post-photos"
import { LikeCount } from "@/components/forum/post-buttons"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { isDeletedAuthorUsername } from "@/lib/content/deleted-author"
import { plainExcerpt, type ForumPostItem } from "@/lib/services/forum"
import { cn } from "@/lib/utils"

/** İleti: avatar balonun dışında (dar ekranda içinde), açılış iletisi daha iri ve belirgin. `opUsername`: konuyu açan. */
export function PostCard({
  post,
  topic,
  pagePostIds,
  path,
  opUsername,
}: {
  post: ForumPostItem
  topic: { id: string; locked: boolean; title: string }
  pagePostIds: string[]
  path: string
  opUsername: string
}) {
  const name = post.author.displayName || post.author.username
  const isOp = post.author.username === opUsername && !isDeletedAuthorUsername(opUsername)
  const q = post.quoted
  return (
    <li id={`g-${post.id}`} className="group/post relative scroll-mt-24 sm:grid sm:grid-cols-[2.75rem_minmax(0,1fr)] sm:gap-3">
      <Avatar className="absolute top-4 left-4 size-10 after:border-0 sm:relative sm:top-3 sm:left-0 sm:size-11">
        {post.author.image ? <AvatarImage src={post.author.image} alt="" /> : null}
        <AvatarFallback className={cn("font-semibold", post.isFirstPost ? "bg-(--forum-ink) text-white" : "bg-card text-foreground")}>{initialOf(name)}</AvatarFallback>
      </Avatar>
      <article
        aria-label={`${name} yazdı`}
        className={cn(
          "min-w-0 rounded-2xl bg-card p-4 group-target/post:ring-3 group-target/post:ring-ember sm:rounded-tl-md sm:px-6 sm:py-5",
          post.isFirstPost && "sm:pb-6"
        )}
      >
        <div className="flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-13 sm:min-h-0 sm:pl-0">
          <p className="font-semibold break-words">
            <AuthorName username={post.author.username} name={name} />
          </p>
          <TeamBadge username={post.author.username} />
          {isOp ? <span className="rounded-full bg-ember/35 px-2 py-0.5 text-xs font-semibold text-ember-foreground">Konuyu açan</span> : null}
          <p className="text-sm text-muted-foreground">
            <a href={`#g-${post.id}`} className="underline-offset-4 hover:underline">
              <RelativeTime iso={post.createdAt} withTime />
            </a>
            {post.editedAt ? <span>, düzenlendi</span> : null}
          </p>
        </div>

        {q ? (
          "removed" in q ? (
            <p className="mt-3 flex items-center gap-2 rounded-xl bg-(--forum-ground) px-4 py-3 text-sm text-muted-foreground">
              <Quote aria-hidden="true" className="size-4 shrink-0" />
              Bu ileti kaldırıldı.
            </p>
          ) : (
            <blockquote className="mt-3 rounded-xl bg-(--forum-ground) px-4 py-3 text-sm break-words">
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

        <Markdown className={cn("mt-3", post.isFirstPost && "sm:text-[1.1875rem]")}>{post.body}</Markdown>
        <PostPhotos photos={post.photos} authorName={name} />

        <div className="mt-3">
          <Suspense fallback={<LikeCount count={post.likeCount} />}>
            <PostActions
              post={{ id: post.id, authorId: post.authorId, authorName: name, likeCount: post.likeCount, isFirstPost: post.isFirstPost, body: post.body, excerpt: plainExcerpt(post.body, 120) }}
              topic={topic}
              pagePostIds={pagePostIds}
              path={path}
            />
          </Suspense>
        </div>
      </article>
    </li>
  )
}
