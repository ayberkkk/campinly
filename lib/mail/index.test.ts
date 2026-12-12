import { expect, it } from "vitest"

import { isUndeliverable } from "@/lib/mail"

it("deneme adresleri yalnızca gerçek sağlayıcıda atlanır", () => {
  const real = "smtps://resend:x@smtp.resend.com:465"
  expect(isUndeliverable("ayse@campinly.local", real)).toBe(true)
  expect(isUndeliverable("it-1@test.campinly.local", real)).toBe(true)
  expect(isUndeliverable("biri@ornek.com", real)).toBe(false)
  expect(isUndeliverable("ayse@campinly.local", "smtp://localhost:1035")).toBe(false)
})
