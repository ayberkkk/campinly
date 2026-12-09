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

/**
 * Rozet levhası: patika işareti dilinde. Yeşil zemin, ortada beyaz bant, bantta simge.
 * Kazanılmamışsa soluk (yalnızca /hesap'ta gösterilir).
 */
export function BadgePlaque({ icon, earned = true, className }: { icon: string; earned?: boolean; className?: string }) {
  const Icon = ICONS[icon] ?? Award
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid h-12 w-9 shrink-0 place-items-center overflow-hidden rounded-[7px]",
        earned ? "bg-primary" : "bg-muted ring-1 ring-inset ring-border",
        className
      )}
    >
      <span className={cn("grid h-7 w-full place-items-center", earned ? "bg-background" : "bg-card/70")}>
        <Icon className={cn("size-[1.125rem]", earned ? "text-primary" : "text-muted-foreground/70")} strokeWidth={2} />
      </span>
    </span>
  )
}

export type BadgeView = { code: string; name: string; description: string; icon: string }

/** Profilde: yalnızca kazanılanlar. Ad görünür, açıklama başlık ve ekran okuyucu için. */
export function BadgeChip({ badge }: { badge: BadgeView }) {
  return (
    <li className="flex items-center gap-3 rounded-xl border bg-card p-3" title={badge.description}>
      <BadgePlaque icon={badge.icon} />
      <div className="min-w-0">
        <p className="font-semibold leading-tight">{badge.name}</p>
        <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{badge.description}</p>
      </div>
    </li>
  )
}
