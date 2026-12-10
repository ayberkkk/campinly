import "server-only"
import { assertCan, type AuthzUser } from "@/lib/authz"
import { prisma } from "@/lib/db"

/** OSM içe aktarma geçmişi ve özeti (aşama f, dilim 2; yalnızca admin: `campsite.merge`). Çalıştırma komutu: OSM_IMPORT_COMMAND (admin-labels). */

export type OsmRunRow = {
  id: string
  startedAt: string
  finishedAt: string | null
  status: "RUNNING" | "SUCCESS" | "FAILED"
  fetched: number
  created: number
  updated: number
  unchanged: number
  skipped: number
  markedMissing: number
  /** FAILED ise ilk hata iletisi (≤200 karakter). */
  error: string | null
}
export type OsmSummary = {
  runs: OsmRunRow[]
  lastSuccess: OsmRunRow | null
  /** Yayında olup OSM'de kayıp işaretli kamp sayısı. */
  missingPublished: number
  /** En az bir alanı kilitli kamp sayısı. */
  lockedCamps: number
  osmCamps: number
}

export async function getOsmSummary(viewer: AuthzUser, limit = 20): Promise<OsmSummary> {
  assertCan(viewer, "osm.import")
  const [rows, missingPublished, lockedCamps, osmCamps] = await Promise.all([
    prisma.osmImportRun.findMany({ orderBy: { startedAt: "desc" }, take: Math.min(Math.max(limit, 1), 100) }),
    prisma.campsite.count({ where: { status: "PUBLISHED", osmMissingSince: { not: null } } }),
    prisma.campsite.count({ where: { lockedFields: { isEmpty: false } } }),
    prisma.campsite.count({ where: { source: "OSM" } }),
  ])
  const runs = rows.map((r): OsmRunRow => {
    const e = r.errors as { errors?: unknown[] } | null
    const first = r.status === "FAILED" && Array.isArray(e?.errors) && e.errors.length ? String(e.errors.at(-1)).slice(0, 200) : null
    return {
      id: r.id, startedAt: r.startedAt.toISOString(), finishedAt: r.finishedAt?.toISOString() ?? null, status: r.status,
      fetched: r.fetched, created: r.created, updated: r.updated, unchanged: r.unchanged, skipped: r.skipped, markedMissing: r.markedMissing, error: first,
    }
  })
  return { runs, lastSuccess: runs.find((r) => r.status === "SUCCESS") ?? null, missingPublished, lockedCamps, osmCamps }
}
