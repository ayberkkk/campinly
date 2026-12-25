import Link from "next/link"
import { ChevronRight } from "lucide-react"

import { AccountPanel } from "@/components/account/panel"

/** Kamp yaptığı ama puanlamadığı alanlar (en yeni önce), doğrudan hızlı puan kutusuna. */
export function ReviewNudge({ camps }: { camps: { slug: string; title: string }[] }) {
  if (camps.length === 0) return null
  return (
    <AccountPanel id="yorum-davet-baslik" title="Puan bekleyen kamplar" lead="Kamp yaptığını işaretledin ama henüz puan vermedin. Birkaç dokunuş yeter.">
      <ul className="flex flex-col gap-2">
        {camps.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/kamp/${c.slug}#puan-ver`}
              className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-card px-4 py-2.5 outline-none transition-colors duration-150 hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="min-w-0 truncate font-medium">{c.title}</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
                Puan ver
                <ChevronRight aria-hidden="true" className="size-4" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </AccountPanel>
  )
}
