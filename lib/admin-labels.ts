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
