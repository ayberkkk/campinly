import { PrismaAdapter } from "@auth/prisma-adapter"
import type { Adapter, AdapterUser } from "next-auth/adapters"
import { prisma } from "@/lib/db"
import { RESERVED_USERNAMES } from "@/lib/validation/auth"

type AdapterClient = Parameters<typeof PrismaAdapter>[0]

/** E-posta/ad'dan benzersiz, kurallara uygun (^[a-z0-9_]{3,20}$) kullanıcı adı üretir. */
export async function generateUniqueUsername(seed: string): Promise<string> {
  let base = seed
    .toLowerCase()
    .replace(/ı/g, "i").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ş/g, "s").replace(/ö/g, "o").replace(/ç/g, "c")
    .normalize("NFKD")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 14)
  if (base.length < 3) base = (base + "kampci").slice(0, 8)
  if (RESERVED_USERNAMES.has(base)) base = `${base}_k`

  for (let i = 0; i < 12; i++) {
    const suffix = i === 0 ? "" : String(Math.floor(1000 + Math.random() * 9000))
    const candidate = `${base}${suffix ? `_${suffix}` : ""}`.slice(0, 20)
    const exists = await prisma.user.findUnique({ where: { username: candidate }, select: { id: true } })
    if (!exists) return candidate
  }
  return `kampci_${Date.now().toString(36)}`.slice(0, 20)
}

/**
 * Prisma adapter + Campinly'ye özgü kurallar:
 *  - createUser: benzersiz kullanıcı adı üretir, e-posta Google tarafından doğrulanmış sayılır.
 *    (Yalnızca OAuth akışı adapter.createUser çağırır; e-posta/şifre kaydı services/auth.ts'te.)
 *  - linkAccount: OAuth jetonlarını SAKLAMAZ (ihtiyaç yok; veri minimizasyonu).
 */
export function campinlyAdapter(): Adapter {
  const base = PrismaAdapter(prisma as unknown as AdapterClient)
  return {
    ...base,
    async createUser(data) {
      const email = data.email.toLowerCase()
      const username = await generateUniqueUsername(email.split("@")[0] ?? "kampci")
      const user = await prisma.user.create({
        data: {
          email,
          emailVerified: new Date(),
          username,
          displayName: data.name?.trim() || username,
          image: data.image ?? null,
        },
      })
      return { id: user.id, email: user.email, emailVerified: user.emailVerified, name: user.displayName, image: user.image } satisfies AdapterUser
    },
    async linkAccount(account) {
      await prisma.account.create({
        data: {
          userId: account.userId,
          type: account.type,
          provider: account.provider,
          providerAccountId: account.providerAccountId,
        },
      })
    },
  }
}
