import "dotenv/config"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

import { prisma } from "@/lib/db"
import { blogPostSchema, publishErrors } from "@/lib/validation/blog"

/**
 * content/blog/*.md dosyalarını blog yazısı olarak ekler. `npm run db:seed:blog` TASLAK açar; `-- --yayinla` doğrudan yayınlar.
 * Var olan yazının içeriğine dokunmaz: panelde yapılan düzenleme ezilmez. `--yayinla` hiç yayınlanmamış taslakları da yayına alır. Çalışan sitede önbellek süresi dolunca (ya da panelden bir yazı kaydedilince) görünür.
 * Dosya biçimi: "alan: değer" satırları, "---", sonra Markdown.
 */
const DIR = path.join(process.cwd(), "content/blog")
const publish = process.argv.includes("--yayinla")

async function main() {
  const files = (await readdir(DIR)).filter((f) => f.endsWith(".md")).sort()
  for (const [i, file] of files.entries()) {
    const raw = (await readFile(path.join(DIR, file), "utf8")).replace(/\r\n/g, "\n")
    const cut = raw.indexOf("\n---\n")
    const meta = Object.fromEntries(
      raw
        .slice(0, cut)
        .split("\n")
        .map((l) => [l.slice(0, l.indexOf(":")).trim(), l.slice(l.indexOf(":") + 1).trim()])
    )
    const data = blogPostSchema.parse({ campProvince: "", campFeature: "", ...meta, slug: file.replace(/\.md$/, ""), body: raw.slice(cut + 5) })
    const errors = publishErrors(data)
    if (Object.keys(errors).length) throw new Error(`${file}: ${JSON.stringify(errors)}`)
    const existing = await prisma.blogPost.findUnique({ where: { slug: data.slug }, select: { id: true, status: true, publishedAt: true } })
    if (existing && publish && existing.status === "DRAFT" && !existing.publishedAt) {
      await prisma.blogPost.update({ where: { id: existing.id }, data: { status: "PUBLISHED", publishedAt: new Date(Date.now() - i * 1000) } })
      console.log(`taslak yayınlandı: ${data.slug}`)
      continue
    }
    if (existing) {
      console.log(`atlandı (var): ${data.slug}`)
      continue
    }
    // Aynı anda eklenenlerin sırası sabit kalsın diye saniye farkı
    await prisma.blogPost.create({ data: { ...data, status: publish ? "PUBLISHED" : "DRAFT", publishedAt: publish ? new Date(Date.now() - i * 1000) : null } })
    console.log(`${publish ? "yayınlandı" : "taslak"}: ${data.slug}`)
  }
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
