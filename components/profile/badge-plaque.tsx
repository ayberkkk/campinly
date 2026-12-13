import { Award, Camera, Map, MessageCirclePlus, MessageSquare, MessagesSquare, Tent, Users, type LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/** `icon` alanı badges.ts'teki lucide adıdır (kebab-case); tanımsız ad genel rozet simgesine düşer. */
const ICONS: Record<string, LucideIcon> = {
  "message-square": MessageSquare,
  "messages-square": MessagesSquare,
  camera: Camera,
  tent: Tent,
  map: Map,
  "message-circle-plus": MessageCirclePlus,
  users: Users,
}

/** Rozet: dolu yeşil kare, site işaretinin sarısında simge. Kazanılmamışsa soluk (yalnızca /hesap'ta gösterilir). */
export function BadgePlaque({ icon, earned = true, className }: { icon: string; earned?: boolean; className?: string }) {
  const Icon = ICONS[icon] ?? Award
  return (
    <span aria-hidden="true" className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", earned ? "bg-primary text-ember" : "bg-foreground/[0.06] text-muted-foreground/70", className)}>
      <Icon className="size-[1.375rem]" strokeWidth={2} />
    </span>
  )
}

export type BadgeView = { code: string; name: string; description: string; icon: string }

/** Profilde: yalnızca kazanılanlar. Ad görünür, açıklama başlık ve ekran okuyucu için. */
export function BadgeChip({ badge }: { badge: BadgeView }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3">
      <BadgePlaque icon={badge.icon} />
      <div className="min-w-0">
        <p className="font-semibold leading-tight">{badge.name}</p>
        <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{badge.description}</p>
      </div>
    </li>
  )
}
