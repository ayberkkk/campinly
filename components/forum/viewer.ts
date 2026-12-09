import { connection } from "next/server"
import { cache } from "react"

import { auth } from "@/auth"
import type { AuthzUser } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { getViewerForumState } from "@/lib/services/forum"

/** İstek başına bir kez: oturum (konudaki tüm parçalar aynı sonucu paylaşır). */
export const getForumViewer = cache(async (): Promise<AuthzUser | null> => {
  await connection()
  return toAuthzUser((await auth())?.user)
})

/** İstek başına bir kez: bu sayfadaki iletiler için beğeniler + takip durumu (anahtar: kimlik listesi). */
export const getForumViewerState = cache(async (userId: string, topicId: string, idsKey: string) =>
  getViewerForumState(userId, topicId, idsKey ? idsKey.split(",") : [])
)
