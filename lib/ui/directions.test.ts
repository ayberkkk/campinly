import { describe, expect, it } from "vitest"

import { reviewSearchLinks } from "./directions"

describe("reviewSearchLinks", () => {
  it("Google'da ad ve yer, Yandex'te ad + koordinatla arar", () => {
    const [g, y] = reviewSearchLinks({ lat: 39.8339, lng: 26.0712, name: "Bozcaada Camping", place: "Bozcaada, Çanakkale" })
    expect(g.href).toBe("https://www.google.com/maps/search/?api=1&query=Bozcaada%20Camping%2C%20Bozcaada%2C%20%C3%87anakkale")
    expect(y.href).toBe("https://yandex.com.tr/harita/?text=Bozcaada%20Camping&ll=26.071200,39.833900&z=14")
  })
  it("yer yoksa yalnızca ad", () => {
    expect(reviewSearchLinks({ lat: 1, lng: 2, name: "A&B Kamp" })[0].href).toContain("query=A%26B%20Kamp")
  })
})
