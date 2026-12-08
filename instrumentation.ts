export async function register() {
  // Sunucu açılışında ortam değişkenlerini doğrula (üretimde zayıf sırlar uygulamayı durdurur).
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("@/lib/env")
    const env = getEnv()
    // Güvenilir ters vekil başlığı tanımlı değilse tüm ziyaretçiler tek IP kovasında toplanır: auth rate limit'leri
    // ve okuma limiti gerçek istemciyi ayırt edemez (bkz. README "İstemci IP'si ve ters vekil").
    if (env.NODE_ENV === "production" && env.TRUST_PROXY_HEADER === "none") {
      console.warn(
        "[campinly] UYARI: NODE_ENV=production ama TRUST_PROXY_HEADER=none. İstemci IP'si bilinmiyor; rate limit tek ortak kovada çalışır. " +
          "Ters vekilin yazdığı başlığı seçin (x-real-ip | x-forwarded-for | cf-connecting-ip).",
      )
    }
  }
}
