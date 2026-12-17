# Startkey City OS

> 🚧 **Geliştirme aşamasında:** Bu proje üzerinde hâlâ çalışıyorum. Şu an çalışan bir MVP (ilk sürüm) durumunda; özellikler ve kod değişebilir.

Emlak ofisleri için yapay zekâ destekli yönetim sistemi ve ev fotoğraflarından tanıtım videosu üreten bir araç.

*AI-assisted management system for real estate offices, plus a tool that turns property photos into promo videos. Work in progress.*

## Projeler

| Klasör | Ne yapar? | Teknolojiler |
| --- | --- | --- |
| [`startkey-city-os`](startkey-city-os) | Müşteri, asistan, danışman ve müdür ekranlarını tek veri katmanında birleştiren web uygulaması | Next.js 16, React 19, TypeScript, Tailwind CSS 4, Claude API (isteğe bağlı) |
| [`ev-turu-gimbal`](ev-turu-gimbal) | Ev fotoğraflarından, kamera hareketi hissi veren video üreten Python aracı | Python, PyTorch, Depth Anything V2, OpenCV |

## Öne çıkan özellikler

**Ofis yönetim sistemi**
- **QR ile randevu:** Müşteri, ilan hakkında soru sorup randevu alabilir.
- **Akıllı takvim:** Randevular arasına 45 dakikalık yol payı koyar, çakışmaları önler. Danışman doluysa nöbetçi danışmanı önerir.
- **Müşteri-daire eşleştirme:** "Bornova, 3+1, max 6M" gibi serbest metinden uygun daireleri gerekçesiyle listeler.
- **Müdür paneli:** Performans göstergeleri, fiyat revizyon uyarıları ve soğuk müşteri takibi sunar.
- **Yapay zekâ:** Claude API anahtarı eklenirse metinler Claude ile üretilir; anahtar yoksa yerel kural motoru çalışır.

**Video aracı**
- Fotoğrafların derinliğini tahmin edip yakın ve uzak nesneleri farklı hızda hareket ettirir.
- Yerel çalışır; fotoğraflar bilgisayardan dışarı çıkmaz.

## Çalıştırma

Web uygulaması için Node.js 20 veya üzeri gerekir:

```bash
cd startkey-city-os
npm install
npm run dev
```

Ardından http://localhost:3000 adresini açın. Ayrıntılar ve demo akışı: [startkey-city-os/README.md](startkey-city-os/README.md)

Video aracının kurulumu: [ev-turu-gimbal/README.md](ev-turu-gimbal/README.md)

## Yol haritası

- [ ] Ortak veritabanı (veriler şu an tarayıcıda tutuluyor)
- [ ] Kullanıcı girişi ve rol bazlı yetkilendirme
- [ ] Otomatik SMS/WhatsApp bildirimleri
- [ ] Canlı yayına alma

## Not

Uygulamadaki portföy, müşteri ve danışman bilgileri örnek veridir; gerçek kişilere ait değildir.
