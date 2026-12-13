import { BadgePlaque, type BadgeView } from "@/components/profile/badge-plaque"
import { cn } from "@/lib/utils"

/** /hesap: tüm rozetler, kazanılanlar önde. Kazanılmamışın açıklaması ne yapılacağını söyler. */
export function BadgeList({ all, earned }: { all: BadgeView[]; earned: Set<string> }) {
  const sorted = [...all].sort((a, b) => Number(earned.has(b.code)) - Number(earned.has(a.code)))
  return (
    <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
      {sorted.map((b) => {
        const has = earned.has(b.code)
        return (
          <li key={b.code} className="flex items-center gap-3.5">
            <BadgePlaque icon={b.icon} earned={has} />
            <div className="min-w-0">
              <p className={cn("leading-tight font-semibold", !has && "text-muted-foreground")}>
                {b.name}
                <span className="sr-only">{has ? " (kazandın)" : " (henüz kazanmadın)"}</span>
              </p>
              <p className="mt-0.5 text-sm leading-snug text-muted-foreground">{b.description}</p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
