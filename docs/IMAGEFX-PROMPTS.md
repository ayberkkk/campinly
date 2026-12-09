# ImageFX görsel prompt'ları — Campinly

Tasarım dili: "Patika" (beyaz zemin, ladin yeşili `#1f5c3f`, patika sarısı `#e9c547`). Ayrıntı: `DESIGN.md`.

## Kurallar
- **Yapay zekâ görselleri yalnızca atmosfer/süs içindir.** Hiçbir zaman belirli bir kamp alanının fotoğrafı gibi sunulmaz. Kamp fotoğrafları yalnızca üye yüklemesinden ve resmî kaynaktan gelir (`PRODUCT.md`).
- İl kartlarında **tanınabilir yer işareti üretme** (cami, kale, ünlü koy, köprü vb.); ilin genel manzara tipi yeterli.
- Görsele **yazı ve logo gömme**; yazılar kodla eklenir.
- Yüz görünmesin (kişiler uzaktan, arkadan ya da yalnızca eller).
- Prompt'lar İngilizce (ImageFX İngilizceyle daha tutarlı).

## Ortak kuyruk (fotoğraf prompt'larının sonuna ekle)
```
natural daylight, true-to-life colors, soft greens, clean white sky, no text, no logos, no people's faces, no watermark, photographic, 35mm, high detail
```

## A. Ana sayfa hero ve bölümler — 16:9, en yüksek çözünürlük
| Dosya | Prompt |
|---|---|
| `public/foto/hero.jpg` | Wide view of a small dome tent on a grassy terrace above the Aegean coast at early morning, pine trees framing the left side, calm turquoise sea, gentle mist, lots of open sky on the right for text |
| `public/foto/karavan.jpg` | Compact white campervan parked under tall pine trees at a quiet Mediterranean forest clearing, side door open, folding chairs and a small table, warm late-afternoon light |
| `public/foto/aile.jpg` | Family campsite in a green meadow by a mountain lake in northern Turkey, two tents, picnic blanket, kettle on a small stove, seen from behind and far away so no faces are visible |
| `public/foto/gece.jpg` | Single glowing tent under a clear starry sky in a high plateau landscape, Milky Way visible, faint mountain silhouette, deep blue night, quiet and safe mood |
| `public/foto/baslangic.jpg` | Close-up of hands setting up a tent pole on green grass, a backpack and a paper trail map nearby, bright natural light, shallow depth of field |

## B. İl kartları — 4:3
Antalya, Muğla, İzmir, İstanbul, Isparta, Çanakkale ve Rize'nin gerçek (Pexels) fotoğrafı var; ImageFX'i diğer iller için kullan.

Şablon:
```
Generic natural landscape typical of [BÖLGE TARİFİ], no recognizable landmarks, no buildings, camping-friendly scenery
```
| Bölge | Örnek iller | [BÖLGE TARİFİ] |
|---|---|---|
| Karadeniz | Trabzon, Artvin, Bolu, Giresun | misty green Black Sea highland plateau with spruce forest |
| İç Anadolu | Nevşehir, Ankara, Konya, Eskişehir | wide golden Central Anatolian steppe with soft rolling hills |
| Doğu Anadolu | Van, Erzurum, Kars, Bitlis | high eastern Anatolian plateau with a vast lake and snow-capped peaks |
| Akdeniz iç kesim | Mersin, Adana, Burdur | Taurus mountain valley with pine forest and a clear river |
| Marmara / Trakya | Kırklareli, Sakarya, Balıkesir | oak forest edge with a quiet green meadow |
| Ege iç kesim | Denizli, Aydın, Manisa | olive groves on gentle hills with a distant mountain range |
| Güneydoğu | Gaziantep, Şanlıurfa, Mardin | warm open plain at sunset with low hills and scattered trees |

Dosya: `public/foto/il/<il-slug>.jpg` (ör. `trabzon.jpg`, `nevsehir.jpg`). Slug: küçük harf, Türkçe karakter yok.

## C. Boş durum, 404, giriş — 1:1 veya 4:3, çizim (fotoğraf değil)
Ortak stil (her prompt'un başına ekle):
```
Minimal flat illustration, white background, only two colors: deep spruce green (#1f5c3f) and a small touch of trail yellow (#e9c547), thin clean lines, lots of empty space, calm and friendly,
```
| Dosya | Prompt |
|---|---|
| `public/cizim/404.png` | a trail signpost pointing in two directions on an empty path, small trail-blaze marks on a tree |
| `public/cizim/bos-favori.png` | an empty camping chair next to a small tent, waiting |
| `public/cizim/bos-forum.png` | two camping mugs on a log, steam rising, conversation feeling |
| `public/cizim/giris.png` | topographic contour lines with a winding dotted trail and a tiny tent at the end |

## D. Paylaşım görseli (OG) — 16:9 (site 1200×630'a kırpar)
| Dosya | Prompt |
|---|---|
| `public/og.jpg` | Panoramic Turkish coastal forest campsite at golden hour, tent small in the lower left third, large calm empty area of soft sky and sea on the right half for overlay text |

Logo ve başlık görsele gömülmez; kodla eklenir.

## Teslim
Dosyaları yukarıdaki yollara koy; sayfalara bağlama işi kodda yapılır.
