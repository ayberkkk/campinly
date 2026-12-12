import { ShieldCheck, UserRound } from "lucide-react"

import { ROLE_LABEL } from "@/lib/admin-labels"
import { formatDay } from "@/components/forum/format"
import { StatusBadge } from "@/components/admin/status-badge"

type U = { role: "MEMBER" | "MODERATOR" | "ADMIN"; status: "ACTIVE" | "SUSPENDED" | "DELETED"; suspended: boolean; suspendedUntil: string | null }

export function RoleBadge({ role }: { role: U["role"] }) {
  return <StatusBadge tone={role === "MEMBER" ? "neutral" : "info"} icon={role === "MEMBER" ? UserRound : ShieldCheck}>{ROLE_LABEL[role]}</StatusBadge>
}

/** Üyenin giriş yöntemi: "Google", "E-posta" ya da ikisi. */
export function signInLabel(methods: readonly ("GOOGLE" | "PASSWORD")[] | undefined): string {
  return methods?.map((m) => (m === "GOOGLE" ? "Google" : "E-posta")).join(" + ") || "—"
}

/** Hesap durumu; askıda ise bitiş tarihiyle ("süresiz" ya da "12 Aralık'a kadar"). */
export function UserStatusBadge({ u }: { u: U }) {
  if (u.status === "DELETED") return <StatusBadge tone="danger">Silinmiş</StatusBadge>
  if (u.suspended) return <StatusBadge tone="warn">Askıda · {u.suspendedUntil ? `bitiş ${formatDay(u.suspendedUntil)}` : "süresiz"}</StatusBadge>
  return <StatusBadge tone="ok">Aktif</StatusBadge>
}
