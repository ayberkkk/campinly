import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { connection } from "next/server"

import { auth } from "@/auth"
import { safeCallbackUrl } from "@/lib/auth/safe-url"
import { googleEnabled } from "@/lib/auth/providers"
import { firstParam } from "@/lib/ui/safe-redirect"
import { AuthShell, DeferredBody } from "@/components/auth/auth-shell"
import { LoginForm } from "@/components/auth/login-form"

export const metadata: Metadata = { title: "Giriş yap" }

async function Body({ searchParams }: { searchParams: PageProps<"/giris">["searchParams"] }) {
  await connection()
  const sp = await searchParams
  const callbackUrl = safeCallbackUrl(firstParam(sp.callbackUrl), "")
  // Zaten girişli kullanıcıyı forma sokma
  if ((await auth())?.user) redirect(callbackUrl || "/")
  return (
    <LoginForm
      googleEnabled={googleEnabled}
      callbackUrl={callbackUrl}
      resetDone={firstParam(sp.sifirlandi) === "1"}
      errorCode={firstParam(sp.error)}
    />
  )
}

export default function LoginPage({ searchParams }: PageProps<"/giris">) {
  return (
    <AuthShell title="Giriş yap" description="Yorumlarına, favorilerine ve forum konularına kaldığın yerden devam et.">
      <DeferredBody>
        <Body searchParams={searchParams} />
      </DeferredBody>
    </AuthShell>
  )
}
