import type { RouteDayStop } from "@/lib/services/route-days"

const kmFmt = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 })

/** "Gece N" işareti: kamp pininin üstünde duran koyu etiket (pin tasarımına dokunmaz). Saf DOM; MapLibre Marker içindir. */
export function nightElement(night: number, stop: RouteDayStop) {
  const el = document.createElement("div")
  el.className = "group flex h-11 cursor-pointer flex-col items-center justify-end outline-none"
  const tag = document.createElement("span")
  tag.className =
    "rounded-md border-2 border-background bg-foreground px-2 py-1 text-xs font-bold whitespace-nowrap text-background tabular-nums shadow-md group-focus-visible:ring-3 group-focus-visible:ring-ring"
  tag.textContent = `Gece ${night}`
  const tip = document.createElement("span")
  tip.className = "-mt-1 size-2 rotate-45 bg-foreground"
  tip.setAttribute("aria-hidden", "true")
  el.append(tag, tip)
  el.setAttribute("role", "button")
  el.setAttribute("aria-label", `Gece ${night}: ${stop.name}`)
  return el
}

/** İşaretin açılır kartı: kamp adı (sayfasına bağlantı) ve kilometre. */
export function nightPopup(night: number, stop: RouteDayStop, open: (href: string) => void) {
  const el = document.createElement("div")
  el.className = "flex w-52 flex-col rounded-xl border bg-card px-3 pt-2 text-foreground shadow-lg"
  const meta = document.createElement("p")
  meta.className = "text-xs text-muted-foreground tabular-nums"
  meta.textContent = `${night}. gece · ${kmFmt.format(stop.km)}. km`
  const link = document.createElement("a")
  link.href = `/kamp/${encodeURIComponent(stop.slug)}`
  link.className =
    "flex min-h-11 items-center rounded-md py-1 font-display text-base leading-tight font-semibold text-primary underline underline-offset-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
  link.textContent = stop.name
  link.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    e.preventDefault()
    open(link.getAttribute("href")!)
  })
  el.append(meta, link)
  return el
}
