import { defineConfig } from "vitest/config"
import { fileURLToPath } from "node:url"
import { config as loadEnv } from "dotenv"

loadEnv({ quiet: true })
// .env gerçek bir sağlayıcıyı (Resend) gösterse bile testler yalnızca yerel Mailpit'e gönderir.
process.env.SMTP_URL = `smtp://localhost:${process.env.MAILPIT_SMTP_PORT || "1035"}`

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      // Testlerde "server-only" işaretçisi hata fırlatmasın (Next derleyicisi bunu kendisi çözer).
      "server-only": fileURLToPath(new URL("./node_modules/server-only/empty.js", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    // .claude/ (git worktree'leri kendi node_modules'üyle) toplanırsa paket testleri de koşar ve takılır.
    exclude: ["**/node_modules/**", ".next/**", "lib/generated/**", ".claude/**"],
    // Entegrasyon testleri ortak dev DB'yi kullanır; dosyalar sırayla çalışsın.
    fileParallelism: false,
    testTimeout: 30000,
    // next-auth, "next/server" uzantısız import eder; vite üzerinden çözülmesi için inline.
    server: { deps: { inline: ["next-auth", "@auth/core", "@auth/prisma-adapter"] } },
  },
})
