title: Karavana kaç watt güneş paneli, kaç amper akü gerekir?
excerpt: Karavan elektriğini dört adımda hesapla: günlük tüketim, akü kapasitesi, panel gücü ve pay. Örnek tablo, jel ve lityum akü farkı, kışın değişenler.
topic: karavan
cover: /foto/il/konya.jpg
coverAlt: Güneş altında dalga dalga uzanan sarı otlu bozkır tepeleri
campFeature: karavan
---
"Kaç watt panel alayım?" sorusunun tek cevabı yok, çünkü cevap panelde değil, ne çalıştırdığında. Önce bir günde ne harcadığını bul, sonra aküyü, en son paneli seç.

Bir kâğıt al, dört adımda çıkaralım.

## 1. Günlük tüketimini topla

Her cihaz için watt ile günde çalıştığı saati çarp. Sonuç watt-saat (Wh) olur.

Örnek bir hafta sonu karavanı:

| Cihaz | Güç | Günde | Toplam |
|---|---|---|---|
| LED aydınlatma | 10 W | 5 saat | 50 Wh |
| Telefon şarjı (2 adet) | 15 W | 4 saat | 60 Wh |
| Su pompası | 40 W | 15 dakika | 10 Wh |
| 12 V buzdolabı | 45 W | 10 saat | 450 Wh |
| **Toplam** | | | **570 Wh** |

Rakamlar örnek. Kendi cihazlarının etiketine bak. Buzdolabı sürekli çalışmaz, motoru devreye girip çıkar; tablodaki 10 saat motorun çalıştığı süredir ve sıcakta uzar. Listenin en büyük kalemi neredeyse her zaman odur, [ayrı bir yazıda](/blog/karavan-buzdolabi-aku-tuketimi) anlattık.

## 2. Aküyü seç

Watt-saati akünün gerilimine bölersen amper-saat (Ah) çıkar. 570 Wh, 12 voltta yaklaşık 48 Ah eder.

Ama akünün tamamını kullanamazsın:

- **Jel ve AGM akü:** Ömrü kısalmasın diye genelde yarısından fazlası boşaltılmaz. 48 Ah için yaklaşık 100 Ah akü gerekir.
- **Lityum (LiFePO4) akü:** Çok daha derin boşalabilir. Yüzde 80'ini kullanırsan 60 Ah yeter.

Bunlar tek günlük ihtiyaç. Bulutlu bir güne dayanmak istiyorsan ikiyle çarp.

| | Jel / AGM | LiFePO4 |
|---|---|---|
| Kullanılabilir pay | Yaklaşık yarısı | Yaklaşık yüzde 80 |
| Ağırlık | Ağır | Belirgin biçimde hafif |
| İlk fiyat | Düşük | Yüksek |
| Soğukta şarj | Daha toleranslı | Donma noktasına yakın sınırlı |

Ağırlık, [750 kilogram sınırına](/blog/karavan-750-kg-tescil-ehliyet) yakın karavanlarda ciddi bir konudur.

## 3. Paneli hesapla

Panelin etiketindeki gücü bütün gün vermez. Hesapta "tam güneş saati" kullanılır: yazın Türkiye'nin çoğu yerinde kaba bir hesap için 5 saat, kışın 2 saat alabilirsin. Isı, kir ve kablo kaybı için de yüzde 30 düş.

Formül: **günlük Wh ÷ (güneş saati × 0,7)**

- Yazın: 570 ÷ (5 × 0,7) = yaklaşık **165 W**
- Kışın: 570 ÷ (2 × 0,7) = yaklaşık **410 W**

Yani aynı karavan yazın tek panelle rahat ederken kışın zorlanır. Kışın çoğu kişi panel eklemek yerine [elektrikli kamp alanını](/kamp-alanlari?olanak=elektrik) tercih eder.

Gölgeyi de hesaba kat. Ağaç altına park etmek seni serinletir ama panelin verimini çok düşürür.

## 4. Arada ne olmalı?

- **Şarj kontrol cihazı:** Panel ile akü arasına girer. MPPT tipi genelde daha verimli, PWM daha ucuzdur. Akünün tipine ayarlanabildiğinden emin ol.
- **Sigorta:** Aküye yakın, her ana hatta. Atlanacak bir parça değil; kısa devre yangın çıkarır.
- **Doğru kablo kesiti:** İnce kablo ısınır. Kesiti akıma ve uzunluğa göre seç.

Elektrikten anlamıyorsan hesabı kendin yap, montajı ehline bırak.

## Lityum aküde soğuğa dikkat

Lityum aküyü donma noktasına yakın sıcaklıkta şarj etmek hücrelere zarar verir. Victron kendi lityum aküleri için şarj aralığını +5 ile +50 derece arası veriyor. Akünün yönetim sistemi (BMS) soğukta şarjı kesiyor mu, almadan önce sor.

## Sık sorulanlar

### 100 watt panel karavana yeter mi?

Aydınlatma, telefon ve su pompası için yazın rahat yeter. 12 V buzdolabı da çalışacaksa büyük ihtimalle yetmez.

### Araba aküsü karavanda kullanılır mı?

Marş aküsü kısa süre yüksek akım vermek için yapılır, her gün derin boşalmaya dayanmaz. Yaşam alanı için derin deşarjlı akü seç.

### İnvertöre ihtiyacım var mı?

Yalnızca 220 V cihaz çalıştıracaksan. 12 V ve USB ile idare edersen hem kayıp hem masraf azalır.

Kaynak: [Victron Energy, lityum akü teknik bilgileri](https://www.victronenergy.com/media/pg/Lithium_Battery_Smart/en/technical-data.html)
