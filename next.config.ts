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

// MinIO/S3 görselleri (aşama c) + Google avatarları.
const remotePatterns: RemotePattern[] = [
  patternFor(process.env.S3_PUBLIC_URL),
  patternFor(process.env.S3_ENDPOINT ?? "http://localhost:9010"),
  { protocol: "https", hostname: "lh3.googleusercontent.com", pathname: "/**" },
].filter((p): p is RemotePattern => p !== null)

const isProd = process.env.NODE_ENV === "production"

const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  // Tam (nonce'lu) CSP harita eklendiğinde; şimdilik yalnızca çerçeveleme engeli.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }] : []),
]

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/:path*", headers: baseHeaders },
      // Jetonlu bağlantı sayfaları: Referer ile jeton sızmasın.
      { source: "/:path(sifre-sifirla|e-posta-dogrula)", headers: [{ key: "Referrer-Policy", value: "no-referrer" }] },
      {
        source: "/((?!sifre-sifirla|e-posta-dogrula).*)",
        headers: [{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }],
      },
    ]
  },
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  // Yerel (native) modüller paketlenmez; çalışma zamanında node_modules'ten yüklenir.
  serverExternalPackages: ["@node-rs/argon2", "sharp", "pg", "@prisma/adapter-pg"],
  images: { remotePatterns },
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
