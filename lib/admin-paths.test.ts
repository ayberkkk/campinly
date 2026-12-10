import { describe, expect, it } from "vitest"
import { isAdminOnlyPath } from "./admin-paths"

describe("isAdminOnlyPath", () => {
  it("denetim sayfası ve alt yolları yalnızca admin", () => {
    for (const p of ["/admin/denetim", "/admin/denetim/", "/admin/denetim/x"]) expect(isAdminOnlyPath(p), p).toBe(true)
  })
  it("kodlanmış / büyük harfli / çift eğik çizgili biçimler de yakalanır", () => {
    for (const p of ["/admin/%64enetim", "/admin/DENETIM", "/admin//denetim", "//admin/denetim"]) expect(isAdminOnlyPath(p), p).toBe(true)
  })
  it("diğer yönetim sayfaları moderatöre açık", () => {
    for (const p of ["/admin", "/admin/sikayetler", "/admin/fotograflar", "/admin/kullanicilar", "/admin/kullanicilar/abc", "/admin/denetimx"]) expect(isAdminOnlyPath(p), p).toBe(false)
  })
})
