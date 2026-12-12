import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { connection } from "next/server"

import { auth } from "@/auth"
import { googleEnabled } from "@/lib/auth/providers"
import { AuthShell, DeferredBody } from "@/components/auth/auth-shell"
import { RegisterForm } from "@/components/auth/register-form"

export const metadata: Metadata = { title: "Ücretsiz üye ol" }

async function Body() {
  await connection()
  if ((await auth())?.user) redirect("/")
  return <RegisterForm googleEnabled={googleEnabled} />
}

export default function RegisterPage() {
  return (
    <AuthShell
      title="Ücretsiz üye ol"
      description="Üyelik tamamen ücretsiz. Yorum yaz, kamp alanlarını kaydet, forumda sohbet et. E-postanı doğruladıktan sonra giriş yapabilirsin."
    >
      <DeferredBody>
        <Body />
      </DeferredBody>
    </AuthShell>
  )
}
