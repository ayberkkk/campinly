"use client"

import type { ActionState } from "@/lib/actions/types"
import { CheckField, fieldErrorsOf } from "@/components/auth/form-parts"

function NewTabLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="prose-link">
      {children}
      <span className="sr-only"> (yeni sekmede açılır)</span>
    </a>
  )
}

/** KVKK onayları: /kayit ve /hesap/onay ortak kullanır. */
export function ConsentFields({ state }: { state: ActionState }) {
  const v = state.values ?? {}
  return (
    <fieldset className="mt-1 flex flex-col gap-2.5">
      <legend className="mb-2 text-[0.9375rem] font-medium">Onaylar</legend>
      <CheckField
        name="kvkkAccepted"
        required
        defaultChecked={v.kvkkAccepted === "on"}
        errors={fieldErrorsOf(state, "kvkkAccepted")}
      >
        <NewTabLink href="/yasal/aydinlatma-metni">Aydınlatma metnini</NewTabLink> okudum.{" "}
        <b className="font-semibold text-destructive">(Zorunlu)</b>
      </CheckField>
      <CheckField
        name="abroadConsent"
        required
        defaultChecked={v.abroadConsent === "on"}
        hint="Google ile giriş ve e-posta gönderimi için verilerin yurt dışındaki sunuculara aktarılması gerekir."
        errors={fieldErrorsOf(state, "abroadConsent")}
      >
        Kişisel verilerimin yurt dışına aktarılmasına{" "}
        <NewTabLink href="/yasal/acik-riza">açık rıza</NewTabLink> veriyorum.{" "}
        <b className="font-semibold text-destructive">(Zorunlu)</b>
      </CheckField>
      <CheckField
        name="marketingConsent"
        defaultChecked={v.marketingConsent === "on"}
        errors={fieldErrorsOf(state, "marketingConsent")}
      >
        Yeni özellikler ve duyurular için e-posta almak istiyorum.{" "}
        <span className="text-muted-foreground">(İsteğe bağlı)</span>
      </CheckField>
      <p className="px-1 text-sm text-muted-foreground">
        Üye olarak <NewTabLink href="/yasal/kullanim-sartlari">kullanım şartlarını</NewTabLink> kabul edersin. Yalnızca sana ait ya da paylaşma hakkın olan
        fotoğrafları yükle.
      </p>
    </fieldset>
  )
}
