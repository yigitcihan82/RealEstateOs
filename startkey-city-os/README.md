# Startkey City · AI Emlak Ofisi Yönetim Sistemi (MVP)

Tek merkezi veri katmanına bağlı 4 modül tek ekranda çalışır. Üst bardaki **Rol Değiştirici** ile modüller arasında geçilir. Müşteri QR ekranında alınan randevu Asistan, Danışman ve Müdür ekranlarına **anında** yansır.

## Çalıştırma

Gereken tek şey **Node.js 20 veya üzeri** (https://nodejs.org).

```bash
cd startkey-city-os
npm install
npm run dev
```

Ardından tarayıcıda **http://localhost:3000** adresini açın.

Sunum için daha hızlı çalışan üretim modu: `npm run demo`

**İsteğe bağlı gerçek yapay zekâ:** `.env.example` dosyasını `.env.local` adıyla kopyalayıp `ANTHROPIC_API_KEY` satırını doldurun. Bunu yaparsanız QR sohbeti, ilan metni ve Reels senaryosu Claude ile üretilir. Anahtar olmadan da sistem eksiksiz çalışır; bu durumda üst barda "AI: Yerel motor" yazar.

## 5 dakikalık canlı demo akışı

1. **Müşteri QR Ekranı:** Bostanlı 3+1 brandasını seçin. "Krediye uygun mu?" diye sorun. **Hemen Randevu Al** butonuna basıp **Yarın**'ı seçin. Selin Hanım yarın tamamen dolu olduğu için sistem nöbetçi danışmanı (round-robin) önerir. Bir saat seçip ad, telefon ve KVKK onayını girin. Randevu ön rezervasyon olarak oluşur.
2. **Ofis Asistanı:** "Ortak Takvim" sekmesinde yeni randevu matriste yanıp söner. Taralı alanlar 45 dakikalık yol tamponudur. "Canlı Telefon" sekmesine `Bornova, 3+1, max 6M, kredi kullanacak` yazın; en uygun 3 daire, gerekçeleriyle birlikte anında listelenir. Buradan WhatsApp mesajı, sistem bildirimi ya da randevu gönderebilirsiniz.
3. **Saha Danışmanı:** Burak'ı seçin. Yeni randevu bildirimini görüp **Onayla**'ya basın. Ardından Yer Gösterme Belgesi'ni açıp PDF alın. Saha Notu sekmesinde bir not girin ya da mikrofona söyleyin. AI notu yapılandırıp mülk sahibi raporuna ekler.
4. **Müdür Kokpiti:** KPI'lar, teklif ve aktivite akışı güncellenmiş olur. **Yeni portföy ekle** ile varsayılan Çiğli 3+1 portföyünü kaydedin. Soğuk müşteri radarı eski müşteri Elif S.'yi bulup eşleştirir. Aynı ekranda fiyat revizyon uyarıları da yer alır.

Sağ üstteki **Sıfırla** butonu demoyu başa alır. Veriler tarayıcıda saklanır ve her gün otomatik tazelenir. Aynı tarayıcıda iki sekme açarsanız (biri QR, diğeri Müdür ekranı) değişiklikler sekmeler arasında canlı senkronize olur.

## Klasör yapısı

```
app/
  page.tsx               Rol değiştiricili ana kabuk
  qr/[id]/page.tsx       Brandadaki QR'ın açtığı gerçek müşteri sayfası
  api/ai/route.ts        İsteğe bağlı Claude entegrasyonu
lib/
  types.ts               Property, Agent, Appointment, Lead, FeedbackReport modelleri
  config.ts              Ofis bilgileri, 45 dk tampon, komisyon oranları
  mockData.ts            İzmir demo portföyü (gerçek veriler buraya girilecek)
  scheduler.ts           Çakışma önleyici takvim + nöbetçi round-robin
  matching.ts            Müşteri-daire eşleştirme, soğuk müşteri ve fiyat radarı
  ai.ts                  Yerel AI motoru: QR sohbeti, ilan, Reels, saha notu, rapor
  store.tsx              Merkezi reaktif veritabanı
components/
  customer/ assistant/ agent/ manager/ shared/
```

## Gerçek veriye geçiş

- **Portföy, danışmanlar ve mülk sahipleri:** `lib/mockData.ts`
- **Ofis adı, telefon, yetki belgesi no ve komisyon oranları:** `lib/config.ts`
- **Yer gösterme belgesi metni:** `components/agent/AgentPanel.tsx` (ShowingDocument). Kullanmadan önce avukata onaylatın.

## Canlıya almak için sıradaki adımlar (MVP dışında kalanlar)

- **Ortak veritabanı:** Veriler şu an her tarayıcıda ayrı tutuluyor; ofisteki herkesin aynı verileri görmesi için bir veritabanına (ör. Supabase/Postgres) bağlanmalı. Bu adım, QR'ın gerçek telefondan okutulup ofis ekranına düşmesi için de gerekli.
- **Kullanıcı girişi:** Rol bazlı yetkilendirme eklenmeli.
- **Mesajlaşma:** Danışman onayında müşteriye otomatik SMS/WhatsApp (ör. Netgsm veya WhatsApp Business API) gönderilmeli.
- **Yayın:** Uygulama Vercel'e alınıp ofisin alan adına bağlanmalı; QR kodlar da bu adresi gösterecek.
