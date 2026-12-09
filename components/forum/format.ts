const TZ = "Europe/Istanbul"
const dayFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", timeZone: TZ })
const dayTimeFmt = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TZ })

export const formatDay = (iso: string) => dayFmt.format(new Date(iso))
export const formatDayTime = (iso: string) => dayTimeFmt.format(new Date(iso))

export function initialOf(name: string): string {
  return name.trim().charAt(0).toLocaleUpperCase("tr") || "?"
}

const rtf = new Intl.RelativeTimeFormat("tr", { numeric: "auto" })

/**
 * "az önce", "5 dakika önce", "dün", "3 gün önce". Bir haftadan eskisi (ve gelecek) null döner:
 * çağıran mutlak tarihi gösterir. `now` dışarıdan verilir ki hesap tek yerde, tek anda yapılsın.
 */
export function formatRelative(iso: string, now: number): string | null {
  const diff = now - new Date(iso).getTime()
  if (!Number.isFinite(diff) || diff < -60_000) return null
  const sec = Math.max(0, Math.round(diff / 1000))
  if (sec < 60) return "az önce"
  const min = Math.round(sec / 60)
  if (min < 60) return rtf.format(-min, "minute")
  const hr = Math.round(min / 60)
  if (hr < 24) return rtf.format(-hr, "hour")
  const day = Math.round(hr / 24)
  if (day < 7) return rtf.format(-day, "day")
  return null
}
