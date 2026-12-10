import { CircleCheck, CircleSlash, EyeOff, Hourglass, TriangleAlert, type LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/** Durum rozeti: renk + metin + simge (yalnızca renge dayanmaz). */
export type StatusTone = "ok" | "warn" | "danger" | "neutral" | "info"

const TONES: Record<StatusTone, { cls: string; icon: LucideIcon }> = {
  ok: { cls: "bg-primary/10 text-primary", icon: CircleCheck },
  warn: { cls: "bg-ember/30 text-ember-foreground", icon: Hourglass },
  danger: { cls: "bg-destructive/10 text-destructive", icon: TriangleAlert },
  neutral: { cls: "bg-muted text-muted-foreground", icon: EyeOff },
  info: { cls: "bg-water/10 text-water", icon: CircleSlash },
}

export function StatusBadge({ tone = "neutral", icon, children, className }: { tone?: StatusTone; icon?: LucideIcon; children: React.ReactNode; className?: string }) {
  const t = TONES[tone]
  const Icon = icon ?? t.icon
  return (
    <span className={cn("inline-flex min-h-6 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap", t.cls, className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </span>
  )
}

/** İçerik/hesap durumları için ortak sözlük. */
export const CONTENT_STATUS: Record<string, { label: string; tone: StatusTone }> = {
  PUBLISHED: { label: "Yayında", tone: "ok" },
  PENDING: { label: "Bekliyor", tone: "warn" },
  HIDDEN: { label: "Gizli", tone: "neutral" },
  DELETED: { label: "Silinmiş", tone: "danger" },
  ACTIVE: { label: "Aktif", tone: "ok" },
  SUSPENDED: { label: "Askıda", tone: "warn" },
  OPEN: { label: "Açık", tone: "warn" },
  RESOLVED: { label: "Çözüldü", tone: "ok" },
  DISMISSED: { label: "Reddedildi", tone: "neutral" },
  MERGED: { label: "Birleştirildi", tone: "neutral" },
  REJECTED: { label: "Reddedildi", tone: "danger" },
}

export function ContentStatusBadge({ status }: { status: string }) {
  const s = CONTENT_STATUS[status] ?? { label: status, tone: "neutral" as const }
  return <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
}
