# Campinly Tasarım Sistemi: "Patika"

Kaynak: `app/globals.css` (token'lar), `app/layout.tsx` (fontlar), `components/brand/logo.tsx`, `lib/map/colors.ts`.
Önceki "Saha rehberi" (koyu + baştan sona yeşil) kullanıcı tarafından reddedildi ve bu belgeyle değiştirildi.

## 1. Yön

**Kullanım sahnesi:** Yolda, telefonla, gün ışığında; tek el, zayıf bağlantı. Yüksek kontrast, 44px dokunma hedefi, hafif sayfalar.

**Kimlik:** Beyaz kâğıt, tek ana renk (ladin yeşili) ve **site işareti** (favicon: iğne + karabina, ortası sarı nokta). Madde imi ve etiket işareti olarak tekrar eder (`components/landing/waymark.tsx` → `LogoMark`); eski yeşil-beyaz patika çubuğu kullanıcı kararıyla kaldırıldı (2026-12-12), yalnızca harita kümelerinde durur. Başka süs yok; yeşil yalnızca eylem ve işaret rengidir.

**Hatırlanacak tek şey:** site işareti. Geri kalanı sessiz kalır.

**Kaçınılanlar:** krem zemin + terakota, koyu zemin + asit yeşil, serif başlık, eş kartlı SaaS ızgarası, büyük harf etiket, gradyan metin, süs olarak cam efekti (yalnızca yüzen çubuklarda, §14), sahte istatistik/yorum.

## 2. Renk (oklch)

| Token | Açık | Koyu (kullanılmıyor) | Rol |
|---|---|---|---|
| `background` / `card` | `oklch(1 0 0)` | `oklch(0.185 0.01 165)` / `0.23` | Beyaz kâğıt / nötr gece |
| `foreground` | `oklch(0.22 0.025 165)` | `oklch(0.95 0.008 150)` | Mürekkep |
| `primary` | `oklch(0.4 0.09 156)` | `oklch(0.78 0.12 150)` | Ladin yeşili: düğme, bağlantı, işaret |
| `secondary` / `muted` | `oklch(0.972 0.008 150)` | `0.27-0.28 0.012 165` | Sakin yüzey |
| `muted-foreground` | `oklch(0.46 0.025 165)` | `oklch(0.74 0.02 155)` | İkincil metin |
| `accent` | `oklch(0.95 0.028 150)` | `oklch(0.31 0.03 158)` | Aktif gezinme, hover |
| `ember` | `oklch(0.83 0.16 88)` | `oklch(0.84 0.15 88)` | Patika sarısı: yalnızca küçük işaret ve dolgu (metin rengi değil) |
| `water` | `oklch(0.5 0.09 235)` | `oklch(0.74 0.09 230)` | Su |
| `border` | `oklch(0.91 0.01 150)` | `oklch(0.33 0.014 165)` | Ayırıcı |
| `input` | `oklch(0.62 0.02 155)` | `oklch(0.5 0.02 160)` | Form kenarı (≥3:1) |
| `ring` | `oklch(0.5 0.13 155)` | `oklch(0.72 0.13 150)` | Odak halkası |

**Yalnızca açık tema** (kullanıcı kararı, beyaz ağırlıklı). Koyu sütunu ve `colors.ts` içindeki koyu palet yedekte; `dark:` varyantı hiç eşleşmez, harita her zaman açık. Kontrast değerleri yeniden ölçülmeli (bekleyen iş). `theme-color`: `#ffffff`.

## 3. Tipografi

- **Başlık:** Bricolage Grotesque 600/700 (`font-display`, `h1-h3`). **Gövde:** Hanken Grotesk (`font-sans`). İkisi de `latin` + `latin-ext` (ğ ş ı İ ç ö ü).
- Mono yalnızca koordinat yazımında.
- Ölçek: `text-display` clamp(2.25-4rem), `text-title` clamp(1.625-2.25rem), gövde 1rem, yasal metin 1.0625rem/1.7, ölçü ≤ 68ch.

## 4. Şekil ve derinlik

- Yarıçap 0.625rem tabanlı; kartlar beyaz zemin + 1px kenar, gölge yok. Derinlik kenar ve zemin tonuyla.
- Hareket: yalnızca ana sayfada (`/`): kahraman fotoğraf kaydırıcısı (yavaş çapraz solma + hafif Ken Burns, yalnızca opacity/transform) ve kaydırınca beliren bölümler (opacity + transform, 480-560 ms üstel yavaşlama, bir kez, kısa sıralı gecikme). Operate yüzeyleri (harita, liste, detay, forum, hesap) sakin kalır: yalnızca kullanıcı eylemine yanıt. Her hareketin `prefers-reduced-motion` yolu var (kaydırıcı sabit ilk görsel, bölümler gizlenmez).
- Etkileşim hareketi (tüm yüzeyler): basılabilir öğeler `active:scale-[0.97]` (büyük kartlarda 0.99), 150 ms `ease-out-strong`. Eğriler: `ease-out-strong` (giriş/çıkış, UI), `ease-in-out-strong` (ekranda yer değiştirme), `ease-drawer` (sheet/çekmece, 300 ms; çıkış 200 ms). UI ≤ 300 ms, çıkış girişten hızlı, klavye eylemleri animasyonsuz. Tailwind v4'te `scale-*`/`translate-*` ayrı CSS özellikleridir: geçiş listesine `transform` ile birlikte `translate,scale` yaz (ya da `transition-transform`). Diyalog/sheet örtüsü `bg-foreground/25`, bulanıklık yok.

## 5. Harita

`lib/map/colors.ts` aynı aileyi izler: beyaz kâğıt, açık yeşil orman/park, mavi su, sarımsı ana yol, ladin yeşili patika/işaret. Küme çizimi patika işareti (yeşil levha, beyaz bant, sayı). Pinler "tabela" biçiminde kaldı: ücretli yeşil, ücretsiz sarı, bilinmiyor beyaz.

Keşif sayfası (`/harita`): yan liste paneli yalnızca ≥1024px; altında tam genişlik harita + alt panel (bottom sheet). Filtre çipleri tek satır, yatay kayar, sağ kenar soluklaşması. "Harita işaretleri" açıklaması varsayılan kapalı, "İşaretler" çipiyle açılır. OSM atfı her boyutta görünür kalır.

## 6. Giriş ve kayıt

Ortada tek kart: solda tanıtım paneli (md ve üstü; kot çizgileri + patika işaretli maddeler), sağda form. Site başlığı, alt bilgi ve sekme çubuğu gizli (`data-auth-page` + `globals.css`); kartın altında yasal bağlantılar. Açılışta tek sahnelenmiş an (kart, kot çizgileri, maddeler, işaret boyası), `prefers-reduced-motion` ile kapanır. Şablon: menuongo.com hesap oluşturma sayfasından yalnızca yerleşim fikri alındı.

## 7. Kontrast (ölçüldü, açık tema)

foreground/background 17.2, muted-foreground/background 7.0, primary/background 8.8, primary-foreground/primary 8.6, ember-foreground/ember 9.4, destructive/background 6.6, ring/background 5.6, input kenarı 3.6.

## 8. Bekleyenler

390px mobil görünüm (pencere küçültme dar görünüme geçmedi; gerçek cihazda bakılmalı), kamp detay sayfasının görsel kontrolü, pin biçiminin (tabela) istenirse patika işaretine çevrilmesi, `/hesap/onay` sayfası eski tek kart düzeninde.

## 9. Ana sayfa (`/`)

İkna yüzeyi; "Patika" kimliği korunur, ritim fotoğraf ve kaydırıcılarla güçlenir.
- **Kahraman:** tam ekran fotoğraf kaydırıcısı (`hero-slider.tsx`; masaüstünde tam alan, mobilde üst %72 + koyu mürekkep panel). 7 sn/slayt; ilerleme çubuğu sayaçtır (`animationend`), fare/odak/gizli sekme/duraklat düğmesiyle durur. Metin kontrastı sol-alt koyu scrim ile (`.hero-scrim`), gradyan metin yok. Başlıkta son kısım sarı patika çizgisiyle vurgulanır; birincil düğme sarı (dolgu), ikincil çerçeveli. Görseller örnektir; etiket ("Karavanla", "Aileyle"...) süzülmüş listeye gider ve "Örnek görsel" yazar, hiçbiri belirli bir kamp değildir.
- **Harita bölümü:** nokta haritası + canlı sayılar kahramanın hemen altında, tek sahnelenmiş an: bölüm görünür olunca noktalar batıdan doğuya belirir (`Reveal kind="stage"`).
- **İle göre göz at** (`provinces.tsx`, `province-showcase.tsx`): büyük görsel sahnesi + küçük görselli 18 illik liste; üstüne gelinen ya da odaklanan il sahneye çıkar (250 ms), vurgu zemini satırlar arasında kayar. Her ilin görseli var; kendi görseli olmayanda benzer bölge görseli (`province-photos.ts`).
- **Öne çıkan kamplar** (`featured-camps.tsx`, `scatter-board.tsx`): masaya saçılmış eğik fotoğraf kartları; görünürken en yakın kenardan dönerek gelir, fareyle sürüklenir, üstüne gelince düzelir; "Yan yana diz / Masaya dağıt" düğmesi düzeni değiştirir. Kampın fotoğrafı yoksa doğa görseli + "Örnek görsel" etiketi. Üst üste binen kâğıt hissi için gölge yalnızca burada kullanılır. Mobilde 6 kart, sürükleme yok.
- **Ritim:** koyu kahraman, açık güven şeridi, gri-yeşil harita bandı, beyaz iller, gri-yeşil öne çıkanlar, beyaz ihtiyaçlar/nasıl çalışır, yeşil-gri hazırlık kartı, topluluk + forum son konular, SSS, fotoğraflı kapanış.
- **Kaydırınca belirme** (`reveal.tsx`): rise / slide / fade / stagger / stage türleri; sunucu çıktısı ve JS'siz görünüm tam görünür, ekranda olan bölüm animasyonsuz kalır.
- Başlıktaki arama mobilde gizlenir (kahramanın kendi araması var). Sayfa önbellekli kalır; oturuma bağlı parçalar Suspense içinde.


## 10. Yönetim paneli (`/admin`)

Operate yüzeyi: çalışan bir araç, süs yok. "Patika" yalnızca ton ve işaret olarak taşınır; yalnızca açık tema (cross-brow'un koyu kenar çubuğu alınmadı, düzeni alındı).
- **Kabuk** (`components/admin/admin-shell.tsx`): sabit sol menü 256px (`bg-sidebar`, 1px kenar), küçük grup etiketleri (Genel, Moderasyon, Topluluk, Sistem), etkin öğe `bg-accent` + ladin yeşili simge, bekleyen sayıları dolu yeşil hap rozet. Mobilde menü soldan `Sheet` çekmece. Üst çubuk: ekmek kırıntısı (mobilde yalnızca bulunulan sayfa), "Siteyi aç" (yeni sekme), kullanıcı. Site başlığı/altbilgisi/sekme çubuğu `data-admin-page` ile gizlenir (`globals.css`). Denetim kaydı menüde yalnızca yöneticiye görünür.
- **Sayfa:** başlık (`text-title`, ladin yeşili) + açıklama + sağda eylemler; içerik en çok `max-w-6xl`.
- **Tablo** (`data-table.tsx`): semantik `<table>`, `caption` sr-only, dar ekranda kaydırılabilir kap (klavye odaklı), `tabular-nums`, hover tonu; tüm satır tıklanabilir olsun diye ilk hücredeki gerçek `<a>` satırı kaplar (`RowLink`), satır içi diğer bağlantılar `relative z-10`.
- **Durum rozeti** (`status-badge.tsx`): renk + simge + metin (yalnız renk değil). Yayında/aktif yeşil, bekliyor/askıda patika sarısı zemin, gizli nötr, silinmiş/hata kırmızı.
- **Sayı kutusu:** başta site işareti, sayı `font-display` + `tabular-nums`; yalnızca gerçek veri, sahte karşılaştırma yok.
- **Onay diyaloğu** (`confirm-dialog.tsx`): ne olacağını cümleyle söyler, isteğe bağlı gerekçe, yıkıcıda "geri alınamaz" ve kırmızı düğme, gerekirse yazarak onay. Eylem sonucu `sonner` ile duyurulur.
- **Grafik** (`bar-chart.tsx`): kütüphanesiz SVG sütun, tek ton (ladin yeşili), eksen etiketli, her sütun odaklanır (`<title>` + okuma satırı), gizli tablo eşdeğeri, boş veri durumu.
- **Boş durum:** kesikli kenar, tek simge, tek cümle; "Kuyruk boş" başarı gibi sakin okunur.

### Dilim 2 eki (kamp verisi, öneriler)
- **Menü:** "Kamp verisi" grubu (Kamp alanları, Mükerrer adaylar, OSM içe aktarma; son ikisi yalnızca yönetici). Öneriler, Moderasyon grubunda bekleyen sayısı rozetiyle.
- **Konum seçici** (`components/suggest/location-picker.tsx`; hem herkese açık `/kamp-oner` hem yönetim düzenlemesi): OpenFreeMap haritası (openstreetmap.org döşemesi yok, atıf her zaman altta), dokununca/tıklayınca patika işaretli iğne; enlem/boylam alanları klavye ve ekran okuyucu yolu, Türkiye sınırı denetimi, "Konumumu kullan". Salt okunur önizleme kipi yönetim listesinde.
- **Üç durumlu olanak:** Var / Yok / Bilinmiyor; varsayılan Bilinmiyor (dürüstlük ilkesi: bilinmeyen "bilinmiyor" yazar).
- **Kilitli alan:** alan yanında kilit simgesi + metin ("Elle düzeltildi, OSM ezmez") ve "Kilidi aç" düğmesi.

## 11. Forum (`/forum`)

Bilerek ayrı bir yer: ana site gündüz, forum gece kampı. Okuma alanı yine açık renktir.
- **Kabuk** (`app/forum/layout.tsx`, `components/forum/shell/*`): kendi başlığı, alt bilgisi ve mobil alt çubuğu. `data-forum-page` sitenin kabuğunu gizler. Siteye dönüş her zaman görünür (başlıkta solda, mobilde alt çubukta).
- **Renk:** `--forum-ink` (#0e241d) gece yüzeyi, `--forum-ground` soluk yeşil zemin, beyaz paneller, sarı birincil eylem. `.forum-night` ortak bileşenlerin değişkenlerini koyu zemine çevirir; genel koyu tema değildir.
- **Ayrım çizgiyle değil dolguyla:** panellerde çerçeve ve gölge yok (form alanları hariç).
- **Kategori kimliği:** dolu renkli kare + simge (`category-tile.tsx`); yeni kategori nötr görünür, renk oradan verilir.
- **Düzen:** solda kategori kanalları (dar ekranda yatay şerit), ortada akış, yalnızca ana sayfada sağda yanıt bekleyenler. Yanıtsız konunun sayacı sarıdır.
- **Hareket:** girişte fotoğraf bir kez aydınlanır (opaklık); kanallarda kayan vurgu 200 ms. Başka giriş animasyonu yok.

`:has([data-…])` sayfa işaretleri gizli (Activity) sayfaları dışlamalıdır; kural `globals.css` içinde yazılı.

## 12. Ana sayfa bölümleri (2026-12-12)

Sıra: giriş, üç not, ihtiyaç karoları, harita + sayılar, iller, öne çıkanlar, adımlar, hazırlık, topluluk, SSS, kaynak, kapanış. Çerçeve, kesik çizgi ve kot çizgisi yok; yüzeyler dolu ve yumuşak köşeli. Desen kaynakları (kod kopyalanmadı, kütüphane eklenmedi):
- İhtiyaç karoları: fotoğraflı bento (Vengeance UI "Bento Grid"). Dokuz karo dört sütunu boşluksuz doldurur.
- Sayılar: §15; toplam bir kez sayarak gelir (`count-up.tsx`, "Stats Counter"); sunucu gerçek değeri yazar.
- Adımlar: her adımda arayüzün küçük sahnesi (`step-scenes.tsx`). İller: Animate UI "Highlight". Öne çıkanlar: "Image Scatter" + "Image Collage".
- Hazırlık: işaretlenebilen kontrol listesi (`prep-list.tsx`), işaretler yalnızca tarayıcıda durur.
- Topluluk: tam genişlikte yeşil alan; forum konuları konuşma balonu (`forum-latest.tsx`).
- SSS: solda sorular, sağda büyük cevap (`faq-panes.tsx`); dar ekranda altında açılır.
- Kapanış: soruya üç büyük cevap, üstüne gelinenin fotoğrafı belirir (`final-cta.tsx`).

## 13. İleti fotoğrafları

Tek fotoğraf kendi oranında, çoğu kare karolarda; dokununca büyür. Hazır 320/800/1600 WebP `srcset` (düz `<img>`). Yeni üyenin bekleyen fotoğrafı yalnızca kendisine, "onaydan sonra" notuyla görünür.

## 14. Telefon denetimleri (2026-12-12)

Desen kaynağı: AI UX Playground iOS 27 kiti (Liquid Glass, Tab Bar, Segmented Control, Search Bar) + `apple-design` becerisi. Kitin CSS'i yüklenmez, ölçüler kendi renk ve yazılarımızla uygulanır.
- **Alt sekme çubuğu** yüzen cam haptır (`.glass`), seçim hapı sekmeler arasında kayar. İçerik payı `--tabbar-space`. Cam yalnızca içeriğin üstünde yüzen çubuklarda; saydamlık azaltma ve yüksek kontrastta düz zemine döner.
- **Arama ve süzgeç** çerçevesiz dolu haplar. **Sıralama** tek satır bölmeli denetim. **Kamp kartı** çizgisiz; bölümleri boşluk ayırır.

## 15. Site başlığı ve altbilgi (2026-12-12)

- **Başlık** yüzen cam haptır (`.glass`, 3.5rem, kenardan 0.5rem). Ana sayfada (`data-landing`) fotoğrafın üstünde saydam ve beyazdır, kaydırınca hapa dönüşür; haritada düzdür. Geniş ekranda üç bağlantı (hesap sağdaki menüde). 64rem altında arama ayrı satırdır ve sayfayla kayar.
- **Altbilgi** il dizinidir: en çok alanı olan 16 il, yazı boyu kamp sayısıyla büyür; kalan iller `<details>` içinde (HTML'de hep var). Ağırlıkla dizine giren sayfalara bağlanır, süzülmüş `noindex` listelere değil. Sayfa çamlı sırt ve yeşil zeminle biter (`footer-ridge.tsx`); yasal bağlantılar zeminde. Forumun altbilgisi ayrıdır.
- **Harita altındaki sayılar** (`Figures`): beyaz panel, solda toplam, sağda paylar haritanın nokta diliyle (100 alanın kaçı, 81 ilin kaçı; sarı = ücretsiz).

## 16. Hesap (`/hesap`, 2026-12-13)

- **Kampçı kartı** (`camper-card.tsx`) sayfanın tek gösterişli öğesidir: ladin yeşili zemin, kişinin kendi Türkiye haritası (her sarı nokta "burada kamp yaptım" dediği yer), altında koyu şeritte altı sayı. Harita boşsa ilk yeri işaretlemeye çağırır.
- **Menü** (`account-tabs.tsx`): 64rem ve üstünde solda sabit dikey liste, altında yatay kayan dolu haplar.
- **Bölümler** (`panel.tsx`): çerçevesiz dolu yüzey; tehlikeli bölüm soluk kırmızı. Bildirimler anahtar tablosudur (Sitede / E-posta).
- **Rozet** dolu yeşil kare + sarı simge; eski yeşil-beyaz bantlı levha kaldırıldı (profilde de).
