import { afterAll, beforeAll, expect, it } from "vitest"

import { prisma } from "@/lib/db"
import { forgetBlogGate, resolvePageGate } from "@/lib/page-gate"

const slug = `kapi-${Date.now().toString(36)}`

beforeAll(async () => {
  await prisma.blogPost.create({ data: { slug, title: "Kapı", excerpt: "", body: "", topic: "rotalar", cover: "/foto/hero.jpg", coverAlt: "" } })
})
afterAll(async () => {
  await prisma.blogPost.deleteMany({ where: { slug } })
})

it("taslak yazı 404'tür, yayınlanıp kapı tazelenince açılır", async () => {
  expect(await resolvePageGate("blog", [slug])).toEqual({ type: "notFound" })
  await prisma.blogPost.update({ where: { slug }, data: { status: "PUBLISHED", publishedAt: new Date() } })
  forgetBlogGate()
  expect(await resolvePageGate("blog", [slug])).toEqual({ type: "ok" })
  expect(await resolvePageGate("blog", ["konu", "rotalar"])).toEqual({ type: "ok" })
})

it("bilinmeyen konu, yol, il ve ilçe 404'tür", async () => {
  expect(await resolvePageGate("blog", ["konu", "olmayan"])).toEqual({ type: "notFound" })
  expect(await resolvePageGate("blog", ["baska", slug])).toEqual({ type: "notFound" })
  expect(await resolvePageGate("kamp-alanlari", ["olmayan-il"])).toEqual({ type: "notFound" })
  expect(await resolvePageGate("kamp-alanlari", ["antalya", "olmayan-ilce"])).toEqual({ type: "notFound" })
})
