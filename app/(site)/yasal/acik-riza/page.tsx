import type { Metadata } from "next"
import Link from "next/link"

import { LegalPage } from "@/components/legal/legal-page"
import { INFO_EMAIL } from "@/lib/contact"

export const metadata: Metadata = { title: "Açık rıza metni" }

const CONTACT = INFO_EMAIL

export default function Page() {
  return (
    <LegalPage
      title="Açık Rıza Metni"
      intro="Bu metin, kişisel verilerinin yurt dışındaki hizmet sağlayıcılarına aktarılması ve isteğe bağlı duyuru e-postaları için verdiğin rızayı kapsar."
    >
      <h2>1. Yurt dışına aktarım</h2>
      <p>
        <Link href="/yasal/aydinlatma-metni">Aydınlatma metnini</Link> okudum. Aşağıdaki verilerimin, belirtilen
        amaçlarla yurt dışındaki hizmet sağlayıcılarına aktarılmasına ve orada işlenmesine açık rıza veriyorum.
      </p>
      <ul>
        <li>Aktarılan veriler: e-posta adresi, kullanıcı adı, görünen ad, oturum ve işlem güvenliği bilgileri (IP adresi), yüklediğim içerikler.</li>
        <li>
          Alıcılar ve ülkeler: Google LLC, ABD (yalnızca Google ile giriş yaparsam); [BARINDIRMA SAĞLAYICISI VE
          ÜLKESİ]; Resend, ABD.
        </li>
        <li>Amaç: giriş yapabilmem, doğrulama ve bildirim e-postalarının iletilmesi, sitenin barındırılması ve yedeklenmesi.</li>
      </ul>
      <p>
        Rızamı dilediğim zaman geri alabileceğimi biliyorum. Geri alırsam yurt dışına aktarım gerektiren hizmetler
        (ör. Google ile giriş) kullanılamayabilir.
      </p>

      <h2>2. Duyuru e-postaları (isteğe bağlı)</h2>
      <p>
        Yeni özellikler ve duyurular hakkında e-posta almayı kabul edebilirim. Bu rıza üyeliğin ön koşulu değildir
        ve istediğim zaman geri alabilirim. Şu anda duyuru e-postası gönderilmiyor; gönderilmeye başlanırsa her
        e-postada aboneliği bırakma bağlantısı bulunur.
      </p>

      <h2>3. Rızanın geri alınması</h2>
      <p>
        Rızanı <a href={`mailto:${CONTACT}`}>{CONTACT}</a> adresine kayıtlı e-posta adresinden yazarak geri
        alabilirsin. Geri alma, o zamana kadar yapılmış işlemleri etkilemez.
      </p>
    </LegalPage>
  )
}
