/** callbackUrl doğrulaması lib/auth/safe-url.ts içindedir (bc). Burada yalnızca searchParams yardımcısı var. */
export function firstParam(raw: string | string[] | undefined): string {
  return (Array.isArray(raw) ? raw[0] : raw) ?? ""
}
