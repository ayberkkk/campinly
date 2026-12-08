import { randomUUID } from "node:crypto"
import sharp from "sharp"
import { putObject } from "@/lib/storage/s3"

/**
 * Fotoğraf hattı (üye yüklemesi + resmî fotoğraflar): sharp ile EXIF yönüne göre döndür (`rotate()`),
 * TÜM metadata'yı (EXIF/GPS/ICC/XMP) sil, 320/800/1600 px genişliğinde WebP üret. Orijinal saklanmaz.
 *
 * `variants` şekli (KESİN, Photo.variants JSON): { "320": "<key>", "800": "<key>", "1600": "<key>" } — anahtar =
 * üretilen genişlik adı, değer = depodaki nesne anahtarı (URL için `publicUrl(key)`). Küçük kaynaklar büyütülmez;
 * değerler yine de üç anahtarda bulunur (aynı boyutta ayrı dosya). `storageKey` = en büyük (1600) varyantın anahtarı.
 */

export const VARIANT_WIDTHS = [320, 800, 1600] as const
export type VariantName = `${(typeof VARIANT_WIDTHS)[number]}`
export const MAX_INPUT_BYTES = 15 * 1024 * 1024
const MAX_INPUT_PIXELS = 60_000_000
const ALLOWED_FORMATS = new Set(["jpeg", "png", "webp"])

export type ProcessedVariant = { buffer: Buffer; width: number; height: number }
export type ProcessedImage = { variants: Record<VariantName, ProcessedVariant>; width: number; height: number }

export class ImageError extends Error {}

/** Saf dönüştürme (depo yok): test edilebilir. */
export async function processImage(input: Buffer): Promise<ProcessedImage> {
  if (input.length === 0) throw new ImageError("Boş dosya.")
  if (input.length > MAX_INPUT_BYTES) throw new ImageError("Dosya çok büyük (en çok 15 MB).")
  let format: string | undefined
  try {
    format = (await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()).format
  } catch {
    throw new ImageError("Geçersiz veya desteklenmeyen görsel.")
  }
  if (!format || !ALLOWED_FORMATS.has(format)) throw new ImageError("Yalnızca JPEG, PNG veya WebP kabul edilir.")

  const out = {} as Record<VariantName, ProcessedVariant>
  for (const w of VARIANT_WIDTHS) {
    // sharp varsayılanı metadata'yı SİLER (withMetadata/keepMetadata çağrılmaz); rotate() yönü piksellere uygular.
    const { data, info } = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({ width: w, withoutEnlargement: true })
      .webp({ quality: w >= 1600 ? 80 : 78 })
      .toBuffer({ resolveWithObject: true })
    out[`${w}`] = { buffer: data, width: info.width, height: info.height }
  }
  const big = out["1600"]
  return { variants: out, width: big.width, height: big.height }
}

export type StoredImage = {
  storageKey: string
  variants: Record<VariantName, string>
  width: number
  height: number
}

/** İşler ve MinIO'ya yükler. `prefix` ör. "campsites/<id>" veya "official". */
export async function storeImage(input: Buffer, prefix = "photos", name?: string): Promise<StoredImage> {
  const processed = await processImage(input)
  const base = `${prefix.replace(/^\/+|\/+$/g, "")}/${name ?? randomUUID()}`
  const variants = {} as Record<VariantName, string>
  for (const w of VARIANT_WIDTHS) {
    const key = `${base}-${w}.webp`
    await putObject(key, processed.variants[`${w}`].buffer, "image/webp")
    variants[`${w}`] = key
  }
  return { storageKey: variants["1600"], variants, width: processed.width, height: processed.height }
}
