import { hash, verify } from "@node-rs/argon2"

// Argon2id (varsayılan algoritma). OWASP minimumlarının üzerinde: m=19MiB, t=2, p=1.
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const

export function hashPassword(password: string): Promise<string> {
  return hash(password, OPTIONS)
}

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password)
  } catch {
    return false
  }
}

let dummyHash: Promise<string> | undefined
/** Kullanıcı bulunamadığında da aynı maliyette doğrulama yapmak için (zamanlama sızıntısı önlemi). */
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword("campinly-dummy-password")
  await verifyPassword(await dummyHash, password)
}
