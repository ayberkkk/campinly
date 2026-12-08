"use client"

import { usePendingEmail } from "@/lib/ui/pending-email"

export function PendingEmailLine({ queryEmail }: { queryEmail: string }) {
  const stored = usePendingEmail()
  const email = queryEmail || stored
  return email ? (
    <p>
      <strong className="font-semibold break-all">{email}</strong> adresine bir doğrulama bağlantısı gönderdik.
    </p>
  ) : (
    <p>Hesabını oluşturduğun e-posta adresine bir doğrulama bağlantısı gönderdik.</p>
  )
}
