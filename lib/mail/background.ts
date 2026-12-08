import { after } from "next/server"

/**
 * Yanıt gönderildikten sonra çalıştırır (e-posta gecikmesi, hesap var/yok zamanlama farkını sızdırmasın).
 * İstek bağlamı dışında (script/test) hemen başlatır. Hatalar yutulur ve loglanır.
 */
export function runInBackground(label: string, fn: () => Promise<unknown>): void {
  const wrapped = async () => {
    try {
      await fn()
    } catch (err) {
      console.error(`[background] ${label}:`, err instanceof Error ? err.message : err)
    }
  }
  try {
    after(wrapped)
  } catch {
    void wrapped()
  }
}
