# Aşama (d) — Forum — ekip sözleşmesi (bc / fr / cd)

Önce oku: `docs/PLAN.md` (§2 Forum, §4 yetki/spam, §6 ekran 7), `docs/HANDOFF.md`, `DESIGN.md` ("Patika" dili, yalnızca açık tema), `AGENTS.md` (bu Next.js farklı: `node_modules/next/dist/docs/`).
Örnek alınacak mevcut desen: aşama (c) dilim 5 — `lib/services/review-social.ts`, `lib/actions/review-social.ts`, `components/campsite/review-social{,-buttons}.tsx` (kişiye özel durum Suspense içinde, `cache()` ile istek başına tek sorgu; sayaçlar satır kilidiyle; yazan kişinin değişikliği `updateTag` ile hemen görünür).

Kurallar: dev sunucusu lead'de **3100'de açık** (kendin başlatma). **`next build` çalıştırma.** **Commit yok.** `npm install` yalnızca bc. Arayüz dili Türkçe, "sen".

## Kararlar (tartışma yok)
- **Gövde biçimi:** markdown, `react-markdown` + `remark-gfm` (bc kurar). Ham HTML kapalı (varsayılan), **görsel yok** (`disallowedElements: ["img"]`, `unwrapDisallowed`), başlıklar h1–h2 yok (h3'e indir ya da kapat), bağlantılar `rel="nofollow ugc noopener noreferrer"` + `target="_blank"`, yalnızca `http(s)`/`mailto` (`lib/url.ts` `safeHttpUrl`). Yeni üye (`approvedPostCount < NEW_USER_LINK_THRESHOLD`) gövdede bağlantı yazamaz (`containsLink`; eksik kullanıcı kaydı = yeni üye).
- **Sınırlar:** başlık 8–120 karakter; gövde 2–10 000 karakter (ilk gönderi en az 20).
- **URL'ler:** `/forum` (kategoriler + son konular), `/forum/[kategori]` (konular: sabitlenmiş önce, sonra `lastPostAt` desc; `?sayfa=`; 20/sayfa), `/forum/[kategori]/[konu]` (gönderiler eskiden yeniye, 20/sayfa, `?sayfa=`; `#g-<postId>` çapası), `/forum/yeni?kategori=<slug>&kamp=<campsiteSlug>` (giriş gerekli; proxy değil sayfa içinde yönlendir).
- **Konu slug'ı:** `slugify(title)`; kategori içinde çakışırsa `-2`, `-3`… Başlık düzenlenince slug DEĞİŞMEZ.
- **Kamp etiketi:** konu bir kamp alanına bağlanabilir (`campsiteId`, yalnızca PUBLISHED kamp). Kamp detayındaki "Forumda bu alan" bölümü konulara bağlanır + "Bu alan hakkında konu aç" (`/forum/yeni?kamp=<slug>`).
- **Alıntı:** `quotedPostId` aynı konudaki YAYINDAKİ bir gönderi olmalı; görünümde alıntılanan yazar + gövdenin ilk ~200 karakteri (düz metin), alıntılanan gönderiye çapa bağlantısı. Alıntılanan sonradan silinirse "Bu ileti kaldırıldı".
- **Beğeni:** `ForumPostLike`, kendi gönderisini beğenemez, `likeCount` satır kilidiyle yeniden sayılır; iyimser arayüz, önbellek `revalidateTag(…, "max")` (anında yeniden çizim gerekmez).
- **Takip:** konu açan ve yanıt yazan otomatik takipçi (`TopicSubscription`); "Takip et / Takibi bırak" düğmesi.
- **Bildirim (kayıt; arayüz aşama e):** yanıtta tüm takipçilere `TOPIC_REPLY` (yazan hariç); alıntılanan yazara `QUOTE` (yazan değilse) — alıntılanan kişi aynı zamanda takipçiyse yalnızca `QUOTE`. Payload: `{ topicId, postId, categorySlug, topicSlug, fromUserId }`. Aynı işlemde yazılır.
- **Düzenleme:** yalnızca sahibi (`forum.post.edit`), `editedAt` set; ilk gönderinin sahibi başlığı da düzenleyebilir. **Silme:** yumuşak (`status: DELETED`), sahibi ya da moderatör (`forum.post.delete`); moderatör başkasınınkini silerse `AuditLog`. İlk gönderi silinirse konu da `DELETED` — üye bunu yalnızca konuda başka yayındaki gönderi yoksa yapabilir; moderatör her zaman. `postCount`, `lastPostAt`, `lastPostId` yeniden hesaplanır.
- **Moderatör (bu aşamada minimum):** konu sabitle/kaldır (`topic.pin`), kilitle/aç (`topic.lock`); kilitli konuya yalnızca moderatör yazar (`can(user, "forum.post.create", { topicLocked })`). Konu gizleme/kuyruk aşama (f).
- **Şikâyet:** `REPORT_TARGETS`'a `FORUM_TOPIC`, `FORUM_POST` eklenir; mevcut `reportAction` + `ReportButton` kullanılır (hedef yazarını döndüren `reportTargetAuthor` genişletilir; kendi içeriği reddedilir).
- **Önbellek:** okuma servisleri `"use cache"` + `cacheLife("minutes")` + etiketler: `forum:index`, `forum:cat:<categorySlug>`, `forum:topic:<topicId>`. Yazma eylemleri ilgili etiketleri `updateTag` ile tazeler (beğeni hariç). Kişiye özel durum (beğendim mi, takip ediyor muyum, düzenleyebilir/silebilir miyim) önbelleğe GİRMEZ; yazar kimlikleri yalnızca sunucu bileşenlerinde kullanılır, istemciye geçmez.
- **Hız sınırları:** mevcut `forum:topic`, `forum:post`; beğeni/takip için `forum:like` (60/saat) ekle.

## bc — sahiplik
`package.json`, `lib/services/forum.ts` (+ `forum.test.ts`, entegrasyon, dev DB), `lib/actions/forum.ts`, `lib/validation/forum.ts` (+ test), `lib/rate-limit.ts`, `lib/validation/social.ts` + `lib/services/review-social.ts` (şikâyet hedefi genişletme), gerekiyorsa `prisma/migrations/*`. `lib/services/campsites.ts` dokunma gerektirirse (relatedTopics zaten var) yalnızca bc.

### Servis imzaları (`lib/services/forum.ts`, server-only) — fr bunlara karşı yazar
```ts
type ForumAuthor = { username: string; displayName: string; image: string | null }   // silinmiş üye → "Silinmiş üye"
type ForumCategoryItem = { id: string; slug: string; name: string; description: string; topicCount: number;
  lastTopic: { title: string; slug: string; lastPostAt: string } | null }
type ForumTopicListItem = { id: string; slug: string; title: string; categorySlug: string; categoryName: string;
  author: ForumAuthor; pinned: boolean; locked: boolean; postCount: number; replyCount: number /* postCount-1 */;
  lastPostAt: string; createdAt: string; campsite: { slug: string; name: string } | null }
type ForumPostItem = { id: string; authorId: string /* yalnızca sunucu */; author: ForumAuthor; body: string; isFirstPost: boolean;
  likeCount: number; editedAt: string | null; createdAt: string;
  quoted: { id: string; author: ForumAuthor; excerpt: string } | { id: string; removed: true } | null }
type ForumTopicPage = { topic: ForumTopicListItem & { authorId: string; categoryId: string }; posts: ForumPostItem[];
  page: number; pageSize: number; totalPosts: number }

listCategories(): Promise<ForumCategoryItem[]>                                   // tag forum:index
listLatestTopics(limit = 10): Promise<ForumTopicListItem[]>                      // tag forum:index
getCategory(slug): Promise<{ id; slug; name; description } | null>
listTopics(categorySlug, page): Promise<{ items: ForumTopicListItem[]; total; page; pageSize }>   // tag forum:cat:<slug>
getTopicPage(categorySlug, topicSlug, page): Promise<ForumTopicPage | null>      // tag forum:topic:<id>; yalnızca PUBLISHED
getViewerForumState(userId, topicId, postIds): Promise<{ liked: Set<string>; subscribed: boolean }>  // önbelleksiz
listCampsiteOptions?: gerekmez — `/forum/yeni?kamp=` slug ile gelir; servis `findPublishedCampsiteBySlug(slug)` döndürsün ({id, slug, name} | null)
```
### Eylemler (`lib/actions/forum.ts`, `"use server"`, hepsi `ActionState` döndürür; `lib/actions/types.ts`)
- `createTopicAction(prev, fd)` — alanlar `categorySlug`, `title`, `body`, `campsiteSlug?` → başarıda `redirect("/forum/<kat>/<konu>")`.
- `createPostAction(prev, fd)` — `topicId`, `body`, `quotedPostId?` → `{ ok: true }` + `updateTag`; istemci son sayfaya gider (eylem `redirect` ile son sayfa + `#g-<id>` çapasına da gidebilir — bc seçer, fr'ye bildirir).
- `editPostAction(prev, fd)` — `postId`, `body`, `title?` (yalnızca ilk gönderide).
- `deletePostAction(prev, fd)` — `postId`; konu silindiyse `redirect("/forum/<kat>")`.
- `toggleLikeAction(prev, fd)` — `postId`, `on` ("1"/"0").
- `toggleSubscriptionAction(prev, fd)` — `topicId`, `on`.
- `setTopicFlagAction(prev, fd)` — `topicId`, `flag` ("pinned"|"locked"), `on`; yalnızca moderatör, `AuditLog`.
Her eylem: oturum → `can()` → Zod → varlık/yayın denetimi → hız sınırı → servis → etiket tazeleme. Genel hata mesajı aşama (c) ile aynı.

### Testler
Servis: slug çakışması, postCount/lastPost yeniden hesaplama, beğeni eşzamanlılığı + kendi gönderisi, alıntı aynı konu şartı, bildirim dağıtımı (takipçi/alıntı tekilleştirme), kilitli konu, ilk gönderi silme kuralı, yalnızca PUBLISHED okuma. Doğrulama şemaları birim test.

## fr — sahiplik
`app/forum/**`, `components/forum/**`, `components/layout/main-nav.tsx` (Forum `ready: true`), `components/campsite/detail-sections.tsx` (TopicsSection: konulara bağlantı + "Bu alan hakkında konu aç"; "Forum çok yakında" metnini kaldır), `components/campsite/review-social-buttons.tsx` (`ReportButton` başlığında forum hedefleri: "konuyu"/"iletiyi"). Markdown görüntüleyici `components/forum/markdown.tsx` (yukarıdaki kurallar).
- Ekranlar PLAN §6 madde 7. Mobil öncelikli (390 px), dokunma hedefleri ≥ 44 px, `DESIGN.md` "Patika" dili; yeni görsel öğe icat etme, mevcut token'ları kullan.
- Gönderi düzenleyici: düz `Textarea` + küçük "Markdown destekli: **kalın**, _italik_, liste, bağlantı" ipucu; önizleme isteğe bağlı (gerekmez).
- Alıntı: "Alıntıla" düğmesi yanıt formunu açıp `quotedPostId`'yi ayarlar, formun üstünde alıntı şeridi + kaldır.
- Boş durumlar, sayfalama (`rel=prev/next`), `metadata` (başlık; konu sayfasında açıklama = ilk gönderinin ilk 155 karakteri düz metin), `robots: noindex` YOK (forum herkese açık), `/forum/yeni` noindex.
- Kişiye özel parçalar `components/campsite/review-social.tsx` deseninde Suspense içinde.
- bc servisleri hazır olana kadar imzalara karşı yaz; bc bitince birlikte typecheck.

## cd
İkisi bitince bağımsız inceleme: yetki/IDOR, önbelleğe kişisel veri sızması, markdown XSS (javascript: bağlantısı, ham HTML), sayaç tutarlılığı, hız sınırı kapsamı, erişilebilirlik.

## bc notları
- **createPostAction: `redirect` seçildi.** Başarıda `/forum/<kat>/<konu>[?sayfa=N]#g-<postId>` adresine yönlendirir (N = yeni son sayfa; 1. sayfada `?sayfa` yok). Başarıda `{ ok: true }` DÖNMEZ; yalnızca hata/uyarıda `ActionState` döner (`message` / `fieldErrors.body`, `values` dolu). Form `useActionState` ile kalabilir; `createTopicAction` ve `deletePostAction` (konu silindiyse) de redirect eder.
- **Sapma yok**, şu eklemeler var: servis dosyasında `forumTags`, `FORUM_PAGE_SIZE` (20), `findPublishedTopic/Post`, `findCategoryBySlug`, `findPublishedCampsiteBySlug`; `lib/validation/forum.ts` içinde `parsePage(searchParams.sayfa)` ve sınır sabitleri (`TOPIC_TITLE_MIN/MAX`, `POST_BODY_MAX`, `FIRST_POST_BODY_MIN`).
- `getTopicPage` / `listTopics`: istenen sayfa son sayfayı aşarsa **son sayfaya indirilir**; dönen `page` etkin sayfadır (fr `page !== istenen` ise redirect/canonical karar verebilir). Boş kategori/konu yoksa `getTopicPage` null (→ `notFound()`).
- `getCategory(slug)` ayrıca `description` döner; bulunamazsa null.
- Alanlar: `createTopicAction`: `categorySlug,title,body,campsiteSlug?`; `createPostAction`: `topicId,body,quotedPostId?`; `editPostAction`: `postId,body,title?` (başlık yalnızca ilk iletide uygulanır; ilk ileti gövdesi en az 20); `deletePostAction`: `postId`; `toggleLikeAction`: `postId,on`; `toggleSubscriptionAction`: `topicId,on`; `setTopicFlagAction`: `topicId,flag,on`.
- Yeni üye bağlantı yasağı konu başlığı + gövde ve düzenlemede de uygulanır; hata `fieldErrors.body` altında gelir.
- Hız sınırı: konu `forum:topic`, yanıt/düzenleme `forum:post`; beğeni, takip, silme, sabitle/kilitle `forum:like` (60/saat).
- Beğeni `revalidateTag(…,"max")` (SWR): sayaç bir sonraki istekte güncellenir. Takip önbelleğe girmediği için etiket tazelemez; `getViewerForumState` önbelleksizdir.
- Yazma eylemleri `updateTag` ile `forum:index`, `forum:cat:<slug>`, `forum:topic:<id>` ve konu bir kampa bağlıysa `campsite:<slug>` etiketlerini tazeler.
- Silinmiş üye: `{ username: "silinmis-uye", displayName: "Silinmiş üye", image: null }` (profil bağlantısı verme).
- Ham SQL/migration yok; şema değişmedi.

## bc notları (forum yeniden tasarımı: veri katmanı)
- `ForumTopicListItem`: `excerpt` (yayındaki ilk iletinin ~150 karakterlik düz özeti; tek sorguda) ve `campsite: { slug, name, province: { slug, name } } | null` (kamp yayında DEĞİLSE ya da ili yoksa null).
- `ForumTopicPage.firstPost`: `{ id, body, editedAt, likeCount } | null`, her sayfa numarasında dolu.
- Yeni okumalar: `listUnansweredTopics(limit=5)` (yayında, kilitsiz, sabitsiz, yanıtsız; en yeni önce; etiket `forum:index`), `listTopicsByProvince(il, limit=5)` (etiket `forum:index` + `places`), `searchTopics(q, page)` (ÖNBELLEKSİZ: sorgu uzayı sınırsız; başlık veya yayındaki ileti gövdesi; Türkçe katlama `foldTr`/SQL `translate`, her sözcük (en çok 5) eşleşmeli, başlık eşleşmesi önce, LIKE kaçışlı, parametreli; sayfa son sayfaya indirilir). Gövde araması indekssizdir (ForumPost için trigram yok): forum büyürse GIN trigram indeksi gerekir.
- `parseForumQuery(v)`: kırp + boşluk sadeleştir + en çok 80; 2 karakterden kısaysa "".
- Özet/il verisi listelerde göründüğü için ilk ileti düzenlemesi `topicWriteTags` (içinde `forum:index`) ile listeleri tazeler; ek etiket gerekmedi.
