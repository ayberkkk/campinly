import Link from "next/link"

import { ContourLines } from "@/components/brand/contour"
import { buttonVariants } from "@/components/ui/button"

export default function NotFound() {
  return (
    <div className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-16">
      <ContourLines className="absolute inset-0 -z-10 size-full" />
      <div className="max-w-md text-center">
        <p className="font-mono text-sm text-muted-foreground">Haritada böyle bir nokta yok</p>
        <h1 className="mt-2 text-title font-bold text-primary">Aradığın sayfayı bulamadık</h1>
        <p className="mt-3 text-muted-foreground">
          Adres değişmiş ya da kamp alanı kaldırılmış olabilir. Haritadan devam edebilir ya da listeye göz atabilirsin.
        </p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/harita" className={buttonVariants({ size: "lg" })}>
            Haritaya dön
          </Link>
          <Link href="/kamp-alanlari" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Kamp alanları listesi
          </Link>
        </div>
      </div>
    </div>
  )
}
