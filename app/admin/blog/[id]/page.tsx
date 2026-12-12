import type { Metadata } from "next"
import { Suspense } from "react"

import { BlogEditPage } from "@/components/blog/edit-page"

export const metadata: Metadata = { title: "Blog yazısını düzenle" }

async function Content({ params }: { params: PageProps<"/admin/blog/[id]">["params"] }) {
  return <BlogEditPage id={(await params).id} />
}

export default function EditBlogPostPage({ params }: PageProps<"/admin/blog/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
      <Content params={params} />
    </Suspense>
  )
}
