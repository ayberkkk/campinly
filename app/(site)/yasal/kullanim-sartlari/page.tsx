import type { Metadata } from "next"
import Link from "next/link"

import { LegalPage } from "@/components/legal/legal-page"

export const metadata: Metadata = { title: "Kullanım şartları" }

export default function Page() {
  return (
    <LegalPage
      title="Kullanım Şartları"
      intro="Campinly'yi kullanarak aşağıdaki kuralları kabul etmiş olursun."
    >
      <h2>1. Hizmet</h2>
      <p>
        Campinly, Türkiye&apos;deki kamp ve karavan alanlarını gösteren ve kullanıcıların yorum, puan ve forum
        gönderileriyle katkıda bulunduğu bir topluluk sitesidir. Hizmeti [ŞİRKET / KİŞİ ADI] sunar.
      </p>

      <h2>2. Üyelik</h2>
      <ul>
        <li>Doğru bir e-posta adresi kullanmalı ve hesap güvenliğinden sen sorumlu olmalısın.</li>
        <li>Hesabını başkasına devredemezsin.</li>
        <li>Kuralları ihlal eden hesaplar uyarılabilir, askıya alınabilir veya kapatılabilir.</li>
      </ul>

      <h2>3. İçerik kuralları</h2>
      <ul>
        <li>Yalnızca kendi deneyimini ve sana ait ya da paylaşma hakkın olan fotoğrafları paylaş.</li>
        <li>Hakaret, nefret söylemi, yanıltıcı bilgi, spam ve reklam yasaktır.</li>
        <li>Başka sitelerden alınan yorumlar ve telifli içerikler yüklenemez.</li>
        <li>Paylaştığın içerik için Campinly&apos;ye, sitede göstermesi için sınırlı bir kullanım izni verirsin. [LİSANS KAPSAMI]</li>
      </ul>

      <h2>4. Bilgilerin doğruluğu</h2>
      <p>
        Kamp alanı bilgileri açık veri kaynaklarından ve kullanıcılardan gelir (bkz.{" "}
        <Link href="/yasal/veri-kaynaklari">veri kaynakları</Link>). Eksik veya güncel olmayabilir. Yola çıkmadan
        önce alanın açık olduğunu, ücretini ve kurallarını kontrol etmek senin sorumluluğundadır. Doğa ve
        orman alanlarında yerel yasaklara ve yangın uyarılarına uy.
      </p>

      <h2>5. Moderasyon</h2>
      <p>
        Şikâyet edilen veya kurallara aykırı içerikler gizlenebilir ya da silinebilir. Moderasyon işlemleri
        kayıt altına alınır.
      </p>

      <h2>6. Sorumluluk sınırı</h2>
      <p>
        Hizmet &quot;olduğu gibi&quot; sunulur. Yasaların izin verdiği ölçüde, sitedeki bilgilere dayanarak yaptığın
        seyahat ve kamp kararlarından doğan zararlardan sorumlu değiliz. [AVUKAT İNCELEMESİ GEREKİR]
      </p>

      <h2>7. Değişiklikler ve iletişim</h2>
      <p>
        Bu şartlar güncellenebilir. Önemli değişiklikleri sitede duyururuz. Sorular için: [İLETİŞİM E-POSTASI].
      </p>
    </LegalPage>
  )
}
