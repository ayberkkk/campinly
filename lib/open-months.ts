/**
 * Kampın açık olduğu ayları yalnızca kendi verimizden (openingHours + kaynaklı açıklama notları) çıkarır. SAF modül.
 * Kural: emin değilsek boş bırak. Tek mevsim sözü ("yazın açık", "kışın kapalı") ay listesine çevrilmez;
 * birbiriyle çelişen ifadeler sonuç üretmez. Ayın bir kısmında açık olmak o ayı açık sayar.
 */

export const ALL_MONTHS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
export const MONTH_NAMES = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"] as const

export type OpenMonthsResult = {
  /** null = bilinmiyor */
  months: number[] | null
  /** Sonucu (ya da çelişkiyi) doğuran metinler; insan incelemesi için. */
  evidence: string[]
  conflict?: boolean
}

const TR = MONTH_NAMES.map((m) => m.toLocaleLowerCase("tr"))
const M = `(?<!\\p{L})(${TR.join("|")})`
const monthNo = (name: string) => TR.indexOf(name) + 1
const re = (source: string) => new RegExp(source, "gu")

/** "Nisan–Ekim", "1 Nisan – 31 Ekim", "nisan ile ekim" */
const DASH_RANGE = `${M}(?!\\p{L})\\s*(?:[–—-]|ile(?!\\p{L}))\\s*(?:(\\d{1,2})\\s+)?${M}`
/** "mayıs ortasından eylül ortasına kadar", "Nisan'dan Ekim'e kadar" */
const FROM_TO_RANGE = `${M}(?:\\s+(?:başından|ortasından|sonundan)|['’](?:dan|den|tan|ten))\\s+(?:(\\d{1,2})\\s+)?${M}(?:\\s+(?:başına|ortasına|sonuna)|['’](?:a|e|ya|ye))?\\s+kadar`
/** "Aralık, ocak ve şubatta kapalı" */
const LIST = `((?:${M}\\s*(?:,|(?<!\\p{L})ve(?!\\p{L}))\\s*)*${M})(?:['’]?(?:ta|te|da|de))?(?:\\s+(?:ayında|aylarında))?\\s+(açık|kapalı)(?!\\p{L})`

/** Cümle kampın kendisinden değil başka bir şeyden (havuz, yol, tırmanış sezonu, kalabalık dönem...) söz ediyor. */
const OTHER_SUBJECT =
  /(?<!\p{L})(havuz|plaj(?!a)|market|restoran|büfe|kafe|mutfak|yol(?!culuk)|tırmanış|yürüyüş|kayak|şenlik|festival|etkinlik|kalabalık|yoğun|kayıt|kayıtlar|rezervasyon|uygun aylar|açılış|kapanış)/u
/** Durumun belirsiz olduğunu açıkça söyleyen notlar: hiçbir sonuç çıkarılmaz. */
const UNCERTAIN = /geçici(?: olarak)? kapalı|kapı kilitli|açık olup olmadığı dönem|açılış dönemi[^.;]*net değil/u
const YEAR_ROUND = /(?<!\p{L})(?:yıl boyu(?:nca)?|12 ay(?: boyunca)?|dört mevsim|4 mevsim)\s+açık(?!\p{L})/u
/** "Her zaman açık değil" anlamına gelen ifadeler: yıl boyu iddiasıyla çelişir. */
const CLOSURE_HINT =
  /(?:kış|sezon dışı|kar nedeniyle)[^.;]*(?:(?<!\p{L})kapalı|açık değil)|(?:yalnızca|sadece|daha çok)[^.;]*(?:yaz|sezon)[^.;]*açık|(?:ilkbahar|sonbahar)[^.;]*açık/u

/** Daire üzerinde aralık: Kasım–Mart = 11,12,1,2,3 */
function span(from: number, to: number): number[] {
  const out: number[] = []
  for (let m = from; ; m = (m % 12) + 1) {
    out.push(m)
    if (m === to) return out.sort((a, b) => a - b)
  }
}
const complement = (months: number[]) => ALL_MONTHS.filter((m) => !months.includes(m))

/** Cümledeki açık ay ifadesi; birden fazla aralık varsa ya da anlam net değilse null. */
function monthsOf(clause: string, requireCue: boolean): number[] | null {
  const text = clause.replace(/(?<!\p{L})kışın (?:ise )?kapalı(?!\p{L})/u, "")
  const closed = /(?<!\p{L})kapalı(?!\p{L})/u.test(text)
  const open = /(?<!\p{L})açık(?!\p{L})/u.test(text)
  if (closed && open) return null

  const ranges = [...text.matchAll(re(FROM_TO_RANGE)), ...text.matchAll(re(DASH_RANGE))]
  if (ranges.length > 1) return null
  const range = ranges[0]
  if (range) {
    const after = text.slice(range.index + range[0].length)
    // "temmuz-ağustos dışında sakin" açık olunan dönemi anlatmaz; "kapalı" yalnızca aralığın hemen ardındaysa ona aittir
    if (/^\s*(?:ayları\s+)?dışında/u.test(after)) return null
    if (closed && !/^(?:\s+(?:arası|arasında|aylarında))?\s+kapalı(?!\p{L})/u.test(after)) return null
    // "sezon Nisan–Ekim": açık/kapalı demeden yalnızca cümle sezon bilgisiyle başlıyorsa kabul
    if (requireCue && !open && !closed && !/^(?:[•\s]*|.*listelerinde )sezon(?!\p{L})/u.test(text)) return null
    const [, a, endDay, b] = range
    let to = monthNo(b!)
    // "1 Mayıs–1 Kasım": Kasım'ın yalnızca ilk günü; ayı açık sayma
    if (endDay === "1") to = ((to + 10) % 12) + 1
    const months = span(monthNo(a!), to)
    return closed ? complement(months) : months
  }

  const lists = [...text.matchAll(re(LIST))]
  if (lists.length !== 1) return null
  const [whole, list] = lists[0]!
  const named = [...list!.matchAll(re(M))].map((x) => monthNo(x[1]!))
  const months = [...new Set(named)].sort((a, b) => a - b)
  // Tek ay ("eylülde kapalı bulunmuş") genellikle tek seferlik bir gözlemdir
  if (months.length < 2) return null
  return whole.endsWith("kapalı") ? complement(months) : months
}

const DAY = "(?:mo|tu|we|th|fr|sa|su|ph)"
const TIME = "\\d{1,2}:\\d{2}\\s*-\\s*\\d{1,2}:\\d{2}\\+?"
/** OSM günlük saat kuralı: "Mo-Su 08:00-11:00, 17:30-23:00". Mevsim söylemez. */
const DAILY_HOURS = new RegExp(`^(?:${DAY}(?:\\s*[-,]\\s*${DAY})*\\s+)?${TIME}(?:\\s*,\\s*${TIME})*$`)
const OSM_MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
const OSM_RANGE = new RegExp(`^(${OSM_MONTHS.join("|")})(?: \\d{1,2})?\\s*-\\s*(${OSM_MONTHS.join("|")})(?: \\d{1,2})?$`)

/** weak: yalnızca günlük saat; açıklamadaki mevsim bilgisi varsa o geçerli olur. */
function fromOpeningHours(raw: string): { months: number[]; weak: boolean } | null {
  const s = raw.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim().replace(/[.;]+$/, "")
  if (/^(?:24\/7|7\/24)(?: açık)?$/.test(s)) return { months: [...ALL_MONTHS], weak: false }
  if (YEAR_ROUND.test(s) && !CLOSURE_HINT.test(s)) return { months: [...ALL_MONTHS], weak: false }
  if (s.split(";").every((rule) => DAILY_HOURS.test(rule.trim()))) return { months: [...ALL_MONTHS], weak: true }
  const osm = s.match(OSM_RANGE)
  if (osm) return { months: span(OSM_MONTHS.indexOf(osm[1]!) + 1, OSM_MONTHS.indexOf(osm[2]!) + 1), weak: false }
  if (OTHER_SUBJECT.test(s)) return null
  const months = monthsOf(s, false)
  return months ? { months, weak: false } : null
}

export function deriveOpenMonths(input: { openingHours?: string | null; description?: string | null }): OpenMonthsResult {
  const hoursText = input.openingHours?.trim() ?? ""
  const hours = hoursText ? fromOpeningHours(hoursText) : null
  // Okuyamadığımız bir saat bilgisi varsa açıklamaya da güvenme ("Yazın açık" gibi)
  if (hoursText && !hours) return { months: null, evidence: [hoursText] }

  const claims: { months: number[]; text: string }[] = []
  const hints: string[] = []
  const clauses = (input.description ?? "")
    .split(/\n|;|(?<=[.!?])\s+/u)
    .map((c) => c.trim())
    // Kaynak dipnotu ("Aralık 2026'da derledik") mevsim bilgisi değildir
    .filter((c) => c && !/^Bu notları /u.test(c))
  for (const clause of clauses) {
    const s = clause.toLocaleLowerCase("tr")
    if (UNCERTAIN.test(s)) return { months: null, evidence: [clause] }
    if (OTHER_SUBJECT.test(s)) continue
    if (CLOSURE_HINT.test(s)) hints.push(clause)
    const months = YEAR_ROUND.test(s) ? [...ALL_MONTHS] : monthsOf(s, true)
    if (months) claims.push({ months, text: clause })
  }

  if (hours && !hours.weak) claims.unshift({ months: hours.months, text: hoursText })
  if (!claims.length) {
    if (!hours) return { months: null, evidence: [] }
    // Yalnızca günlük saat: açıklama "kışın kapalı" diyorsa yıl boyu sayma
    return hints.length ? { months: null, evidence: [hoursText, ...hints], conflict: true } : { months: hours.months, evidence: [hoursText] }
  }
  const months = claims[0]!.months
  const key = months.join()
  const evidence = claims.map((c) => c.text)
  if (claims.some((c) => c.months.join() !== key)) return { months: null, evidence, conflict: true }
  // Kapanış ipucu yalnızca kış aylarını açık sayan sonuçla çelişir
  if (hints.length && [12, 1, 2].every((m) => months.includes(m))) return { months: null, evidence: [...evidence, ...hints], conflict: true }
  return months.length ? { months, evidence } : { months: null, evidence }
}

/** "Yıl boyu açık" | "Nisan–Ekim" | "Ocak, Mart"; bilinmiyorsa null. */
export function formatOpenMonths(months: readonly number[]): string | null {
  const set = new Set(months.filter((m) => Number.isInteger(m) && m >= 1 && m <= 12))
  if (!set.size) return null
  if (set.size === 12) return "Yıl boyu açık"
  const name = (m: number) => MONTH_NAMES[m - 1]!
  // Ardışık dilimler (Aralık'tan Ocak'a sarar): her dilim, öncesi kapalı olan aydan başlar
  return ALL_MONTHS.filter((m) => set.has(m) && !set.has(m === 1 ? 12 : m - 1))
    .map((start) => {
      let end = start
      while (set.has((end % 12) + 1)) end = (end % 12) + 1
      return end === start ? name(start) : `${name(start)}–${name(end)}`
    })
    .join(", ")
}

/** Türkiye saatiyle şu anki ay (1-12). */
export function currentMonthInIstanbul(now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: "Europe/Istanbul" }).format(now))
}
