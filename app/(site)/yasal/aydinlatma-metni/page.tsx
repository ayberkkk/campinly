import type { Metadata } from "next"
import Link from "next/link"

import { LegalPage } from "@/components/legal/legal-page"

export const metadata: Metadata = { title: "Aydınlatma metni" }

export default function Page() {
  return (
    <LegalPage
      title="Kişisel Verilerin Korunması Aydınlatma Metni"
      intro="6698 sayılı Kişisel Verilerin Korunması Kanunu'nun 10. maddesi kapsamında, verilerinin nasıl işlendiğini bu metinde anlatıyoruz."
    >
      <h2>1. Veri sorumlusu</h2>
      <p>
        Veri sorumlusu: [ŞİRKET / KİŞİ ADI]. Adres: [ADRES]. İletişim: [KVKK İLETİŞİM E-POSTASI].
      </p>

      <h2>2. İşlenen kişisel veriler</h2>
      <ul>
        <li>Kimlik ve hesap bilgisi: e-posta adresi, kullanıcı adı, şifre (yalnızca geri döndürülemez özet olarak).</li>
        <li>İçerik: yorumlar, puanlar, forum gönderileri, yüklenen fotoğraflar, profil bilgileri.</li>
        <li>İşlem güvenliği: IP adresi, oturum ve istek kayıtları.</li>
        <li>Konum: yalnızca &quot;Yakınımdaki kamplar&quot; özelliğini kullandığında ve izin verdiğinde, tarayıcın üzerinden. Konum, sunucuya yaklaşık 1 km&apos;ye yuvarlanmış olarak yalnızca yakındaki kampları bulmak için gönderilir; saklanmaz.</li>
        <li>Harita: harita karoları tiles.openfreemap.org adresinden tarayıcın tarafından yüklenir; bu istekle IP adresin ve tarayıcı bilgin bu hizmet sağlayıcıya ulaşır.</li>
      </ul>

      <h2>3. İşleme amaçları</h2>
      <ul>
        <li>Üyelik oluşturmak ve hesabı yönetmek, e-posta doğrulaması yapmak.</li>
        <li>Yorum, puan ve forum hizmetlerini sunmak, içerik moderasyonu yapmak.</li>
        <li>Güvenliği sağlamak, kötüye kullanımı ve sahteciliği önlemek.</li>
        <li>Yasal yükümlülükleri yerine getirmek.</li>
      </ul>

      <h2>4. Hukuki sebep ve toplama yöntemi</h2>
      <p>
        Verilerin üyelik formu, Google ile giriş ve site kullanımın sırasında otomatik yollarla toplanır. İşleme
        sebepleri: sözleşmenin kurulması ve ifası, veri sorumlusunun meşru menfaati, hukuki yükümlülük ve gerektiğinde
        açık rızan. [HUKUKİ SEBEPLER AVUKAT TARAFINDAN KONTROL EDİLECEK]
      </p>

      <h2>5. Aktarım</h2>
      <p>
        Verilerin; barındırma, e-posta gönderimi ve Google ile giriş hizmeti için kullandığımız hizmet
        sağlayıcılarına, yasal zorunluluk halinde yetkili kamu kurumlarına aktarılabilir. Yurt dışına aktarım ayrıca{" "}
        <Link href="/yasal/acik-riza">açık rıza metninde</Link> açıklanmıştır. [HİZMET SAĞLAYICI LİSTESİ]
      </p>

      <h2>6. Saklama süresi</h2>
      <p>
        Verilerin, hesabın açık olduğu sürece ve yasal saklama süreleri boyunca tutulur. Hesabını sildiğinde
        kişisel verilerin silinir ya da anonimleştirilir. [SAKLAMA SÜRELERİ]
      </p>

      <h2>7. Haklarının kullanımı</h2>
      <p>KVKK&apos;nın 11. maddesi uyarınca şu haklara sahipsin:</p>
      <ul>
        <li>Verilerinin işlenip işlenmediğini öğrenme ve bilgi talep etme,</li>
        <li>İşlenme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme,</li>
        <li>Yurt içinde veya yurt dışında aktarıldığı kişileri bilme,</li>
        <li>Eksik veya yanlış işlenmişse düzeltilmesini isteme,</li>
        <li>Silinmesini veya yok edilmesini isteme,</li>
        <li>Bu işlemlerin aktarılan üçüncü kişilere bildirilmesini isteme,</li>
        <li>Otomatik sistemlerle analiz sonucu aleyhine bir sonuca itiraz etme,</li>
        <li>Kanuna aykırı işleme nedeniyle zarara uğrarsan tazminat talep etme.</li>
      </ul>
      <p>
        Başvurularını [KVKK İLETİŞİM E-POSTASI] adresine iletebilirsin. Hesap ayarlarından verilerini dışa aktarabilir
        ve hesabını silebilirsin.
      </p>
    </LegalPage>
  )
}
