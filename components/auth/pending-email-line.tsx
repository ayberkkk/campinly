"use client"

import { usePendingEmail } from "@/lib/ui/pending-email"

export function PendingEmailLine({ queryEmail }: { queryEmail: string }) {
  const stored = usePendingEmail()
  const email = queryEmail || stored
  return email ? (
    <p>
      <strong className="font-semibold break-all">{email}</strong> adresine 6 haneli bir kod gönderdik.
    </p>
  ) : (
    <p>Hesabını oluşturduğun e-posta adresine 6 haneli bir kod gönderdik.</p>
  )
}
