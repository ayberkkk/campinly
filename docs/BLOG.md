# Blog

Amaç: "kamp yapılacak yerler", "çadır nereye kurulur" gibi aramalardan ziyaretçi almak ve onu haritaya, il sayfalarına taşımak.

## Nasıl çalışır
- Yazılar `BlogPost` tablosunda; yönetim: `/admin/blog` (yalnızca admin). Markdown yazılır, önizlenir, taslak ya da yayında olur.
- Adresler: `/blog`, `/blog/konu/<konu>`, `/blog/<yazı>`. Konular `lib/content/blog.ts`. Yazısı olmayan konu 404; boş blog `noindex`.
- Yayın koşulu: özet en az 50 karakter, en az 150 kelime, kapak açıklaması. Yayınlanmış yazının adresi değişmez.
- Her yazıda isteğe bağlı il ve özellik: altta o süzgece uyan gerçek kamp kartları çıkar.
- Olmayan ya da taslak adres gerçek 404: `lib/page-gate.ts` (proxy). Aynı kapı il/ilçe sayfalarında da var.
- SEO: canonical, Open Graph, BlogPosting + BreadcrumbList JSON-LD, site haritası. Ana sayfa, üst menü ve altbilgiden bağlantı.
- İlk yazılar `content/blog/*.md`. `npm run db:seed:blog` taslak açar, `-- --yayinla` yayınlar; var olana dokunmaz.

## Yazılanlar (Aralık 2026, yerelde yayında; üretimde taslak olarak yükle)
mugla-kamp-alanlari, izmir-kamp-alanlari, istanbula-yakin-kamp-alanlari, uyku-tulumu-nasil-secilir, kamp-cadiri-nasil-secilir, cocukla-kamp, kopekle-kamp, kisin-kamp, karavan-nereye-park-edilir, ormana-giris-yasagi-kamp.
Tarihli bilgiler (valilik yasakları 2025, DKMP 4 kat ceza Mart 2026, İstanbul karavan genelgesi Eylül 2025) her yıl gözden geçirilmeli.

## Sıradaki yazılar (öneri; arama hacmi ölçülmedi)
1. Karavanla deniz kıyısı rotası (karavan, karavan)
2. Milli parklarda kamp: ücretler ve kurallar (kurallar; DKMP tarifesi PDF'ten doğrulanmalı)
3. Karadeniz yayla kampı (rotalar)
4. Kamp ocağı ve yemek (ekipman)

Yayına çıkınca Search Console'daki gerçek sorgulara göre bu sırayı değiştir.

## İkinci parti ve forum konuları (14 Aralık 2026)
- 10 yeni yazı: Ankara, Bolu, Bursa, Çanakkale, Kapadokya, 750 kg altı karavan, panel/akü hesabı, buzdolabı, yoğuşma, mat R değeri.
- Forum: `content/forum/*.md` (22 konu), `npm run db:seed:forum`; var olana dokunmaz. Tek resmî hesap `campinly`, "Resmî hesap" rozetiyle. Sahte üye ya da uydurma deneyim yazılmaz.
- Her yıl bak: Uludağ kayıt ve ücretleri, Yedigöller yolu, Bozcaada yasağı, O1 karavan tescili. O1 muayene süresi resmî metinden doğrulanamadı.
