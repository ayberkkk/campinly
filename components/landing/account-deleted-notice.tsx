"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { CircleCheck, X } from "lucide-react"

/** Hesap silindikten sonra `/?hesap-silindi=1` ile gelinir: bir kez bildirir, adres çubuğundan parametreyi kaldırır. */
export function AccountDeletedNotice() {
  const params = useSearchParams()
  const [dismissed, setDismissed] = useState(false)
  const show = params.get("hesap-silindi") === "1"

  useEffect(() => {
    if (!show) return
    const url = new URL(window.location.href)
    url.searchParams.delete("hesap-silindi")
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash)
  }, [show])

  // Parametre adres çubuğundan kalksa da bildirim açık kalır (ilk görünümde yakalanır)
  const [seen] = useState(show)

  if ((!show && !seen) || dismissed) return null
  return (
    <div role="status" className="fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+4.75rem)] z-30 mx-auto max-w-xl rounded-2xl bg-card shadow-lg">
      <div className="flex items-start gap-2.5 px-4 py-3 text-[0.9375rem] leading-snug">
        <CircleCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
        <p className="flex-1">
          <span className="font-semibold">Hesabın silindi.</span> Kişisel verilerin kaldırıldı. Aramıza yeniden katılmak istersen istediğin zaman yeni bir hesap açabilirsin.
        </p>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Bildirimi kapat"
          className="-my-1.5 -mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
