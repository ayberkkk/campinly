import "dotenv/config"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

import { INFO_EMAIL } from "@/lib/contact"
import { prisma } from "@/lib/db"
import { createTopic } from "@/lib/services/forum"
import { slugify } from "@/lib/slug"
import { createTopicSchema } from "@/lib/validation/forum"

/**
 * content/forum/*.md dosyalarını "Campinly ekibi" hesabıyla konu olarak açar: `npm run db:seed:forum`.
 * Aynı hesabın aynı adresli konusu varsa (silinmiş ya da düzenlenmiş olsa da) atlar; tekrar çalıştırmak güvenlidir.
 * Hesap açıkça ekip adını taşır; üye gibi görünen hesap ya da kendi kendine yanıt ÜRETME.
 * Hesabın şifresi yoktur: yanıt yazmak için "Şifremi unuttum" ile e-posta kutusundan şifre belirlenir.
 * Başka e-posta: `npm run db:seed:forum -- eposta@ornek.com` (yalnızca hesap ilk açılırken kullanılır).
 * Dosya biçimi: "category:" ve "title:" satırları, "---", sonra Markdown.
 */
const DIR = path.join(process.cwd(), "content/forum")
/** Ayrılmış ad (RESERVED_USERNAMES): üyeler alamaz. */
const USERNAME = "campinly"

async function teamUser(): Promise<string> {
  const existing = await prisma.user.findUnique({ where: { username: USERNAME }, select: { id: true, status: true } })
  if (existing) {
    if (existing.status !== "ACTIVE") throw new Error(`"${USERNAME}" hesabı etkin değil.`)
    return existing.id
  }
  const email = (process.argv[2] ?? INFO_EMAIL).trim().toLowerCase()
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new Error(`${email} başka bir hesapta kullanılıyor. Ekip hesabı için farklı bir adres ver: npm run db:seed:forum -- eposta@ornek.com`)
  }
  const user = await prisma.user.create({
    data: { email, emailVerified: new Date(), username: USERNAME, displayName: "Campinly ekibi", bio: "Campinly'nin resmî hesabı. Konu açar, soruları yanıtlar, duyuru yapar." },
    select: { id: true },
  })
  console.log(`ekip hesabı açıldı: ${email}`)
  return user.id
}

async function main() {
  const files = (await readdir(DIR)).filter((f) => f.endsWith(".md")).sort()
  // Önce hepsi doğrulanır; hatalı bir dosya yarım yükleme bırakmasın
  const topics = await Promise.all(
    files.map(async (file) => {
      const raw = (await readFile(path.join(DIR, file), "utf8")).replace(/\r\n/g, "\n")
      const cut = raw.indexOf("\n---\n")
      const meta = Object.fromEntries(raw.slice(0, cut).split("\n").map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()]))
      const parsed = createTopicSchema.safeParse({ categorySlug: meta.category, title: meta.title, body: raw.slice(cut + 5) })
      if (!parsed.success) throw new Error(`${file}: ${parsed.error.message}`)
      const category = await prisma.forumCategory.findUnique({ where: { slug: parsed.data.categorySlug }, select: { id: true, slug: true } })
      if (!category) throw new Error(`${file}: "${parsed.data.categorySlug}" kategorisi yok (önce db:seed:base).`)
      return { category, title: parsed.data.title, body: parsed.data.body }
    }),
  )
  const userId = await teamUser()
  for (const t of topics) {
    const slug = slugify(t.title)
    if (await prisma.forumTopic.findFirst({ where: { authorId: userId, slug }, select: { id: true } })) {
      console.log(`atlandı (var): ${slug}`)
      continue
    }
    const created = await createTopic(userId, t)
    console.log(`açıldı: /forum/${created.categorySlug}/${created.slug}`)
  }
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
