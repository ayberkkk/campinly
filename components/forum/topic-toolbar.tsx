import { SubscribeButton, TopicFlagButton } from "@/components/forum/topic-buttons"
import { getForumViewer, getForumViewerState } from "@/components/forum/viewer"
import { can } from "@/lib/authz"

/** Konu başlığı altındaki kişiye özel düğmeler: takip (üye) ve sabitle/kilitle (moderatör). */
export async function TopicToolbar({ topicId, pinned, locked, postIds }: { topicId: string; pinned: boolean; locked: boolean; postIds: string[] }) {
  const viewer = await getForumViewer()
  if (!viewer) return null
  const canSubscribe = can(viewer, "forum.like")
  const canPin = can(viewer, "topic.pin")
  const canLock = can(viewer, "topic.lock")
  if (!canSubscribe && !canPin && !canLock) return null
  const subscribed = canSubscribe ? (await getForumViewerState(viewer.id, topicId, postIds.join(","))).subscribed : false
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {canSubscribe ? <SubscribeButton topicId={topicId} initialOn={subscribed} /> : null}
      {canPin ? <TopicFlagButton topicId={topicId} flag="pinned" on={!pinned} /> : null}
      {canLock ? <TopicFlagButton topicId={topicId} flag="locked" on={!locked} /> : null}
    </div>
  )
}
