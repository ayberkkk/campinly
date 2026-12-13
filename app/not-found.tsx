import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"

import { buttonVariants } from "@/components/ui/button"

export const metadata: Metadata = { title: "Sayfa bulunamadı" }

export default function NotFound() {
  return (
    <div className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-16">
      <div className="flex w-full max-w-md flex-col items-center text-center">
        <Image src="/cizim/404.png" alt="" width={224} height={224} priority className="size-40 sm:size-56" />
        <p className="font-mono text-sm text-muted-foreground">Haritada böyle bir nokta yok</p>
        <h1 className="mt-2 text-title font-bold text-balance text-primary">Aradığın sayfayı bulamadık</h1>
        <p className="mt-3 text-pretty text-muted-foreground">
          Adres değişmiş ya da kamp alanı kaldırılmış olabilir. Haritadan devam edebilir ya da listeye göz atabilirsin.
        </p>
        <div className="mt-6 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
          <Link href="/harita" className={buttonVariants({ size: "lg", className: "w-full sm:w-auto" })}>
            Haritaya dön
          </Link>
          <Link href="/kamp-alanlari" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}>
            Kamp alanları listesi
          </Link>
        </div>
      </div>
    </div>
  )
}
