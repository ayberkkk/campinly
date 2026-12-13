import { cn } from "@/lib/utils"

/** Hesap sayfalarının bölüm yüzeyi: çerçevesiz, dolu ve yumuşak köşeli (DESIGN.md §16). */
export function AccountPanel({
  id,
  anchor,
  title,
  lead,
  tone = "plain",
  className,
  children,
}: {
  id: string
  /** Sayfa içi bağlantı hedefi (ör. e-postadaki #bildirim-tercihleri). */
  anchor?: string
  title: string
  lead?: React.ReactNode
  tone?: "plain" | "danger"
  className?: string
  children: React.ReactNode
}) {
  return (
    <section id={anchor} aria-labelledby={id} className={cn("scroll-mt-24 rounded-3xl p-5 sm:p-7", tone === "danger" ? "bg-destructive/[0.06]" : "bg-secondary", className)}>
      <h2 id={id} className={cn("font-display text-[1.375rem] leading-tight font-semibold", tone === "danger" && "text-destructive")}>
        {title}
      </h2>
      {lead ? <p className="mt-1.5 max-w-prose text-muted-foreground">{lead}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  )
}
