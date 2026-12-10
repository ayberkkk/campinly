import { CheckCheck, type LucideIcon } from "lucide-react"

/** Sakin boş durum (kuyruk boş, sonuç yok). */
export function EmptyState({ title, body, icon: Icon = CheckCheck, children }: { title: string; body?: string; icon?: LucideIcon; children?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-accent text-primary">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <p className="mt-4 font-display text-xl font-semibold">{title}</p>
      {body ? <p className="mx-auto mt-1.5 max-w-[52ch] text-muted-foreground">{body}</p> : null}
      {children ? <div className="mt-5">{children}</div> : null}
    </div>
  )
}
