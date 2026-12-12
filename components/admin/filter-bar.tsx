import Link from "next/link"
import { Search } from "lucide-react"

import { CONTROL_CLASS } from "@/components/admin/control-class"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type FilterField =
  | { kind: "search"; name: string; label: string; value?: string; placeholder?: string }
  | { kind: "check"; name: string; label: string; value?: boolean }
  | { kind: "select"; name: string; label: string; value?: string; options: { value: string; label: string }[]; allLabel?: string }

const control = CONTROL_CLASS

/** Süzgeç çubuğu: GET formu (sunucuda çözülür, JS gerekmez, adres paylaşılabilir). "Temizle" yalnızca süzgeç varken görünür. */
export function FilterBar({ fields, action, className }: { fields: FilterField[]; action: string; className?: string }) {
  const active = fields.some((f) => Boolean(f.value))
  return (
    <form method="get" action={action} role="search" className={cn("mb-4 flex flex-wrap items-end gap-3", className)}>
      {fields.map((f) =>
        f.kind === "check" ? (
          <label key={f.name} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-[0.9375rem] font-medium">
            <input type="checkbox" name={f.name} value="1" defaultChecked={f.value} className="size-5 cursor-pointer accent-primary" />
            {f.label}
          </label>
        ) : (
        <div key={f.name} className={cn("flex flex-col gap-1", f.kind === "search" ? "min-w-56 flex-1 sm:max-w-sm" : "min-w-40")}>
          <label htmlFor={`f-${f.name}`} className="text-sm font-medium">
            {f.label}
          </label>
          {f.kind === "search" ? (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input id={`f-${f.name}`} type="search" name={f.name} defaultValue={f.value} placeholder={f.placeholder} maxLength={80} autoComplete="off" className={cn(control, "pl-9")} />
            </div>
          ) : (
            <select id={`f-${f.name}`} name={f.name} defaultValue={f.value ?? ""} className={control}>
              <option value="">{f.allLabel ?? "Hepsi"}</option>
              {f.options.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          )}
        </div>
        ),
      )}
      <Button type="submit">Uygula</Button>
      {active ? (
        <Link href={action} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-primary underline-offset-4 hover:underline">
          Temizle
        </Link>
      ) : null}
    </form>
  )
}
