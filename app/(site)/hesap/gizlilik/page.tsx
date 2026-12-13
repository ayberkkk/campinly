import type { Metadata } from "next"
import { connection } from "next/server"

import { auth } from "@/auth"
import { AccountPanel } from "@/components/account/panel"
import { AccountPageShell } from "@/components/account/page-shell"
import { DeleteAccountForm } from "@/components/account/delete-account-form"
import { prisma } from "@/lib/db"

export const metadata: Metadata = { title: "Gizlilik", robots: { index: false } }

async function Body() {
  // Kişiye özel: istek zamanında çözülür, önbelleğe girmez
  await connection()
  const id = (await auth())?.user?.id
  const me = id ? await prisma.user.findUnique({ where: { id }, select: { username: true, passwordHash: true } }) : null
  if (!me) return <p className="text-muted-foreground">Oturum bulunamadı. Lütfen tekrar giriş yap.</p>

  return (
    <AccountPanel
      id="sil-baslik"
      tone="danger"
      title="Hesabı sil"
      lead="Hesabını ve kişisel verilerini kalıcı olarak sileriz. Silme anında e-postan, kullanıcı adın ve profilin kaldırılır; bu işlem geri alınamaz."
    >
      <DeleteAccountForm username={me.username} hasPassword={me.passwordHash !== null} />
    </AccountPanel>
  )
}

export default function PrivacyPage() {
  return (
    <AccountPageShell current="privacy" title="Gizlilik">
      <Body />
    </AccountPageShell>
  )
}
