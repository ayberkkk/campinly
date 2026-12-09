import type { Metadata } from "next"
import { connection } from "next/server"
import { Download } from "lucide-react"

import { auth } from "@/auth"
import { AccountPageShell } from "@/components/account/page-shell"
import { DeleteAccountForm } from "@/components/account/delete-account-form"
import { buttonVariants } from "@/components/ui/button"
import { prisma } from "@/lib/db"

export const metadata: Metadata = { title: "Gizlilik", robots: { index: false } }

async function Body() {
  // Kişiye özel: istek zamanında çözülür, önbelleğe girmez
  await connection()
  const id = (await auth())?.user?.id
  const me = id ? await prisma.user.findUnique({ where: { id }, select: { username: true, passwordHash: true } }) : null
  if (!me) return <p className="text-muted-foreground">Oturum bulunamadı. Lütfen tekrar giriş yap.</p>

  return (
    <>
      <section aria-labelledby="indir-baslik">
        <h2 id="indir-baslik" className="font-display text-[1.5rem] leading-tight font-semibold">
          Verilerini indir
        </h2>
        <p className="mt-1 mb-4 max-w-prose text-muted-foreground">
          Profilin, yorumların, forum iletilerin, favorilerin, bildirimlerin ve onay kayıtların tek bir JSON dosyası olarak iner. Şifren ve oturum bilgilerin dosyada yer almaz.
        </p>
        {/* Dosya indirme: Link değil, düz bağlantı (route handler, istemci geçişi yok) */}
        <a href="/hesap/gizlilik/indir" download className={buttonVariants({ variant: "outline", size: "lg", className: "w-full sm:w-auto" })}>
          <Download aria-hidden="true" />
          Verilerimi indir
        </a>
      </section>

      <section aria-labelledby="sil-baslik" className="mt-12 rounded-lg border border-destructive/40 p-4 sm:p-6">
        <h2 id="sil-baslik" className="font-display text-[1.5rem] leading-tight font-semibold text-destructive">
          Hesabı sil
        </h2>
        <p className="mt-1 mb-5 max-w-prose text-muted-foreground">
          Hesabını ve kişisel verilerini kalıcı olarak sileriz. Silme anında e-postan, kullanıcı adın ve profilin kaldırılır; bu işlem geri alınamaz.
        </p>
        <DeleteAccountForm username={me.username} hasPassword={me.passwordHash !== null} />
      </section>
    </>
  )
}

export default function PrivacyPage() {
  return (
    <AccountPageShell current="privacy" title="Gizlilik ve veriler">
      <Body />
    </AccountPageShell>
  )
}
