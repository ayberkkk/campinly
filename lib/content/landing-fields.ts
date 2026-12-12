/**
 * Açılış sayfası CMS'i (aşama f, dilim 3): hangi metinler yönetim panelinden düzenlenir, sınırları ne, nasıl birleşir.
 * Saf modül (DB/Next yok): sunucu servisi, eylem ve istemci düzenleyicisi aynı kuralları kullanır.
 *
 * Model (cross-brow'daki `site_content` gibi): varsayılanlar `content/landing.ts`'te kalır; veritabanına YALNIZCA
 * varsayılandan farklı olan metinler yazılır. Bağlantılar (href), simgeler, görseller, erişilebilirlik etiketleri ve
 * sayılar CMS'e açık değildir; kodda kalır.
 */
import { landing as DEFAULT_LANDING, type LandingContent } from "@/content/landing"

export type LandingField = {
  /** Noktalı yol: "hero.title", "how.steps.0.body" */
  key: string
  group: string
  label: string
  multiline?: boolean
  max: number
}

export type FaqItem = { q: string; a: string }

export const FAQ_MAX_ITEMS = 20
export const FAQ_Q_MAX = 200
export const FAQ_A_MAX = 1200

/** Grup sırası düzenleyicideki bölüm sırasıdır (sayfadaki akışa yakın). */
export const LANDING_GROUPS = [
  "Arama ve paylaşım",
  "Üst bölüm",
  "Harita ve sayılar",
  "Öne çıkanlar ve forum",
  "Keşfet",
  "Nasıl çalışır",
  "Ücretsiz üyelik",
  "İller",
  "Yola çıkmadan önce",
  "Blog",
  "Topluluk",
  "Veri kaynağı ve kapanış",
  "Sık sorulanlar",
] as const

/** Bu grubun alanları düzenleyicide SSS listesiyle aynı kartta gösterilir. */
export const FAQ_GROUP = "Sık sorulanlar"

function f(group: string, key: string, label: string, max: number, multiline = false): LandingField {
  return { key, group, label, max, multiline }
}

/** Dizideki her öğe için başlık + metin alanları; etiket varsayılan başlıktan gelir ("Adım 2: Kartı oku"). */
function list(group: string, base: string, items: { title: string }[], noun: string, titleMax = 80, bodyMax = 400): LandingField[] {
  return items.flatMap((it, i) => [
    f(group, `${base}.${i}.title`, `${noun} ${i + 1} başlığı (${it.title})`, titleMax),
    f(group, `${base}.${i}.body`, `${noun} ${i + 1} metni`, bodyMax, true),
  ])
}

const d = DEFAULT_LANDING

export const LANDING_FIELDS: readonly LandingField[] = [
  f("Arama ve paylaşım", "meta.title", "Sayfa başlığı (tarayıcı sekmesi, arama sonucu)", 70),
  f("Arama ve paylaşım", "meta.description", "Arama sonucu açıklaması", 170, true),
  f("Arama ve paylaşım", "meta.ogTitle", "Paylaşım başlığı", 90),
  f("Arama ve paylaşım", "meta.ogDescription", "Paylaşım açıklaması", 200, true),

  f("Üst bölüm", "hero.title", "Ana başlık", 80),
  f("Üst bölüm", "hero.accent", "Vurgulanan kısım (ana başlığın sonu olmalı)", 40),
  f("Üst bölüm", "hero.lead", "Giriş metni", 300, true),
  f("Üst bölüm", "hero.mapCaption", "Küçük harita altyazısı", 120),
  ...d.hero.assurances.map((_, i) => f("Üst bölüm", `hero.assurances.${i}`, `Güvence ${i + 1}`, 140)),

  f("Harita ve sayılar", "mapSection.heading", "Harita bölümü başlığı", 80),
  f("Harita ve sayılar", "mapSection.lead", "Harita bölümü metni", 300, true),
  f("Harita ve sayılar", "figures.heading", "Sayılar başlığı", 80),
  f("Harita ve sayılar", "figures.note", "Sayılar notu", 160),

  f("Öne çıkanlar ve forum", "featured.heading", "Öne çıkanlar başlığı", 80),
  f("Öne çıkanlar ve forum", "featured.lead", "Öne çıkanlar metni", 300, true),
  f("Öne çıkanlar ve forum", "forum.heading", "Forum başlığı", 80),
  f("Öne çıkanlar ve forum", "forum.lead", "Forum metni", 300, true),
  f("Öne çıkanlar ve forum", "forum.emptyBody", "Forumda konu yokken görünen metin", 200),

  f("Keşfet", "explore.heading", "Başlık", 80),
  f("Keşfet", "explore.lead", "Metin", 300, true),
  ...list("Keşfet", "explore.items", d.explore.items, "Kart", 60, 200),

  f("Nasıl çalışır", "how.heading", "Başlık", 80),
  f("Nasıl çalışır", "how.lead", "Metin", 300, true),
  ...list("Nasıl çalışır", "how.steps", d.how.steps, "Adım"),

  f("Ücretsiz üyelik", "membership.heading", "Başlık", 80),
  f("Ücretsiz üyelik", "membership.lead", "Metin", 300, true),
  f("Ücretsiz üyelik", "membership.price", "Fiyat (büyük yazı)", 12),
  f("Ücretsiz üyelik", "membership.priceNote", "Fiyatın altındaki not", 80),
  ...d.membership.facts.map((_, i) => f("Ücretsiz üyelik", `membership.facts.${i}`, `Güvence ${i + 1}`, 80)),
  f("Ücretsiz üyelik", "membership.guest.title", "Sol sütun başlığı", 40),
  ...d.membership.guest.items.map((_, i) => f("Ücretsiz üyelik", `membership.guest.items.${i}`, `Üye olmadan ${i + 1}`, 80)),
  f("Ücretsiz üyelik", "membership.member.title", "Sağ sütun başlığı", 40),
  ...d.membership.member.items.map((_, i) => f("Ücretsiz üyelik", `membership.member.items.${i}`, `Üyelikle ${i + 1}`, 80)),

  f("İller", "provinces.heading", "Başlık", 80),
  f("İller", "provinces.lead", "Metin", 300, true),

  f("Yola çıkmadan önce", "prep.heading", "Başlık", 80),
  f("Yola çıkmadan önce", "prep.lead", "Metin", 300, true),
  ...list("Yola çıkmadan önce", "prep.items", d.prep.items, "Madde"),

  f("Blog", "blog.heading", "Başlık", 80),
  f("Blog", "blog.lead", "Metin", 300, true),

  f("Topluluk", "community.heading", "Başlık", 80),
  f("Topluluk", "community.lead", "Metin", 300, true),
  ...list("Topluluk", "community.items", d.community.items, "Kart"),
  f("Topluluk", "community.ctaNote", "Üyelik notu", 160, true),

  f("Veri kaynağı ve kapanış", "sources.heading", "Veri kaynağı başlığı", 80),
  f("Veri kaynağı ve kapanış", "sources.body", "Veri kaynağı metni", 600, true),
  f("Veri kaynağı ve kapanış", "finalCta.heading", "Kapanış başlığı", 80),
  f("Veri kaynağı ve kapanış", "finalCta.body", "Kapanış metni", 200, true),

  f("Sık sorulanlar", "faq.heading", "Bölüm başlığı", 80),
  f("Sık sorulanlar", "faq.lead", "Bölüm metni", 300, true),
]

const FIELD_BY_KEY = new Map(LANDING_FIELDS.map((x) => [x.key, x]))

export function getPath(obj: unknown, key: string): unknown {
  let cur: unknown = obj
  for (const part of key.split(".")) {
    if (cur === null || typeof cur !== "object") return undefined
    cur = (cur as Record<string, unknown>)[part]
  }
  return cur
}

function setPath(obj: Record<string, unknown>, key: string, value: string) {
  const parts = key.split(".")
  let cur: Record<string, unknown> = obj
  for (const part of parts.slice(0, -1)) cur = cur[part] as Record<string, unknown>
  cur[parts[parts.length - 1]] = value
}

/** Varsayılan metin (her alan için tanımlıdır). */
export function defaultValue(key: string): string {
  const v = getPath(DEFAULT_LANDING, key)
  return typeof v === "string" ? v : ""
}

export const DEFAULT_FAQ: FaqItem[] = DEFAULT_LANDING.faq.items.map((i) => ({ q: i.q, a: i.a }))

/** Yazım: satır sonları LF, kenar boşlukları kırpılır; tek satırlık alanlarda satır sonu boşluğa döner. */
export function normalizeText(s: string, multiline: boolean): string {
  const t = s.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
  return (multiline ? t.replace(/\n{3,}/g, "\n\n") : t.replace(/\s*\n\s*/g, " ")).trim()
}

/** Veritabanındaki kayıt biçimi: yalnızca varsayılandan farklı alanlar; SSS varsayılandan farklıysa tamamı. */
export type LandingOverrides = { values: Record<string, string>; faq: FaqItem[] | null }

export type LandingInput = { values: Record<string, string>; faq: FaqItem[] }

export type LandingErrors = Record<string, string>

/**
 * Düzenleyiciden gelen TAM içerik (her alan + SSS listesi) → hatalar ya da normalize edilmiş içerik.
 * Bilinmeyen anahtarlar yok sayılır, eksik anahtar varsayılan sayılır. Hata anahtarları: alan anahtarı, "faq.<i>.q|a", "faq".
 */
export function validateLandingInput(input: LandingInput): { ok: true; data: LandingInput } | { ok: false; errors: LandingErrors } {
  const errors: LandingErrors = {}
  const values: Record<string, string> = {}
  for (const field of LANDING_FIELDS) {
    const raw = input.values[field.key]
    const v = typeof raw === "string" ? normalizeText(raw, !!field.multiline) : defaultValue(field.key)
    if (!v) errors[field.key] = "Bu alan boş bırakılamaz."
    else if (v.length > field.max) errors[field.key] = `En fazla ${field.max} karakter olabilir.`
    values[field.key] = v
  }
  const title = values["hero.title"]
  const accent = values["hero.accent"]
  if (!errors["hero.accent"] && !errors["hero.title"] && !title.endsWith(accent)) {
    errors["hero.accent"] = "Vurgulanan kısım, ana başlığın sonundaki metinle birebir aynı olmalı."
  }
  if (input.faq.length > FAQ_MAX_ITEMS) errors.faq = `En fazla ${FAQ_MAX_ITEMS} soru eklenebilir.`
  const faq = input.faq.slice(0, FAQ_MAX_ITEMS).map((item, i) => {
    const q = normalizeText(typeof item.q === "string" ? item.q : "", false)
    const a = normalizeText(typeof item.a === "string" ? item.a : "", true)
    if (!q) errors[`faq.${i}.q`] = "Soru boş bırakılamaz."
    else if (q.length > FAQ_Q_MAX) errors[`faq.${i}.q`] = `En fazla ${FAQ_Q_MAX} karakter olabilir.`
    if (!a) errors[`faq.${i}.a`] = "Cevap boş bırakılamaz."
    else if (a.length > FAQ_A_MAX) errors[`faq.${i}.a`] = `En fazla ${FAQ_A_MAX} karakter olabilir.`
    return { q, a }
  })
  const seen = new Set<string>()
  faq.forEach((item, i) => {
    const k = item.q.toLocaleLowerCase("tr")
    if (item.q && seen.has(k) && !errors[`faq.${i}.q`]) errors[`faq.${i}.q`] = "Bu soru listede zaten var."
    seen.add(k)
  })
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data: { values, faq } }
}

const sameFaq = (a: FaqItem[], b: FaqItem[]) => a.length === b.length && a.every((x, i) => x.q === b[i].q && x.a === b[i].a)

/** Doğrulanmış tam içerik → saklanacak farklar. */
export function toOverrides(data: LandingInput): LandingOverrides {
  const values: Record<string, string> = {}
  for (const field of LANDING_FIELDS) if (data.values[field.key] !== defaultValue(field.key)) values[field.key] = data.values[field.key]
  return { values, faq: sameFaq(data.faq, DEFAULT_FAQ) ? null : data.faq }
}

/**
 * Saklanan farkları okur (bozuk/eski kayıtlara karşı savunmalı): bilinmeyen anahtar, boş ya da sınırı aşan değer atlanır.
 * Vurgu başlığın sonu değilse ikisi de varsayılana döner.
 */
export function parseOverrides(raw: unknown): LandingOverrides {
  const out: LandingOverrides = { values: {}, faq: null }
  if (!raw || typeof raw !== "object") return out
  const r = raw as { values?: unknown; faq?: unknown }
  if (r.values && typeof r.values === "object") {
    for (const [k, v] of Object.entries(r.values as Record<string, unknown>)) {
      const field = FIELD_BY_KEY.get(k)
      if (field && typeof v === "string" && v.trim() && v.length <= field.max) out.values[k] = v
    }
  }
  const title = out.values["hero.title"] ?? defaultValue("hero.title")
  const accent = out.values["hero.accent"] ?? defaultValue("hero.accent")
  if (!title.endsWith(accent)) {
    delete out.values["hero.title"]
    delete out.values["hero.accent"]
  }
  if (Array.isArray(r.faq)) {
    const items = r.faq
      .filter((x): x is FaqItem => !!x && typeof x === "object" && typeof (x as FaqItem).q === "string" && typeof (x as FaqItem).a === "string")
      .filter((x) => x.q.trim() && x.a.trim() && x.q.length <= FAQ_Q_MAX && x.a.length <= FAQ_A_MAX)
      .slice(0, FAQ_MAX_ITEMS)
      .map((x) => ({ q: x.q, a: x.a }))
    // Kasıtlı boş liste korunur; öğeleri bozuk bir liste ise varsayılan SSS'ye dönülür.
    out.faq = items.length || r.faq.length === 0 ? items : null
  }
  return out
}

/** Varsayılanlar + farklar → bileşenlerin okuduğu içerik. Varsayılan nesne değiştirilmez. */
export function mergeLanding(overrides: LandingOverrides): LandingContent {
  const merged = structuredClone(DEFAULT_LANDING) as LandingContent
  for (const [k, v] of Object.entries(overrides.values)) if (FIELD_BY_KEY.has(k)) setPath(merged as unknown as Record<string, unknown>, k, v)
  if (overrides.faq) merged.faq.items = overrides.faq.map((x) => ({ q: x.q, a: x.a }))
  return merged
}

/** Düzenleyicinin başlangıç değerleri: her alanın güncel metni + güncel SSS. */
export function currentValues(overrides: LandingOverrides): LandingInput {
  const values: Record<string, string> = {}
  for (const field of LANDING_FIELDS) values[field.key] = overrides.values[field.key] ?? defaultValue(field.key)
  return { values, faq: overrides.faq ?? DEFAULT_FAQ.map((x) => ({ ...x })) }
}
