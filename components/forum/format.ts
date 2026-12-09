const TZ = "Europe/Istanbul"
const dayFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: TZ })
const dayTimeFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ })

export const formatDay = (iso: string) => dayFmt.format(new Date(iso))
export const formatDayTime = (iso: string) => dayTimeFmt.format(new Date(iso))

export function initialOf(name: string): string {
  return name.trim().charAt(0).toLocaleUpperCase("tr") || "?"
}
