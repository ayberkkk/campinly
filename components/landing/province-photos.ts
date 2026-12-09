/**
 * İl kartı: bu listedeki illerde doğa görseli (public/foto/il/<slug>.jpg, yapay zekâ ile üretilmiş dekor), diğerlerinde
 * ilin nokta haritası. Eski turistik şehir fotoğrafları (antalya, mugla, izmir, istanbul, isparta, canakkale, rize)
 * bilerek listede yok; dosyalar duruyor ama kullanılmıyor. Yeni görsel için slug'ı buraya ekle.
 * Görseller ilin genel doğasını anlatan örneklerdir; hiçbir kamp alanı gibi sunulmaz.
 */
export const PROVINCE_PHOTOS: ReadonlySet<string> = new Set([
  "adana", "ankara", "artvin", "aydin", "balikesir", "bitlis", "bolu", "burdur", "denizli", "erzurum", "eskisehir", "gaziantep",
  "giresun", "kars", "kirklareli", "konya", "manisa", "mardin", "mersin", "nevsehir", "sakarya", "sanliurfa", "trabzon", "van",
])
