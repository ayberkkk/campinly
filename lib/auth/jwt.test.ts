import { describe, expect, it } from "vitest"
import type { JWT } from "@auth/core/jwt"
import { buildJwt, REFRESH_MS, type JwtDbUser } from "./jwt"

const T0 = 1_800_000_000_000
const db = (over: Partial<JwtDbUser> = {}): JwtDbUser => ({
  id: "u1", email: "a@b.c", displayName: "A", username: "a_b", role: "MEMBER", status: "ACTIVE",
  suspendedUntil: null, emailVerified: new Date(), avatarKey: null, image: null, sessionsValidAfter: null, ...over,
})
const deps = (user: JwtDbUser | null, consent = true, now = T0) => ({
  loadUser: async () => user,
  hasCurrentConsent: async () => consent,
  now: () => now,
})

describe("buildJwt", () => {
  it("girişte authAt damgalanır ve alanlar doldurulur", async () => {
    const t = await buildJwt({ token: {} as JWT, user: { id: "u1" } }, deps(db()))
    expect(t).toMatchObject({ id: "u1", authAt: T0, role: "MEMBER", emailVerified: true, needsConsent: false, username: "a_b" })
  })

  it("rıza yoksa needsConsent=true", async () => {
    const t = await buildJwt({ token: {} as JWT, user: { id: "u1" } }, deps(db(), false))
    expect(t?.needsConsent).toBe(true)
  })

  it("iat yenilense de authAt sessionsValidAfter'dan eskiyse oturum düşer (iat ile atlatılamaz)", async () => {
    const token = { id: "u1", authAt: T0 - 10_000, iat: Math.floor((T0 + 1_000) / 1000), checkedAt: T0 - REFRESH_MS - 1 } as JWT
    const res = await buildJwt({ token, trigger: undefined }, deps(db({ sessionsValidAfter: new Date(T0 - 5_000) })))
    expect(res).toBeNull()
  })

  it("sessionsValidAfter'dan sonra açılan oturum geçerli kalır", async () => {
    const token = { id: "u1", authAt: T0 - 1_000, checkedAt: T0 - REFRESH_MS - 1 } as JWT
    const res = await buildJwt({ token }, deps(db({ sessionsValidAfter: new Date(T0 - 5_000) })))
    expect(res?.id).toBe("u1")
  })

  it("authAt'i olmayan eski jeton, sessionsValidAfter varsa düşer", async () => {
    const token = { id: "u1", checkedAt: T0 - REFRESH_MS - 1 } as JWT
    expect(await buildJwt({ token }, deps(db({ sessionsValidAfter: new Date(T0 - 5_000) })))).toBeNull()
  })

  it("silinmiş veya yok olan kullanıcı oturumu düşürür", async () => {
    const token = { id: "u1", authAt: T0, checkedAt: T0 - REFRESH_MS - 1 } as JWT
    expect(await buildJwt({ token }, deps(db({ status: "DELETED" })))).toBeNull()
    expect(await buildJwt({ token: { ...token } }, deps(null))).toBeNull()
  })

  it("taze jeton DB'ye gitmez; update tetikleyicisi tazeler", async () => {
    let calls = 0
    const d = { ...deps(db()), loadUser: async () => (calls++, db({ role: "ADMIN" })) }
    const fresh = { id: "u1", authAt: T0, checkedAt: T0 - 1000, role: "MEMBER" } as JWT
    expect((await buildJwt({ token: fresh }, d))?.role).toBe("MEMBER")
    expect(calls).toBe(0)
    expect((await buildJwt({ token: fresh, trigger: "update" }, d))?.role).toBe("ADMIN")
    expect(calls).toBe(1)
  })
})
