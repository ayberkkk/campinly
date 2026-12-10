/** Moderasyon servis hataları (döngüsel içe aktarmayı önlemek için ayrı dosya). */
export class TargetNotFoundError extends Error {}
/** Bu hedef türünde içerik eylemi yok (USER, CAMPSITE: yalnızca şikâyeti kapatma) ya da bilinmeyen tür. */
export class UnsupportedTargetError extends Error {}
export class NoOpenReportsError extends Error {}

/** Kamp bulunamadı / bu işlem için uygun durumda değil (ör. birleştirilmiş kamp düzenlenemez). */
export class CampsiteUnavailableError extends Error {}
/** Birleştirme kuralı ihlali: `code` ile ayrışır. */
export class MergeError extends Error {
  constructor(public code: "same" | "merged" | "status" | "missing") {
    super(`Birleştirme reddedildi: ${code}`)
  }
}
/** Konum Türkiye il sınırları içinde değil (il bulunamadı). */
export class OutsideTurkeyError extends Error {}
/** Öneri artık PENDING değil ya da bulunamadı. */
export class SuggestionStateError extends Error {}
