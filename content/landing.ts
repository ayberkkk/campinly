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
    /** Başlığın sonundaki, sarı patika çizgisiyle vurgulanan kısım (başlığın sonu olmalı) */
    accent: string
    lead: string
    primary: LandingLink
    nearby: LandingLink
    search: { label: string; placeholder: string }
    mapAriaLabel: string
    mapCaption: string
    assurances: string[]
    /** Fotoğraf kaydırıcısı: görseller örnektir, hiçbiri belirli bir kamp alanı değildir */
    carousel: {
      label: string
      select: string
      prev: string
      next: string
      pause: string
      play: string
      example: string
      slides: { src: string; tag: string; href: string; icon: "tent" | "caravan" | "shower" | "nearSea"; position: string; pan: [string, string] }[]
    }
  }
  mapSection: { heading: string; lead: string; link: LandingLink }
  featured: { heading: string; lead: string; allLink: LandingLink }
  forum: { heading: string; lead: string; allLink: LandingLink; replies: string; noReplies: string; emptyBody: string; emptyLink: LandingLink; panelLabel: string }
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
  /** Ücretsiz üyelik bölümü: fiyat vurgusu + üye olmadan / üyelikle neler yapılır */
  membership: {
    heading: string
    lead: string
    /** Büyük yazılan fiyat ("0 ₺") ve altındaki kısa açıklama */
    price: string
    priceNote: string
    facts: string[]
    guest: { title: string; items: string[] }
    member: { title: string; items: string[] }
    cta: LandingLink
    /** Giriş yapmış üye için */
    memberCta: LandingLink
  }
  explore: {
    heading: string
    lead: string
    items: { title: string; body: string; href: string; icon: "tent" | "caravan" | "free" | "water" | "electricity" | "shower" | "pets" | "nearSea" | "forested" }[]
  }
  provinces: { heading: string; lead: string; countSuffix: string; allLink: LandingLink }
  blog: { heading: string; lead: string; allLink: LandingLink }
  prep: { heading: string; lead: string; items: { title: string; body: string }[] }
  faq: { heading: string; lead: string; items: { q: string; a: string }[] }
  community: {
    heading: string
    lead: string
    soonLabel: string
    items: { title: string; body: string; live?: boolean; href?: string }[]
    /** Ziyaretçi için kayıt çağrısı */
    cta: LandingLink
    /** Kayıt çağrısının yanındaki not: üyeliğin ücretsiz olduğunu vurgular */
    ctaNote: string
    /** Giriş yapmış üye için */
    memberCta: LandingLink
    memberSecondary: LandingLink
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
    accent: "yeri bul.",
    lead: "Türkiye'deki kamp ve karavan alanları tek haritada. Ücreti, olanakları ve kampçıların notları yola çıkmadan önce elinin altında.",
    primary: { label: "Haritayı aç", href: "/harita" },
    nearby: { label: "Yakınımdaki kamplar", href: "/harita?konum=1" },
    search: { label: "Kamp alanı ya da il ara", placeholder: "Kamp alanı veya il ara" },
    mapAriaLabel: "Türkiye'deki kamp alanlarının nokta haritası",
    mapCaption: "Her nokta bir kamp alanı. Sarı olanlar ücretsiz.",
    assurances: [
      "Üye olmadan harita ve listeye bakabilirsin; üyelik de ücretsiz.",
      "Yol tarifi Google, Apple ya da Yandex Haritalar'da açılır.",
      "Bilinmeyen bilgi “bilinmiyor” yazar, tahmin yürütülmez.",
    ],
    carousel: {
      label: "Kamp manzaraları",
      select: "Görsel seç",
      prev: "Önceki görsel",
      next: "Sonraki görsel",
      pause: "Otomatik geçişi durdur",
      play: "Otomatik geçişi başlat",
      example: "Örnek görsel",
      slides: [
        { src: "/foto/hero.jpg", tag: "Deniz kıyısı", href: "/kamp-alanlari?olanak=deniz", icon: "nearSea", position: "28% 50%", pan: ["-1.5%", "-1%"] },
        { src: "/foto/karavan.jpg", tag: "Karavanla", href: "/kamp-alanlari?karavan=1", icon: "caravan", position: "68% 50%", pan: ["-2%", "-1%"] },
        { src: "/foto/aile.jpg", tag: "Aileyle", href: "/kamp-alanlari?olanak=dus,wc", icon: "shower", position: "42% 50%", pan: ["-1%", "-1.5%"] },
        { src: "/foto/gece.jpg", tag: "Gece gökyüzü", href: "/kamp-alanlari?cadir=1", icon: "tent", position: "62% 50%", pan: ["-1.5%", "1%"] },
      ],
    },
  },
  mapSection: {
    heading: "Türkiye'nin kamp haritası",
    lead: "Her nokta kayıtlı bir alan; noktaların şekli Türkiye'nin kendisi. Sarılar ücretsiz.",
    link: { label: "Haritada gez", href: "/harita" },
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
        body: "Puan ver, yorum yaz, alanın fotoğrafını ekle. Beğendiklerini favorilerine kaydet.",
      },
    ],
  },
  membership: {
    heading: "Üyelik ücretsiz. Öyle de kalacak.",
    lead: "Campinly'de ücretli plan, deneme süresi ya da gizli ücret yok. E-postan ya da Google hesabınla bir dakikada üye ol.",
    price: "0 ₺",
    priceNote: "Bugün, yarın, her zaman.",
    facts: ["Kart bilgisi istenmez", "Deneme süresi yok, süresi dolmaz", "Hesabını istediğin an silebilirsin"],
    guest: {
      title: "Üye olmadan",
      items: ["Harita ve liste", "Kamp alanı kartları", "Yol tarifi", "Yorumları ve fotoğrafları okumak"],
    },
    member: {
      title: "Ücretsiz üyelikle",
      items: ["Yorum yazmak ve puan vermek", "Fotoğraf eklemek", "Forumda konu açmak ve yanıtlamak", "Favoriler ve “kamp yaptıklarım” listesi"],
    },
    cta: { label: "Ücretsiz üye ol", href: "/kayit" },
    memberCta: { label: "Zaten üyesin, hesabına git", href: "/hesap" },
  },
  explore: {
    heading: "Nasıl bir yer arıyorsun?",
    lead: "Bir ihtiyaç seç, listeyi o süzgeçle aç. Görseller örnektir, kamp alanı değildir.",
    items: [
      { title: "Ücretsiz alanlar", body: "Giriş ücreti olmayan kamp ve karavan alanları.", href: "/kamp-alanlari?ucret=ucretsiz", icon: "free" },
      { title: "Çadırla gidilenler", body: "Çadır kurmaya uygun olarak işaretlenmiş alanlar.", href: "/kamp-alanlari?cadir=1", icon: "tent" },
      { title: "Karavan alanları", body: "Karavanla girilebilen park ve alanlar.", href: "/kamp-alanlari?karavan=1", icon: "caravan" },
      { title: "Elektrikli", body: "Elektrik bağlantısı olan alanlar; karavan ve uzun kalış için.", href: "/kamp-alanlari?olanak=elektrik", icon: "electricity" },
      { title: "Duş ve WC'li", body: "Aileyle giderken rahat eden alanlar.", href: "/kamp-alanlari?olanak=dus,wc", icon: "shower" },
      { title: "Suyu olan", body: "İçme ya da kullanma suyu bulunan alanlar.", href: "/kamp-alanlari?olanak=su", icon: "water" },
      { title: "Deniz kıyısı", body: "Denize yürüme mesafesindeki alanlar.", href: "/kamp-alanlari?olanak=deniz", icon: "nearSea" },
      { title: "Orman içi", body: "Ağaç gölgesinde, doğanın içindeki alanlar.", href: "/kamp-alanlari?olanak=orman", icon: "forested" },
      { title: "Evcil hayvan kabul eden", body: "Köpeğini ya da kedini yanına alabileceğin alanlar.", href: "/kamp-alanlari?olanak=evcil", icon: "pets" },
    ],
  },
  provinces: {
    heading: "İle göre göz at",
    lead: "En çok kamp alanı olan iller. Görseller bölgenin doğasından örneklerdir, kamp alanı değildir.",
    countSuffix: "alan",
    allLink: { label: "Tüm kamp alanları", href: "/kamp-alanlari" },
  },
  featured: {
    heading: "Öne çıkan kamp alanları",
    lead: "Kampçıların en yüksek puan verdiği alanlar. Puanı olmayanlar “Puan yok” yazar.",
    allLink: { label: "Puana göre tüm liste", href: "/kamp-alanlari?sirala=puan" },
  },
  forum: {
    heading: "Forumdan son konular",
    lead: "Ekipman, rota ve karavan sorularına kampçılar yanıt veriyor.",
    allLink: { label: "Tüm konular", href: "/forum" },
    replies: "yanıt",
    noReplies: "Yanıt yok",
    emptyBody: "Forumda henüz konu yok. İlk soruyu sen sor.",
    emptyLink: { label: "Konu aç", href: "/forum/yeni" },
    panelLabel: "Son forum konuları",
  },
  blog: {
    heading: "Blogdan",
    lead: "Rotalar, hazırlık ve kurallar. Yazının altında o yerdeki kamp alanlarını da bulursun.",
    allLink: { label: "Bütün yazılar", href: "/blog" },
  },
  prep: {
    heading: "Yola çıkmadan önce",
    lead: "Kamp alanı kartı iyi bir başlangıç; yine de şu altı şeye bir göz at.",
    items: [
      { title: "Açık olduğunu doğrula", body: "Giriş saatleri ve sezon değişebilir. Gitmeden önce işletmeyi ya da alanı yöneten kurumu ara." },
      { title: "Orman ve ateş kuralları", body: "Yaz aylarında ormanlık yerlerde ateş yasağı olabilir. Bölgenin güncel duyurularını kontrol et." },
      { title: "Su ve elektriği planla", body: "Kartta su ya da elektrik “bilinmiyor” yazıyorsa yanında getir; yolda aramak zaman kaybettirir." },
      { title: "Tarifi önceden kaydet", body: "Doğada çekim gücü zayıf olabilir. Yol tarifini ve alanın koordinatını evden çıkarken kaydet." },
      { title: "Havaya ve araziye bak", body: "Dere yatağına ve kıyıya yakın yerlerde rüzgâr ve yağış durumunu önceden kontrol et." },
      { title: "İz bırakma", body: "Çöpünü geri götür, ateşi söndürmeden ayrılma, başkalarının sessizliğine saygı göster." },
    ],
  },
  community: {
    heading: "Kampçılar için, kampçılardan",
    lead: "Bilgiyi birlikte güncel tutuyoruz. Puan ver, fotoğraf ekle, forumda sor.",
    soonLabel: "Çok yakında",
    items: [
      { title: "Yorum ve puan", body: "Temizlik, sessizlik, güvenlik, manzara ve ulaşımı ayrı ayrı puanla; hangi mevsimde, ne ile kaldığını yaz.", live: true },
      { title: "Fotoğraf", body: "Gittiğin alanın fotoğraflarını ekle; sonraki kampçılar yerin nasıl göründüğünü yola çıkmadan görsün.", live: true },
      { title: "Forum", body: "Ekipman, rota ve karavan sorularını sor, kamp arkadaşı ara.", live: true, href: "/forum" },
      { title: "Kendi listen", body: "Gitmek istediğin alanları favorilerine, gittiklerini “kamp yaptıklarım” listene kaydet.", live: true },
    ],
    cta: { label: "Ücretsiz üye ol", href: "/kayit" },
    ctaNote: "Üyelik tamamen ücretsiz. Ücretli plan yok, kart bilgisi istenmez.",
    memberCta: { label: "Foruma git", href: "/forum" },
    memberSecondary: { label: "Favorilerim", href: "/hesap/favoriler" },
  },
  faq: {
    heading: "Sık sorulanlar",
    lead: "Aklına takılan başka bir şey varsa forumda sorabilirsin.",
    items: [
      { q: "Campinly nedir?", a: "Türkiye'deki kamp ve karavan alanlarını harita ve liste halinde gösteren, kampçıların yorum ve fotoğraf paylaştığı topluluk sitesi. Tamamen Türkçe ve Türkiye'ye özel." },
      { q: "Bilgiler nereden geliyor, ne kadar güvenilir?", a: "Konum ve özellikler OpenStreetMap katkıcılarından ve resmî alan listelerinden gelir. Eksik bilgi tahminle doldurulmaz; bilinmeyen alan “bilinmiyor” yazar. Gitmeden önce alanı doğrulamanı öneririz." },
      { q: "Üye olmam gerekiyor mu?", a: "Harita ve liste için gerekmiyor. Yorum, puan, fotoğraf, forum ve favoriler için ücretsiz üyelik gerekiyor." },
      { q: "Yol tarifini nasıl alırım?", a: "Her alanın sayfasında Google, Apple ve Yandex Haritalar için bağlantılar var. Tarif, seçtiğin uygulamada açılır." },
      { q: "Eksik ya da yanlış bir bilgi görürsem ne yapmalıyım?", a: "Veri OpenStreetMap'ten geldiği için kaynağında düzeltebilirsin; düzeltme sonraki güncellemede buraya yansır. Haritada olmayan bir yeri “Kamp alanı öner” sayfasından bize gönderebilirsin; öneriler moderasyondan geçer." },
      { q: "Rezervasyon yapabilir miyim?", a: "Hayır. Campinly rezervasyon ya da ödeme almaz. Yer ayırtmak için alanla doğrudan iletişime geçmen gerekir." },
    ],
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
