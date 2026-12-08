import type { Metadata } from "next"
import Link from "next/link"

import { firstParam } from "@/lib/ui/safe-redirect"
import { AuthShell, DeferredBody } from "@/components/auth/auth-shell"
import { Notice } from "@/components/auth/form-parts"
import { VerifyEmailForm } from "@/components/auth/verify-email-form"
import { buttonVariants } from "@/components/ui/button"

export const metadata: Metadata = { title: "E-postanı doğrula", robots: { index: false } }

async function Body({ searchParams }: { searchParams: PageProps<"/e-posta-dogrula">["searchParams"] }) {
  const token = firstParam((await searchParams).token)
  if (!token) {
    return (
      <div className="flex flex-col gap-5">
        <Notice tone="error">Doğrulama bağlantısı eksik ya da hatalı. E-postandaki bağlantıyı tam olarak açtığından emin ol.</Notice>
        <Link href="/dogrulama-bekleniyor" className={buttonVariants({ variant: "outline", size: "lg", className: "w-full" })}>
          Yeni bağlantı iste
        </Link>
      </div>
    )
  }
  return <VerifyEmailForm token={token} />
}

export default function VerifyEmailPage({ searchParams }: PageProps<"/e-posta-dogrula">) {
  return (
    <AuthShell title="E-postanı doğrula" description="Hesabını etkinleştirmek için aşağıdaki düğmeye bas.">
      <DeferredBody>
        <Body searchParams={searchParams} />
      </DeferredBody>
    </AuthShell>
  )
}
