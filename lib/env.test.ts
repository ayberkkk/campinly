import { describe, expect, it } from "vitest"
import { productionProblems, type Env } from "./env"

const good = {
  AUTH_SECRET: "x".repeat(40),
  S3_ACCESS_KEY: "prod-key",
  S3_SECRET_KEY: "prod-secret-value",
  DATABASE_URL: "postgresql://app:Str0ng-Pass@db:5432/campinly",
  NEXT_PUBLIC_SITE_URL: "https://campinly.example",
} as unknown as Env

describe("productionProblems", () => {
  it("sağlam ayarlarda sorun yok", () => expect(productionProblems(good)).toEqual([]))
  it("zayıf/varsayılan sırları yakalar", () => {
    expect(productionProblems({ ...good, AUTH_SECRET: "change-me-" + "x".repeat(40) })).toHaveLength(1)
    expect(productionProblems({ ...good, AUTH_SECRET: "kisa" })).toHaveLength(1)
    expect(productionProblems({ ...good, S3_SECRET_KEY: "campinly-secret" })).toHaveLength(1)
    expect(productionProblems({ ...good, DATABASE_URL: "postgresql://campinly:campinly@db:5432/campinly" })).toHaveLength(1)
    expect(productionProblems({ ...good, NEXT_PUBLIC_SITE_URL: "http://x.test" })).toHaveLength(1)
  })
})
