import type { Metadata } from "next"
import Link from "next/link"

import { LegalPage } from "@/components/legal/legal-page"

export const metadata: Metadata = { title: "Açık rıza metni" }

export default function Page() {
  return (
    <LegalPage
      title="Açık Rıza Metni"
      intro="Bu metin, kişisel verilerinin yurt dışına aktarılması ve isteğe bağlı iletişim tercihlerin için rızanı kapsar."
    >
      <h2>1. Yurt dışına aktarım (zorunlu)</h2>
      <p>
        <Link href="/yasal/aydinlatma-metni">Aydınlatma metnini</Link> okudum. E-posta adresim, kullanıcı adım ve
        oturum bilgilerimin; Google ile giriş, e-posta gönderimi ve barındırma hizmetleri için kullanılan, yurt
        dışında bulunan sunuculara aktarılmasına ve oralarda işlenmesine açık rıza veriyorum.
      </p>
      <ul>
        <li>Aktarılan veri: [VERİ KATEGORİLERİ]</li>
        <li>Alıcılar ve ülkeler: [HİZMET SAĞLAYICI VE ÜLKE LİSTESİ]</li>
        <li>Amaç: giriş yapılabilmesi, doğrulama ve bilgilendirme e-postalarının iletilmesi, hizmetin sunulması.</li>
      </ul>
      <p>
        Rızamı dilediğim zaman geri alabileceğimi, bu durumda yurt dışı aktarım gerektiren hizmetlerin (ör. Google
        ile giriş) kullanılamayabileceğini biliyorum.
      </p>

      <h2>2. Duyuru e-postaları (isteğe bağlı)</h2>
      <p>
        Yeni özellikler ve duyurular hakkında e-posta almayı kabul edersem, bu tercihimi hesap ayarlarımdan veya
        her e-postadaki bağlantıdan istediğim zaman geri alabilirim. Bu rıza, üyeliğin ön koşulu değildir.
      </p>

      <h2>3. Rızanın geri alınması</h2>
      <p>Rızanı geri almak için [KVKK İLETİŞİM E-POSTASI] adresine yazabilirsin.</p>
    </LegalPage>
  )
}
