import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft } from "lucide-react"

import { requireViewer } from "@/components/admin/viewer"
import { BlogEditor } from "@/components/blog/blog-editor"
import { prisma } from "@/lib/db"
import { getAdminBlogPost, mediaBase } from "@/lib/services/blog"

/** Yeni yazı (`id` yok) ve düzenleme aynı düzenleyiciyi açar. */
export async function BlogEditPage({ id }: { id: string | null }) {
  const viewer = await requireViewer("site.content.edit")
  const [post, provinces] = await Promise.all([id ? getAdminBlogPost(viewer, id) : null, prisma.province.findMany({ select: { slug: true, name: true } })])
  if (id && !post) notFound()
  provinces.sort((a, b) => a.name.localeCompare(b.name, "tr"))
  return (
    <>
      <Link href="/admin/blog" className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Bütün yazılar
      </Link>
      <h1 className="sr-only">{post ? "Yazıyı düzenle" : "Yeni yazı"}</h1>
      <BlogEditor key={post?.id ?? "yeni"} post={post} provinces={provinces} mediaBase={mediaBase()} />
    </>
  )
}
