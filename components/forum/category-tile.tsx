import { Backpack, Caravan, CircleQuestionMark, Hash, MessagesSquare, Route, Users, type LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/** Kategori kimliği: dolu renkli kare + simge. Bilinmeyen (yeni eklenen) kategori nötr görünür. */
const STYLES: Record<string, { icon: LucideIcon; tone: string }> = {
  "genel-sohbet": { icon: MessagesSquare, tone: "bg-[oklch(0.4_0.09_156)] text-white" },
  ekipman: { icon: Backpack, tone: "bg-ember text-ember-foreground" },
  "rota-gezi-plani": { icon: Route, tone: "bg-[oklch(0.5_0.09_235)] text-white" },
  karavan: { icon: Caravan, tone: "bg-[oklch(0.54_0.13_42)] text-white" },
  "soru-cevap": { icon: CircleQuestionMark, tone: "bg-[oklch(0.46_0.09_300)] text-white" },
  "kamp-arkadasi-ariyorum": { icon: Users, tone: "bg-[oklch(0.5_0.12_10)] text-white" },
}
const FALLBACK = { icon: Hash, tone: "bg-[oklch(0.45_0.03_165)] text-white" }

export function CategoryTile({ slug, className }: { slug: string; className?: string }) {
  const { icon: Icon, tone } = STYLES[slug] ?? FALLBACK
  return (
    <span aria-hidden="true" className={cn("grid size-7 shrink-0 place-items-center rounded-md [&_svg]:size-[58%]", tone, className)}>
      <Icon strokeWidth={2.1} />
    </span>
  )
}
