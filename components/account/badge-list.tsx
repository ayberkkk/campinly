import { BadgePlaque, type BadgeView } from "@/components/profile/badge-plaque"
import { cn } from "@/lib/utils"

/** /hesap: tüm rozetler; kazanılmamışlar soluk ve "henüz değil" yazar. */
export function BadgeList({ all, earned }: { all: BadgeView[]; earned: Set<string> }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {all.map((b) => {
        const has = earned.has(b.code)
        return (
          <li key={b.code} className={cn("flex items-center gap-3 rounded-xl border p-3", has ? "bg-card" : "bg-muted/50")}>
            <BadgePlaque icon={b.icon} earned={has} />
            <div className="min-w-0">
              <p className={cn("font-semibold leading-tight", !has && "text-muted-foreground")}>
                {b.name}
                {!has ? <span className="ml-2 text-sm font-normal">henüz değil</span> : <span className="sr-only"> (kazandın)</span>}
              </p>
              <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{b.description}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
