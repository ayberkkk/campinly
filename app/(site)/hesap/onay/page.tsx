import type { Metadata } from "next"

import { safeCallbackUrl } from "@/lib/auth/safe-url"
import { firstParam } from "@/lib/ui/safe-redirect"
import { AuthShell, DeferredBody } from "@/components/auth/auth-shell"
import { ConsentForm } from "@/components/auth/consent-form"

export const metadata: Metadata = { title: "Onaylar", robots: { index: false } }

async function Body({ searchParams }: { searchParams: PageProps<"/hesap/onay">["searchParams"] }) {
  const callbackUrl = safeCallbackUrl(firstParam((await searchParams).callbackUrl), "")
  return <ConsentForm callbackUrl={callbackUrl} />
}

export default function ConsentPage({ searchParams }: PageProps<"/hesap/onay">) {
  return (
    <div className="px-safe mx-auto flex w-full max-w-lg flex-1 flex-col py-8 sm:justify-center sm:py-14">
      <AuthShell
        title="Devam etmeden önce"
        description="Hesabını kullanabilmen için aşağıdaki metinleri onaylaman gerekiyor."
      >
        <DeferredBody>
          <Body searchParams={searchParams} />
        </DeferredBody>
      </AuthShell>
    </div>
  )
}
