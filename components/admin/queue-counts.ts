import "server-only"
import { cache } from "react"

import type { AuthzUser } from "@/lib/authz"
import { getQueueCounts } from "@/lib/services/admin/stats"

// İstek başına tek sorgu: kabuk (menü rozetleri) ve pano aynı sonucu paylaşır.
const holder = cache(() => ({ p: null as ReturnType<typeof getQueueCounts> | null }))

export function queueCounts(viewer: AuthzUser) {
  const h = holder()
  return (h.p ??= getQueueCounts(viewer))
}
