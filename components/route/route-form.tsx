import Form from "next/form"

import { Button } from "@/components/ui/button"
import { ROUTE_WIDTHS, type RouteForm as Values } from "@/lib/services/route-params"

const selectClass =
  "h-12 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
const pill =
  "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-[0.9375rem] font-semibold whitespace-nowrap has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50"

/** Yerel `<select>`'li GET formu: JavaScript'siz de çalışır, adres paylaşılabilir. */
export function RouteForm({ provinces, values }: { provinces: { name: string; slug: string }[]; values: Values }) {
  const province = (name: string, label: string, value: string | undefined, empty: string, required: boolean) => (
    <label className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <select name={name} defaultValue={value ?? ""} required={required} className={selectClass}>
        <option value="">{empty}</option>
        {provinces.map((p) => (
          <option key={p.slug} value={p.slug}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  )
  const check = (name: string, label: string, checked: boolean | undefined) => (
    <label className={`${pill} border bg-background has-[:checked]:border-primary has-[:checked]:bg-accent`}>
      <input type="checkbox" name={name} value="1" defaultChecked={checked} className="size-4 accent-[var(--primary)]" />
      {label}
    </label>
  )
  return (
    <Form action="/rota" className="flex flex-col gap-5 rounded-2xl bg-card p-4 shadow-[0_0_0_1px_oklch(0.2_0.03_160/0.05),0_8px_24px_-12px_oklch(0.2_0.03_160/0.22)] md:p-6">
      <div className="grid gap-4 md:grid-cols-3">
        {province("nereden", "Nereden", values.from, "İl seç", true)}
        {province("ugrak", "Uğrak (isteğe bağlı)", values.via, "Uğrak yok", false)}
        {province("nereye", "Nereye", values.to, "İl seç", true)}
      </div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
          <fieldset>
            <legend className="mb-1.5 text-sm font-semibold">Hattın her iki yanında</legend>
            <div className="flex w-full rounded-full bg-secondary p-1 sm:w-fit">
              {ROUTE_WIDTHS.map((w) => (
                <label key={w} className={`${pill} flex-1 has-[:checked]:bg-primary has-[:checked]:text-primary-foreground`}>
                  <input type="radio" name="genislik" value={w} defaultChecked={values.widthKm === w} className="sr-only" />
                  {w} km
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="sr-only">Süzgeçler</legend>
            <div className="flex flex-wrap gap-2">
              {check("cadir", "Çadır", values.tents)}
              {check("karavan", "Karavan", values.caravans)}
              {check("ucretsiz", "Ücretsiz", values.free)}
            </div>
          </fieldset>
        </div>
        <Button type="submit" size="lg" className="h-12 rounded-full px-6">
          Kampları göster
        </Button>
      </div>
    </Form>
  )
}
