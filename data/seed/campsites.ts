/**
 * Geliştirme seed'i için örnek kamp alanları.
 * UYARI: Koordinatlar yaklaşıktır (bölgeyi gösterir, tam kapı konumu değildir); olanak/ücret
 * bilgileri ÖRNEK veridir ve doğrulanmamıştır. Üretim verisi OSM içe aktarma (aşama b) ve
 * resmî kaynak dosyasından (data/official-sites.json) gelir.
 */

export type SeedCampsite = {
  name: string
  provinceSlug: string
  lat: number
  lng: number
  source: "USER" | "OFFICIAL"
  kind?: "CAMP_SITE" | "CARAVAN_SITE"
  description: string
  hasWater?: boolean
  hasElectricity?: boolean
  hasShower?: boolean
  hasToilet?: boolean
  petsAllowed?: boolean
  tentsAllowed?: boolean
  caravansAllowed?: boolean
  nearSea?: boolean
  forested?: boolean
  fee?: "FREE" | "PAID" | "UNKNOWN"
  feeNote?: string
}

export const SEED_CAMPSITES: SeedCampsite[] = [
  {
    name: "Kabak Koyu Kamp Alanı",
    provinceSlug: "mugla",
    lat: 36.419,
    lng: 29.113,
    source: "USER",
    description: "Fethiye'nin Faralya yakınındaki Kabak Koyu'nda, çam ormanıyla çevrili vadide çadır ve bungalov seçenekleri sunan kamp bölgesi. Koya patikayla inilir; araçla yaklaşım sınırlıdır.",
    hasWater: true, hasElectricity: true, hasShower: true, hasToilet: true, petsAllowed: true,
    tentsAllowed: true, caravansAllowed: false, nearSea: true, forested: true, fee: "PAID", feeNote: "Kişi başı günlük ücret",
  },
  {
    name: "Kaputaş Plajı Çevresi Kamp Bölgesi",
    provinceSlug: "antalya",
    lat: 36.2,
    lng: 29.44,
    source: "USER",
    description: "Kaş–Kalkan arasında, dik falezlerin dibindeki Kaputaş Plajı'na yakın kamp bölgesi. Sezonda kalabalık olur; erken gelmek avantajlıdır.",
    hasWater: true, hasToilet: true, petsAllowed: false, tentsAllowed: true, caravansAllowed: true,
    nearSea: true, forested: false, fee: "PAID",
  },
  {
    name: "Olimpos Kamp Bölgesi",
    provinceSlug: "antalya",
    lat: 36.396,
    lng: 30.475,
    source: "USER",
    description: "Olimpos antik kenti vadisinde, ağaç ev ve çadır seçenekleriyle bilinen kamp bölgesi. Plaja yürüme mesafesindedir.",
    hasWater: true, hasElectricity: true, hasShower: true, hasToilet: true, petsAllowed: true,
    tentsAllowed: true, caravansAllowed: false, nearSea: true, forested: true, fee: "PAID",
  },
  {
    name: "Çıralı Sahil Kamp Alanı",
    provinceSlug: "antalya",
    lat: 36.415,
    lng: 30.486,
    source: "USER",
    description: "Çıralı sahilinde, Yanartaş yakınında sakin bir kamp bölgesi. Kaplumbağa üreme alanı olduğundan gece ışık ve gürültüye dikkat edilmelidir.",
    hasWater: true, hasShower: true, hasToilet: true, petsAllowed: false, tentsAllowed: true,
    caravansAllowed: true, nearSea: true, forested: true, fee: "PAID",
  },
  {
    name: "Akyaka Gökova Kamp Alanı",
    provinceSlug: "mugla",
    lat: 37.056,
    lng: 28.325,
    source: "USER",
    description: "Gökova Körfezi kıyısında, Azmak Nehri'ne yakın, karavan ve çadıra uygun kamp alanı.",
    hasWater: true, hasElectricity: true, hasShower: true, hasToilet: true, petsAllowed: true,
    tentsAllowed: true, caravansAllowed: true, nearSea: true, forested: false, fee: "PAID",
  },
  {
    name: "Saklıkent Kanyonu Kamp Alanı",
    provinceSlug: "mugla",
    lat: 36.465,
    lng: 29.409,
    source: "USER",
    description: "Saklıkent Kanyonu girişine yakın, dere kenarında çadır kampı yapılabilen alan.",
    hasWater: true, hasToilet: true, petsAllowed: true, tentsAllowed: true, caravansAllowed: false,
    nearSea: false, forested: true, fee: "PAID",
  },
  {
    name: "Dalyan Kanal Kenarı Kamp Alanı",
    provinceSlug: "mugla",
    lat: 36.83,
    lng: 28.64,
    source: "USER",
    description: "Dalyan kanalına yakın, Köyceğiz Gölü çevresinde karavan ve çadır konaklamasına uygun kamp.",
    hasWater: true, hasElectricity: true, hasShower: true, hasToilet: true, petsAllowed: true,
    tentsAllowed: true, caravansAllowed: true, nearSea: false, forested: false, fee: "PAID",
  },
  {
    name: "Abant Gölü Tabiat Parkı Kamp Alanı",
    provinceSlug: "bolu",
    lat: 40.6,
    lng: 31.283,
    source: "OFFICIAL",
    description: "Abant Gölü Tabiat Parkı sınırlarında, göl çevresinde ormanlık alanda düzenlenmiş kamp bölümü. Park giriş ücreti ayrıca alınabilir.",
    hasWater: true, hasToilet: true, petsAllowed: false, tentsAllowed: true, caravansAllowed: true,
    nearSea: false, forested: true, fee: "PAID", feeNote: "Park giriş ve kamp ücreti",
  },
  {
    name: "Yedigöller Milli Parkı Kamp Alanı",
    provinceSlug: "bolu",
    lat: 40.946,
    lng: 31.75,
    source: "OFFICIAL",
    description: "Yedigöller Milli Parkı'nda sonbahar renkleriyle ünlü, ormanlık dağ ortamında kamp yapılabilen alan. Yol koşulları mevsime göre değişir.",
    hasWater: true, hasToilet: true, petsAllowed: false, tentsAllowed: true, caravansAllowed: false,
    nearSea: false, forested: true, fee: "PAID",
  },
  {
    name: "Uzungöl Çevresi Kamp Alanı",
    provinceSlug: "trabzon",
    lat: 40.621,
    lng: 40.293,
    source: "USER",
    description: "Uzungöl yakınlarında, Karadeniz dağ iklimi ve yeşil yamaçlarla çevrili kamp bölgesi. Yaz aylarında bile geceler serin geçer.",
    hasWater: true, hasToilet: true, petsAllowed: true, tentsAllowed: true, caravansAllowed: true,
    nearSea: false, forested: true, fee: "UNKNOWN",
  },
  {
    name: "Ayder Yaylası Kamp Alanı",
    provinceSlug: "rize",
    lat: 40.961,
    lng: 41.155,
    source: "USER",
    description: "Kaçkar Dağları eteğinde, Ayder Yaylası çevresinde yayla kampı. Sıcak su kaynaklarına yakındır.",
    hasWater: true, hasShower: true, hasToilet: true, petsAllowed: true, tentsAllowed: true,
    caravansAllowed: false, nearSea: false, forested: true, fee: "PAID",
  },
  {
    name: "Gökçeada Aydıncık Sahil Kamp Alanı",
    provinceSlug: "canakkale",
    lat: 40.163,
    lng: 25.893,
    source: "USER",
    description: "Gökçeada'nın güneyinde, geniş kumsallı Aydıncık koyu çevresinde kamp yapılan alan. Rüzgâr sörfçülerinin de uğrak yeridir.",
    hasWater: true, hasToilet: true, petsAllowed: true, tentsAllowed: true, caravansAllowed: true,
    nearSea: true, forested: false, fee: "FREE",
  },
  {
    name: "Assos Antik Liman Çevresi Kamp Alanı",
    provinceSlug: "canakkale",
    lat: 39.489,
    lng: 26.337,
    source: "USER",
    description: "Behramkale (Assos) yakınında, Ege'ye bakan eski taş köy çevresinde kamp bölgesi.",
    hasWater: true, hasShower: true, hasToilet: true, petsAllowed: true, tentsAllowed: true,
    caravansAllowed: true, nearSea: true, forested: false, fee: "PAID",
  },
  {
    name: "Kadırga Koyu Kamp Alanı",
    provinceSlug: "canakkale",
    lat: 39.512,
    lng: 26.322,
    source: "USER",
    description: "Assos'a yakın Kadırga Koyu'nda, sakin ve kalabalıktan uzak çadır kampı için kullanılan sahil şeridi.",
    hasWater: false, hasToilet: false, petsAllowed: true, tentsAllowed: true, caravansAllowed: false,
    nearSea: true, forested: false, fee: "FREE",
  },
  {
    name: "Bozcaada Ayazma Kamp Alanı",
    provinceSlug: "canakkale",
    lat: 39.83,
    lng: 26.07,
    source: "USER",
    description: "Bozcaada'nın bağlık güney kıyısında Ayazma Plajı yakınında kamp alanı. Yaz sezonunda adaya feribot sırası beklenebilir.",
    hasWater: true, hasToilet: true, petsAllowed: false, tentsAllowed: true, caravansAllowed: false,
    nearSea: true, forested: false, fee: "PAID",
  },
  {
    name: "Salda Gölü Kıyısı Kamp Bölgesi",
    provinceSlug: "burdur",
    lat: 37.55,
    lng: 29.68,
    source: "USER",
    description: "Beyaz kumsalı ve turkuaz renkli suyuyla bilinen Salda Gölü kıyısında günübirlik ve konaklamalı ziyaret bölgesi. Koruma alanı kuralları geçerlidir.",
    hasWater: true, hasToilet: true, petsAllowed: false, tentsAllowed: true, caravansAllowed: true,
    nearSea: false, forested: false, fee: "UNKNOWN",
  },
  {
    name: "Kapadokya Göreme Kamp Alanı",
    provinceSlug: "nevsehir",
    lat: 38.643,
    lng: 34.829,
    source: "USER",
    description: "Göreme çevresinde peribacaları manzaralı, karavan ve çadıra uygun kamp. Balon seferleri için sabah erken saatler görsel şölendir.",
    hasWater: true, hasElectricity: true, hasShower: true, hasToilet: true, petsAllowed: true,
    tentsAllowed: true, caravansAllowed: true, nearSea: false, forested: false, fee: "PAID",
  },
  {
    name: "Ihlara Vadisi Kamp Alanı",
    provinceSlug: "aksaray",
    lat: 38.243,
    lng: 34.307,
    source: "USER",
    description: "Ihlara Vadisi girişine yakın, Melendiz Çayı kenarında sakin bir kamp alanı.",
    hasWater: true, hasToilet: true, petsAllowed: true, tentsAllowed: true, caravansAllowed: true,
    nearSea: false, forested: false, fee: "PAID",
  },
  {
    name: "Soğuksu Milli Parkı Kamp Alanı",
    provinceSlug: "ankara",
    lat: 40.437,
    lng: 32.633,
    source: "OFFICIAL",
    description: "Kızılcahamam Soğuksu Milli Parkı'nda ormanlık alanda, Ankara'ya yakın hafta sonu kampı için uygun düzenlenmiş alan.",
    hasWater: true, hasElectricity: true, hasToilet: true, petsAllowed: false, tentsAllowed: true,
    caravansAllowed: true, nearSea: false, forested: true, fee: "PAID",
  },
  {
    name: "Küre Dağları Milli Parkı Kamp Alanı",
    provinceSlug: "kastamonu",
    lat: 41.76,
    lng: 33.72,
    source: "OFFICIAL",
    description: "Küre Dağları Milli Parkı'nda karstik kanyonlar ve yoğun ormanlarla çevrili, doğa yürüyüşlerine yakın kamp bölgesi.",
    hasWater: true, hasToilet: true, petsAllowed: false, tentsAllowed: true, caravansAllowed: false,
    nearSea: false, forested: true, fee: "UNKNOWN",
  },
  {
    name: "Foça Sahil Kamp Alanı",
    provinceSlug: "izmir",
    lat: 38.67,
    lng: 26.75,
    source: "USER",
    description: "Foça çevresinde Ege kıyısında, karavan ve çadıra uygun, sakin koylara yakın kamp alanı.",
    hasWater: true, hasElectricity: true, hasShower: true, hasToilet: true, petsAllowed: true,
    tentsAllowed: true, caravansAllowed: true, nearSea: true, forested: false, fee: "PAID",
  },
]

export type SeedReview = {
  campsiteName: string
  author: "ayse" | "mehmet" | "zeynep"
  overall: number
  cleanliness?: number
  quiet?: number
  safety?: number
  scenery?: number
  access?: number
  body: string
  visitedOn: string // YYYY-MM-01
  stayType: "TENT" | "CARAVAN" | "ROOFTOP" | "CAR" | "OTHER"
}

/** Örnek yorumlar (kurgusal seed kullanıcılarından; gerçek kişilere ait değildir). */
export const SEED_REVIEWS: SeedReview[] = [
  { campsiteName: "Kabak Koyu Kamp Alanı", author: "ayse", overall: 5, cleanliness: 4, quiet: 5, safety: 4, scenery: 5, access: 2, body: "Koya inen patika biraz yorucu ama manzara her şeye değiyor. Geceleri yıldızlar inanılmaz. Eşyaları az götürün.", visitedOn: "2026-06-01", stayType: "TENT" },
  { campsiteName: "Kabak Koyu Kamp Alanı", author: "mehmet", overall: 4, cleanliness: 4, quiet: 4, safety: 4, scenery: 5, access: 2, body: "Sezon başında gittik, kalabalık değildi. Duşlar sıcak sulu ve temizdi. Yol dönüşü yokuş çıkmak için enerji ayırın.", visitedOn: "2026-05-01", stayType: "TENT" },
  { campsiteName: "Olimpos Kamp Bölgesi", author: "zeynep", overall: 4, cleanliness: 3, quiet: 3, safety: 4, scenery: 5, access: 4, body: "Antik kent yürüyüşü ve plaj bir arada. Akşamları müzikli mekânlar yüzünden sessizlik arayanlar için biraz gürültülü olabilir.", visitedOn: "2025-09-01", stayType: "TENT" },
  { campsiteName: "Olimpos Kamp Bölgesi", author: "ayse", overall: 4, cleanliness: 4, quiet: 3, safety: 4, scenery: 5, access: 4, body: "Eylülde gitmek çok iyiydi, deniz sıcak, kalabalık azdı.", visitedOn: "2025-09-01", stayType: "TENT" },
  { campsiteName: "Abant Gölü Tabiat Parkı Kamp Alanı", author: "mehmet", overall: 4, cleanliness: 5, quiet: 4, safety: 5, scenery: 5, access: 5, body: "Ankara ve İstanbul'dan kolay ulaşım. Hafta sonu kalabalık, hafta içi çok huzurlu. Geceler sonbaharda soğuk, kalın uyku tulumu alın.", visitedOn: "2025-10-01", stayType: "CARAVAN" },
  { campsiteName: "Salda Gölü Kıyısı Kamp Bölgesi", author: "zeynep", overall: 4, cleanliness: 3, quiet: 4, safety: 4, scenery: 5, access: 4, body: "Gölün rengi fotoğraflardan bile güzel. Koruma kurallarına uyalım, kumsalda yürürken ayakkabı giymek gerekiyor.", visitedOn: "2026-07-01", stayType: "CAR" },
  { campsiteName: "Gökçeada Aydıncık Sahil Kamp Alanı", author: "ayse", overall: 5, cleanliness: 4, quiet: 5, safety: 5, scenery: 5, access: 3, body: "Uçsuz bucaksız kumsal, rüzgâr var ama çadırı iyi bağlayınca sorun yok. Su ihtiyacını önceden planlayın.", visitedOn: "2026-08-01", stayType: "TENT" },
  { campsiteName: "Kapadokya Göreme Kamp Alanı", author: "mehmet", overall: 5, cleanliness: 5, quiet: 4, safety: 5, scenery: 5, access: 5, body: "Karavanla gittik, elektrik ve su bağlantısı sorunsuzdu. Sabah balonlar kamp alanının tepesinden geçiyor.", visitedOn: "2026-04-01", stayType: "CARAVAN" },
  { campsiteName: "Uzungöl Çevresi Kamp Alanı", author: "zeynep", overall: 3, cleanliness: 3, quiet: 2, safety: 4, scenery: 5, access: 4, body: "Manzara çok güzel ama yaz sezonunda trafik ve kalabalık yoğun. Göle biraz uzak bir yer bulmak daha huzurlu.", visitedOn: "2025-08-01", stayType: "CAR" },
  { campsiteName: "Akyaka Gökova Kamp Alanı", author: "ayse", overall: 4, cleanliness: 4, quiet: 4, safety: 4, scenery: 4, access: 4, body: "Rüzgâr sörfü için ideal, Azmak'ta yüzmek çok keyifli. Karavan yerleri düzgün.", visitedOn: "2025-07-01", stayType: "CARAVAN" },
]
