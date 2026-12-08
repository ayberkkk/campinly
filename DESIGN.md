# Campinly Tasarım Sistemi

Aşama (a) kararları. Kaynak: `app/globals.css` (token'lar), `app/layout.tsx` (fontlar), `components/`.

## 1. Yön: "Saha rehberi"

**Kullanım sahnesi:** Çoğu kullanıcı yolda, telefonla, gün ışığında ya da kamp ateşi başında, tek elle ve kötü çekim gücünde sayfaya bakıyor. Bu yüzden: yüksek kontrast, büyük dokunma hedefi (min 44px), sade yüzeyler, hafif sayfalar.

**Kimlik:** Eski bir topografik harita paftası ve doğa parkı tabelası. İki ana fikir:
- **Kot (kontur) çizgileri**: imza öğe. Ana sayfadaki harita alanında ve giriş sayfalarının arkasında. Sunucuda üretilen SVG (`components/brand/contour.tsx`), halkalar sırayla belirir (tek "sahnelenmiş an", `prefers-reduced-motion` ile kapanır).
- **Parkur tabelası tipografisi**: kalın slab başlıklar (Zilla Slab) + temiz gövde (Instrument Sans).

**Bilinçli kaçınılanlar:** krem zemin + terakota ikilisi, koyu zemin + asit yeşil, eş boyutlu ikon-başlık-metin kartları, sahte istatistik/yorum, büyük harf etiketler, gradyan metin, cam efekti. Vurgu rengi (ember) yüzeylerde dolgu olarak kullanılır, metin rengi olarak değil.

## 2. Renk (oklch, açık + koyu)

Koyu tema sistem tercihini izler (`prefers-color-scheme`), elle anahtar yok: kamp gecesi telefon zaten koyuya geçer, ek durum ve yanıp sönme riski yaratmıyoruz. `dark:` varyantı da aynı medya sorgusuna bağlı.

| Token | Açık | Koyu | Rol |
|---|---|---|---|
| `background` | `oklch(0.972 0.01 115)` ≈ #f5f7ef | `oklch(0.2 0.025 165)` ≈ #0a1a13 | Harita kâğıdı (hafif yeşilimsi gri, krem değil) / gece ormanı |
| `foreground` | `oklch(0.24 0.03 160)` ≈ #12241a | `oklch(0.94 0.012 120)` | Orman mürekkebi |
| `card` / `popover` | `oklch(0.99 0.005 115)` | `oklch(0.25 0.03 165)` | Yükseltilmiş yüzey |
| `primary` | `oklch(0.38 0.075 160)` ≈ #134e34 | `oklch(0.8 0.11 140)` | Ladin yeşili: bağlantı, ana düğme, başlıklar |
| `secondary` / `muted` | `oklch(0.935 0.02 120)` | `oklch(0.28-0.3 0.03 165)` | Sakin yüzey |
| `muted-foreground` | `oklch(0.46 0.03 160)` | `oklch(0.74 0.03 150)` | İkincil metin |
| `accent` | `oklch(0.91 0.035 125)` | `oklch(0.32 0.04 160)` | Aktif gezinme, hover |
| `ember` (+`ember-foreground`) | `oklch(0.7 0.17 50)` ≈ #ef7926 | `oklch(0.76 0.15 55)` | İşaret turuncusu (parkur işareti / kıvılcım): "Yakınımdaki kamplar" düğmesi, logo kıvılcımı, taslak uyarısı |
| `water` | `oklch(0.5 0.09 235)` | `oklch(0.74 0.09 230)` | Su olanağı vb. (sonraki aşamalar) |
| `contour` | `oklch(0.62 0.05 150)` | `oklch(0.55 0.05 155)` | Kot çizgileri |
| `destructive` | `oklch(0.5 0.19 27)` | `oklch(0.74 0.16 25)` | Hata |
| `border` | `oklch(0.88 0.018 125)` | `oklch(0.34 0.03 160)` | Ayırıcılar |
| `input` | `oklch(0.6 0.03 135)` | `oklch(0.5 0.03 160)` | Form alanı kenarı (UI bileşeni için 3:1 üstü) |
| `ring` | `oklch(0.56 0.16 48)` | `oklch(0.76 0.15 55)` | Odak halkası (turuncu) |

Kontrast (hesaplandı): foreground/background 15.1, muted-foreground/background 6.5, primary-foreground/primary 8.9, ember-foreground/ember 6.2, destructive/background 6.1, input kenarı ≈3.4 (hedef ≥3). Koyu: foreground 15.1, muted-foreground 7.9, primary üstü metin 10.0.

`theme-color`: açık `#f5f7ef`, koyu `#0a1a13` (başlık zemini ile aynı). `app/manifest.ts` aynı renkleri kullanır.

## 3. Tipografi

- **Başlık:** Zilla Slab 500/600/700 (`font-display`, `h1-h3` varsayılanı). **Gövde:** Instrument Sans değişken (`font-sans`). İkisi de `latin` + `latin-ext` alt kümesiyle yüklenir: ğ ş ı İ ç ö ü eksiksiz. `html lang="tr"` olduğu için `toLocaleUpperCase("tr")` ve CSS büyük harf dönüşümü doğru çalışır (yine de büyük harf etiket kullanılmıyor).
- Monospace yok (kod/veri göstermiyoruz).
- Ölçek:

| Rol | Boyut | Not |
|---|---|---|
| `text-display` | `clamp(2.25rem, 1.35rem + 4.2vw, 4rem)`, lh 1.04, ls -0.02em | Ana sayfa H1 |
| `text-title` | `clamp(1.625rem, 1.2rem + 1.8vw, 2.25rem)`, lh 1.15 | Sayfa ve bölüm başlıkları |
| Alt başlık | 1.125-1.375rem Zilla 600 | `h2` yasal metinde 1.375rem |
| Gövde | 1rem (yasal metin 1.0625rem, lh 1.7) | Ölçü ≤ 68ch |
| Etiket / düğme | 0.9375rem, 600 | |
| Yardımcı | 0.875rem; alt sekme etiketi 0.6875rem | |

- Başlıklarda `text-wrap: balance`, paragraflarda `pretty`.
- Girişler her zaman 16px (iOS yakınlaştırmasın); sadece ince işaretçili masaüstünde 15px.

## 4. Boşluk, şekil, derinlik

- 4px tabanlı Tailwind ölçeği. Sayfa yatay kenarı `.px-safe` (min 1rem, güvenli alan dahil). İçerik genişliği `max-w-6xl`, form sütunu `max-w-md`, yasal metin `max-w-3xl`.
- Köşe: `--radius: 0.5rem` (kontroller `lg`, yüzeyler `xl`). Hepsi aynı yarıçap değil; logo/sekme hapı tam yuvarlak.
- Derinlik: çoğunlukla 1px kenarlık. Tek yumuşak gölge giriş kartında (offset + blur, `oklch` mürekkep tonu).
- Mobil: `min-h-dvh` kabuk, hero harita alanı `svh` tabanlı, alt sekme çubuğu `env(safe-area-inset-bottom)`, başlık `env(safe-area-inset-top)`.

## 5. Bileşenler (`components/`)

| Bileşen | Not |
|---|---|
| `ui/button` | Varsayılan 44px (`h-11`), `lg` 48px, `sm` 36px. Yeni `ember` varyantı. `:active` ölçek 0.97 (150ms, ease-out-strong). Hover yalnızca `hover: hover` cihazlarda (Tailwind 4 varsayılanı). Bağlantı için `buttonVariants()` + `<Link>` |
| `ui/input` | 44px, kart zeminli, belirgin kenar, `aria-invalid` stilleri |
| `ui/checkbox`, `label`, `field`, `dropdown-menu`, `avatar`, `sonner` | shadcn (base-nova) token'larla. Sonner `next-themes` yerine sistem temasını izler |
| `brand/logo` | `Logo`, `LogoMark`: çadır + kot dalgası + ember kıvılcımı (özgün inline SVG, `currentColor`) |
| `brand/contour` | `ContourLines`: parametrik kot çizgileri (dekoratif, `aria-hidden`) |
| `layout/*` | `SiteHeader` (logo, arama yer tutucu, kullanıcı alanı), `MainNav` (mobil alt sekme / masaüstü satır içi), `UserMenu`, `SiteFooter`. Oturum okuyan `HeaderUser` Suspense içinde (cacheComponents) |
| `auth/form-parts` | `TextField` (etiket, ipucu, hata, şifre göster/gizle), `CheckField`, `FormMessage`, `Notice`, `SubmitButton` (bekleme durumu), `useFocusFirstInvalid` |
| `legal/legal-page` | Okuma ölçülü yasal metin çerçevesi + "Taslak: hukuki inceleme gerekir" notu |

**Henüz yayında olmayan sekmeler** (Liste, Forum) alt sekme çubuğunda soluk ve tıklanamaz (`aria-disabled`, ekran okuyucuya "çok yakında"). 404'e düşürmemek için; ilgili aşamada `main-nav.tsx` içinde `ready: true` yapılır.

## 6. Etkileşim ve hareket

- Basma geri bildirimi anında (`:active`), 100-150ms, `cubic-bezier(0.23, 1, 0.32, 1)`. Kalıcı olarak tek "sahnelenmiş an": ana sayfa harita alanında kot halkalarının sırayla belirmesi (900ms, 70ms aralık).
- `prefers-reduced-motion: reduce` altında tüm animasyon/geçişler ~0'a iner ve kot animasyonu hiç tanımlanmaz.
- Klavye odağı: 2px ember halka (`:focus-visible`), form kontrollerinde `ring-3`. İçeriğe geç bağlantısı, `main#icerik`.
- Dokunma: tap highlight kapalı, `touch-action: manipulation`, kontrollerde `user-select: none`, içerikte seçilebilir. `viewport-fit=cover`, `interactive-widget=resizes-content`, yakınlaştırma serbest.
- Seçim rengi ember tonlu, imleç (caret) ember.

## 7. Erişilebilirlik kuralları

- Her alan görünür `<label>` ile bağlı. Hata: `aria-invalid` + `aria-describedby` (ipucu + hata); gönderim başarısızsa ilk hatalı alana odak.
- Zorunlu ve isteğe bağlı onaylar metinle belirtilir ("(Zorunlu)", "(İsteğe bağlı)"), yalnızca renk/yıldız değil.
- Genel mesaj: başarı `role="status"`, hata `role="alert"`.
- Dış bağlantılar yeni sekmede açılıyorsa ekran okuyucuya bildirilir.
- Dekoratif SVG `aria-hidden`; ikon-only düğmelerde `aria-label`.
- Landmark'lar: `header`, `nav` (ana + alt + yasal), `main`, `footer`, `role="search"`.

## 8. Metin dili ve ton (Türkçe arayüz)

- **Sen dili**, sıcak ama gösterişsiz: "Giriş yap", "Üye ol", "Şifreni mi unuttun?" yerine kısa etiket "Şifremi unuttum".
- Düğme eylemi adlandırır: "E-postamı doğrula", "Şifreyi güncelle". Aynı eylem akış boyunca aynı adı taşır.
- Hata: ne oldu + ne yapmalı. Özür dilemeyiz, belirsiz konuşmayız. ("Bağlantının süresi dolmuş olabilir. Yeni bağlantı iste.")
- Tümce düzeni: ilk harf büyük, son nokta; başlıkta nokta yok (H1 ana sayfada cümle olduğu için nokta var).
- "Yakında" durumlar dürüst: sahte veri ya da sahte sayaç yok, yer tutucu açıkça "çok yakında" der.
- Yasal metin yer tutucudur; köşeli parantezli alanlar doldurulmalı ve her sayfada "Taslak: hukuki inceleme gerekir" notu kalmalıdır (`veri-kaynaklari` hariç, OSM atfı gerçektir).
- Kullanıcıya gösterilen mesajları hizmet katmanı (bc) Türkçe üretir; arayüz onları olduğu gibi gösterir.

## 9. Açık kararlar / sonraki aşamalar

- Harita (aşama b): `#harita[data-map-slot]` kapsayıcısı MapLibre için ayrıldı; yüksekliği `min(58svh, 30rem)`.
- Arama kutusu devre dışı yer tutucu (`site-header.tsx`).
- PWA: `app/icon.svg` + `manifest.ts` var; iOS ana ekranı ve yüklenebilirlik için 192/512 PNG ve `apple-icon` eklenmeli (tasarım varlığı, aşama h).
- Elle tema anahtarı yok; istenirse `.dark` sınıfı + `@custom-variant` değişikliği gerekir.

## 10. Aşama (b): harita, liste, detay

**Harita bizim:** OpenFreeMap stili çalışma zamanında indirilir ve `lib/map/map-style.ts` ile boyanır (token'lar `lib/map/colors.ts` içinde oklch → hex; açık "harita kâğıdı", koyu "kamp gecesi", sistem temasını izler). Orman en vurgulu zemin, su belirgin, yollar sessiz (ana yollar sıcak bej), patikalar ember kesik çizgi, POI/tabela/3B bina çıkarıldı, etiketler önce `name:tr`. Düşük zoomda Natural Earth kabartması gri tonlu kalır (planet karolarında kot çizgisi yok; kabartma kot hissini verir). Atıf (`MapAttribution`): © OpenStreetMap katkıcıları · OpenFreeMap · OpenMapTiles, her zaman görünür; mobilde alt sayfanın üst kenarıyla birlikte taşınır.
- **İşaretler** (`lib/map/map-images.ts`, canvas, özgün): pin = aşağı sivri "tabela" levhası; ücretli = ladin yeşili, ücretsiz = ember, bilinmiyor = kâğıt + çizgi; içinde çadır ya da karavan. Seçili pin büyür, altında ember kot halkaları, 220ms "oturma". Küme = **taş yığını (cairn)**, sayı Zilla Slab.
- **İkonlar** (`lib/ui/icon-paths.ts` + `components/icons/camp-icons.tsx`): su, elektrik, duş, WC, evcil, deniz, orman, çadır, karavan, ücret/ücretsiz, nirengi; 24 ızgara, 1.75 çizgi. Aynı veri hem React hem harita canvas'ında.
- **Koordinat** `font-mono` (IBM Plex Mono, yalnızca ölçü/koordinat): `40°09′47″ K  25°53′35″ D`, detayda nirengi plakası gibi çift çerçeveli.

**Bileşenler:** `map/explorer` (ana sayfa; mobilde harita + 3 duraklı `bottom-sheet`, masaüstünde 26rem sol panel + harita), `bottom-sheet` (peek 84px / half / full; 1:1 izleme, hıza tohumlanmış yay, mesafe ya da hızla durak, lastik sınır, full'de en üstten aşağı çekince sayfa devralır, `inert` peek içeriği, tutamaç düğmesiyle klavye), `filter-drawer` (Base UI Drawer, aşağı/sağa kaydırıp kapat; dokunsal karolar; taslak + canlı sonuç sayısı + "Hepsini temizle"), `campsite-search` (combobox), `selected-card`, `campsite/camp-card` ("kamp kartı": perforasyonlu izin kartı, olanak ikon sırası, ücret hapı, `rating-stamp` = çift halkalı kesik çizgili puan damgası; yoksa kesik çizgili boş damga), `camp-art` (fotoğrafsız kampa adından türetilen kot haritası), `detail-sections` (cetvel çentikli alt puan çubukları, histogram, "Bilinmiyor" açık).
- **URL durumu:** `il, ilce, ucret, cadir, karavan, olanak, puan, q, sirala, sayfa, yakin` (`lib/ui/filter-params.ts`). Konum yalnızca butona basınca istenir, ~1 km'ye yuvarlanır, saklanmaz.
- **Ana sayfa** `data-fullbleed`: `body:has([data-fullbleed])` ile kabuk 100dvh olur, alt bilgi ve başlık araması gizlenir.
- **Hareket:** pin oturması, alt sayfa yayı, kart girişi; hepsi `prefers-reduced-motion` altında kapalı/anında. Sayfa kaydırmayı yakalamasın diye detay mini haritası etkileşimsiz.
- **Karar:** "Burada kamp yaptım" ve favori düğmeleri aşama c/e'ye kadar gösterilmiyor (devre dışı düğme yerine dürüst boş durum metni).
