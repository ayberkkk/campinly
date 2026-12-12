import { z } from "zod"

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .default("false")
  .transform((v) => v === "true" || v === "1")

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined))

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  NEXT_PUBLIC_SITE_URL: z.url().default("http://localhost:3100"),
  NEXT_PUBLIC_MAP_STYLE_URL: z.url().default("https://tiles.openfreemap.org/styles/liberty"),
  NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION: z.string().regex(/^([\w-]{10,100})?$/).optional(),
  TRUST_PROXY_HEADER: z.enum(["none", "x-forwarded-for", "x-real-ip", "cf-connecting-ip"]).default("none"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL gerekli"),

  AUTH_SECRET: z.string().min(16, "AUTH_SECRET en az 16 karakter olmalı"),
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,

  SMTP_URL: z.string().min(1, "SMTP_URL gerekli").default("smtp://localhost:1035"),
  MAIL_FROM: z.string().min(3).default("Campinly <no-reply@campinly.local>"),

  S3_ENDPOINT: z.url().default("http://localhost:9010"),
  S3_REGION: z.string().default("us-east-1"),
  S3_BUCKET: z.string().default("campinly"),
  S3_ACCESS_KEY: z.string().default("campinly"),
  S3_SECRET_KEY: z.string().default("campinly-secret"),
  S3_FORCE_PATH_STYLE: z
    .enum(["true", "false", "1", "0", ""])
    .default("true")
    .transform((v) => v === "true" || v === "1"),
  S3_PUBLIC_URL: optionalString,

  NEW_USER_LINK_THRESHOLD: z.coerce.number().int().min(0).default(5),
  OVERPASS_URL: z.url().default("https://overpass-api.de/api/interpreter"),

  GOOGLE_PLACES_ENABLED: bool,
  GOOGLE_PLACES_API_KEY: optionalString,
  GOOGLE_PLACES_DAILY_LIMIT: z.coerce.number().int().min(0).default(500),
  /** Günlük limitin yönetim/betik için ayrılan kısmı (kullanıcı Details çağrıları bunu kullanamaz). Boşsa limitin %10'u. */
  GOOGLE_PLACES_ADMIN_RESERVE: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.number().int().min(0).optional()),
})

export type Env = z.infer<typeof schema>

/** Üretimde varsayılan/zayıf sırları reddeder. */
export function productionProblems(e: Env): string[] {
  const out: string[] = []
  if (e.AUTH_SECRET.includes("change-me") || e.AUTH_SECRET.length < 32) out.push("AUTH_SECRET en az 32 karakter olmalı ve 'change-me' içermemeli (openssl rand -base64 32)")
  if (e.S3_ACCESS_KEY === "campinly" || e.S3_SECRET_KEY === "campinly-secret") out.push("S3_ACCESS_KEY / S3_SECRET_KEY varsayılan geliştirme değerlerinde")
  try {
    const u = new URL(e.DATABASE_URL)
    if (decodeURIComponent(u.password) === "campinly" || !u.password) out.push("DATABASE_URL parolası varsayılan/boş")
  } catch {
    out.push("DATABASE_URL geçersiz")
  }
  if (!e.NEXT_PUBLIC_SITE_URL.startsWith("https://")) out.push("NEXT_PUBLIC_SITE_URL https:// olmalı")
  return out
}

let cached: Env | undefined

/**
 * Ortam değişkenlerini Zod ile doğrular (ilk erişimde, bellekte tutar).
 * SKIP_ENV_VALIDATION=1 ile (ör. Docker build) şema varsayılanlarıyla gevşek çalışır.
 */
export function getEnv(): Env {
  if (cached) return cached
  const raw = { ...process.env } as Record<string, string | undefined>
  if (raw.SKIP_ENV_VALIDATION === "1") {
    raw.DATABASE_URL ||= "postgresql://skip:skip@localhost:5432/skip"
    raw.AUTH_SECRET ||= "skip-env-validation-placeholder"
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n")
    throw new Error(`Geçersiz ortam değişkenleri:\n${issues}`)
  }
  if (parsed.data.NODE_ENV === "production" && raw.SKIP_ENV_VALIDATION !== "1") {
    const problems = productionProblems(parsed.data)
    if (problems.length) {
      throw new Error("Üretim ortamı için güvensiz ayarlar:\n" + problems.map((p) => `  - ${p}`).join("\n"))
    }
  }
  cached = parsed.data
  return cached
}

/** `env.X` kullanımı için tembel proxy (import anında patlamaz). */
export const env: Env = new Proxy({} as Env, {
  get: (_t, prop: string) => getEnv()[prop as keyof Env],
})
