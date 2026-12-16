# Mükerrer kamp adayları — inceleme listesi (2026-12-16)

Kaynak: yerel veritabanı, `/admin/kamplar/mukerrer` ile aynı kural (200 m içinde, ad benzerliği > 0.4, iki ucu da yayında, "Farklı yerler" denmemiş). Canlıdaki liste aynı OSM verisinden geldiği için aynı çiftleri gösterir; slug'lar içe aktarma sırasına göre farklı olabilir, **adla bul**.

Toplam 625 çift: **27 isimli** (aşağıda tek tek), **598 isimsiz** (en az bir ucu "İsimsiz kamp alanı").

Birleştirme yalnızca yönetim panelinden yapılır (`/admin/kamplar/birlestir`); yorum, fotoğraf, favori taşınır, eski adres 308 ile yönlenir. Kalan taraf olarak **way/relation** olanı (alan çizimi) ya da yorumu/fotoğrafı olanı seç; hepsinde yorum sayısı 0.

## 1. Aynı yer — birleştir (13)

| İl | Ad | Uzaklık | Not |
|---|---|---|---|
| Antalya | Arif's camp site | 2 m | node + way → way kalsın |
| Nevşehir | Panorama Camping | 14 m | node + relation → relation kalsın |
| Çanakkale | Kömür Limanı / "Komur Limani" | 18 m | node + way → Türkçe adlı way kalsın |
| Sakarya | Kocaali Karavan Parkı | 26 m | node + way → way kalsın |
| Van | Alman Kampı | 37 m | iki node |
| Sinop | Martı Camping | 40 m | iki node |
| Hatay | Orient Camping | 46 m | iki node |
| Antalya | Rido Camp | 61 m | node + way → way kalsın |
| Muğla | Göl Bahçe | 72 m | iki node |
| Rize | Danzi Camping | 82 m | iki node |
| Muğla | Limonata | 191 m | aynı ad, iki node; işletme tek |
| Muğla | Mandalin camping / Mandalin | 68 m | aynı işletme |
| Ankara | Çeltikçi Kamp Alanı / Çeltikçi Karavan Kamp Alanı | 44 m | node + way → way kalsın |

## 2. Bakıp karar ver (7)

| İl | Çift | Uzaklık | Neden emin değilim |
|---|---|---|---|
| Antalya | Kozan Dayi Camping / Kozan Camping and cafeteria | 10 m | büyük olasılıkla aynı işletme, adlar farklı yazılmış |
| Kahramanmaraş | Başkonuş Yaylası Kamp Alanı / Başkonuş Yaylası Karavan Parkı | 96 m | aynı tesisin çadır ve karavan bölümü olabilir |
| Bitlis | "Campground with a nice view…" (iki kayıt) | 71 m | iki gezginin aynı yeri ayrı işaretlemesi gibi |
| Mersin | Milyonfest Su Plajı / Su Plajı | 135 m | aynı plaj olabilir |
| Antalya | "1 tent, not very good" (iki kayıt) | 184 m | aynı ad ama uzak; ikisi de zayıf kayıt (gizlemek de bir seçenek) |
| Antalya | Adrasan koreli glamping camp / Adrasan camping Karavan | 143 m | büyük olasılıkla iki ayrı işletme |
| Antalya | "Место под 1 палатку" (iki kayıt) + "Место под палатку" | 45–82 m | tek çadırlık yabani noktalar; büyük olasılıkla ayrı noktalar |

## 3. Farklı yerler — "Farklı yerler" de (7)

| İl | Çift | Uzaklık |
|---|---|---|
| Antalya | Space for two tents / Space for one tent | 10 m |
| Kırklareli | İlyas Baba Çadır Kamp… / Carpe Diem Çadır Kamp… | 193 m |
| Antalya | "Место под пару палаток" / "Место под 3 палатки" | 76 m |
| Aydın | Önder Camping / Yat Camping | 49 m |
| Antalya | Paşa Camping / Beach camping | 171 m |

(İkinci gruptaki son iki Rusça kayıt da büyük olasılıkla buraya girer.)

## 4. İsimsiz çiftler (598)

- **66 çift 30 m'den yakın:** büyük olasılıkla aynı noktanın iki kez işaretlenmesi.
- **532 çift 30–200 m arası:** çoğu ayrı yabani kamp noktaları (özellikle Antalya/Muğla kıyısı); "aynı yer" demek için ad yok.
- Elle tek tek birleştirmek verimsiz. Seçenekler: (a) 30 m altı isimsizleri toplu birleştiren bir yönetim komutu, (b) isimsiz çiftleri mükerrer kuyruğundan çıkarıp listeyi isimlilere indirmek. Karar kullanıcıda.
