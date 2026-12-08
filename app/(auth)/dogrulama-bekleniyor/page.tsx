import type { Metadata } from "next"
import Link from "next/link"
import { MailCheck } from "lucide-react"

import { firstParam } from "@/lib/ui/safe-redirect"
import { AuthShell, DeferredBody } from "@/components/auth/auth-shell"
import { PendingEmailLine } from "@/components/auth/pending-email-line"
import { ResendForm } from "@/components/auth/resend-form"

export const metadata: Metadata = { title: "E-postanı kontrol et", robots: { index: false } }

async function Body({ searchParams }: { searchParams: PageProps<"/dogrulama-bekleniyor">["searchParams"] }) {
  const email = firstParam((await searchParams).email)
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start gap-3 rounded-lg bg-secondary p-4">
        <MailCheck className="mt-0.5 size-6 shrink-0 text-primary" aria-hidden="true" />
        <div className="text-[0.9375rem] leading-relaxed">
          <PendingEmailLine queryEmail={email} />
          <p className="mt-2 text-muted-foreground">
            Bağlantıyı açıp düğmeye basınca hesabın etkinleşir. Gelen kutunda yoksa istenmeyenler klasörüne de bak.
          </p>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold">E-posta gelmedi mi?</h2>
        <ResendForm email={email} />
      </div>

      <p className="text-center text-[0.9375rem] text-muted-foreground">
        <Link href="/giris" className="prose-link">
          Girişe dön
        </Link>
      </p>
    </div>
  )
}

export default function PendingPage({ searchParams }: PageProps<"/dogrulama-bekleniyor">) {
  return (
    <AuthShell title="E-postanı kontrol et">
      <DeferredBody>
        <Body searchParams={searchParams} />
      </DeferredBody>
    </AuthShell>
  )
}
