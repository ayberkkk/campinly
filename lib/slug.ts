/** Türkçe karakterleri ASCII'ye çevirip kebab-case slug üretir ("Kabak Koyu" -> "kabak-koyu"). */
export function slugify(input: string, maxLength = 80): string {
  const map: Record<string, string> = { ı: "i", İ: "i", ğ: "g", Ğ: "g", ü: "u", Ü: "u", ş: "s", Ş: "s", ö: "o", Ö: "o", ç: "c", Ç: "c", â: "a", Â: "a", î: "i", Î: "i", û: "u", Û: "u" }
  const ascii = input.replace(/[ıİğĞüÜşŞöÖçÇâÂîÎûÛ]/g, (c) => map[c] ?? c)
  return ascii
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " ve ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "")
}
