import ReactMarkdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"

import { siteBase } from "@/lib/seo/jsonld"
import { safeHttpUrl } from "@/lib/url"
import { cn } from "@/lib/utils"

/**
 * Forum gövdesi (kullanıcı girdisi → güvenilmez). Kurallar (docs/STAGE-D-CONTRACT.md):
 * ham HTML işlenmez (rehype-raw yok, skipHtml), görsel yok, h1–h2 yok (h3'e iner),
 * bağlantılar yalnızca http(s)/mailto, dış bağlantılar nofollow ugc noopener noreferrer + yeni sekme.
 * Kendi sayfalarımıza giden bağlantılar (aynı kaynak) aynı sekmede açılır ve izlenir.
 */
function transformUrl(url: string): string {
  if (/^mailto:[^\s<>"]{3,200}$/i.test(url)) return url
  return safeHttpUrl(url) ?? ""
}

function isOwnPage(href: string): boolean {
  try {
    return new URL(href).origin === new URL(siteBase()).origin
  } catch {
    return false
  }
}

// Konu sayfasında başlık sırası h1 > h2 (İletiler) > h3: gövdedeki tüm başlıklar h3 olarak çizilir
function Heading({ children }: { children?: React.ReactNode }) {
  return <h3 className="mt-4 mb-1.5 font-display text-lg font-semibold first:mt-0">{children}</h3>
}
function SubHeading({ children }: { children?: React.ReactNode }) {
  return <h3 className="mt-3 mb-1 font-display text-base font-semibold first:mt-0">{children}</h3>
}

const COMPONENTS: Components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: SubHeading,
  h5: SubHeading,
  h6: SubHeading,
  p: ({ children }) => <p className="my-2.5 first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-2.5 list-disc pl-6 marker:text-muted-foreground">{children}</ul>,
  ol: ({ children }) => <ol className="my-2.5 list-decimal pl-6 marker:text-muted-foreground">{children}</ol>,
  li: ({ children }) => <li className="my-0.5 pl-0.5">{children}</li>,
  blockquote: ({ children }) => <blockquote className="my-2.5 border-l-2 border-primary/30 pl-3 text-muted-foreground">{children}</blockquote>,
  hr: () => <hr className="my-4" />,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  pre: ({ children }) => <pre className="my-2.5 overflow-x-auto rounded-lg border bg-muted p-3 font-mono text-sm">{children}</pre>,
  code: ({ children, className }) => <code className={cn("rounded bg-muted px-1 py-0.5 font-mono text-[0.9em] [pre_&]:bg-transparent [pre_&]:p-0", className)}>{children}</code>,
  table: ({ children }) => (
    <div className="my-2.5 overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border bg-muted px-2.5 py-1.5 text-left font-semibold">{children}</th>,
  td: ({ children }) => <td className="border px-2.5 py-1.5">{children}</td>,
  a: ({ href, children }) => {
    if (!href) return <span>{children}</span>
    if (isOwnPage(href)) {
      return (
        <a href={href} className="prose-link break-words">
          {children}
        </a>
      )
    }
    const external = !href.startsWith("mailto:")
    return (
      <a
        href={href}
        className="prose-link break-words"
        {...(external ? { target: "_blank", rel: "nofollow ugc noopener noreferrer" } : { rel: "nofollow ugc noopener noreferrer" })}
      >
        {children}
        {external ? <span className="sr-only"> (yeni sekmede açılır)</span> : null}
      </a>
    )
  },
}

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn("max-w-[68ch] text-[1.0625rem] leading-[1.65] break-words", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        disallowedElements={["img", "input"]}
        unwrapDisallowed
        urlTransform={transformUrl}
        components={COMPONENTS}
      >
        {children}
      </ReactMarkdown>
    </div>
  )
}
