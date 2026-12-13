import type { Metadata } from "next"
import Link from "next/link"

import { LegalPage } from "@/components/legal/legal-page"
import { JsonLd } from "@/components/seo/json-ld"
import { INFO_EMAIL, SUPPORT_EMAIL } from "@/lib/contact"
import { absoluteUrl, breadcrumbJsonLd, siteBase } from "@/lib/seo/jsonld"
import { SHARE_IMAGE } from "@/lib/seo/share-image"

const TITLE = "Hakkımızda ve iletişim"
const DESCRIPTION = "Campinly nedir, kamp alanı bilgileri nereden gelir, yorumlar nasıl denetlenir ve bize nasıl ulaşırsın?"
const PATH = "/hakkimizda"

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: { type: "website", locale: "tr_TR", siteName: "Campinly", title: TITLE, description: DESCRIPTION, url: PATH, images: [SHARE_IMAGE] },
}

export default function AboutPage() {
  return (
    <>
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: "Ana sayfa", path: "/" },
            { name: "Hakkımızda", path: PATH },
          ]),
          {
            "@context": "https://schema.org",
            "@type": "AboutPage",
            "@id": absoluteUrl(PATH),
            url: absoluteUrl(PATH),
            name: TITLE,
            inLanguage: "tr",
            about: { "@id": `${siteBase()}/#organization` },
          },
        ]}
      />
      <LegalPage title="Hakkımızda" intro="Campinly, Türkiye'deki kamp ve karavan alanlarını tek haritada toplayan, ticari amaç gütmeyen kişisel bir topluluk projesidir.">
        <h2>Ne yapıyoruz?</h2>
        <p>
          <Link href="/harita">Haritada</Link> ve <Link href="/kamp-alanlari">listede</Link> alanları ücretine, olanaklarına ve puanına göre süzebilirsin. Yola çıkmadan önce{" "}
          <Link href="/blog">rehber yazılarını</Link> okuyabilir, aklına takılanı <Link href="/forum">forumda</Link> sorabilirsin. Harita ve liste için üye olman gerekmez.
        </p>

        <h2>Bilgiler nereden geliyor?</h2>
        <p>
          Alanların konumu ve özellikleri OpenStreetMap katkıcılarının verisine dayanır. Eksik bilgiyi tahminle doldurmayız: bilmediğimiz yerde &ldquo;bilinmiyor&rdquo; yazar. Kaynakların tamamı{" "}
          <Link href="/yasal/veri-kaynaklari">veri kaynakları</Link> sayfasında. Koşullar değişebilir; gitmeden önce alanı ve yerel yasakları doğrula.
        </p>

        <h2>Yorumlar ve fotoğraflar</h2>
        <p>
          Yorumlar yalnızca Campinly üyelerinden gelir; başka sitelerden yorum kopyalamayız. Ana sayfadaki ve blogdaki manzara görselleri örnektir, belirli bir kamp alanını göstermez.
        </p>

        <h2>Yanlış ya da eksik bir şey mi gördün?</h2>
        <p>
          Haritada olmayan bir yeri <Link href="/kamp-oner">bize önerebilirsin</Link>. Hata bildirmek ve yardım almak için <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>, diğer konular için{" "}
          <a href={`mailto:${INFO_EMAIL}`}>{INFO_EMAIL}</a> adresine yaz.
        </p>
      </LegalPage>
    </>
  )
}
