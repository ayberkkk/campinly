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

---

# Dilim 2 — kamp alanları, öneriler, OSM geçmişi

Aynı kurallar (3100 açık, build yok, commit yok, npm install yalnızca bc ve gerekirse). Dilim 1'in kabuk, bileşen ve servis desenleri (`components/admin/*`, `lib/services/admin/shared.ts`, `assertFreshCan`, AuditLog aynı transaction, `ActionState`) aynen kullanılır.

## Kararlar

### Menü
Moderasyon: Şikâyetler, Fotoğraflar, **Öneriler** (bekleyen sayısı). Yeni grup **Kamp verisi**: **Kamp alanları**, **Mükerrer adaylar** (yalnızca admin), **OSM içe aktarma** (yalnızca admin). Admin-only yollar proxy `ADMIN_ONLY_PATHS`'e eklenir: `/admin/kamplar/mukerrer`, `/admin/kamplar/birlestir`, `/admin/osm`.

### Kamp alanları (`/admin/kamplar`, `/admin/kamplar/[id]`) — `campsite.edit` (moderatör+)
- Liste: arama (ad, slug), filtre: durum (Yayında/Gizli/Onay bekliyor/Birleştirildi/Reddedildi), kaynak (OSM/Resmî/Üye), il, **"OSM'de kayıp"** (`osmMissingSince` dolu), **"İsimsiz"** (görünen ad kuralı). 50/sayfa. Sütunlar: görünen ad + slug, il/ilçe, kaynak, durum, puan/yorum, kilitli alan sayısı. OSM'de kayıp filtresinde toplu **Gizle**.
- Düzenleme: ad, açıklama, tür, olanaklar (üç durumlu: Var/Yok/Bilinmiyor), `nearSea`, `forested`, ücret + not, web, telefon, açılış saatleri, kapasite, adres, **konum** (enlem/boylam alanları + küçük harita önizlemesi; değişince il/ilçe mevcut sınır sorgusuyla yeniden atanır). **Slug asla değişmez.** Kaydedilen her değişen alan otomatik olarak `lockedFields`'a eklenir; her alanın yanında kilit simgesi + "Kilidi aç" (alanı `lockedFields`'tan çıkarır, OSM bir sonraki içe aktarmada günceller). Kapak fotoğrafı: kampın yayındaki fotoğraflarından seçim ya da "otomatik" (`coverPhotoId=null`).
- Durum eylemleri: **Gizle** (HIDDEN) / **Yayınla** (PUBLISHED). Gizli kamp haritada/listede/aramada görünmez, detay sayfası 404 (mevcut kapı).
- Kaynak paneli: kaynak, OSM nesnesine bağlantı (`https://www.openstreetmap.org/<type>/<id>`, "Kaynağında düzelt" — yalnızca bağlantı, döşeme/harita değil), `osmLastSeenAt`, `osmMissingSince`, ham etiketler (katlanır).
- AuditLog `campsite.edit` (metadata: değişen alan adları; kısa alanlarda eski/yeni değer, açıklamada yalnızca uzunluk), `campsite.hide|publish|unlock|cover`.
- Önbellek: kamp etiketleri + harita/liste etiketleri (mevcut neyse) `updateTag`.

### Birleştirme (`/admin/kamplar/birlestir?a=<id>&b=<id>`) — `campsite.merge` (yalnızca admin)
- Yan yana karşılaştırma (alanlar, sayaçlar, kaynak, mesafe). Admin **kalacak** kampı seçer. Seçenek: "Kalacak kamptaki boş alanları diğerinden doldur" (varsayılan açık; kilitli alanlar ezilmez).
- Tek transaction: yorumlar, yanıtlar dahil taşınır — aynı yazarın ikisinde de yorumu varsa **daha yeni olan kalır**, diğeri `DELETED` (revizyon kaydıyla); kamp yaptım/favoriler (PK çakışması → tekilleştir), fotoğraflar, forum konusu etiketleri (`campsiteId`) taşınır. Kaynak kamp `MERGED`, `mergedIntoId`; `CampsiteRedirect(oldSlug → kalan)` + kaynağa işaret eden eski yönlendirmeler kalana çevrilir. Kaynak kamp OSM kimliğini korur (içe aktarma onu yeniden yaratmasın; **içe aktarma `MERGED`/`HIDDEN`/`REJECTED` kampı yeniden yayınlamaz** — bc kontrol etsin, gerekirse `scripts/import-osm.ts` düzeltilir). Sayaçlar ve puanlar yeniden hesaplanır, rozet etkilenmez. AuditLog `campsite.merge` (iki id, taşınan sayılar).
- Kendisiyle birleştirme, `MERGED` kampla birleştirme, zincir reddedilir.

### Mükerrer adaylar (`/admin/kamplar/mukerrer`) — yalnızca admin
- `findDuplicateCandidates` (200 m, benzerlik > 0.4; filtre: yarıçap ve eşik ayarlanabilir), mesafe + benzerlik + iki kampın görünen adı/kaynağı/sayaçları. Eylemler: **Birleştir** (birleştirme sayfasına), **Farklı yerler** (çifti kalıcı olarak gizle — yeni model `DuplicateDismissal(aId, bId)` sıralı çift, unique; migration; AuditLog `duplicate.dismiss`).

### Üye kamp önerisi (`/kamp-oner`) — `campsite.suggest`
- Giriş gerekli (sayfa içinde girişe yönlendir, `callbackUrl`). Form: ad (3–120), tür, konum (haritada tıklayarak iğne koy + enlem/boylam alanları; mevcut harita bileşenlerini ve OpenFreeMap stilini kullan — openstreetmap.org döşemesi YOK, atıf zorunlu), olanaklar (üç durumlu, varsayılan Bilinmiyor), ücret, açıklama (≤2000, yeni üye bağlantı yazamaz — mevcut `containsLink` kuralı), web/telefon (isteğe bağlı), moderatöre not (≤500).
- Gönderimden önce **yakındaki kamplar** uyarısı: 300 m içinde mevcut yayındaki kamplar listelenir ("Bu alan zaten olabilir"), engellemez. API: `GET /api/campsites/yakindaki?lat=&lng=` (yayındakiler, en çok 5, görünen ad + slug + mesafe) — bc.
- Kayıt: `Campsite { status: PENDING, source: USER, submittedById }`, slug oluşturulurken atanır (benzersiz, sabit), il/ilçe konumdan. Hız sınırı `campsite:suggest` 5/gün. Onay bekleyen öneri hiçbir genel yüzeyde görünmez (test).
- Aynı sayfada "Önerilerim" listesi (durum: Onay bekliyor / Yayında → kamp bağlantısı / Reddedildi + gerekçe). Giriş noktaları: harita sayfasında küçük "Kamp alanı öner" bağlantısı, kullanıcı menüsü, `/hesap` katkılar bölümü.

### Öneri kuyruğu (`/admin/oneriler`) — `suggestion.review` (moderatör+)
- En eski önce: ad, tür, konum (küçük harita önizlemesi), il/ilçe, öneren, not, gönderim tarihi, **yakındaki mevcut kamplar** (mükerrer uyarısı + karşılaştırma bağlantısı). "Düzenle" kamp düzenleme sayfasına gider (PENDING kamp da düzenlenebilir).
- **Onayla** → PUBLISHED, `reviewedById`, önerenin `approvedPostCount` +1, bildirim `SUGGESTION_APPROVED` (kamp bağlantısı). **Reddet** (gerekçe zorunlu: Zaten var / Kamp alanı değil / Konum yanlış / Yetersiz bilgi / Diğer + isteğe bağlı not) → REJECTED, `rejectionReason`, bildirim `SUGGESTION_REJECTED`. Mevcut kampın kopyasıysa "Zaten var" + hangi kamp (bağlantı) seçilebilir.
- AuditLog `suggestion.approve|reject`. `SUGGESTION_*` bildirimleri liste/zil/okunmamış sayısına eklenir (`lib/services/notifications.ts`), fr görünümü yazar.

### OSM içe aktarma (`/admin/osm`) — `osm.import` (yalnızca admin)
- `OsmImportRun` listesi (yeniden eskiye): başlangıç, süre, durum, alınan/yeni/güncellenen/değişmeyen/atlanan/kayıp işaretlenen, hatalar (katlanır, ilk 20). Üstte özet: son başarılı çalıştırma, OSM'de kayıp kamp sayısı (kamp listesine filtreli bağlantı), toplam OSM kaynaklı kamp.
- İçe aktarma arayüzden **başlatılmaz** (uzun süreli, Overpass); sayfada komut gösterilir: `npm run import:osm -- --save`.

## bc — sahiplik
`lib/services/admin/{campsites,merge,duplicates,suggestions,osm}.ts` + testler, `lib/services/suggest.ts` (üye tarafı) + test, `lib/actions/admin.ts` (ekleme), `lib/actions/suggest.ts`, `lib/validation/admin.ts`, `lib/validation/suggest.ts` (+test), `app/api/campsites/yakindaki/route.ts`, `proxy.ts`, `lib/rate-limit.ts`, `lib/services/notifications.ts`, `prisma/schema.prisma` + migration (`DuplicateDismissal`), `scripts/import-osm.ts` / `lib/osm/*` (yalnızca durum koruma düzeltmesi gerekirse), `lib/geo/*` (gerekirse), mevcut servislere yalnızca eklemeli dışa aktarımlar. Örnek veri: `scripts/seed-moderation.ts`'e 3 PENDING öneri (deneme üyelerinden) ekle. Testler: birleştirme (çakışan yorum/favori/kamp yaptım, yönlendirme zinciri, sayaçlar, MERGED kamp herkese 301), kilit (düzenlenen alan kilitlenir, OSM diff ezmez, kilidi aç), öneri (PENDING hiçbir genel sorguda yok, onay/red bildirimi, hız sınırı, yeni üye bağlantı kuralı), mükerrer red tekrar listelenmez, içe aktarma MERGED/HIDDEN kampı yeniden yayınlamaz.
İmzaları erken yaz: dosyanın sonuna "## bc imzaları (dilim 2)".

## fr — sahiplik
`app/admin/{kamplar,oneriler,osm}/**`, `components/admin/**` (ekleme), `app/kamp-oner/**`, `components/suggest/**`, `components/notifications/*` (SUGGESTION_* görünümü), harita sayfasına ve kullanıcı menüsüne "Kamp alanı öner" bağlantısı, `/hesap` katkılar bölümüne öneri sayısı/bağlantısı, `components/admin/nav.ts`. Harita seçici için mevcut `components/map/*` bileşenlerini yeniden kullan (dokunman gerekirse yalnızca eklemeli, mevcut davranışı bozma). `DESIGN.md` §10'a kısa ek.

## cd
bc ve fr bitince: yetki (moderatör vs admin, admin-only yollar), birleştirmenin veri bütünlüğü ve yarışları, PENDING sızıntısı (harita, liste, arama, sitemap varsa, il sayfaları, profil, forum etiketi, `/api/*`), kilit/diff davranışı, öneri formunda spam/bağlantı/hız sınırı, harita seçicinin erişilebilirliği (klavyeyle konum girilebiliyor mu — enlem/boylam alanları).

## bc imzaları (dilim 2)

Tümü `server-only` servis (yetki: `campsite.edit` = moderatör+, `campsite.merge` = yalnızca admin). Eylemler `lib/actions/admin.ts` (yönetim) ve `lib/actions/suggest.ts` (üye); hepsi `(prev, formData) => ActionState`, yönlendirme yok.

**Okuma (`lib/services/admin/*`, ilk argüman `viewer: AuthzUser`)**
- `campsites.ts`: `listCampsites(viewer, { q?, status?, source?, province? (il slug), missing?, unnamed?, page? }) -> { items: AdminCampsiteRow[], total, page, pageCount, pageSize }` (50/sayfa). Satır: `id, slug, displayName, unnamed, province, district, source, status, ratingAvg, ratingCount, reviewCount, lockedCount, osmMissingSince, createdAt`. `listProvinceOptions(viewer) -> {slug,name}[]`. `getCampsiteDetail(viewer, id) -> AdminCampsiteDetail | null` (alanlar, `lat/lng`, `lockedFields: string[]`, `photos[{id,thumbUrl,caption,source}]` kapak adayları, `osm {type,id,url,lastSeenAt,missingSince,tags}|null`, `submittedBy`, `suggestionNote`, `mergedInto`, `counts`).
- `merge.ts`: `getMergePreview(viewer, aId, bId) -> { a: MergeSide, b: MergeSide, distanceM, blocked: null|"same"|"merged"|"status" } | null`. `MergeSide.fields` karşılaştırma tablosu için alan->değer; sayılar `reviewCount, photoCount, stayCount, favoriteCount, topicCount`.
- `duplicates.ts`: `listDuplicateCandidates(viewer, page?) -> { items: (DuplicateCandidate)[], total, page, pageCount, pageSize }` (25/sayfa; `aId,aSlug,aName,aSource,bId,bSlug,bName,bSource,distanceM,similarity`; "farklı yerler" denenler çıkar).
- `suggestions.ts`: `listSuggestions(viewer, page?) -> { items: SuggestionRow[], ... }` (20/sayfa, en eski önce; `nearby[{id,slug,name,distanceM}]` 300 m, `submitter{...approvedPostCount}`, `amenities`, `note`), `countPendingSuggestions(viewer) -> number` (kenar çubuğu rozeti).
- `osm.ts`: `getOsmSummary(viewer, limit=20) -> { runs: OsmRunRow[], lastSuccess, missingPublished, lockedCamps, osmCamps }`. Çalıştırma komutu sabiti: `OSM_IMPORT_COMMAND` (`lib/admin-labels.ts`; sayfa yalnızca gösterir, sunucuda çalıştırılmaz).

**Eylemler (form alan adları)**
- `updateCampsiteAction`: `id` + istenen alanlar (formda olmayan alana dokunulmaz): `name, description, kind, hasWater, hasElectricity, hasShower, hasToilet, petsAllowed, tentsAllowed, caravansAllowed, nearSea, forested` (`"true"|"false"|""`), `fee, feeNote, website, phone, openingHours, capacity, address`, `lat`+`lng` (birlikte). Değişen alanlar otomatik kilitlenir. Slug değişmez.
- `setCampsiteStatusAction`: `id`, `status` (`HIDDEN|PUBLISHED`; yalnızca yayındaki gizlenir, yalnızca gizli yayınlanır).
- `bulkHideMissingAction`: `ids` (çoklu, <=50; yalnızca osmMissingSince dolu yayındakiler).
- `unlockFieldAction`: `id`, `field`. `setCoverAction`: `id`, `photoId` (boş = otomatik).
- `mergeCampsitesAction` (admin): `keepId`, `dropId`, `fillEmpty` (`"true"` varsayılan | `"false"`). `dismissDuplicateAction` (admin): `aId`, `bId`.
- `approveSuggestionAction`: `id`. `rejectSuggestionAction`: `id`, `reason` (`DUPLICATE|NOT_CAMPSITE|WRONG_LOCATION|INSUFFICIENT|OTHER`), `note` (<=500, yalnızca denetim kaydı), `duplicateOfId` (isteğe bağlı).
- `suggestCampsiteAction` (üye, `lib/actions/suggest.ts`): `name, kind, lat, lng, hasWater, hasElectricity, hasShower, hasToilet, petsAllowed, tentsAllowed, caravansAllowed, nearSea, forested, fee, feeNote, description, website, phone, note`; alan listesi `SUGGEST_FIELDS` (`lib/validation/suggest.ts`, istemcide de güvenli). Günde 5 öneri; yeni üyeler description/feeNote/note'ta bağlantı koyamaz (`fieldErrors`). Başarı `{ ok:true, message }`.

**API**: `GET /api/campsites/yakindaki?lat=&lng=` -> `{ items: [{ slug, name, distanceM }] }` (en çok 5, 300 m, yalnızca yayındakiler, `private, no-store`); geçersiz/Türkiye dışı konum -> 400 `{ error:"bad_request", message }`.

**Etiketler (`lib/admin-labels.ts`)**: `CAMPSITE_STATUS_LABEL`, `CAMPSITE_SOURCE_LABEL`, `CAMPSITE_KIND_LABEL`, `FEE_LABEL`, `CAMPSITE_FIELD_LABEL` (kilit alan adı -> Türkçe), `CAMPSITE_TRISTATE_FIELDS`, `SUGGESTION_REJECT_REASONS` + `SUGGESTION_REJECT_REASON_LABEL`, `OSM_IMPORT_COMMAND`, denetim eylemleri `AUDIT_ACTION_LABEL`'a eklendi.

**Bildirim**: `NOTIFICATION_KINDS`'a `SUGGESTION_APPROVED` (href `/kamp/slug`, subject kamp adı) ve `SUGGESTION_REJECTED` (message = red etiketi, subject = kamp adı, href = "Zaten var" + mevcut kamp seçildiyse o kamp, yoksa null) eklendi. `components/notifications/notification-list.tsx` ikon haritası bu iki tür için fr tarafından tamamlanmalı (typecheck şu an bunu bekliyor).

**ADMIN_ONLY_PATHS**: `/admin/denetim`, `/admin/kamplar/mukerrer`, `/admin/kamplar/birlestir`, `/admin/osm`.

**Güncellemeler (inceleme turu)**
- `GET /api/campsites/yakindaki` öğeleri artık `{ slug, name, displayName, distanceM }` (görünen ad kuralıyla).
- Öneri slug'ı: bekleyen öneri geçici `oneri-<rastgele>` slug'ı taşır; güzel slug ONAYDA atanır ve sonra sabittir (reddedilen güzel slug'ı işgal etmez). `approveSuggestion` -> `{ slug, tags }`. Onayda `reviewedById` yazılır, öneren DELETED değilse `approvedPostCount` +1 ve rozetler değerlendirilir; red de `reviewedById` yazar.
- `lib/services/suggest.ts` (üye, `userId` ile): `listOwnSuggestions(userId) -> { id, name (görünen ad), status, slug (yalnızca PUBLISHED, aksi null), rejectReasonLabel (yalnızca REJECTED), createdAt }[]` (en çok 20, en yeni önce); `countOwnSuggestions(userId) -> number` (tüm durumlar; kamu profiline GİTMEZ, `getUserContributionCounts`'a eklenmedi).
- `listDuplicateCandidates(viewer, page?, { radiusM?, minSimilarity? })`: sınırlar `findDuplicateCandidates` gibi kenetlenir (1-5000 m, 0-1). "Farklı yerler" ve gizli/yayında olmayan uçlar limitten ÖNCE elenir.
- Yetki: öneri servisleri/eylemleri `suggestion.review`, OSM sayfası `osm.import`; kamp düzenleme `campsite.edit`; birleştirme/mükerrer `campsite.merge`.
- Konum Türkiye il sınırı dışındaysa (il bulunamazsa) öneri ve kamp konum düzenlemesi reddedilir: `fieldErrors.lat = ["Konum Türkiye sınırları içinde olmalı."]`.
- Yeni üye (eşik altı) önerisinde `name/description/feeNote/note` bağlantı içeremez ve `website` boş olmalı (`fieldErrors.website`); kullanıcı başına en çok 10 bekleyen öneri.
- Birleştirme: kalan kamp PUBLISHED, birleşen PUBLISHED/HIDDEN olmalı (`blocked: "status"` aksi halde; aynı kural `getMergePreview.blocked`). Doldurulan alanlar ve devralınan kapak kalan kampta kilitlenir. Kazanan yorum HIDDEN ise gizli kalır; kaybeden yorumun yanıt bildirimleri kazanana taşınır.
- Düzenleme değişiklik tespiti iki tarafı normalleştirir (satır sonu, boşluk, URL); formu değiştirmeden göndermek `changed=[]` ("Değişiklik yok").
- Favori / "kamp yaptım" / yorum yazımı kamp satırını FOR SHARE kilitleyip PUBLISHED doğrular (`CampsiteGoneError`, `lib/services/campsite-lock.ts`); birleştirme ile yarışta yetim kayıt kalmaz. Eylemler bu hatayı şimdilik genel hata olarak gösterir.
- Bilinen sınır: harita noktaları önbelleği ve kapı önbelleği süreç içidir; çok örnekli dağıtımda diğer örnekler gizle/birleştirmeyi en çok 60 sn geç görür (Next etiketleri tüm örnekleri tazeler, süreç içi haritalar tazelemez).
- `listDuplicateCandidates` satırlarına `a` ve `b` eklendi (`DuplicateSide`: `id, slug, displayName` (campTitle), `province`, `district`, `kind`, `fee`, `reviewCount`); eski düz alanlar (`aId, aName, ...`) duruyor.


## Dilim 3: site metinleri (CMS) — yapıldı

- Yetki `site.content.edit` (yalnızca admin); `/admin/icerik` `ADMIN_ONLY_PATHS`'te.
- `lib/content/landing-fields.ts` (saf): `LANDING_FIELDS` (anahtar, grup, etiket, sınır, çok satırlı mı), `validateLandingInput`, `toOverrides`, `parseOverrides` (bozuk kayda karşı savunmalı), `mergeLanding`, `currentValues`. SSS ≤20, soru ≤200, cevap ≤1200; vurgu başlığın sonu olmalı.
- `lib/services/site-content.ts`: `getLandingContent()` (önbellekli), `getLandingEditor(viewer)`, `saveLandingContent(actor, { content, baseUpdatedAt, ip })` → `ContentConflictError` | `LandingValidationError(errors)`. Okuma ve kilitli okuma aynı ham sorgu yolundan (`readRow`).
- Eylem `saveLandingContentAction` (payload JSON ≤200 KB) → `updateTag("site-content:landing")`.
- Bilinen sınırlar: tarayıcı geri/ileri düğmesi kaydedilmemiş değişiklik korumasının dışında; ilk kayıtta eşzamanlı oluşturma testte değil (P2002 → çakışma).
