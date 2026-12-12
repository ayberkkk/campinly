import "dotenv/config"
import { randomBytes } from "node:crypto"

import { generateUniqueUsername } from "@/lib/auth/adapter"
import { hashPassword } from "@/lib/auth/password"
import { prisma } from "@/lib/db"

/**
 * Yönetici hesabı açar; hesap varsa yönetici yapar ve şifresini yeniler.
 * Kullanım: npm run admin:create -- eposta@ornek.com
 * Şifre rastgele üretilir ve yalnızca burada, bir kez yazdırılır. Onaylar (KVKK) ilk girişte kişinin kendisinden istenir.
 */
async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Kullanım: npm run admin:create -- eposta@ornek.com")

  const password = randomBytes(15).toString("base64url")
  const data = { passwordHash: await hashPassword(password), role: "ADMIN" as const, status: "ACTIVE" as const, suspendedUntil: null }
  const now = new Date()
  const existing = await prisma.user.findUnique({ where: { email } })
  if (existing?.status === "DELETED") throw new Error("Bu hesap silinmiş.")
  const username = existing?.username ?? (await generateUniqueUsername(email.split("@")[0]))
  if (existing) {
    await prisma.$transaction([
      prisma.user.update({ where: { id: existing.id }, data: { ...data, emailVerified: existing.emailVerified ?? now, sessionsValidAfter: now } }),
      prisma.emailToken.deleteMany({ where: { userId: existing.id } }),
    ])
  } else {
    await prisma.user.create({ data: { ...data, email, username, displayName: username, emailVerified: now } })
  }
  console.log(`\nYönetici ${existing ? "güncellendi" : "açıldı"}\n  E-posta: ${email}\n  Şifre:   ${password}\n\nŞifre bir daha gösterilmez; girişten sonra /hesap/guvenlik sayfasından değiştirebilirsin.`)
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
