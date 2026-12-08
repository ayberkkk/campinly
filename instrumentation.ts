export async function register() {
  // Sunucu açılışında ortam değişkenlerini doğrula (üretimde zayıf sırlar uygulamayı durdurur).
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getEnv } = await import("@/lib/env")
    getEnv()
  }
}
