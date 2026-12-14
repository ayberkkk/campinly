import Link from "next/link"

import { isTeamUsername } from "@/lib/content/team"
import { cn } from "@/lib/utils"

/** forum.ts'teki silinmiş üye yer tutucusu: bağlanmaz. */
const DELETED_USERNAME = "silinmis-uye"

/** Yazar adı: üyenin herkese açık profiline bağlanır; silinmiş üye düz metin kalır. */
export function AuthorName({ username, name, className }: { username: string; name: string; className?: string }) {
  if (username === DELETED_USERNAME) return <span className={className}>{name}</span>
  return (
    <Link
      href={`/u/${username}`}
      className={cn("rounded-sm outline-none underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50", className)}
    >
      {name}
    </Link>
  )
}

/** Campinly Ekibi hesabının iletilerinde, yazanın üye değil site olduğu açıkça görünsün. */
export function TeamBadge({ username }: { username: string }) {
  if (!isTeamUsername(username)) return null
  return <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">Resmî hesap</span>
}
