// Ofis ayarları — gerçek bilgiler gelince yalnızca burayı güncelleyin.
export const OFFICE = {
  name: "Startkey City",
  tagline: "Gayrimenkul Danışmanlık",
  phone: "0232 000 00 00", // TODO: gerçek sabit hat
  address: "Karşıyaka / İzmir", // TODO: gerçek adres
  authorizationNo: "35-XXXXXX", // TODO: Taşınmaz Ticareti Yetki Belgesi No

  // Takvim motoru
  bufferMin: 45, // randevular arası yol / tampon süresi
  showingMin: 30, // bir yer gösterme süresi
  slotStepMin: 30, // önerilen saatlerin aralığı
  minLeadMinutes: 60, // şu andan en az kaç dk sonrası önerilsin
  bookingDays: 7, // müşteriye kaç gün ileri gösterilsin

  // Komisyon (KDV hariç)
  saleCommissionRate: 0.02, // alıcı ve satıcıdan ayrı ayrı %2
  rentCommissionMonths: 1, // kiralamada 1 kira bedeli
  kdvRate: 0.2,
};
