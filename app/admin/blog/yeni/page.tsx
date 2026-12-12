import type { Metadata } from "next"
import { Suspense } from "react"

import { BlogEditPage } from "@/components/blog/edit-page"

export const metadata: Metadata = { title: "Yeni blog yazısı" }

export default function NewBlogPostPage() {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" aria-hidden="true" />}>
      <BlogEditPage id={null} />
    </Suspense>
  )
}
