"use client"

import { useEffect } from "react"

import "./globals.css"

/**
 * Kök yerleşimin kendisi çökerse devreye girer; kendi `<html>`/`<body>` etiketlerini taşır ve kök yerleşimin
 * bileşenlerine (başlık, yazı tipleri) güvenmez. Bu yüzden bağlantı yerine düz `<a>` kullanılır.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])
  const digest = (error as { digest?: string } | null)?.digest
  const action =
    "inline-flex h-12 w-full items-center justify-center rounded-lg border px-5 text-base font-semibold outline-none transition-[background-color,transform,translate,scale] duration-150 ease-out-strong focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.97] sm:w-auto"

  return (
    <html lang="tr" className="h-full antialiased">
      <body className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-16 font-sans text-foreground">
        <title>Bir şeyler ters gitti | Campinly</title>
        <main className="flex max-w-md flex-col items-center text-center">
          <p className="font-mono text-sm text-muted-foreground">Bir şeyler ters gitti</p>
          <h1 className="mt-2 text-title font-bold text-balance text-primary">Campinly şu an açılamadı</h1>
          <p className="mt-3 text-pretty text-muted-foreground">
            Beklenmedik bir sorun oluştu. Birkaç saniye sonra tekrar deneyebilir ya da ana sayfayı yeniden açabilirsin.
          </p>
          <div className="mt-6 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
            <button type="button" onClick={() => retry()} className={`${action} border-transparent bg-primary text-primary-foreground hover:bg-primary/90`}>
              Tekrar dene
            </button>
            {/* Düz bağlantı: kök yerleşim çöktüğü için tam sayfa yüklemesi istenir */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" className={`${action} border-border bg-background hover:bg-muted`}>
              Ana sayfaya dön
            </a>
          </div>
          {digest ? <p className="mt-6 font-mono text-xs text-muted-foreground">Hata kodu: {digest}</p> : null}
        </main>
      </body>
    </html>
  )
}
