import type { Prisma } from "@/lib/generated/prisma/client"

/**
 * Rıza/aydınlatma metni sürümleri. Metin değiştiğinde ilgili sürümü artırın:
 * yeni kayıtlar yeni sürümle, eskiler kendi sürümüyle saklanır (hangi metne rıza verildiği kanıtlanır).
 * Hukuki metinleri gözden geçirmen gerekir (app/(site)/yasal/* şablon).
 */
export const CONSENT_VERSIONS = {
  KVKK_AYDINLATMA: "2026-12",
  ACIK_RIZA_YURTDISI: "2026-12",
  PAZARLAMA: "2026-01",
} as const

export type ConsentTypeKey = keyof typeof CONSENT_VERSIONS

/** Kayıt formundaki onay kutusu etiketleri için kısa başlıklar (fr kullanabilir). */
export const CONSENT_LABELS: Record<ConsentTypeKey, string> = {
  KVKK_AYDINLATMA: "Aydınlatma metnini okudum ve anladım.",
  ACIK_RIZA_YURTDISI: "Verilerimin hizmetin sunulması için yurt dışındaki altyapı sağlayıcılarına (Google ile giriş, e-posta altyapısı vb.) aktarılmasına açık rıza veriyorum.",
  PAZARLAMA: "Campinly'den duyuru ve haber e-postaları almak istiyorum (isteğe bağlı).",
}

export async function recordConsents(
  tx: Prisma.TransactionClient,
  userId: string,
  granted: { kvkk: boolean; abroad: boolean; marketing: boolean },
  ip?: string,
) {
  const rows: { userId: string; type: ConsentTypeKey; version: string; ip?: string }[] = []
  const push = (type: ConsentTypeKey) => rows.push({ userId, type, version: CONSENT_VERSIONS[type], ip: ip && ip !== "unknown" ? ip : undefined })
  if (granted.kvkk) push("KVKK_AYDINLATMA")
  if (granted.abroad) push("ACIK_RIZA_YURTDISI")
  if (granted.marketing) push("PAZARLAMA")
  if (rows.length) await tx.consentRecord.createMany({ data: rows })
}
