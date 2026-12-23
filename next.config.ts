import type { NextConfig } from "next"

type RemotePattern = NonNullable<NonNullable<NextConfig["images"]>["remotePatterns"]>[number]

function patternFor(raw: string | undefined): RemotePattern | null {
  if (!raw) return null
  try {
    const u = new URL(raw)
    return {
      protocol: u.protocol.replace(":", "") as "http" | "https",
      hostname: u.hostname,
      port: u.port,
      pathname: "/**",
    }
  } catch {
    return null
  }
}

const isProd = process.env.NODE_ENV === "production"
/** Yerel MinIO varsayılanı yalnızca geliştirmede; üretim CSP'sine localhost girmesin. */
const s3Endpoint = process.env.S3_ENDPOINT ?? (isProd ? undefined : "http://localhost:9010")

/**
 * Metadata'yı akıtılmadan, baştan `<head>` içinde alacak botlar. Akıtılınca title/canonical `<body>`de kalıyor ve
 * Google canonical'ı yalnızca `<head>`de geçerli sayıyor. Ayar Next'in varsayılan listesini EZER: ilk satır o listenin
 * kopyasıdır (next/dist/shared/lib/router/utils/html-bots.js), sonrakiler bizim eklerimiz.
 * Her şeyi kapsayan bir desen KULLANMA: eşleşen istekler hazır kabuğu atlar, bütün ziyaretçiler yavaşlar.
 */
const htmlLimitedBots = new RegExp(
  [
    "[\\w-]-Google|Google-[\\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight",
    "Googlebot|GoogleOther",
    "GPTBot|OAI-SearchBot|ChatGPT-User|PerplexityBot|Perplexity-User|ClaudeBot|Claude-User|Claude-SearchBot|meta-externalagent|CCBot",
  ].join("|"),
  "i",
)

// MinIO/S3 görselleri (aşama c) + Google avatarları.
const remotePatterns: RemotePattern[] = [
  patternFor(process.env.S3_PUBLIC_URL),
  patternFor(s3Endpoint),
  { protocol: "https", hostname: "lh3.googleusercontent.com", pathname: "/**" },
].filter((p): p is RemotePattern => p !== null)

function originOf(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    return new URL(raw).origin
  } catch {
    return null
  }
}

/**
 * İçerik Güvenlik Politikası (nonce'suz). Notlar:
 * - script-src 'unsafe-inline': Next'in satır içi hidrasyon betikleri için gerekli. Nonce'lu sıkı CSP her istekte dinamik
 *   render ister ve cacheComponents ile statik kabuğu bozar; ileride proxy'de nonce'a geçilebilir.
 * - 'unsafe-eval' YALNIZCA geliştirmede (React/Turbopack hata ayıklama).
 * - style-src 'unsafe-inline': MapLibre ve Next/Tailwind satır içi stil kullanır.
 * - worker-src blob: MapLibre web worker'ı; img-src blob:/data: harita ikonları/sprite.
 * - connect-src/img-src: OpenFreeMap (veya NEXT_PUBLIC_MAP_STYLE_URL kaynağı), MinIO/S3 herkese açık adresi.
 * - form-action bilerek yok: OAuth (Google) yönlendirmeleri engellenmesin.
 */
function buildCsp(): string {
  const mapStyleOrigin = originOf(process.env.NEXT_PUBLIC_MAP_STYLE_URL)
  const tiles = ["https://tiles.openfreemap.org", ...(mapStyleOrigin ? [mapStyleOrigin] : [])]
  const media = [originOf(process.env.S3_PUBLIC_URL), originOf(s3Endpoint)].filter((o): o is string => o !== null)
  const uniq = (xs: string[]) => [...new Set(xs)]
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", ...(isProd ? [] : ["'unsafe-eval'"])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": uniq(["'self'", "data:", "blob:", ...tiles, ...media, "https://lh3.googleusercontent.com"]),
    "font-src": ["'self'", "data:"],
    "connect-src": uniq(["'self'", ...tiles, ...(isProd ? [] : ["ws:", "wss:"])]),
    "worker-src": ["'self'", "blob:"],
    "child-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "frame-ancestors": ["'none'"],
  }
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${v.join(" ")}`)
  if (isProd) parts.push("upgrade-insecure-requests")
  return parts.join("; ")
}

const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: buildCsp() },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
]

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: baseHeaders },
      // Jetonlu bağlantı sayfaları: Referer ile jeton sızmasın.
      { source: "/:path(sifre-sifirla)", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      {
        source: "/((?!sifre-sifirla).*)",
        headers: [{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
    ]
  },
  output: "standalone",
  poweredByHeader: false,
  htmlLimitedBots,
  cacheComponents: true,
  partialPrefetching: true,
  // Yerel (native) modüller paketlenmez; çalışma zamanında node_modules'ten yüklenir.
  serverExternalPackages: ["@node-rs/argon2", "sharp", "pg", "@prisma/adapter-pg"],
  // Yerel MinIO (localhost) Next 16'da özel IP sayılıp 400 verir; izin yalnızca geliştirmede.
  images: {
    remotePatterns,
    dangerouslyAllowLocalIP: !isProd,
    // AVIF destekleyen tarayıcıya AVIF (WebP'ten ~%20-30 küçük), diğerlerine WebP.
    formats: ["image/avif", "image/webp"],
    // Optimize edilmiş görsel 7 gün önbellekte kalır (varsayılan 4 saat); aynı adla değiştirilen görsel en geç 7 günde yenilenir.
    minimumCacheTTL: 604800,
  },
  turbopack: {
    // Üst dizinlerdeki başka lockfile’lar yanlış kök seçtirmesin.
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

export default nextConfig
