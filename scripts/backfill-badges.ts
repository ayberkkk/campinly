/** Rozetleri mevcut üyeler için bir kez hesaplar (evaluateBadges idempotent, yalnızca ekler). */
import "dotenv/config"
import { prisma } from "@/lib/db"
import { evaluateBadges } from "@/lib/services/badges"

async function main() {
  const users = await prisma.user.findMany({ where: { status: "ACTIVE", deletedAt: null }, select: { id: true, username: true } })
  let awarded = 0
  for (const u of users) {
    const codes = await evaluateBadges(u.id)
    if (codes.length) console.log(`${u.username}: ${codes.join(", ")}`)
    awarded += codes.length
  }
  console.log(`${users.length} üye tarandı, ${awarded} rozet verildi.`)
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
