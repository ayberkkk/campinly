# Aşama (e) — Profil, bildirimler, rozetler — ekip sözleşmesi (bc / fr / cd)

Önce oku: `docs/PLAN.md` (§3 User/Notification/Badge, §6 ekran 8-10, §7 KVKK), `docs/HANDOFF.md`, `DESIGN.md` (Patika, yalnızca açık tema), `AGENTS.md` (`node_modules/next/dist/docs/`). Arayüz düzenlemesinden önce `C:\Users\pc\.claude\skills\impeccable\reference\craft-floor.md`.
Örnek desen: aşama (d) forum ve (c) dilim 5 (önbellekli sayfa + Suspense içinde kişiye özel durum, `cache()`'li getViewer, `updateTag`).

Kurallar: dev sunucusu lead'de **3100'de açık** (kendin başlatma, durdurma). **`next build` yok. Commit yok.** `npm install` yalnızca bc. Arayüz Türkçe, "sen".

Bu dilim: **bildirimler + herkese açık profil + rozetler + profil düzenleme + bildirim tercihleri.** KVKK veri indirme/hesap silme, şifre değiştirme, avatar yükleme SONRAKİ dilim.

## Kararlar
### Bildirimler
- Türler şimdilik: `TOPIC_REPLY`, `QUOTE`, `REVIEW_REPLY` (kayıtlar zaten yazılıyor; payload'lar `lib/services/forum.ts`, `lib/services/review-social.ts`).
- **Site içi tercih:** `notifyInAppTopicReply` false ise TOPIC_REPLY ve QUOTE kaydı yazılmaz; `notifyInAppReviewReply` false ise REVIEW_REPLY yazılmaz.
- **E-posta:** `notifyEmail*` true ve `emailVerified` doluysa `lib/mail` ile gönderilir; işlem bittikten sonra, hata gönderiyi geri almaz (loglanır); gönderilince `emailedAt`. **Kısma:** aynı konu için okunmamış ve e-postası gitmiş bir bildirim varsa yeni e-posta gitmez (yalnızca site içi). E-posta yalnızca ACTIVE kullanıcıya. İçerik: kim, nerede, kısa düz metin alıntı (≤160), bağlantı, alt bilgide "Bildirim tercihlerini değiştir" → `/hesap#bildirim-tercihleri`. Dev'de Mailpit (8035) ile görülebilir.
- **`/bildirimler`** (giriş gerekli, yoksa `/giris?geri=/bildirimler`): en yeni önce, 20/sayfa `?sayfa=`; okunmamışlar vurgulu. Öğeye tıklama okundu işaretler ve hedefe gider (`/bildirimler/[id]` GET route değil, server action + redirect; ya da `?bildirim=<id>` — fr/bc birlikte: **server action `openNotificationAction(id)` → okundu → `redirect(href)`**). "Tümünü okundu say". Boş durum çizimi `public/cizim/bos-forum.png` gibi mevcut bir çizim kullanılabilir.
- **Başlıkta zil:** giriş yapmışsa avatarın yanında zil + okunmamış sayısı (`9+`), Suspense'li, önbellek dışı. Mobil sekme çubuğu değişmez.
- Metin: TOPIC_REPLY "**X**, takip ettiğin “Konu” konusuna yanıt yazdı", QUOTE "**X** iletini alıntıladı: “Konu”", REVIEW_REPLY "**X**, “Kamp” yorumuna yanıt yazdı". Silinmiş hedef → "Bu içerik kaldırıldı", bağlantısız.

### Profil `/u/[username]`
- Herkese açık; ACTIVE olmayan / silinmiş / bilinmeyen kullanıcı → 404 (proxy'de forum kapısı gibi, ya da sayfa önbelleği dışı notFound — Suspense içi notFound 200 döner, dikkat). Kullanıcı adı küçük harfe 308.
- İçerik: avatar (Google image ya da baş harf), görünen ad, @kullanıcı adı, katılım tarihi, bio, ekipman çipleri, istatistik (yorum, fotoğraf, konu, kamp yaptığı yer — `getUserContributionCounts` mevcut), rozetler, **"Gittiğim kamplar"** nokta haritası (ana sayfa `hero-map` çizicisini yeniden kullan; yalnızca PUBLISHED kamplar), son 5 yorum (kamp adı + puan + kısa metin), son 5 forum konusu. Örnek üyelerde "(örnek üye)" etiketi korunur.
- Önbellek: `"use cache"` + `cacheTag("user:<id>")`; profil/yorum/konu/rozet değişen eylemler `updateTag("user:<id>")`. İçeriği olmayan profil `noindex`.
- Yorum ve forum yazar adları `/u/<username>`'e bağlanır (silinmiş üye bağlanmaz).

### Rozetler
- Kodlar: `FIRST_REVIEW` (1 yayındaki yorum), `REVIEWER` (10 yorum), `PHOTOGRAPHER` (5 onaylı fotoğraf), `FIRST_STAY` (1 kamp yaptım), `TEN_STAYS` (10), `FORUM_STARTER` (ilk konu), `FORUM_REGULAR` (25 yayındaki ileti). Ad/açıklama Türkçe, `icon` = lucide ikon adı.
- Badge satırları migration içinde `INSERT … ON CONFLICT (code) DO UPDATE` (seed'e bağımlı değil).
- `evaluateBadges(userId)`: idempotent, yalnızca ekler (geri almaz); yorum/fotoğraf onayı/kamp yaptım/konu/ileti eylemlerinden sonra çağrılır, hata eylemi bozmaz. Bildirim türü yok (enum'a ekleme yok).
- Görsel: patika işareti dilinde küçük levha (yeşil zemin, beyaz bant, ikon); kazanılmamışlar profilde gösterilmez, `/hesap`'ta soluk "henüz değil" olarak.

### Profil düzenleme + tercihler (`/hesap`, "Genel" sekmesi)
- Düzenlenebilir: görünen ad (2–40), bio (≤ 300, bağlantı kuralı `containsLinkStrict` yeni üyeye), ekipman (Equipment enum çoklu seçim). Kullanıcı adı değişmez.
- Bildirim tercihleri: 4 anahtar (forum yanıtı/alıntı: site içi, e-posta; yorum yanıtı: site içi, e-posta), `id="bildirim-tercihleri"`.
- Hız sınırı `profile:update` (30/saat).

## bc — sahiplik
`lib/services/notifications.ts` (+test), `lib/services/badges.ts` (+test), `lib/services/profile.ts` (+test), `lib/actions/notifications.ts`, `lib/actions/profile.ts`, `lib/validation/profile.ts` (+test), `lib/mail/**` (şablonlar), `lib/services/forum.ts` + `lib/services/review-social.ts` + `lib/services/reviews*.ts` + `lib/services/photos.ts` + `lib/services/camp-status.ts` (tercih kontrolü, e-posta, `evaluateBadges` çağrıları, `updateTag("user:<id>")`), `lib/rate-limit.ts`, `proxy.ts` (profil kapısı gerekiyorsa), `prisma/migrations/*`.
İmzaları bitirir bitirmez lead'e bildir (fr onlara karşı yazar):
```ts
listNotifications(userId, page) → { items: NotificationItem[]; page; pageCount; unread: number }
type NotificationItem = { id; type; createdAt: string; read: boolean; actor: { username; displayName } | null; text parts…; href: string | null }
countUnread(userId): Promise<number>
openNotificationAction(id: string)  // okundu + redirect(href ?? "/bildirimler")
markAllReadAction()
getPublicProfile(username) → PublicProfile | null   // cached, cacheTag user:<id>
listUserBadges(userId) / BADGES (tanımlar)
updateProfileAction(prev, formData) / updateNotificationPrefsAction(prev, formData)
```

## fr — sahiplik
`app/bildirimler/**`, `app/u/**`, `components/notifications/**`, `components/profile/**`, `components/layout/**` (zil), `app/(site)/hesap/page.tsx` + `components/account/**` (düzenleme + tercih formları, rozet listesi), yazar bağlantıları için `components/forum/**` ve `components/campsite/**` içinde yalnızca yazar adı render eden yerler. `lib/**` dokunmaz.

## cd
Bitince inceleme: yetki (başkasının bildirimini açma/okundu sayma), IDOR, e-posta kısma, önbellek sızıntısı (kişiye özel veri cache'e girmesin), profil 404 davranışı, KVKK (profilde e-posta görünmemeli).

## bc notları
- Bildirim: site içi tercih kapalıysa kayıt yazılmaz, dolayısıyla e-posta da gitmez (yalnızca e-posta isteyen kullanıcı desteklenmez). E-posta yanıttan sonra `runInBackground` ile; kısma aynı konu/yorum için okunmamış + e-postası gitmiş kayıt varken uygulanır.
- Bildirim bağlantıları okuma anında hesaplanır (konu sayfası + `#g-<id>`; yorum yanıtı `/kamp/<slug>#yorum-baslik`).
- Profil önbelleği: bulunursa `user:<id>`, bulunamazsa 1 sn'lik `user:name:<username>`; üye durumu değişince `forgetProfileGate` + etiketler (bkz. `lib/services/profile.ts` başlığı).
- Görünen ad değişince forum/yorum önbelleklerindeki yazar adları dakikalar içinde güncellenir (kabul edilen bayatlık).
- Ayrılmış görünen adlar (campinly, yönetici, admin, moderatör, destek, silinmiş üye) tam kelime olarak reddedilir.
