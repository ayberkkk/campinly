import Image from "next/image"
import Link from "next/link"
import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

import { blogHeadings, parseBlogImage } from "@/lib/content/blog"
import { safeHttpUrl } from "@/lib/url"

/** Site içi yol ("/kamp-alanlari/antalya"), sayfa içi (#baslik) ya da http(s); gerisi düşer. */
const safeHref = (u: string) => (/^\/(?![/\\])[^\s]*$/.test(u) || /^#[\w-]+$/.test(u) ? u : safeHttpUrl(u))

/**
 * Blog gövdesi (yazan: yönetici). Sunucuda ve düzenleyicinin önizlemesinde aynı bileşen kullanılır.
 * Ham HTML işlenmez; görsel yalnızca bloga yüklenmiş ya da sitedeki hazır görsellerden. Başlıklar `blogHeadings` ile aynı `id`yi alır.
 */
export function BlogBody({ children, mediaBase }: { children: string; mediaBase: string }) {
  const ids = new Map(blogHeadings(children).map((h) => [h.offset, h.id]))
  const components: Components = {
    h1: ({ node, children }) => <h2 id={ids.get(node?.position?.start.offset ?? -2)}>{children}</h2>,
    h2: ({ node, children }) => <h2 id={ids.get(node?.position?.start.offset ?? -2)}>{children}</h2>,
    h3: ({ node, children }) => <h3 id={ids.get(node?.position?.start.offset ?? -2)}>{children}</h3>,
    table: ({ children }) => (
      <div className="blog-table">
        <table>{children}</table>
      </div>
    ),
    a: ({ href, children }) => {
      const to = safeHref(href ?? "")
      if (!to) return <>{children}</>
      if (!to.startsWith("http"))
        return (
          <Link href={to} className="prose-link">
            {children}
          </Link>
        )
      return (
        <a href={to} target="_blank" rel="noopener noreferrer" className="prose-link break-words">
          {children}
          <span className="sr-only"> (yeni sekmede açılır)</span>
        </a>
      )
    },
    img: ({ src, alt }) => {
      const img = parseBlogImage(typeof src === "string" ? src : "", mediaBase)
      return img ? <Image src={img.src} alt={alt ?? ""} width={img.width} height={img.height} sizes="(min-width: 768px) 46rem, 100vw" className="my-8 h-auto w-full rounded-3xl" /> : null
    },
  }
  return (
    <div className="blog-body">
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml urlTransform={(u, key) => (key === "src" ? u : (safeHref(u) ?? ""))} components={components}>
        {children}
      </ReactMarkdown>
    </div>
  )
}
