import Link from "next/link"
import { connection } from "next/server"
import { cache } from "react"

import { auth } from "@/auth"
import { DeleteReplyButton, HelpfulButton, HelpfulCount, ReplyComposer, ReportButton } from "@/components/campsite/review-social-buttons"
import { can, type AuthzUser } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { getViewerHelpful } from "@/lib/services/review-social"

/** İstek başına bir kez: oturum (her yorum kartı aynı sonucu paylaşır). */
const getViewer = cache(async (): Promise<AuthzUser | null> => {
  await connection()
  return toAuthzUser((await auth())?.user)
})

/** İstek başına bir kez: sayfadaki tüm yorumlar için faydalı oyları (anahtar: kimlik listesi). */
const getHelpfulSet = cache(async (userId: string, idsKey: string) => getViewerHelpful(userId, idsKey ? idsKey.split(",") : []))

type ReviewLite = { id: string; authorId: string; helpfulCount: number; authorName: string }

/** Yorum altındaki eylemler (kişiye özel; önbellekli sayfada Suspense ile akar). */
export async function ReviewActions({ review, pageReviewIds, slug }: { review: ReviewLite; pageReviewIds: string[]; slug: string }) {
  const viewer = await getViewer()
  if (!viewer) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <HelpfulCount count={review.helpfulCount} />
        <Link href={`/giris?callbackUrl=${encodeURIComponent(`/kamp/${slug}#yorum-baslik`)}`} className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
          Yanıtlamak ya da oy vermek için giriş yap
        </Link>
      </div>
    )
  }
  const own = review.authorId === viewer.id
  const helpful = can(viewer, "review.vote") && !own ? await getHelpfulSet(viewer.id, pageReviewIds.join(",")) : null
  return (
    <div className="-ml-3 flex flex-wrap items-center gap-x-1">
      {helpful ? (
        <HelpfulButton reviewId={review.id} initialOn={helpful.has(review.id)} initialCount={review.helpfulCount} />
      ) : (
        <span className="pl-3 pr-2">
          <HelpfulCount count={review.helpfulCount} />
        </span>
      )}
      {can(viewer, "review.reply") ? <ReplyComposer reviewId={review.id} authorName={review.authorName} /> : null}
      {!own && can(viewer, "report.create") ? <ReportButton targetType="REVIEW" targetId={review.id} /> : null}
    </div>
  )
}

/** Yanıtın yanındaki küçük eylemler: sahibi/moderatör silebilir, başkaları şikâyet edebilir. */
export async function ReplyActions({ replyId, authorId }: { replyId: string; authorId: string }) {
  const viewer = await getViewer()
  if (!viewer) return null
  const canDelete = can(viewer, "review.delete", { ownerId: authorId })
  const canReport = authorId !== viewer.id && can(viewer, "report.create")
  if (!canDelete && !canReport) return null
  return (
    <div className="-ml-2 flex flex-wrap items-center">
      {canDelete ? <DeleteReplyButton replyId={replyId} /> : null}
      {canReport ? <ReportButton targetType="REVIEW_REPLY" targetId={replyId} small /> : null}
    </div>
  )
}
