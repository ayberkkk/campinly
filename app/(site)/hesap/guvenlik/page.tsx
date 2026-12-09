import type { Metadata } from "next"
import Link from "next/link"
import { connection } from "next/server"

import { auth } from "@/auth"
import { PasswordForm, SetPasswordRequest } from "@/components/account/password-form"
import { AccountPageShell } from "@/components/account/page-shell"
import { prisma } from "@/lib/db"

export const metadata: Metadata = { title: "Güvenlik", robots: { index: false } }

async function Body() {
  // Kişiye özel: istek zamanında çözülür, önbelleğe girmez
  await connection()
  const id = (await auth())?.user?.id
  if (!id) return <p className="text-muted-foreground">Oturum bulunamadı. Lütfen tekrar giriş yap.</p>
  const me = await prisma.user.findUnique({ where: { id }, select: { passwordHash: true, email: true } })
  if (!me) return <p className="text-muted-foreground">Oturum bulunamadı. Lütfen tekrar giriş yap.</p>
  const hasPassword = me.passwordHash !== null

  return (
    <section aria-labelledby="sifre-baslik">
      <h2 id="sifre-baslik" className="font-display text-[1.5rem] leading-tight font-semibold">
        {hasPassword ? "Şifreni değiştir" : "Şifre belirle"}
      </h2>
      <p className="mt-1 mb-5 max-w-prose text-muted-foreground">
        {hasPassword
          ? "Şifreni değiştirdiğinde diğer cihazlardaki oturumların en geç birkaç dakika içinde kapanır, bu cihazda açık kalırsın."
          : "Google ile giriş yapıyorsun, henüz bir şifren yok. Şifre belirlersen e-posta ve şifreyle de girebilirsin. Güvenlik için, şifreyi e-postana gönderdiğimiz bağlantıdan belirlersin."}
      </p>
      {hasPassword ? <PasswordForm /> : <SetPasswordRequest email={me.email} />}
      {hasPassword ? (
        <p className="mt-6 text-sm text-muted-foreground">
          Mevcut şifreni hatırlamıyor musun?{" "}
          <Link href="/sifremi-unuttum" className="prose-link">
            Şifreni sıfırla
          </Link>
        </p>
      ) : null}
    </section>
  )
}

export default function SecurityPage() {
  return (
    <AccountPageShell current="security" title="Güvenlik">
      <Body />
    </AccountPageShell>
  )
}
