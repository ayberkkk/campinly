import type { Metadata } from "next"
import Link from "next/link"

import { firstParam } from "@/lib/ui/safe-redirect"
import { AuthShell, DeferredBody } from "@/components/auth/auth-shell"
import { Notice } from "@/components/auth/form-parts"
import { ResetForm } from "@/components/auth/reset-form"
import { buttonVariants } from "@/components/ui/button"

export const metadata: Metadata = { title: "Yeni şifre belirle", robots: { index: false } }

async function Body({ searchParams }: { searchParams: PageProps<"/sifre-sifirla">["searchParams"] }) {
  const token = firstParam((await searchParams).token)
  if (!token) {
    return (
      <div className="flex flex-col gap-5">
        <Notice tone="error">Sıfırlama bağlantısı eksik ya da hatalı.</Notice>
        <Link href="/sifremi-unuttum" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
          Yeni bağlantı iste
        </Link>
      </div>
    )
  }
  return <ResetForm token={token} />
}

export default function ResetPage({ searchParams }: PageProps<"/sifre-sifirla">) {
  return (
    <AuthShell title="Yeni şifre belirle" description="Kolay tahmin edilmeyen, en az 10 karakterlik bir şifre seç.">
      <DeferredBody>
        <Body searchParams={searchParams} />
      </DeferredBody>
    </AuthShell>
  )
}
