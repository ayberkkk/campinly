import { notFound } from "next/navigation"
import { connection } from "next/server"

import { auth } from "@/auth"
import { AdminShell } from "@/components/admin/admin-shell"
import { isModerator } from "@/lib/authz"
import { getLiveActor } from "@/lib/services/admin/actor"
import { countPendingClaims } from "@/lib/services/admin/campsite-claims"
import { countPendingEdits } from "@/lib/services/admin/campsite-edits"
import { countPendingSuggestions } from "@/lib/services/admin/suggestions"
import { queueCounts } from "@/components/admin/queue-counts"

/** Oturuma bağlı yönetim çerçevesi: istek zamanında çözülür (layout'ta Suspense içinde). Moderatör değilse 404 (proxy asıl kapı). */
export async function AdminChrome({ children }: { children: React.ReactNode }) {
  await connection()
  const user = (await auth())?.user
  // Rol/askı anlık DB'den (JWT ≤5 dk bayat olabilir)
  const viewer = user?.id ? await getLiveActor() : null
  if (!user || !viewer || !isModerator(viewer)) notFound()
  const role = viewer.role === "ADMIN" ? "ADMIN" : "MODERATOR"
  const [q, suggestions, edits, claims] = await Promise.all([queueCounts(viewer).catch(() => null), countPendingSuggestions(viewer).catch(() => 0), countPendingEdits(viewer).catch(() => 0), countPendingClaims(viewer).catch(() => 0)])
  return (
    <AdminShell
      user={{ name: user.name ?? user.username ?? "Yönetici", image: user.image ?? null, role }}
      counts={q ? { reports: q.openReportTargets, photos: q.pendingPhotos, suggestions, edits, claims } : undefined}
    >
      {children}
    </AdminShell>
  )
}

export function AdminChromeFallback() {
  return (
    <div data-admin-page className="flex min-h-dvh flex-1" aria-hidden="true">
      <div className="hidden w-64 shrink-0 border-r bg-sidebar lg:block" />
      <div className="flex-1">
        <div className="h-14 border-b" />
        <div className="mx-auto max-w-6xl space-y-4 px-5 py-8">
          <div className="h-9 w-56 animate-pulse rounded-lg bg-muted" />
          <div className="h-40 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    </div>
  )
}
