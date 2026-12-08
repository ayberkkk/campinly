import type { Metadata } from "next"

import { AuthShell } from "@/components/auth/auth-shell"
import { ForgotForm } from "@/components/auth/forgot-form"

export const metadata: Metadata = { title: "Şifremi unuttum" }

export default function ForgotPage() {
  return (
    <AuthShell
      title="Şifremi unuttum"
      description="Hesabının e-posta adresini yaz. Kayıtlıysa şifreni sıfırlaman için bir bağlantı göndeririz."
    >
      <ForgotForm />
    </AuthShell>
  )
}
