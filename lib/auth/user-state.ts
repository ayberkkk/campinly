import { isSuspended } from "@/lib/authz"
import { SUPPORT_EMAIL } from "@/lib/contact"

export type LoginBlock = "deleted" | "suspended" | null

export function loginBlock(user: { status: "ACTIVE" | "SUSPENDED" | "DELETED"; suspendedUntil: Date | null }): LoginBlock {
  if (user.status === "DELETED") return "deleted"
  if (isSuspended(user)) return "suspended"
  return null
}

export function suspendedMessage(until: Date | null): string {
  if (!until) return `Hesabın askıya alındı. Ayrıntılar için ${SUPPORT_EMAIL} adresine yaz.`
  const d = new Intl.DateTimeFormat("tr-TR", { dateStyle: "long" }).format(until)
  return `Hesabın ${d} tarihine kadar askıya alındı.`
}
