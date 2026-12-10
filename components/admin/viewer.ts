import "server-only"
import { notFound } from "next/navigation"
import { connection } from "next/server"

import { can, isModerator, type Action, type AuthzUser } from "@/lib/authz"
import { getLiveActor } from "@/lib/services/admin/actor"

/** Yönetim sayfalarının görüntüleyeni: istek zamanında, rol DB'den. Yetkisizse 404 (proxy asıl kapı, bu ikinci kat). */
export async function requireViewer(action?: Action): Promise<AuthzUser> {
  await connection()
  const viewer = await getLiveActor()
  if (!viewer || !isModerator(viewer) || (action && !can(viewer, action))) notFound()
  return viewer
}

export function pageParam(v: string | string[] | undefined): number {
  const n = Number.parseInt(Array.isArray(v) ? (v[0] ?? "") : (v ?? ""), 10)
  return Number.isFinite(n) && n >= 1 ? n : 1
}

export function oneOf<T extends string>(v: string | string[] | undefined, allowed: readonly T[]): T | undefined {
  const s = Array.isArray(v) ? v[0] : v
  return allowed.find((a) => a === s)
}

export function textParam(v: string | string[] | undefined, max = 80): string | undefined {
  const s = (Array.isArray(v) ? v[0] : v)?.trim().slice(0, max)
  return s ? s : undefined
}
