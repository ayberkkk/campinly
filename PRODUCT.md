# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Türkiye'de kamp yapan herkes; dördü de birincil (kullanıcı onayı, 2026-12-08):
- **Karavan / araç üstü gezginleri** — yolda, telefondan, "bu gece nerede kalırım" sorusunu çözüyor; hızlı karar, yakınlık, olanaklar (su, elektrik, duş) ve ücret önemli.
- **Hafta sonu çadırcı aileler** — önceden planlıyor; temizlik, güvenlik, WC/duş, ulaşım bilgisine bakıyor.
- **Yeni başlayanlar** — nereye gideceğini ve neye dikkat edeceğini öğrenmek istiyor; güven ve açıklık arıyor.
- **Deneyimli doğa kampçıları** — ücretsiz/vahşi alanları arıyor, ekipman ve rota konuşuyor.
Çoğu kullanıcı mobilde, çoğu zaman yolda ve dışarıda (gün ışığı, zayıf bağlantı).

## Product Purpose
Türkiye'deki kamp ve karavan alanlarını harita ve liste halinde gösteren, kampçıların yorum/puan bıraktığı, fotoğraf paylaştığı ve forumda konuştuğu topluluk sitesi. Başarı: kampçının doğru yeri hızla bulması ve kendi deneyimini geri bırakması.

## Positioning
- Türkiye'ye özel ve tamamen Türkçe (81 il, yerel bilgi).
- Dürüst, kampçıdan kampçıya: yorumlar yalnızca kendi üyelerimizden; ziyaret mevsimi ve konaklama türü yazılı; Google verisi ayrı ve sınırlı tutulur.
- Topluluk ve forum: kamp arkadaşı, rota, ekipman.
- Ücretsiz/vahşi alanlar ile resmî (tabiat parkı, milli park) alanlar tek haritada.

## Operating Context
Telefon, yolda, açık havada; bağlantı zayıf olabilir. Yol tarifi Google/Apple/Yandex Haritalar'a devredilir. Veri temeli OpenStreetMap (ODbL, atıf zorunlu) + resmî seed dosyası + üye önerileri (moderasyonlu).

## Capabilities and Constraints
- Next.js 16 (App Router) + PostgreSQL/PostGIS + Auth.js; MapLibre + OpenFreeMap karoları (openstreetmap.org karo sunucuları kullanılmaz).
- Rotalar: `/` tanıtım sayfası (campinly.com açılışı), `/harita` keşif haritası, `/kamp-alanlari` liste, `/kamp/[slug]` detay; forum, profil, admin sonraki aşamalarda.
- Admin paneli kullanıcının cross-brow projesindeki admin/CMS örüntüsünden React'e uyarlanacak; tanıtım sayfası metinleri admin panelinden düzenlenebilir olacak.
- Scraping yok (Google Maps, park4night, iOverlander). Google puanı yalnızca detay sayfasında, talep üzerine, haritada asla.
- Rezervasyon/ödeme, DM, hava durumu, çevrimdışı harita kapsam dışı.

## Brand Commitments
- Ad: "Campinly" (arayüzde), `campinly` (kod/URL).
- Arayüz Türkçe, samimi "sen" dili.
- Logo yeniden tasarlanabilir (kullanıcı onayı).
- Görsel tercih (kullanıcı, bağlayıcı): beyaz ağırlıklı arayüz, yeşil ile uyumlu; önceki koyu + baştan sona yeşil görünüm reddedildi ("çok yapay zeka").
- Gerçek fotoğraf ağırlıklı olacak: üye fotoğrafları ve kamp alanının kendi (resmî/admin) fotoğrafı tasarımın merkezinde.

## Evidence on Hand
- Gerçek veri: ~2.400 OSM kamp alanı (Türkiye), 81 il / 974 ilçe sınırı, ücret/olanak sayıları (veritabanında).
- Fotoğraf: şu an yok (OSM'de neredeyse hiç foto yok). Üye ve resmî fotoğraflar sonraki aşamalarda gelecek — tasarım fotoğrafsız durumda da güzel çalışmalı.
- Gerçek yorum/kullanıcı yok; seed verisi "(örnek üye)" olarak işaretli. Sahte istatistik, referans, kullanıcı yorumu üretilmez.

## Product Principles
1. Yoldaki kampçı önce: en sık soruya ("yakında, uygun, açık mı, ne var?") en az dokunuşla cevap.
2. Dürüstlük görünür olsun: bilinmeyen "bilinmiyor" yazar, kaynak ve atıf açık, örnek veri örnek olarak işaretli.
3. Topluluğun emeği öne çıksın: üye fotoğrafı ve yorumu ürünün asıl değeri.
4. Türkiye'ye ait hissettirsin: dil, yer adları, il yapısı.

## Accessibility & Inclusion
WCAG AA kontrast, dışarıda gün ışığında okunabilirlik, 44px dokunma hedefleri, klavye erişimi, `prefers-reduced-motion` desteği.
