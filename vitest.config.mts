import { defineConfig } from "vitest/config"
import { fileURLToPath } from "node:url"
import { config as loadEnv } from "dotenv"

loadEnv({ quiet: true })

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
    exclude: ["node_modules/**", ".next/**", "lib/generated/**"],
    // Entegrasyon testleri ortak dev DB'yi kullanır; dosyalar sırayla çalışsın.
    fileParallelism: false,
    testTimeout: 30000,
    // next-auth, "next/server" uzantısız import eder; vite üzerinden çözülmesi için inline.
    server: { deps: { inline: ["next-auth", "@auth/core", "@auth/prisma-adapter"] } },
  },
})
