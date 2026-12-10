/** Moderasyon servis hataları (döngüsel içe aktarmayı önlemek için ayrı dosya). */
export class TargetNotFoundError extends Error {}
/** Bu hedef türünde içerik eylemi yok (USER, CAMPSITE: yalnızca şikâyeti kapatma) ya da bilinmeyen tür. */
export class UnsupportedTargetError extends Error {}
export class NoOpenReportsError extends Error {}
