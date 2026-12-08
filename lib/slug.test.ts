import { describe, expect, it } from "vitest"
import { slugify } from "./slug"

describe("slugify", () => {
  it("Türkçe karakterleri çevirir", () => {
    expect(slugify("Kapadokya Göreme Kamp Alanı")).toBe("kapadokya-goreme-kamp-alani")
    expect(slugify("İstanbul")).toBe("istanbul")
    expect(slugify("Hakkâri")).toBe("hakkari")
    expect(slugify("Şırnak / Çankırı")).toBe("sirnak-cankiri")
  })
  it("kenar tireleri ve fazla boşluğu temizler", () => {
    expect(slugify("  --Salda  Gölü!! ")).toBe("salda-golu")
  })
})
