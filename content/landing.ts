/**
 * Açılış sayfası (/) metinlerinin TEK kaynağı.
 * Aşama f'de bu yapı yönetim panelinden (CMS) düzenlenecek: bileşenler metni yalnızca buradan okur,
 * JSX içinde sabit metin yoktur. Sayılar (kamp, il, ücretsiz...) bu modüle girmez; canlı veriden gelir.
 * `{n}` gibi yer tutucu kullanılmaz; sayı ayrı bir alandır, etiket ayrı.
 */
export type LandingLink = { label: string; href: string }

export type LandingContent = {
  meta: { title: string; description: string; ogTitle: string; ogDescription: string }
  hero: {
    title: string
    lead: string
    primary: LandingLink
    nearby: LandingLink
    secondary: LandingLink
    mapAriaLabel: string
    mapCaption: string
    featuredHeading: string
  }
  figures: {
    heading: string
    note: string
    labels: { camps: string; provinces: string; free: string; caravans: string }
  }
  how: {
    heading: string
    lead: string
    steps: { title: string; body: string; soon?: boolean }[]
  }
  provinces: { heading: string; lead: string; countSuffix: string; allLink: LandingLink }
  community: {
    heading: string
    lead: string
    soonLabel: string
    items: { title: string; body: string }[]
    cta: LandingLink
  }
  sources: { heading: string; body: string; link: LandingLink; osmLink: LandingLink }
  finalCta: { heading: string; body: string; button: LandingLink }
}

export const landing: LandingContent = {
  meta: {
    title: "Campinly | Türkiye kamp rehberi ve topluluğu",
    description:
      "Türkiye'deki kamp ve karavan alanları tek haritada. Ücret, olanak ve puana göre süz, yakınındaki alanları bul, gidenlerin yorumlarını oku.",
    ogTitle: "Campinly: çadırını kuracağın yeri bul",
    ogDescription: "Türkiye'nin kamp ve karavan alanları, ücreti ve olanaklarıyla tek haritada.",
  },
  hero: {
    title: "Çadırını kuracağın yeri bul.",
    lead: "Türkiye'deki kamp ve karavan alanları tek haritada. Yola çıkmadan önce, daha önce gidenlerin yorumlarından ne bulacağını öğren.",
    primary: { label: "Haritayı aç", href: "/harita" },
    nearby: { label: "Yakınımdaki kamplar", href: "/harita?konum=1" },
    secondary: { label: "Listeye göz at", href: "/kamp-alanlari" },
    mapAriaLabel: "Türkiye'deki kamp alanlarının nokta haritası",
    mapCaption: "Her nokta bir kamp alanı. Turuncu olanlar ücretsiz.",
    featuredHeading: "Haritadan üç alan",
  },
  figures: {
    heading: "Şu an haritada",
    note: "Sayılar canlı veriden gelir.",
    labels: { camps: "kamp ve karavan alanı", provinces: "ilde kayıtlı alan", free: "ücretsiz alan", caravans: "karavan alanı" },
  },
  how: {
    heading: "Nasıl çalışır",
    lead: "Dört durak: bul, oku, git, paylaş.",
    steps: [
      {
        title: "Haritada bul",
        body: "Haritayı gez, bir il seç ya da konumuna en yakın alanları getir. Çadır, karavan, ücretsiz, su ve elektrik gibi filtrelerle daralt.",
      },
      {
        title: "Kartı oku",
        body: "Her alanın kartında olanaklar, ücret ve koordinat var. Bilinmeyen bilgi “bilinmiyor” yazar; tahmin yürütmeyiz.",
      },
      {
        title: "Yola çık",
        body: "Google, Apple ya da Yandex Haritalar ile tek dokunuşta yol tarifi al.",
      },
      {
        title: "Gittiysen paylaş",
        body: "Puan ver, yorum yaz, fotoğraf ekle. Bu adımlar çok yakında açılıyor.",
        soon: true,
      },
    ],
  },
  provinces: {
    heading: "İle göre göz at",
    lead: "En çok kamp alanı olan iller.",
    countSuffix: "alan",
    allLink: { label: "Tüm kamp alanları", href: "/kamp-alanlari" },
  },
  community: {
    heading: "Kampçılar için, kampçılardan",
    lead: "Bilgiyi birlikte güncel tutacağız. Bunlar yolda; hazır olanları işaretledik.",
    soonLabel: "Çok yakında",
    items: [
      { title: "Yorum ve puan", body: "Temizlik, sessizlik, güvenlik, manzara ve ulaşımı ayrı ayrı puanla; hangi mevsimde, ne ile kaldığını yaz." },
      { title: "Forum", body: "Ekipman, rota ve karavan sorularını sor, kamp arkadaşı ara." },
      { title: "Kendi listen", body: "Gitmek istediğin ve favori kamp alanlarını kaydet." },
    ],
    cta: { label: "Ücretsiz üye ol", href: "/kayit" },
  },
  sources: {
    heading: "Verinin kaynağı",
    body: "Kamp alanlarının konumu ve özellikleri OpenStreetMap katkıcılarından gelir (ODbL lisansı). Harita OpenFreeMap ve OpenMapTiles ile çizilir. Eksik ya da yanlış bir bilgi görürsen kaynağında düzeltebilirsin; düzeltme sonraki güncellemede buraya yansır.",
    link: { label: "Veri kaynakları ve atıflar", href: "/yasal/veri-kaynaklari" },
    osmLink: { label: "© OpenStreetMap katkıcıları", href: "https://www.openstreetmap.org/copyright" },
  },
  finalCta: {
    heading: "Bir sonraki kampın nerede?",
    body: "Haritayı aç, bir nokta seç, kartı oku.",
    button: { label: "Haritayı aç", href: "/harita" },
  },
}
