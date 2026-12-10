import { describe, expect, it } from "vitest"
import { usernameSchema } from "./auth"

describe("usernameSchema: silinmiş üye adları ayrılmış", () => {
  it.each(["silinmis-uye", "silinmis-ab12cd34", "silinmis_uye", "silinmis_x1"])("%s reddedilir", (n) => {
    expect(usernameSchema.safeParse(n).success).toBe(false)
  })
  it("normal ad geçer", () => {
    expect(usernameSchema.safeParse("kampci_ali").success).toBe(true)
  })
})
