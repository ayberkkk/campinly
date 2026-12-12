import type { Metadata } from "next"

import { LegalPage } from "@/components/legal/legal-page"

export const metadata: Metadata = {
  title: "Veri kaynakları ve atıflar",
  description: "Campinly kamp alanı verilerinin ve haritasının kaynakları, OpenStreetMap atfı ve lisans bilgisi.",
  alternates: { canonical: "/yasal/veri-kaynaklari" },
}

export default function Page() {
  return (
    <LegalPage
      title="Veri Kaynakları ve Atıflar"
      intro="Campinly'deki kamp alanı verileri ve harita açık kaynaklardan gelir. Katkıda bulunanlara teşekkür ederiz."
    >
      <h2>OpenStreetMap</h2>
      <p>
        Kamp ve karavan alanlarının konumu ve özellikleri (su, elektrik, duş, tuvalet, ücret gibi) OpenStreetMap
        verisinden alınır.
      </p>
      <p>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
          © OpenStreetMap katkıcıları
        </a>
        . Veriler{" "}
        <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">
          Açık Veri Tabanı Lisansı (ODbL) 1.0
        </a>{" "}
        ile kullanılır. Bu veriyi kopyalayabilir, dağıtabilir ve uyarlayabilirsin; kaynağı belirtmen ve
        uyarladığın veri tabanını aynı lisansla paylaşman gerekir.
      </p>
      <p>
        OpenStreetMap&apos;te eksik veya yanlış bir bilgi görürsen,{" "}
        <a href="https://www.openstreetmap.org" target="_blank" rel="noopener noreferrer">
          openstreetmap.org
        </a>{" "}
        üzerinden düzeltebilirsin. Düzeltme Campinly&apos;ye sonraki veri güncellemesinde yansır.
      </p>

      <h2>Harita altlığı</h2>
      <p>
        Harita karoları{" "}
        <a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a>{" "}
        üzerinden (tiles.openfreemap.org), şema ise{" "}
        <a href="https://www.openmaptiles.org" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a>{" "}
        ile sunulur; altındaki veri © OpenStreetMap katkıcılarına aittir. Harita üzerinde bu atıflar her zaman
        görünür kalır. Karoları yüklerken IP adresin OpenFreeMap sunucularına ulaşır.
      </p>

      <h2>Resmî kaynaklar</h2>
      <p>
        Tabiat parkları ve milli park kamp alanları gibi kayıtlar ileride resmî kurumların kamuya açık
        bilgilerinden eklenebilir. Şu anda resmî kaynaktan aktarılmış kayıt yoktur; eklendiğinde kaynakları burada
        listelenir.
      </p>

      <h2>Kullanıcı katkıları</h2>
      <p>
        Yorumlar, puanlar, fotoğraflar ve forum gönderileri Campinly üyelerine aittir ve üyeler tarafından
        paylaşılır. Başka sitelerden yorum veya veri kopyalanmaz.
      </p>
    </LegalPage>
  )
}
