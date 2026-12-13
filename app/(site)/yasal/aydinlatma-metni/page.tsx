import type { Metadata } from "next"
import Link from "next/link"

import { LegalPage, type LegalSection } from "@/components/legal/legal-page"
import { INFO_EMAIL } from "@/lib/contact"

export const metadata: Metadata = {
  title: "Aydınlatma metni",
  description: "Campinly hangi kişisel verileri neden işler, ne kadar saklar ve KVKK kapsamındaki haklarını nasıl kullanırsın?",
  alternates: { canonical: "/yasal/aydinlatma-metni" },
}

const CONTACT = INFO_EMAIL

const SECTIONS: LegalSection[] = [
  { id: "sorumlu", label: "Veri sorumlusu" },
  { id: "veriler", label: "Hangi veriler" },
  { id: "amaclar", label: "Neden" },
  { id: "hukuki-sebep", label: "Hukuki sebep" },
  { id: "aktarim", label: "Kimlerle paylaşılır" },
  { id: "saklama", label: "Ne kadar saklanır" },
  { id: "haklar", label: "Hakların" },
]

const Mail = () => <a href={`mailto:${CONTACT}`}>{CONTACT}</a>

export default function Page() {
  return (
    <LegalPage
      title="Kişisel Verilerin Korunması Aydınlatma Metni"
      intro="6698 sayılı KVKK'nın 10. maddesi gereği, campinly.com'u kullanırken verilerinin nasıl işlendiğini sade bir dille anlatıyoruz."
      updated="13 Aralık 2026"
      sections={SECTIONS}
      summary={[
        "Yalnızca hesabın ve paylaştıkların için gereken veriyi tutarız.",
        "Verini satmayız; reklam ya da izleme çerezi kullanmayız.",
        "Konumun saklanmaz, fotoğraflardaki konum bilgisi silinir.",
        "Verinin bir kopyasını e-postayla isteyebilir, hesabını istediğin an silebilirsin.",
      ]}
    >
      <h2 id="sorumlu">1. Veri sorumlusu</h2>
      <p>
        Campinly, ticari amaç gütmeyen kişisel bir topluluk projesidir. Veri sorumlusu, siteyi kişisel
        olarak işleten kurucusudur. Kimlik ve yazışma bilgileri dahil her soru için <Mail /> adresine yazabilirsin.
      </p>

      <h2 id="veriler">2. Hangi verileri işliyoruz?</h2>
      <ul>
        <li>
          <strong>Hesap:</strong> e-posta, kullanıcı adı, görünen ad ve şifren (yalnızca geri çözülemez özet olarak).
          Google ile girersen Google&apos;daki adın, e-postan ve profil fotoğrafın.
        </li>
        <li>
          <strong>Paylaştıkların:</strong> yorum, puan, forum gönderisi, fotoğraf, favori, şikâyet ve isteğe bağlı
          profil yazın.
        </li>
        <li>
          <strong>Tercih ve onaylar:</strong> bildirim tercihlerin; verdiğin onaylar, tarihi ve IP adresi.
        </li>
        <li>
          <strong>Güvenlik:</strong> oturum bilgisi, IP adresi ve kötüye kullanımı önleyen kısa süreli sayaçlar.
        </li>
        <li>
          <strong>Konum:</strong> yalnızca &quot;Yakınımdaki kamplar&quot;a izin verirsen; yaklaşık 1 km&apos;ye
          yuvarlanır ve saklanmaz.
        </li>
      </ul>

      <h2 id="amaclar">3. Neden işliyoruz?</h2>
      <ul>
        <li>Üyeliğini açmak, e-postanı doğrulamak ve hesabını yönetmek.</li>
        <li>Yorum, fotoğraf, forum ve bildirim özelliklerini sunmak.</li>
        <li>İçerikleri denetlemek, şikâyetleri incelemek ve siteyi güvende tutmak.</li>
        <li>Yasal yükümlülükleri yerine getirmek.</li>
      </ul>

      <h2 id="hukuki-sebep">4. Hukuki sebep ve toplama yolu</h2>
      <p>
        Veriler kayıt formu, Google ile giriş, hesap ayarları ve site kullanımı sırasında elektronik olarak toplanır.
        KVKK 5. madde kapsamında dayanaklarımız: üyelik sözleşmesinin kurulması ve ifası, meşru menfaat (güvenlik ve
        moderasyon), hukuki yükümlülük ve bir hakkın korunması. İsteğe bağlı duyuru e-postaları ve gerektiğinde yurt
        dışına aktarım için açık rızana dayanırız.
      </p>

      <h2 id="aktarim">5. Kimlerle paylaşılır?</h2>
      <p>Verin satılmaz. Yalnızca hizmeti sunmak için gereken ölçüde şu sağlayıcılara gider:</p>
      <ul>
        <li>Barındırma: VoxNet Bilişim Teknolojileri, Türkiye</li>
        <li>E-posta gönderimi: Resend, ABD</li>
        <li>Google ile giriş (yalnızca bu yolu seçersen): Google LLC, ABD</li>
        <li>Harita karoları: OpenFreeMap. Haritayı açtığında tarayıcın IP adresini bu sağlayıcıya iletir.</li>
      </ul>
      <p>
        Yurt dışına aktarım KVKK 9. maddeye uygun yapılır; ayrıntılar{" "}
        <Link href="/yasal/acik-riza">açık rıza metninde</Link>. Yasal zorunlulukta yetkili kurumlarla paylaşılabilir.
      </p>

      <h2 id="saklama">6. Ne kadar saklanır?</h2>
      <ul>
        <li>Hesap bilgilerin, hesabın açık kaldıkça.</li>
        <li>
          Hesabını silince kişisel verilerin silinir. Paylaştıkların, seçimine göre ya silinir ya da &quot;Silinmiş
          üye&quot; adıyla kalır.
        </li>
        <li>Oturum en fazla 30 gün, güvenlik sayaçları en fazla 24 saat.</li>
        <li>Onay, moderasyon ve güvenlik kayıtları, yasal gereklilikler bitene kadar.</li>
        <li>Yedeklerdeki kopyalar, yedekleme döngüsünde kendiliğinden silinir.</li>
      </ul>

      <h2 id="haklar">7. Hakların</h2>
      <p>KVKK 11. madde uyarınca şunları isteyebilirsin:</p>
      <ul>
        <li>Verinin işlenip işlenmediğini, neden ve kimlere aktarıldığını öğrenmek,</li>
        <li>Eksik ya da yanlışsa düzeltilmesini, silinmesini veya yok edilmesini istemek,</li>
        <li>Bu düzeltme ve silmenin aktarılan kişilere bildirilmesini istemek,</li>
        <li>Yalnızca otomatik analizle aleyhine çıkan bir sonuca itiraz etmek,</li>
        <li>Hukuka aykırı işleme yüzünden zarara uğrarsan tazminat istemek.</li>
      </ul>
      <p>
        Verini düzeltmek ya da hesabını silmek için <Link href="/hesap/gizlilik">hesap ayarlarını</Link>{" "}
        kullanabilirsin. Verinin bir kopyası ve diğer başvurular için kayıtlı e-postandan <Mail /> adresine yaz; en geç 30 gün içinde ücretsiz
        yanıtlarız.
      </p>
    </LegalPage>
  )
}
