import "server-only"
import { GoogleDisabledError, GoogleLimitError, GoogleUpstreamError } from "@/lib/services/google-places"

/**
 * Google yer kimliği yenileme döngüsü (betik çekirdeği; bağımlılıklar enjekte edilir, testlenebilir).
 * Durma kuralları: bayrak kapalı, günlük limit, 401/403/429 (anahtar/kota sorunu) ya da art arda `MAX_CONSECUTIVE_ERRORS` yukarı akış hatası.
 */
export const MAX_CONSECUTIVE_ERRORS = 3
const FATAL_STATUS = new Set([401, 403, 429])

export type RefreshRow = { id: string; googlePlaceId: string }
export type RefreshOutcome = "same" | "changed" | "removed" | "error"
export type RefreshDeps = {
  refresh: (placeId: string) => Promise<string | null>
  /** `apply` kapalıyken çağrılmaz. `outcome`: sonuç; `fresh`: yeni kimlik (changed) ya da null. */
  persist: (row: RefreshRow, outcome: RefreshOutcome, fresh: string | null, log?: (msg: string) => void) => Promise<void>
  apply: boolean
  log?: (msg: string) => void
}
export type RefreshSummary = { checked: number; same: number; changed: number; removed: number; errors: number; stopped: string | null }

export async function runRefresh(rows: RefreshRow[], deps: RefreshDeps): Promise<RefreshSummary> {
  const sum: RefreshSummary = { checked: 0, same: 0, changed: 0, removed: 0, errors: 0, stopped: null }
  let consecutive = 0
  for (const r of rows) {
    let outcome: RefreshOutcome
    let fresh: string | null = null
    try {
      fresh = await deps.refresh(r.googlePlaceId)
      outcome = fresh === r.googlePlaceId ? "same" : fresh ? "changed" : "removed"
      consecutive = 0
    } catch (err) {
      if (err instanceof GoogleDisabledError) {
        sum.stopped = "Google kutusu kapalı (GOOGLE_PLACES_ENABLED + API anahtarı gerekir)."
        break
      }
      if (err instanceof GoogleLimitError) {
        sum.stopped = "Günlük Google limiti doldu; kalan kamplar sonraki çalıştırmaya."
        break
      }
      if (err instanceof GoogleUpstreamError && err.status !== undefined && FATAL_STATUS.has(err.status)) {
        sum.stopped = `Google ${err.status} döndü (anahtar/kota sorunu); durduruldu.`
        break
      }
      deps.log?.(`Atlandı (${r.id}): ${err instanceof Error ? err.message : String(err)}`)
      outcome = "error"
      consecutive++
    }
    sum.checked++
    if (outcome === "same") sum.same++
    else if (outcome === "changed") sum.changed++
    else if (outcome === "removed") sum.removed++
    else sum.errors++
    // Hatalı satırlar da kontrol edildi sayılır (sıranın başını tıkamasın).
    if (deps.apply) await deps.persist(r, outcome, fresh, deps.log)
    if (consecutive >= MAX_CONSECUTIVE_ERRORS) {
      sum.stopped = `Art arda ${MAX_CONSECUTIVE_ERRORS} yukarı akış hatası; durduruldu.`
      break
    }
  }
  return sum
}
