export const SEED_FORUM_CATEGORIES = [
  { slug: "genel-sohbet", name: "Genel Sohbet", description: "Kamp ve doğa üzerine her konuda sohbet.", order: 1 },
  { slug: "ekipman", name: "Ekipman", description: "Çadır, uyku tulumu, ocak ve diğer kamp malzemeleri.", order: 2 },
  { slug: "rota-gezi-plani", name: "Rota & Gezi Planı", description: "Rota önerileri, gezi planları ve yol notları.", order: 3 },
  { slug: "karavan", name: "Karavan", description: "Karavan ve motokaravan kampçılığı, donanım ve park yerleri.", order: 4 },
  { slug: "soru-cevap", name: "Soru-Cevap", description: "Merak ettiklerinizi sorun, deneyimli kampçılar yanıtlasın.", order: 5 },
  { slug: "kamp-arkadasi-ariyorum", name: "Kamp Arkadaşı Arıyorum", description: "Birlikte kamp yapacak arkadaşlar bulun.", order: 6 },
] as const

export type SeedPost = { author: "ayse" | "mehmet" | "zeynep" | "admin" | "moderator"; body: string }
export type SeedTopic = {
  categorySlug: (typeof SEED_FORUM_CATEGORIES)[number]["slug"]
  title: string
  author: SeedPost["author"]
  campsiteName?: string
  pinned?: boolean
  posts: SeedPost[]
}

export const SEED_FORUM_TOPICS: SeedTopic[] = [
  {
    categorySlug: "genel-sohbet",
    title: "Campinly'e hoş geldiniz: forum kuralları ve tanışma",
    author: "admin",
    pinned: true,
    posts: [
      { author: "admin", body: "Merhaba kampçılar! Bu başlık **tanışma ve kurallar** başlığıdır.\n\n- Saygılı olalım, kişisel saldırı ve reklam yok.\n- Kamp alanlarının doğasına zarar vermeyelim, çöpümüzü geri götürelim.\n- Konum paylaşırken özel mülkleri ve koruma alanı kurallarını göz önünde bulunduralım.\n\nKendinizi tanıtmak ister misiniz?" },
      { author: "ayse", body: "Merhaba! Ege kıyılarında hafta sonu çadır kampı yapıyorum. Tanıştığımıza memnun oldum." },
    ],
  },
  {
    categorySlug: "ekipman",
    title: "İlk çadır için nelere dikkat etmeli?",
    author: "zeynep",
    posts: [
      { author: "zeynep", body: "İlk çadırımı almak istiyorum. Yağmura dayanıklılık, ağırlık ve kurulum kolaylığı arasında nasıl bir denge kurmalıyım? Genelde iki kişilik düşünüyorum." },
      { author: "mehmet", body: "Suya dayanıklılık değerine (mm) bakın; en az 3000 mm zemin ve 2000 mm tavan iyi bir başlangıç. İki kişilik kullanım için **üç kişilik** çadır almanızı öneririm, eşyalara da yer kalıyor." },
      { author: "ayse", body: "Bir de kurulumu evde bir kere deneyin, kamp alanında rüzgârda ilk kez kurmaya çalışmak zor oluyor." },
    ],
  },
  {
    categorySlug: "rota-gezi-plani",
    title: "Ege kıyısında 5 günlük kamp rotası önerisi",
    author: "ayse",
    campsiteName: "Assos Antik Liman Çevresi Kamp Alanı",
    posts: [
      { author: "ayse", body: "Assos'tan başlayıp Kadırga Koyu ve Bozcaada'ya uzanan 5 günlük bir rota planlıyorum. Önerileriniz var mı? Haziran başı gitmeyi düşünüyorum." },
      { author: "mehmet", body: "Bozcaada feribotu için sabah ilk seferi tercih edin, öğleden sonra sıra uzayabiliyor." },
    ],
  },
  {
    categorySlug: "karavan",
    title: "Karavan için su ve elektrik bağlantısı olan alanlar",
    author: "mehmet",
    posts: [
      { author: "mehmet", body: "Hangi kamp alanlarında karavan için elektrik ve su bağlantısı sorunsuz çalışıyor? Kapadokya'da iyi deneyimim oldu; başka bölgeleri de merak ediyorum." },
    ],
  },
  {
    categorySlug: "soru-cevap",
    title: "Milli parklarda kamp yapmak için izin gerekir mi?",
    author: "zeynep",
    posts: [
      { author: "zeynep", body: "Milli parklarda kamp için ayrıca izin alınması gerekiyor mu, yoksa belirlenmiş alanlarda giriş ücretiyle mi yapılıyor?" },
      { author: "moderator", body: "Genel kural olarak yalnızca park yönetiminin belirlediği kamp alanlarında konaklanabilir. Güncel kurallar ve ücretler parka göre değişir; gitmeden önce ilgili park yönetiminden teyit almanızı öneririz." },
    ],
  },
  {
    categorySlug: "kamp-arkadasi-ariyorum",
    title: "Hafta sonu Abant için kamp arkadaşı",
    author: "mehmet",
    campsiteName: "Abant Gölü Tabiat Parkı Kamp Alanı",
    posts: [
      { author: "mehmet", body: "Önümüzdeki hafta sonu Abant'ta kamp yapmayı düşünüyorum, araçla gideceğim. Katılmak isteyen olursa buluşalım." },
    ],
  },
]

export const SEED_BADGES = [
  { code: "FIRST_REVIEW", name: "İlk Yorum", description: "İlk kamp alanı yorumunu yazdı.", icon: "message-square" },
  { code: "TEN_STAYS", name: "10 Kamp", description: "10 farklı kamp alanında konakladı.", icon: "tent" },
  { code: "PHOTOGRAPHER", name: "Fotoğrafçı", description: "10 fotoğraf paylaştı.", icon: "camera" },
  { code: "FORUM_REGULAR", name: "Forum Müdavimi", description: "Forumda 25 gönderi yazdı.", icon: "messages-square" },
  { code: "HELPFUL", name: "Faydalı Yorumcu", description: "Yorumları 10 kez faydalı bulundu.", icon: "thumbs-up" },
] as const
