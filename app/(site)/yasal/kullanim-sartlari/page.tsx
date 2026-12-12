import type { Metadata } from "next"
import Link from "next/link"

import { LegalPage } from "@/components/legal/legal-page"
import { SUPPORT_EMAIL } from "@/lib/contact"

export const metadata: Metadata = {
  title: "Kullanım şartları",
  description: "Campinly haritası, forumu ve üyeliği için kullanım şartları ve topluluk kuralları.",
  alternates: { canonical: "/yasal/kullanim-sartlari" },
}

export default function Page() {
  return (
    <LegalPage
      title="Kullanım Şartları"
      updated="13 Aralık 2026"
      intro="Campinly'yi kullanarak aşağıdaki kuralları kabul etmiş olursun."
    >
      <h2>1. Hizmet</h2>
      <p>
        Campinly, Türkiye&apos;deki kamp ve karavan alanlarını gösteren ve kullanıcıların yorum, puan ve forum
        gönderileriyle katkıda bulunduğu bir topluluk sitesidir. Ticari amaç gütmeyen kişisel bir projedir. Üyelik ücretsizdir.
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
        <li>İçeriğinin sahibi sen olarak kalırsın. Paylaştığın içeriği Campinly&apos;de (site, arama sonuçlarındaki önizlemeler ve paylaşım bağlantıları dahil) göstermesi, saklaması ve teknik olarak işlemesi (ör. fotoğrafı küçültmek) için Campinly&apos;ye ücretsiz, münhasır olmayan bir izin verirsin. İçeriği ya da hesabını sildiğinde bu izin sona erer; yedeklerdeki kopyalar yedekleme döngüsü içinde silinir. Hesap silerken içeriğini anonimleştirmeyi seçersen, içerik &quot;Silinmiş üye&quot; adıyla sitede kalır.</li>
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
        seyahat ve kamp kararlarından doğan zararlardan sorumlu değiliz. Kullanıcıların paylaştığı içerikler kendi görüşleridir. Bu şartlar Türkiye Cumhuriyeti hukukuna tabidir.
      </p>

      <h2>7. Değişiklikler ve iletişim</h2>
      <p>
        Bu şartlar güncellenebilir. Önemli değişiklikleri sitede duyururuz. Sorular ve hak ihlali bildirimleri için: <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalPage>
  )
}
