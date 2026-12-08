import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@/lib/generated/prisma/client"

const globalForDb = globalThis as unknown as {
  prisma?: PrismaClient
}

function createClient() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error("DATABASE_URL tanımlı değil")
  const adapter = new PrismaPg({ connectionString })
  return new PrismaClient({ adapter })
}

/** Tek Prisma istemcisi (geliştirmede HMR'a karşı globalThis'te tutulur). */
export const prisma: PrismaClient = globalForDb.prisma ?? createClient()
if (process.env.NODE_ENV !== "production") globalForDb.prisma = prisma

export type { PrismaClient }
export { Prisma } from "@/lib/generated/prisma/client"
