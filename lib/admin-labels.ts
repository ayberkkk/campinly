/**
 * Yönetim paneli Türkçe etiketleri ve sabitleri (saf; sunucu ve istemci güvenle import eder).
 * Şikâyet nedeni etiketleri için `REPORT_REASON_LABEL` (lib/validation/social.ts) kullanılır; kısa kuyruk etiketleri burada.
 */

export const ADMIN_REPORT_TARGETS = ["REVIEW", "REVIEW_REPLY", "FORUM_TOPIC", "FORUM_POST", "PHOTO", "USER", "CAMPSITE"] as const
export type AdminReportTarget = (typeof ADMIN_REPORT_TARGETS)[number]

export const REPORT_TARGET_LABEL: Record<AdminReportTarget, string> = {
  REVIEW: "Yorum",
  REVIEW_REPLY: "Yorum yanıtı",
  FORUM_TOPIC: "Forum konusu",
  FORUM_POST: "Forum iletisi",
  PHOTO: "Fotoğraf",
  USER: "Üye",
  CAMPSITE: "Kamp alanı",
}

/** Kuyruk satırlarında kısa neden etiketi (Spam, Hakaret, Yanlış bilgi, Telif, Diğer). */
export const REPORT_REASON_SHORT_LABEL = {
  SPAM: "Spam",
  HAKARET: "Hakaret",
  YANLIS_BILGI: "Yanlış bilgi",
  TELIF: "Telif",
  DIGER: "Diğer",
} as const

export const REPORT_STATUS_LABEL = { OPEN: "Açık", RESOLVED: "Çözüldü", DISMISSED: "Reddedildi" } as const

export const CONTENT_STATE_LABEL = { PUBLISHED: "Yayında", HIDDEN: "Gizli", DELETED: "Silinmiş", PENDING: "Onay bekliyor", MISSING: "Bulunamadı" } as const

export const ROLE_LABEL = { MEMBER: "Üye", MODERATOR: "Moderatör", ADMIN: "Yönetici" } as const
export const USER_STATUS_LABEL = { ACTIVE: "Aktif", SUSPENDED: "Askıda", DELETED: "Silinmiş" } as const

/** Fotoğraf reddi gerekçeleri (yükleyene bildirim olarak gider). */
export const PHOTO_REJECT_REASONS = ["OFF_TOPIC", "PRIVACY", "COPYRIGHT", "LOW_QUALITY", "OTHER"] as const
export type PhotoRejectReason = (typeof PHOTO_REJECT_REASONS)[number]
export const PHOTO_REJECT_REASON_LABEL: Record<PhotoRejectReason, string> = {
  OFF_TOPIC: "Kampla ilgisiz",
  PRIVACY: "Kişi yüzü / gizlilik",
  COPYRIGHT: "Telif",
  LOW_QUALITY: "Düşük kalite",
  OTHER: "Diğer",
}

/** Askı süreleri. */
export const SUSPEND_DURATIONS = ["1d", "7d", "30d", "forever"] as const
export type SuspendDuration = (typeof SUSPEND_DURATIONS)[number]
export const SUSPEND_DURATION_LABEL: Record<SuspendDuration, string> = { "1d": "1 gün", "7d": "7 gün", "30d": "30 gün", forever: "Süresiz" }
export const SUSPEND_DURATION_DAYS: Record<SuspendDuration, number | null> = { "1d": 1, "7d": 7, "30d": 30, forever: null }

/** Denetim kaydı eylem kodları → Türkçe etiket. Bilinmeyen kod olduğu gibi gösterilir (`auditActionLabel`). */
export const AUDIT_ACTION_LABEL: Record<string, string> = {
  "site_content.update": "Site metinleri güncellendi",
  "blog.create": "Blog taslağı açıldı",
  "blog.update": "Blog yazısı düzenlendi",
  "blog.publish": "Blog yazısı yayınlandı",
  "blog.unpublish": "Blog yazısı yayından kaldırıldı",
  "blog.delete": "Blog yazısı silindi",
  "review.hide": "Yorum gizlendi",
  "review.restore": "Yorum yeniden yayınlandı",
  "review.delete": "Yorum silindi",
  "review_reply.hide": "Yorum yanıtı gizlendi",
  "review_reply.restore": "Yorum yanıtı yeniden yayınlandı",
  "review_reply.delete": "Yorum yanıtı silindi",
  "forum_topic.hide": "Forum konusu gizlendi",
  "forum_topic.restore": "Forum konusu yeniden yayınlandı",
  "forum_topic.delete": "Forum konusu silindi",
  "forum_topic.pin": "Forum konusu sabitlendi",
  "forum_topic.unpin": "Forum konusunun sabiti kaldırıldı",
  "forum_topic.lock": "Forum konusu kilitlendi",
  "forum_topic.unlock": "Forum konusunun kilidi açıldı",
  "forum_topic.move": "Forum konusu taşındı",
  "forum_category.create": "Forum kategorisi açıldı",
  "forum_category.update": "Forum kategorisi düzenlendi",
  "forum_category.delete": "Forum kategorisi silindi",
  "forum_post.hide": "Forum iletisi gizlendi",
  "forum_post.restore": "Forum iletisi yeniden yayınlandı",
  "forum_post.delete": "Forum iletisi silindi",
  "photo.approve": "Fotoğraf onaylandı",
  "photo.reject": "Fotoğraf reddedildi",
  "photo.hide": "Fotoğraf gizlendi",
  "photo.restore": "Fotoğraf yeniden yayınlandı",
  "photo.delete": "Fotoğraf silindi",
  "report.dismiss": "Şikâyet reddedildi",
  "report.resolve": "Şikâyet çözüldü olarak kapatıldı",
  "user.warn": "Üye uyarıldı",
  "user.suspend": "Üye askıya alındı",
  "user.unsuspend": "Üyenin askısı kaldırıldı",
  "user.role": "Üyenin rolü değiştirildi",
  "user.delete": "Üye hesabı silindi",
  "user.self_delete": "Üye hesabını kendisi sildi",
}

export function auditActionLabel(code: string): string {
  return AUDIT_ACTION_LABEL[code] ?? code
}

// ---------------------------------------------------------------------------
// Dilim 2: kamp alanları, öneriler, OSM
// ---------------------------------------------------------------------------

export const CAMPSITE_STATUSES = ["PUBLISHED", "HIDDEN", "PENDING", "MERGED", "REJECTED"] as const
export type CampsiteStatusValue = (typeof CAMPSITE_STATUSES)[number]
export const CAMPSITE_STATUS_LABEL: Record<CampsiteStatusValue, string> = {
  PUBLISHED: "Yayında",
  HIDDEN: "Gizli",
  PENDING: "Onay bekliyor",
  MERGED: "Birleştirildi",
  REJECTED: "Reddedildi",
}

export const CAMPSITE_SOURCES = ["OSM", "OFFICIAL", "USER"] as const
export type CampsiteSourceValue = (typeof CAMPSITE_SOURCES)[number]
export const CAMPSITE_SOURCE_LABEL: Record<CampsiteSourceValue, string> = { OSM: "OSM", OFFICIAL: "Resmî", USER: "Üye" }

export const CAMPSITE_KIND_LABEL = { CAMP_SITE: "Kamp alanı", CARAVAN_SITE: "Karavan alanı" } as const
export const FEE_LABEL = { FREE: "Ücretsiz", PAID: "Ücretli", UNKNOWN: "Bilinmiyor" } as const

/** Üç durumlu olanak alanları (true = Var, false = Yok, null = Bilinmiyor). */
export const CAMPSITE_TRISTATE_FIELDS = ["hasWater", "hasElectricity", "hasShower", "hasToilet", "petsAllowed", "tentsAllowed", "caravansAllowed", "nearSea", "forested"] as const
export type CampsiteTristateField = (typeof CAMPSITE_TRISTATE_FIELDS)[number]

/** Düzenlenebilir ve kilitlenebilen alanlar → Türkçe etiket. `lockedFields` içindeki bilinmeyen anahtar olduğu gibi gösterilir. */
export const CAMPSITE_FIELD_LABEL: Record<string, string> = {
  name: "Ad",
  description: "Açıklama",
  kind: "Tür",
  hasWater: "Su",
  hasElectricity: "Elektrik",
  hasShower: "Duş",
  hasToilet: "Tuvalet",
  petsAllowed: "Evcil hayvan",
  tentsAllowed: "Çadır",
  caravansAllowed: "Karavan",
  nearSea: "Denize yakın",
  forested: "Ormanlık",
  fee: "Ücret",
  feeNote: "Ücret notu",
  website: "Web sitesi",
  phone: "Telefon",
  openingHours: "Açılış saatleri",
  capacity: "Kapasite",
  address: "Adres",
  location: "Konum",
  provinceId: "İl",
  districtId: "İlçe",
  coverPhotoId: "Kapak fotoğrafı",
}

export const SUGGESTION_REJECT_REASONS = ["DUPLICATE", "NOT_CAMPSITE", "WRONG_LOCATION", "INSUFFICIENT", "OTHER"] as const
export type SuggestionRejectReason = (typeof SUGGESTION_REJECT_REASONS)[number]
export const SUGGESTION_REJECT_REASON_LABEL: Record<SuggestionRejectReason, string> = {
  DUPLICATE: "Zaten var",
  NOT_CAMPSITE: "Kamp alanı değil",
  WRONG_LOCATION: "Konum yanlış",
  INSUFFICIENT: "Yetersiz bilgi",
  OTHER: "Diğer",
}

/** Bilgi düzeltmesi reddi (gönderen üyeye bildirim olarak gider). */
export const EDIT_REJECT_REASONS = ["UNVERIFIED", "WRONG", "OTHER"] as const
export type EditRejectReason = (typeof EDIT_REJECT_REASONS)[number]
export const EDIT_REJECT_REASON_LABEL: Record<EditRejectReason, string> = {
  UNVERIFIED: "Bilgiyi doğrulayamadık",
  WRONG: "Bilgi doğru görünmüyor",
  OTHER: "Diğer",
}

/** İşletme başvurusu reddi (başvurana bildirim olarak gider). `other_approved`: yalnızca sistem, aynı kampta başka başvuru onaylanınca. */
export const CLAIM_REJECT_REASONS = ["unverifiable", "not_owner", "duplicate", "other"] as const
export type ClaimRejectReason = (typeof CLAIM_REJECT_REASONS)[number]
export const CLAIM_REJECT_REASON_LABEL: Record<ClaimRejectReason | "other_approved", string> = {
  unverifiable: "Doğrulayamadık",
  not_owner: "İşletmeyle ilgisi görünmüyor",
  duplicate: "Aynı kamp için başka bir başvuru var",
  other: "Diğer",
  other_approved: "Bu kamp için başka bir başvuru onaylandı",
}
export const CLAIM_ROLE_LABEL = { OWNER: "Sahibi", MANAGER: "Yöneticisi", STAFF: "Çalışanı" } as const

export const OSM_IMPORT_COMMAND = "npm run import:osm -- --save"

Object.assign(AUDIT_ACTION_LABEL, {
  "campsite.edit": "Kamp alanı düzenlendi",
  "campsite.hide": "Kamp alanı gizlendi",
  "campsite.publish": "Kamp alanı yayınlandı",
  "campsite.unlock": "Alan kilidi açıldı",
  "campsite.google_match": "Google yeri eşleştirildi",
  "campsite.google_unmatch": "Google eşleşmesi kaldırıldı",
  "campsite.cover": "Kapak fotoğrafı değiştirildi",
  "campsite.merge": "Kamp alanları birleştirildi",
  "duplicate.dismiss": "Mükerrer aday: farklı yerler",
  "suggestion.approve": "Kamp önerisi onaylandı",
  "suggestion.reject": "Kamp önerisi reddedildi",
  "campsite_edit.approve": "Bilgi düzeltmesi onaylandı",
  "campsite_edit.reject": "Bilgi düzeltmesi reddedildi",
  "campsite.claim_approve": "İşletme başvurusu onaylandı",
  "campsite.claim_reject": "İşletme başvurusu reddedildi",
  "campsite.claim_revoke": "İşletme sahipliği kaldırıldı",
  "campsite.owner_update": "İşletmeci kamp bilgisini güncelledi",
})
