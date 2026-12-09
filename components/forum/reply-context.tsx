"use client"

import { createContext, useContext, useMemo, useState } from "react"

export type QuoteTarget = { id: string; authorName: string; excerpt: string }

type Ctx = { quote: QuoteTarget | null; setQuote: (q: QuoteTarget | null) => void }

const ReplyCtx = createContext<Ctx | null>(null)

/** Konu sayfası: "Alıntıla" düğmesi ile yanıt formu arasındaki ortak durum. */
export function ReplyProvider({ children }: { children: React.ReactNode }) {
  const [quote, setQuote] = useState<QuoteTarget | null>(null)
  const value = useMemo(() => ({ quote, setQuote }), [quote])
  return <ReplyCtx.Provider value={value}>{children}</ReplyCtx.Provider>
}

export function useReplyQuote(): Ctx {
  return useContext(ReplyCtx) ?? { quote: null, setQuote: () => {} }
}
