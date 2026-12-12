"use client"

import Link from "next/link"
import { useEffect } from "react"

import { Button, buttonVariants } from "@/components/ui/button"

/** Rota hatası: başlık ve alt bilgi (kök yerleşim) ayakta kalır; ayrıntı gösterilmez, yalnızca kayıt numarası. */
export default function RouteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  const digest = (error as { digest?: string } | null)?.digest

  return (
    <div className="relative isolate flex flex-1 items-center justify-center overflow-hidden px-4 py-16">
      <div className="flex max-w-md flex-col items-center text-center">
        <p className="font-mono text-sm text-muted-foreground">Bir şeyler ters gitti</p>
        <h1 className="mt-2 text-title font-bold text-balance text-primary">Sayfa şu an açılamadı</h1>
        <p className="mt-3 text-pretty text-muted-foreground">
          Beklenmedik bir sorun oluştu. Birkaç saniye sonra tekrar deneyebilir ya da ana sayfadan devam edebilirsin.
        </p>
        <div className="mt-6 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
          <Button size="lg" onClick={() => retry()} className="w-full sm:w-auto">
            Tekrar dene
          </Button>
          <Link href="/" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}>
            Ana sayfaya dön
          </Link>
        </div>
        {digest ? <p className="mt-6 font-mono text-xs text-muted-foreground">Hata kodu: {digest}</p> : null}
      </div>
    </div>
  )
}
