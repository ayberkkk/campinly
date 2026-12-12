import Link from "next/link"

import { ReportButton } from "@/components/campsite/review-social-buttons"
import { DeletePostButton, EditPostButton, LikeButton, LikeCount, QuoteButton } from "@/components/forum/post-buttons"
import { getForumViewer, getForumViewerState } from "@/components/forum/viewer"
import { can } from "@/lib/authz"
import type { OwnPostPhoto } from "@/lib/services/forum-photos"

export type PostActionsProps = {
  post: { id: string; authorId: string; authorName: string; likeCount: number; isFirstPost: boolean; body: string; excerpt: string }
  topic: { id: string; locked: boolean; title: string }
  pagePostIds: string[]
  /** Konu adresi (giriş sonrası dönüş için). */
  path: string
}

/** İleti altındaki eylemler (kişiye özel; önbellekli sayfada Suspense ile akar). */
export async function PostActions({ post, topic, pagePostIds, path }: PostActionsProps) {
  const viewer = await getForumViewer()
  if (!viewer) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <LikeCount count={post.likeCount} />
        <Link href={`/giris?callbackUrl=${encodeURIComponent(`${path}#g-${post.id}`)}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
          Beğenmek ya da yanıtlamak için giriş yap
        </Link>
      </div>
    )
  }
  const own = post.authorId === viewer.id
  const canLike = !own && can(viewer, "forum.like")
  const viewerState = own || canLike ? await getForumViewerState(viewer.id, topic.id, pagePostIds.join(",")) : null
  const state = canLike ? viewerState : null
  const ownPhotos = own ? (viewerState?.ownPhotos.get(post.id) ?? []) : []
  const pending = ownPhotos.filter((p) => p.pending)
  const canQuote = can(viewer, "forum.post.create", { topicLocked: topic.locked })
  const canEdit = can(viewer, "forum.post.edit", { ownerId: post.authorId })
  const canDelete = can(viewer, "forum.post.delete", { ownerId: post.authorId })
  const canReport = !own && can(viewer, "report.create")
  return (
    <>
      {pending.length > 0 ? <PendingPhotos photos={pending} /> : null}
      <div className="-ml-3 flex flex-wrap items-center gap-x-1">
      {state ? <LikeButton postId={post.id} initialOn={state.liked.has(post.id)} initialCount={post.likeCount} /> : <LikeCount count={post.likeCount} />}
      {canQuote ? <QuoteButton postId={post.id} authorName={post.authorName} excerpt={post.excerpt} /> : null}
      {canEdit ? <EditPostButton postId={post.id} initialBody={post.body} initialTitle={post.isFirstPost ? topic.title : undefined} photos={ownPhotos} /> : null}
      {canDelete ? <DeletePostButton postId={post.id} isFirstPost={post.isFirstPost} /> : null}
      {canReport ? <ReportButton targetType={post.isFirstPost ? "FORUM_TOPIC" : "FORUM_POST"} targetId={post.isFirstPost ? topic.id : post.id} /> : null}
      </div>
    </>
  )
}

/** Yeni üyenin onay bekleyen fotoğrafları: yalnızca kendisi görür. */
function PendingPhotos({ photos }: { photos: OwnPostPhoto[] }) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-3 rounded-xl bg-ember/20 p-3">
      <ul className="flex flex-wrap gap-2">
        {photos.map((p, i) => (
          <li key={p.id}>
            {/* eslint-disable-next-line @next/next/no-img-element -- hazır küçük WebP */}
            <img src={p.thumbUrl} alt={`Onay bekleyen fotoğrafın ${i + 1}`} className="size-14 rounded-lg object-cover" />
          </li>
        ))}
      </ul>
      <p className="min-w-48 flex-1 text-sm">
        {photos.length === 1 ? "Fotoğrafın" : `${photos.length} fotoğrafın`} onaydan sonra herkese görünecek. Birkaç onaylı katkın olunca fotoğrafların hemen yayınlanır.
      </p>
    </div>
  )
}
