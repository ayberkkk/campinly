import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"

/**
 * Overpass istemcisi (yalnızca scriptler): tanımlı User-Agent, 429/504/5xx'te üstel geri çekilme.
 * Kişisel bilgi içermeyen genel bir UA kullanılır.
 */

export const OVERPASS_URL = process.env.OVERPASS_URL || "https://overpass-api.de/api/interpreter"
export const OVERPASS_USER_AGENT = "Campinly-import/1.0"
export const CACHE_DIR = path.join(process.cwd(), "data", "cache")

export type OverpassResponse = {
  osm3s?: { timestamp_osm_base?: string; copyright?: string }
  elements: OverpassElement[]
  remark?: string
}

export type OverpassElement = {
  type: "node" | "way" | "relation"
  id: number
  lat?: number
  lon?: number
  center?: { lat: number; lon: number }
  version?: number
  tags?: Record<string, string>
  nodes?: number[]
  geometry?: { lat: number; lon: number }[]
  members?: unknown[]
  bounds?: unknown
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function overpassQuery(
  query: string,
  opts: { url?: string; timeoutMs?: number; maxAttempts?: number; label?: string } = {},
): Promise<OverpassResponse> {
  const url = opts.url ?? OVERPASS_URL
  const maxAttempts = opts.maxAttempts ?? 5
  const timeoutMs = opts.timeoutMs ?? 6 * 60_000
  let lastErr: unknown
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "User-Agent": OVERPASS_USER_AGENT, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams({ data: query }).toString(),
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (res.status === 429 || res.status === 504 || res.status >= 500) {
        throw new RetryableError(`HTTP ${res.status}`, Number(res.headers.get("retry-after")) || 0)
      }
      if (!res.ok) throw new Error(`Overpass HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`)
      const text = await res.text()
      // Overpass bazen 200 + "remark" ile zaman aşımı/bellek hatası döner.
      const json = JSON.parse(text) as OverpassResponse
      if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) {
        throw new RetryableError(`Overpass remark: ${json.remark}`, 0)
      }
      return json
    } catch (err) {
      lastErr = err
      const retryable = err instanceof RetryableError || (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError" || /fetch failed/i.test(err.message)))
      if (!retryable || attempt === maxAttempts) break
      const wait = Math.max(err instanceof RetryableError ? err.retryAfterSec * 1000 : 0, Math.min(2 ** attempt * 5_000, 120_000))
      console.warn(`  [overpass${opts.label ? " " + opts.label : ""}] deneme ${attempt} başarısız (${(err as Error).message}); ${Math.round(wait / 1000)} sn sonra tekrar…`)
      await sleep(wait)
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr))
}

class RetryableError extends Error {
  constructor(
    message: string,
    public retryAfterSec: number,
  ) {
    super(message)
  }
}

/** Ham yanıtı data/cache altına (veya verilen yola) kaydeder. */
export async function saveRaw(file: string, data: unknown): Promise<string> {
  const target = path.isAbsolute(file) ? file : path.join(CACHE_DIR, file)
  await mkdir(path.dirname(target), { recursive: true })
  await writeFile(target, JSON.stringify(data))
  return target
}

/** Kayıtlı ham yanıtı okur (göreli yol önce data/cache altında aranır). */
export async function loadRaw<T = OverpassResponse>(file: string): Promise<T> {
  const candidates = path.isAbsolute(file) ? [file] : [path.join(CACHE_DIR, file), path.join(process.cwd(), file)]
  let lastErr: unknown
  for (const c of candidates) {
    try {
      return JSON.parse(await readFile(c, "utf8")) as T
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr
}

export function parseArgs(argv: string[]): { flags: Set<string>; values: Record<string, string> } {
  const flags = new Set<string>()
  const values: Record<string, string> = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith("--")) continue
    const [k, v] = a.slice(2).split("=", 2)
    if (v !== undefined) values[k] = v
    else if (argv[i + 1] && !argv[i + 1].startsWith("--")) values[k] = argv[++i]
    else flags.add(k)
  }
  return { flags, values }
}
