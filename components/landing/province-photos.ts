/**
 * İl görselleri (yapay zekâ ile üretilmiş dekor). Kendi görseli olan iller public/foto/il/<slug>.jpg dosyasını kullanır;
 * olmayanlarda doğası benzeyen bir bölge görseli gösterilir. Yeni görsel için slug'ı PROVINCE_PHOTOS'a ekle, STAND_IN'den sil.
 * Görseller genel doğayı anlatan örneklerdir; hiçbir kamp alanı gibi sunulmaz ("Örnek görsel" etiketi ya da açıklama metni).
 */
export const PROVINCE_PHOTOS: ReadonlySet<string> = new Set([
  "adana", "ankara", "artvin", "aydin", "balikesir", "bitlis", "bolu", "burdur", "denizli", "erzurum", "eskisehir", "gaziantep",
  "giresun", "kars", "kirklareli", "konya", "manisa", "mardin", "mersin", "nevsehir", "sakarya", "sanliurfa", "trabzon", "van",
])

const il = (slug: string) => `/foto/il/${slug}.jpg`

const STAND_IN: Readonly<Record<string, string>> = {
  antalya: "/foto/hero.jpg",
  mugla: "/foto/karavan.jpg",
  izmir: il("manisa"),
  istanbul: il("sakarya"),
  isparta: il("adana"),
  canakkale: il("denizli"),
  rize: il("giresun"),
  kocaeli: il("bolu"),
  bursa: "/foto/aile.jpg",
}

/** Listede olmayan iller ve görseli tükenen kartlar için genel doğa görselleri */
const POOL = [il("mersin"), il("aydin"), "/foto/gece.jpg", il("van"), il("artvin"), il("balikesir"), il("kars"), il("konya"), il("sakarya"), il("erzurum")]

/** Her il için bir görsel döner; aynı il hep aynı görseli alır. */
export function provincePhoto(slug: string): string {
  if (PROVINCE_PHOTOS.has(slug)) return il(slug)
  const sum = [...slug].reduce((n, ch) => n + ch.charCodeAt(0), 0)
  return STAND_IN[slug] ?? POOL[sum % POOL.length]
}

/** Fotoğrafı olmayan kampların örnek görselleri: deniz kıyısı, sonra ilin görseli, sonra havuz; mümkün oldukça tekrarsız. */
export function samplePhotos(camps: { provinceSlug: string | null; nearSea: boolean; hasCover: boolean }[]): (string | null)[] {
  const used = new Set<string>()
  return camps.map((c) => {
    if (c.hasCover) return null
    const options = [...(c.nearSea ? ["/foto/hero.jpg"] : []), ...(c.provinceSlug ? [provincePhoto(c.provinceSlug)] : []), ...POOL]
    const src = options.find((o) => !used.has(o)) ?? options[0]
    used.add(src)
    return src
  })
}
