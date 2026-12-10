# Aşama (f) — Yönetim paneli ve moderasyon — ekip sözleşmesi (bc / fr / cd)

Önce oku: `docs/PLAN.md` (§2 Moderasyon & sistem, §4 yetki, §6 ekran 13-20), `docs/HANDOFF.md` ("Aşama (f) için notlar"), `DESIGN.md`, `AGENTS.md` (bu Next.js farklı: `node_modules/next/dist/docs/`), `lib/authz.ts`.
Örnek alınacak mevcut desenler: `lib/services/forum.ts` `deletePost` (sayaç yeniden hesaplama, satır kilidi), `lib/services/reviews.ts` `recomputeCampsiteStats`, `lib/services/account.ts` `deleteAccount` (etiket listesi döndürme, transaction sonrası depo silme), `lib/actions/account.ts` (`ActionState`, `getLiveAccountUser`).
Yapı kaynağı: kullanıcının **cross-brow** admin paneli (`C:\Users\pc\orca\cross-brow\public\admin.html|css|js`, `admin-charts.js`) — **dosya kopyalanmaz**, düzen ve örüntüler taşınır: gruplu sol menü (grup etiketleri + sayı rozetleri), üstte yol (crumbs) + "Siteyi aç", sayfa başlığı + açıklama + eylemler, kart/tablo, arama + filtre + "N / M kayıt" sayacı, satıra tıklayınca detay, onay diyaloğu, basit SVG sütun/çubuk grafikleri.

Kurallar: dev sunucusu lead'de **3100'de açık** (kendin başlatma). **`next build` çalıştırma.** **Commit yok.** `npm install` yalnızca bc ve yalnızca gerekirse. Arayüz dili Türkçe, "sen".

Aşama üç dilim: **dilim 1 (bu belge)** kabuk + pano + şikâyet kuyruğu + fotoğraf onayı + kullanıcılar + denetim kaydı · dilim 2 kamp alanları (düzenle/kilitli alanlar/birleştir/mükerrer adaylar/OSM'de kaybolanlar) + üye kamp önerisi akışı + OSM içe aktarma geçmişi · dilim 3 tanıtım metinleri/SSS CMS'i.

---

# Dilim 1

## Kararlar (tartışma yok)

### Rotalar ve erişim
- Kök `/admin` (proxy zaten moderatör değilse **404** veriyor, askıdaki moderatör de 404). Sayfalar: `/admin` (pano), `/admin/sikayetler`, `/admin/fotograflar`, `/admin/kullanicilar`, `/admin/kullanicilar/[id]`, `/admin/denetim`.
- **Yalnızca admin:** `/admin/denetim` (`audit.view`) ve panodaki büyüme grafikleri (`stats.view`). Moderatöre denetim sayfası proxy'de 404 (Suspense içi `notFound` 200 döndüğü için proxy'de: `ADMIN_ONLY_PATHS`). Menüde moderatöre gösterilmez.
- Her sunucu eylemi kendi yetkisini `can()` ile yeniden denetler (proxy yetmez), kullanıcıyı `getLiveAccountUser` ile DB'den okur (rol/askı anlık).
- Admin sayfaları önbelleksiz (`connection()` / dinamik), `robots: noindex`.
- Site başlığındaki kullanıcı menüsüne moderatör/admin için "Yönetim" bağlantısı.

### Pano (`/admin`)
- Kuyruk kutucukları (herkes): açık şikâyet hedefi sayısı, bekleyen fotoğraf sayısı → ilgili sayfaya bağlantı. Boşsa "Kuyruk boş" sakin durum.
- Sayılar 7 / 30 gün (herkes): yeni üye, yorum, forum konusu, forum iletisi, yüklenen fotoğraf.
- Yalnızca admin: son 30 gün günlük sütun grafiği (yeni üye, yorum, ileti — üç seri ya da üç küçük grafik), bugünkü Google çağrı sayısı (`GooglePlacesUsage`, yoksa 0 — aşama g öncesi "Google kutusu kapalı" notu).

### Şikâyet kuyruğu (`/admin/sikayetler`)
- Liste **hedef bazında gruplu**: aynı `(targetType, targetId)` için açık şikâyetler tek satır — şikâyet sayısı, nedenler (etiketli: Spam, Hakaret, Yanlış bilgi, Telif, Diğer), notlar, ilk/son tarih. Filtre: Açık (varsayılan) / Çözüldü / Reddedildi; tür filtresi. En çok şikâyet alan + en eski önce.
- Her hedefin önizlemesi: tür etiketi, içerik özeti (düz metin ~300 karakter; fotoğrafsa küçük görsel), yazar (kullanıcı adı → admin kullanıcı detayına bağlantı), bağlam bağlantısı (kamp detayı `#y-<id>` / forum konusu `#g-<id>`), içeriğin mevcut durumu (yayında/gizli/silinmiş).
- Desteklenen hedefler: `REVIEW`, `REVIEW_REPLY`, `FORUM_TOPIC`, `FORUM_POST`, `PHOTO`, `USER`, `CAMPSITE`. Hedef kaydı artık yoksa "İçerik bulunamadı" + yalnızca kapatma.
- Eylemler (hepsi onay diyaloğuyla; gerekçe alanı isteğe bağlı, gizle/sil/askıda zorunlu değil ama önerilir):
  - **Gizle** (`content.hide`): içerik `HIDDEN`. Geri alınabilir: **Yeniden yayınla**.
  - **Sil** (`content.delete`): içerik `DELETED` (yumuşak). Geri alınamaz uyarısı.
  - Gizle/sil o hedefin **tüm açık şikâyetlerini** `RESOLVED` yapar (`handledById`, `handledAt`, `resolution`).
  - **Reddet**: şikâyetler `DISMISSED`, içerik dokunulmaz.
  - **Yazarı uyar** (`user.warn`) ve **Yazarı askıya al** (`user.suspend`) — kullanıcılar bölümündeki aynı eylemler, hedefin yazarı için kısayol.
- Yan etkiler (bc; mevcut mantığı yeniden kullan, kopyalama):
  - Yorum gizle/sil/yeniden yayınla → `recomputeCampsiteStats`; yorum yanıtı → yanıt sayısı/önbellek.
  - Forum iletisi → konu sayaçları (`postCount`, `lastPostAt`, `lastPostId`); **ilk ileti** gizlenirse/silinirse konu da aynı duruma geçer; yeniden yayınla konuyu da geri açar.
  - Konu gizle → `ForumTopic.status`; kategori sayıları.
  - Fotoğraf → `photoCount`, kapak ise kapak boşalır (`deletePhoto` deseni); silmede depo nesnesi transaction sonrası silinir.
  - `CAMPSITE` ve `USER` hedefleri: bu dilimde içerik eylemi yok — yalnızca reddet / "çözüldü olarak kapat" (+ USER için uyar/askıya al). Kamp düzenleme dilim 2.
  - Moderatörün gizlediği/sildiği içerik yazarın `approvedPostCount` sayacından düşülür (yeniden yayınlanınca geri eklenir) — spam eşiği gerçek kalır.
  - İlgili önbellek etiketleri `updateTag` (kamp, forum, `userTag`).
- Moderatör, kendi içeriğine yapılan şikâyeti de işleyebilir (kısıt yok) ama kendini uyaramaz/askıya alamaz (`can` zaten engelliyor).

### Fotoğraf onayı (`/admin/fotograflar`)
- `PENDING` fotoğraflar ızgarada (en eski önce): küçük görsel (tıkla → büyük önizleme), kamp adı + il, yükleyen, açıklama, boyut, tarih. Çoklu seçim + toplu **Onayla** / **Reddet**; tekli de var.
- Onay → `PUBLISHED`, kamp `photoCount` yeniden sayılır, kampın kapağı yoksa ilk onaylanan kapak olur (mevcut kural neyse onu koru — bc kontrol etsin), **`evaluateBadges(uploaderId)` + `updateTag(userTag(uploaderId))`**, kamp etiketi tazelenir, yükleyenin `approvedPostCount` +1.
- Red → `DELETED` + depo nesnesi silinir; gerekçe seçimi (Kampla ilgisiz / Kişi yüzü-gizlilik / Telif / Düşük kalite / Diğer) yükleyene site içi bildirim olarak gider (yeni `NotificationType.PHOTO_REJECTED`, migration).
- Boş kuyruk: sakin boş durum.

### Kullanıcılar (`/admin/kullanicilar`, `/admin/kullanicilar/[id]`)
- Liste: arama (kullanıcı adı, görünen ad; **e-posta ile arama ve e-posta görüntüleme yalnızca admin**), filtre rol (Üye/Moderatör/Yönetici) ve durum (Aktif/Askıda/Silinmiş), sayfalama (50). Sütunlar: kişi (avatar + ad + @kullanıcı adı), rol, durum (askı bitişiyle), katılım, yorum/ileti sayısı, hakkındaki açık şikâyet sayısı.
- Detay: özet kartı, son yorumlar/iletiler (durumlarıyla, bağlamlarına bağlantı), hakkında yapılan şikâyetler, **moderasyon geçmişi** (bu kullanıcıyı hedefleyen `AuditLog` kayıtları — moderatör de görür, yalnızca bu kullanıcıya ait olanlar), eylemler:
  - **Uyar** (`user.warn`): mesaj (zorunlu, 10–500 karakter) → `Notification(MOD_WARNING, { message })` + e-posta (`modWarningMail`; bildirim tercihinden bağımsız — hizmet iletisi).
  - **Askıya al** (`user.suspend`): süre 1 gün / 7 gün / 30 gün / süresiz + gerekçe (zorunlu) → `status: SUSPENDED`, `suspendedUntil`; e-posta (`accountSuspendedMail`: süre ve gerekçe). JWT yenilemesi (≤5 dk) durumu alır; ek olarak `sessionsValidAfter` DEĞİŞMEZ (oturum kalır, yalnızca yazma kapanır — okuma ve hesap ayarları açık, `can` böyle).
  - **Askıyı kaldır**: `status: ACTIVE`, `suspendedUntil: null`.
  - **Rol değiştir** (yalnızca admin, `role.assign`): MEMBER / MODERATOR / ADMIN. Son aktif admin düşürülemez (satır kilidiyle, `LastAdminError` deseni). Kendi rolünü değiştiremez.
  - **Hesabı sil** (yalnızca admin): `deleteAccount` servisini yeniden kullan (içerik seçimi: anonimleştir varsayılan / sil), kullanıcıya e-posta (`accountDeletedMail` mevcut), hedef admin ise son admin koruması. Onay: kullanıcı adını yazarak.
  - Askı/uyarı/rol/silme sonrası: `updateTag(userTag(id))`, askı ve silmede `forgetProfileGate(username)` + `updateTag("user:name:<username>")` (HANDOFF notu).
- Silinmiş kullanıcıya eylem yok (yalnızca görüntüleme).

### Denetim kaydı (`/admin/denetim`, yalnızca admin)
- Liste (yeniden eskiye, sayfalı 50): zaman, aktör, eylem (Türkçe etiket: `review.hide` → "Yorum gizlendi" vb.; bilinmeyen kod olduğu gibi), hedef (türü + bağlantı varsa), meta özeti (gerekçe vb.). Filtre: eylem türü, aktör kullanıcı adı, hedef kullanıcı. IP gösterilmez (yalnızca kayıtta).
- **Her moderasyon eylemi `AuditLog`'a** (aynı transaction'da): `actorId`, `action` (`review.hide|restore|delete`, `review_reply.*`, `forum_topic.*`, `forum_post.*`, `photo.approve|reject|hide|delete`, `report.dismiss|resolve`, `user.warn|suspend|unsuspend|role|delete`), `targetType`, `targetId`, `metadata` (gerekçe, süre, eski/yeni rol, çözülen şikâyet sayısı; **e-posta ve içerik metni yazılmaz**), `ip` (istek başlığından, mevcut yardımcı varsa onu kullan).

### Bildirim türleri
- `MOD_WARNING` ve yeni `PHOTO_REJECTED` bildirim listesinde ve zilde düzgün görünür (fr: `components/notifications/*`): uyarı ikonlu, mesaj metni; fotoğraf reddi kamp adı + gerekçe, kamp sayfasına bağlantı. Payload şeması bc'de tanımlı (tip export'u).

### Hız sınırı ve güvenlik
- Yönetim eylemleri için `admin:action` (300/saat/aktör) — kaza/otomasyon freni.
- Tüm eylemler `"use server"` + Zod (`lib/validation/admin.ts`); id'ler cuid doğrulaması; toplu eylem en çok 50 öğe.
- Yönetim servisleri istemciye yalnızca gereken alanları döndürür; moderatör çıktısında e-posta alanı **hiç yer almaz** (null değil, yok) — testle.

### Tasarım (fr)
- Mod: **Operate**. "Patika" dili, yalnızca açık tema. cross-brow'un koyu kenar çubuğu **alınmaz** (kullanıcı kararı: yalnızca açık tema) — düzen alınır: beyaz/çok hafif tonlu sol menü (sabit, 240-256px), grup etiketleri küçük, aktif öğe ladin yeşili vurgulu, sayı rozetleri; mobilde menü `Sheet` çekmece. Site başlığı/altbilgisi yönetimde gizli, yerine yönetim üst çubuğu (crumbs + "Siteyi aç ↗" + kullanıcı).
- Yoğun ama ferah tablolar, `tabular-nums`, satır üzerine gelme, tüm satır tıklanabilir (gerçek `<a>`), klavye ile gezilebilir. Durum rozetleri renk + metin (yalnız renk değil). Yıkıcı eylemler `destructive` + onay diyaloğu, diyalog ne olacağını cümleyle söyler ("3 şikâyet kapanacak, yorum kamp sayfasından kalkacak").
- Grafikler: tek renk tonu (ladin yeşili), eksen etiketli, değer `<title>`/odakla okunur, boş veri durumu. Kütüphane yok, küçük SVG bileşeni (cross-brow `admin-charts.js` mantığı).
- `DESIGN.md`'ye "§10 Yönetim paneli" kısa bölüm.

## bc — sahiplik
`lib/services/admin/` (`stats.ts`, `moderation.ts`, `photos-review.ts`, `users.ts`, `audit.ts` + testleri; entegrasyon testleri dev DB'ye karşı, mevcut test deseni), `lib/actions/admin.ts`, `lib/validation/admin.ts` (+test), `lib/authz.ts` (gerekirse, + test), `proxy.ts` (`ADMIN_ONLY_PATHS`), `lib/rate-limit.ts`, `lib/mail/templates.ts`, `prisma/schema.prisma` + `prisma/migrations/*` (`PHOTO_REJECTED`), `lib/services/notifications.ts` (payload tipleri), mevcut servislere **yalnızca eklemeli** dışa aktarımlar (`reviews.ts`, `forum.ts`, `review-social.ts`, `photos.ts`, `account.ts`) — davranış değiştirme. Örnek veri: `scripts/seed-moderation.ts` (+ `npm run db:seed:moderation`) — birkaç açık şikâyet (her türden), 3-4 PENDING fotoğraf (mevcut bir test görselinden), bir uyarı geçmişi; yalnızca yerel, idempotent.

### Servis imzaları — bc yazar ve rapor eder; fr bunlara karşı yazar
bc imzaları bitirince bu bölümün altına **"bc imzaları"** başlığıyla ekler (tipler + eylem adları + form alan adları). fr o rapor gelene kadar kabuk/düzen/boş durumlar üzerinde çalışır.

## fr — sahiplik
`app/admin/**`, `components/admin/**`, `components/notifications/*` (yeni türlerin görünümü), `components/layout/*` içinde yalnızca kullanıcı menüsüne "Yönetim" bağlantısı ve yönetimde site başlığını/altbilgisini gizleme, `app/globals.css` (yalnızca `admin-` önekli kurallar gerekiyorsa), `DESIGN.md` §10.

## cd
bc ve fr bitince: yetki (her eylemde `can` + canlı kullanıcı; moderatör→moderatör/admin engeli; admin-only sayfalar proxy'de), IDOR, e-posta sızıntısı, sayaç/önbellek tutarlılığı (gizle → yeniden yayınla gidiş-dönüşü), AuditLog eksiksizliği, toplu eylem sınırları, erişilebilirlik (tablo, diyalog odak yönetimi). Bulgular CRITICAL/HIGH/MEDIUM/LOW.

---

## bc imzaları (dilim 1)

Hepsi sunucu tarafı (`import "server-only"`), önbelleksiz. **Okuma servisleri görüntüleyen kullanıcıyı (`AuthzUser`) ilk parametre olarak alır** ve kendi yetkisini denetler (`assertCan`, yetkisizse `ForbiddenError`); sayfa yine proxy + `can()` ile korunur. Görüntüleyen için `getLiveActor()` (`lib/services/admin/actor.ts`; rol/durumu DB'den okur, oturum yoksa `null`). Tarihler ISO string. **Moderatör çıktısında e-posta anahtarı yoktur** (`email?` yalnızca admin çıktısında).

### Etiketler ve sabitler — `lib/admin-labels.ts` (saf, istemcide de import edilir)
`ADMIN_REPORT_TARGETS`, `REPORT_TARGET_LABEL` (Yorum, Yorum yanıtı, Forum konusu, Forum iletisi, Fotoğraf, Üye, Kamp alanı), `REPORT_REASON_SHORT_LABEL` (Spam, Hakaret, Yanlış bilgi, Telif, Diğer; uzun etiket: `REPORT_REASON_LABEL` `lib/validation/social.ts`), `REPORT_STATUS_LABEL` (Açık/Çözüldü/Reddedildi), `CONTENT_STATE_LABEL` (Yayında/Gizli/Silinmiş/Onay bekliyor/Bulunamadı), `ROLE_LABEL`, `USER_STATUS_LABEL`, `PHOTO_REJECT_REASONS` + `PHOTO_REJECT_REASON_LABEL` (Kampla ilgisiz / Kişi yüzü-gizlilik / Telif / Düşük kalite / Diğer), `SUSPEND_DURATIONS` (`"1d"|"7d"|"30d"|"forever"`) + `SUSPEND_DURATION_LABEL`, `AUDIT_ACTION_LABEL` + `auditActionLabel(code)`.
Yetki: `lib/authz.ts` yeni eylem `user.delete` (yalnızca admin, kendini silemez). `lib/admin-paths.ts` `isAdminOnlyPath` (proxy).

### Okuma servisleri
```ts
// lib/services/admin/stats.ts
getQueueCounts(viewer): Promise<{ openReportTargets: number; pendingPhotos: number }>            // moderatör+
getActivityCounts(viewer): Promise<{ days7: ActivityCounts; days30: ActivityCounts }>            // moderatör+
  // ActivityCounts = { newUsers, reviews, topics, posts, photos } (posts = yalnızca yanıtlar)
getGrowthSeries(viewer, days = 30): Promise<{ date: "YYYY-MM-DD"; newUsers; reviews; posts }[]>  // yalnızca admin (stats.view), eskiden yeniye, eksik gün 0
getGoogleUsageToday(viewer): Promise<{ enabled; date; detailsCalls; textSearchCalls; blockedByLimit; total; dailyLimit }> // yalnızca admin; enabled=false → "Google kutusu kapalı" notu

// lib/services/admin/moderation.ts
listReportGroups(viewer, { status?: "OPEN"|"RESOLVED"|"DISMISSED" (varsayılan OPEN), targetType?: AdminReportTarget, page? })
  : Promise<{ items: ReportGroup[]; total; page; pageCount; pageSize /*20*/ }>
type ReportGroup = {
  key: string                         // `${targetType}:${targetId}` (React key)
  targetType: AdminReportTarget; targetId: string; status
  reportCount: number
  reasons: { reason: "SPAM"|"HAKARET"|"YANLIS_BILGI"|"TELIF"|"DIGER"; count }[]   // çoktan aza
  notes: string[]                     // en çok 5; şikâyet eden kimliği yok
  firstAt: string; lastAt: string
  preview: {
    found: boolean; state: "PUBLISHED"|"HIDDEN"|"DELETED"|"PENDING"|"MISSING"   // MISSING = "İçerik bulunamadı" + yalnızca kapatma
    typeLabel: string; title: string | null; excerpt: string | null (~300 düz metin); imageUrl: string | null (PHOTO, 320px)
    author: { id; username; displayName; avatar: string | null; href: "/admin/kullanicilar/<id>" } | null
    contextHref: string | null        // /kamp/<slug>#y-<id>, /forum/<kat>/<konu>#g-<id>, /kamp/<slug>, /u/<ad>
    actions: { hide; restore; delete; warnAuthor; suspendAuthor }   // bu görüntüleyen için düğme görünürlüğü (boolean)
  }
}
// Sıra: açıkta çok şikâyet + eski önce; çözülen/reddedilenlerde en son işlenen önce.

// lib/services/admin/photos-review.ts
listPendingPhotos(viewer, page = 1): Promise<{ items: PendingPhoto[]; total; page; pageCount; pageSize /*24*/ }>   // en eski önce
type PendingPhoto = { id; thumbUrl; largeUrl; width; height; caption: string|null; createdAt;
                      campsite: { id; slug; name; province: string|null } | null; uploader: { id; username; displayName } | null }
  // "boyut" = width×height (dosya boyutu saklanmıyor)

// lib/services/admin/users.ts
listUsers(viewer, { q?, role?: Role, status?: "ACTIVE"|"SUSPENDED"|"DELETED", page? }): Promise<{ items: AdminUserRow[]; total; page; pageCount; pageSize /*50*/ }>
type AdminUserRow = { id; username; displayName; avatar: string|null; role; status; suspended: boolean /*etkin askı*/; suspendedUntil: string|null;
                      createdAt; reviewCount; postCount; openReportCount; email?: string /*yalnızca admin*/ }
getUserDetail(viewer, userId): Promise<AdminUserDetail | null>
type AdminUserDetail = AdminUserRow & { bio; emailVerified: boolean; approvedPostCount;
  recentReviews: { id; campsiteName; status; excerpt; createdAt; href }[]; recentPosts: { id; topicTitle; status; isFirstPost; excerpt; createdAt; href }[]
  reports: { id; targetType; targetLabel; targetId; reason; status; createdAt }[]        // üye + içerikleri hakkında, en yeni 30
  history: AuditListItem[]                                                             // moderasyon geçmişi (moderatör de görür)
  abilities: { warn; suspend; unsuspend; assignRole; delete }                          // düğme görünürlüğü
}

// lib/services/admin/audit.ts   (yalnızca admin)
listAuditLog(viewer, { action?, actor? /*kullanıcı adı*/, targetUser? /*kullanıcı adı*/, page? }): Promise<{ items: AuditListItem[]; page; pageCount; total; pageSize /*50*/ }>
listAuditActions(viewer): Promise<{ action: string; label: string }[]>                 // eylem filtresi seçenekleri
type AuditListItem = { id; createdAt; actor: { id; username; displayName } | null; action; actionLabel; targetType; targetId; targetHref: string | null /*yalnızca USER*/; summary: string | null }
```

### Server action'lar — `lib/actions/admin.ts` (`(prev: ActionState, formData: FormData) => Promise<ActionState>`; yönlendirmez; ok → `message`)
| Eylem | Form alanları |
|---|---|
| `moderateContentAction` | `targetType` (REVIEW\|REVIEW_REPLY\|FORUM_TOPIC\|FORUM_POST\|PHOTO), `targetId`, `op` (`hide`\|`restore`\|`delete`), `reason?` (≤500). Gizle/sil açık şikâyetlerin hepsini kapatır. |
| `dismissReportsAction` | `targetType` (7 tür), `targetId`, `reason?` → DISMISSED |
| `resolveReportsAction` | `targetType`, `targetId`, `reason?` → RESOLVED ("çözüldü olarak kapat": USER/CAMPSITE/MISSING) |
| `approvePhotosAction` | `ids` (çoklu alan, 1–50) |
| `rejectPhotosAction` | `ids` (çoklu), `reason` (OFF_TOPIC\|PRIVACY\|COPYRIGHT\|LOW_QUALITY\|OTHER) |
| `warnUserAction` | `userId`, `message` (10–500) |
| `suspendUserAction` | `userId`, `duration` (1d\|7d\|30d\|forever), `reason` (zorunlu 5–500) |
| `unsuspendUserAction` | `userId` |
| `setUserRoleAction` | `userId`, `role` (MEMBER\|MODERATOR\|ADMIN) |
| `deleteUserAction` | `userId`, `confirmUsername` (kullanıcı adı; `@` ve büyük/küçük harf yok sayılır), `contentMode` (`anonymize` varsayılan \| `delete`) |

Hatalar `{ ok:false, message }` ya da `fieldErrors` (+ `values`: gönderilen alanlar). Tüm eylemler `admin:action` hız sınırından geçer (300/saat). `updateTag` etiketlerini eylem kendisi tazeler (fr bir şey yapmaz). Doğrulama şemaları ve sınırlar: `lib/validation/admin.ts` (`WARN_MIN/MAX`, `SUSPEND_REASON_MIN`, `MOD_REASON_MAX`, `BULK_MAX`).

### Bildirimler (fr: `components/notifications/*`)
`NOTIFICATION_KINDS` artık 5 tür: `TOPIC_REPLY, QUOTE, REVIEW_REPLY, MOD_WARNING, PHOTO_REJECTED`. `NotificationItem`'a **`message: string | null`** eklendi: MOD_WARNING → uyarı metni (`subject:null, actor:null, href:null`); PHOTO_REJECTED → Türkçe gerekçe etiketi, `subject` = kamp adı, `href` = `/kamp/<slug>`. Diğer türlerde `message: null`. **`components/notifications/notification-list.tsx` ikon haritası (`Record<NotificationKind, …>`) iki yeni türü içermediği için şu an typecheck hatası veriyor — fr ekleyecek.** Payload tipleri: `ModWarningPayload`, `PhotoRejectedPayload` (`lib/services/notifications.ts`).

### Notlar
- Kapak: mevcut kural korundu — `coverPhotoId` yalnızca resmî/yönetici seçimi; yoksa en yeni yayındaki üye fotoğrafı (türetilir). Onayda kapak atanmaz.
- Forum: açılış iletisi ile konu tek birim; konuya yapılan şikâyet ile açılış iletisine yapılan şikâyet birlikte kapanır.
- `approvedPostCount` yalnızca yorum ve fotoğrafta artıp azalır (forum iletileri zaten sayaca girmiyor).
- IP yalnızca `AuditLog.ip`'te (`getClientIp()`, `TRUST_PROXY_HEADER` kurallarıyla; "unknown" yazılmaz); arayüzde gösterilmez.
- Kamp adları (önizleme `title`, bekleyen foto `campsite.name`, kullanıcı detayı `campsiteName`, `PHOTO_REJECTED` payload'ı) sitenin görünen ad kuralıyla (`campTitle`) verilir: "1" gibi çöp OSM adı "İsimsiz kamp alanı" / "Kaş'ta kamp alanı" olur.
- Kilit sırası (deadlock yok): önce `lockActiveAdmins` (id sırasıyla, `lib/services/account.ts`), sonra hedef kullanıcı satırı. `deleteAccount`, `setUserRole`, `suspendUser` aynı sırayı kullanır. Yönetici askıya alınırken/düşürülürken/silinirken başka aktif yönetici kalmalı.
- `approvedPostCount`: yalnızca gerçekten sayılmış katkı oynar. Düşüş 0'a kenetlenir ve düşüp düşmediği denetim kaydında (`approvedAdjusted`); yeniden yayınlamada ancak düşmüşse geri eklenir. Fotoğraf yalnızca onay kuyruğundan geçmişse (`photo.approve` kaydı) sayılır; doğrudan yayınlanan fotoğraf sayaca girmediği için oynamaz.
- Kapak gizlenince boşalırsa eski id `photo.hide` kaydında (`clearedCoverPhotoId`); yeniden yayınlamada kapak hâlâ boşsa geri konur.
- İçerik moderasyonunda (gizle/sil/geri al) hedef ROL kısıtı bilinçli olarak yoktur; kısıt yalnızca kişiye uygulanan eylemlerde.
- **Bilinen sınır:** HIDDEN fotoğrafın depo nesneleri herkese açık URL'den erişilebilir kalır (bucket anonim okuma; nesneyi `hidden/` önekine taşımak S3 kopyalama + varyant anahtarı güncellemesi + geri taşıma gerektirir, bu dilimde yapılmadı). Silinen fotoğrafın nesneleri depodan gerçekten silinir.
