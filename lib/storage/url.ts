/** Depodaki nesne için herkese açık URL (bucket anonim okuma açık). */
export function publicUrl(key: string): string {
  const base =
    process.env.S3_PUBLIC_URL?.replace(/\/+$/, "") ||
    `${(process.env.S3_ENDPOINT ?? "http://localhost:9010").replace(/\/+$/, "")}/${process.env.S3_BUCKET ?? "campinly"}`
  return `${base}/${key.replace(/^\/+/, "")}`
}
