/** Yalnızca http(s) bağlantıları; aksi hâlde null (javascript:, data: vb. asla href'e girmez). Geçici: bc'nin safeHttpUrl'ü gelince onunla değiştirilir. */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  try {
    const u = new URL(raw.trim())
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null
  } catch {
    return null
  }
}
