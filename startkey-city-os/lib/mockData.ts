// ─────────────────────────────────────────────────────────────
// DEMO VERİSİ — İzmir portföyü (tamamı örnek / uydurma)
// Gerçek portföy, danışman ve mülk sahibi bilgileri geldiğinde
// yalnızca bu dosyayı güncellemek yeterli. Tarihler "bugün"e göre
// otomatik üretilir; demo her gün taze takvimle açılır.
// ─────────────────────────────────────────────────────────────
import { parseFieldNote } from "./ai";
import { parseCriteria } from "./matching";
import { OFFICE } from "./config";
import { addDays, startOfDay, uid } from "./format";
import type { Agent, Appointment, AppointmentSource, AppointmentStatus, DBState, FeedbackReport, Lead, Property } from "./types";

export const DB_VERSION = 3;

const AGENTS: Agent[] = [
  { id: "a1", name: "Selin Aksoy", title: "Kıdemli Gayrimenkul Danışmanı", phone: "0532 000 00 01", districts: ["Karşıyaka"], workStart: 9 * 60, workEnd: 19 * 60, onDuty: false, color: "sky", initials: "SA" },
  { id: "a2", name: "Emre Kaya", title: "Gayrimenkul Danışmanı", phone: "0532 000 00 02", districts: ["Bornova", "Buca"], workStart: 9 * 60, workEnd: 19 * 60, onDuty: true, color: "emerald", initials: "EK" },
  { id: "a3", name: "Deniz Yıldız", title: "Gayrimenkul Danışmanı", phone: "0532 000 00 03", districts: ["Konak", "Narlıdere"], workStart: 10 * 60, workEnd: 19 * 60, onDuty: false, color: "violet", initials: "DY" },
  { id: "a4", name: "Burak Şahin", title: "Gayrimenkul Danışmanı", phone: "0532 000 00 04", districts: ["Karşıyaka", "Çiğli"], workStart: 9 * 60, workEnd: 18 * 60 + 30, onDuty: true, color: "amber", initials: "BŞ" },
];

type P = Omit<Property, "listedAt" | "status"> & { listedDaysAgo: number };

const PROPS: P[] = [
  {
    id: "p1", title: "Bostanlı'da Denize Yakın 3+1", type: "satilik", district: "Karşıyaka", neighborhood: "Bostanlı", areaKey: "bostanli",
    rooms: "3+1", grossM2: 145, netM2: 130, price: 11_950_000, dues: 1_250, floor: "4", buildingAge: 8, heating: "Doğalgaz kombi",
    facade: "Güney-Batı", view: "Kısmi deniz manzaralı", creditEligible: true, deedStatus: "Kat mülkiyetli, iskânlı",
    transport: ["Bostanlı İskelesi 600 m", "Karşıyaka Tramvayı (Bostanlı durağı) 350 m", "Bostanlı Pazarı 5 dk yürüme"],
    features: ["Asansör", "Kapalı otopark", "Ebeveyn banyosu", "Ankastre mutfak", "Geniş balkon"],
    agentId: "a1", ownerName: "Necla Hanım", ownerPhone: "0533 000 10 01", qrScans: 64, scansThisWeek: 21, marketPricePerM2: 82_000, listedDaysAgo: 12,
  },
  {
    id: "p2", title: "Mavişehir'de Havuzlu Sitede 4+1", type: "satilik", district: "Karşıyaka", neighborhood: "Mavişehir", areaKey: "mavisehir",
    rooms: "4+1", grossM2: 190, netM2: 165, price: 16_400_000, dues: 3_400, floor: "7", buildingAge: 11, heating: "Merkezi sistem (pay ölçer)",
    facade: "Güney", view: "Deniz ve körfez manzaralı", creditEligible: true, deedStatus: "Kat mülkiyetli, iskânlı",
    transport: ["Mavişehir Tramvay durağı 400 m", "Mavibahçe AVM 5 dk", "Özel okullara 10 dk"],
    features: ["Site içi, 7/24 güvenlik", "Açık ve kapalı havuz", "Kapalı otopark", "Asansör", "Fitness salonu"],
    agentId: "a4", ownerName: "Ali Rıza Bey", ownerPhone: "0533 000 10 02", qrScans: 138, scansThisWeek: 26, marketPricePerM2: 76_000, listedDaysAgo: 46,
  },
  {
    id: "p3", title: "Bornova Özkanlar'da Metroya Yakın 3+1", type: "satilik", district: "Bornova", neighborhood: "Özkanlar", areaKey: "bornova",
    rooms: "3+1", grossM2: 135, netM2: 120, price: 6_450_000, dues: 650, floor: "3", buildingAge: 12, heating: "Doğalgaz kombi",
    facade: "Doğu-Güney", creditEligible: true, deedStatus: "Kat mülkiyetli, iskânlı",
    transport: ["Bornova Metro 900 m", "Ege Üniversitesi 10 dk", "Forum Bornova 5 dk (araçla)"],
    features: ["Asansör", "Açık otopark", "Ankastre mutfak", "Çelik kapı"],
    agentId: "a2", ownerName: "Mehmet Bey", ownerPhone: "0533 000 10 03", qrScans: 9, scansThisWeek: 9, marketPricePerM2: 49_000, listedDaysAgo: 2, isNew: true,
  },
  {
    id: "p4", title: "Evka-3'te Öğrenciye/Yatırıma Uygun 2+1", type: "satilik", district: "Bornova", neighborhood: "Evka-3", areaKey: "bornova",
    rooms: "2+1", grossM2: 95, netM2: 85, price: 4_250_000, dues: 300, floor: "2", buildingAge: 20, heating: "Doğalgaz kombi",
    facade: "Kuzey-Doğu", creditEligible: true, deedStatus: "Kat mülkiyetli",
    transport: ["Evka-3 Metro 450 m", "Ege Üniversitesi 5 dk", "Okullara yürüme mesafesi"],
    features: ["Geniş balkon", "Yeni yapılmış banyo"],
    agentId: "a2", ownerName: "Gülsüm Hanım", ownerPhone: "0533 000 10 04", qrScans: 51, scansThisWeek: 8, marketPricePerM2: 47_000, listedDaysAgo: 34,
  },
  {
    id: "p5", title: "Alsancak'ta Kordon'a Yürüme Mesafesinde 2+1", type: "satilik", district: "Konak", neighborhood: "Alsancak", areaKey: "alsancak",
    rooms: "2+1", grossM2: 110, netM2: 95, price: 7_800_000, dues: 800, floor: "5", buildingAge: 32, heating: "Doğalgaz kombi",
    facade: "Batı", view: "Şehir manzaralı", creditEligible: false, deedStatus: "Kat irtifaklı (iskân yok)",
    transport: ["Kordon 4 dk yürüme", "Alsancak Garı 700 m", "Kıbrıs Şehitleri Cd. 2 dk"],
    features: ["Asansör", "Yüksek tavan", "Yenilenmiş mutfak"],
    agentId: "a3", ownerName: "Orhan Bey", ownerPhone: "0533 000 10 05", qrScans: 87, scansThisWeek: 14, marketPricePerM2: 66_000, listedDaysAgo: 38,
  },
  {
    id: "p6", title: "Göztepe'de Deniz Manzaralı Kiralık 3+1", type: "kiralik", district: "Konak", neighborhood: "Göztepe", areaKey: "goztepe",
    rooms: "3+1", grossM2: 140, netM2: 125, price: 42_000, dues: 900, floor: "6", buildingAge: 15, heating: "Doğalgaz kombi",
    facade: "Kuzey-Batı", view: "Deniz manzaralı", creditEligible: false, deedStatus: "Kat mülkiyetli", furnished: false,
    transport: ["Göztepe İskelesi 500 m", "Göztepe Metro 600 m", "Mithatpaşa Cd. 1 dk"],
    features: ["Asansör", "Kapalı otopark", "Geniş balkon", "Ebeveyn banyosu"],
    agentId: "a3", ownerName: "Sevim Hanım", ownerPhone: "0533 000 10 06", qrScans: 22, scansThisWeek: 12, marketPricePerM2: 300, listedDaysAgo: 6,
  },
  {
    id: "p7", title: "Bostanlı'da Eşyalı Kiralık 2+1", type: "kiralik", district: "Karşıyaka", neighborhood: "Bostanlı", areaKey: "bostanli",
    rooms: "2+1", grossM2: 100, netM2: 85, price: 35_000, dues: 700, floor: "2", buildingAge: 10, heating: "Doğalgaz kombi",
    facade: "Güney", creditEligible: false, deedStatus: "Kat mülkiyetli", furnished: true,
    transport: ["Karşıyaka Tramvayı 250 m", "Bostanlı İskelesi 800 m", "Okullara 5 dk"],
    features: ["Asansör", "Eşyalı", "Beyaz eşyalar dahil", "Klima"],
    agentId: "a1", ownerName: "Kemal Bey", ownerPhone: "0533 000 10 07", qrScans: 31, scansThisWeek: 11, marketPricePerM2: 340, listedDaysAgo: 9,
  },
  {
    id: "p8", title: "Buca Şirinyer'de Sıfır Binada 3+1", type: "satilik", district: "Buca", neighborhood: "Şirinyer", areaKey: "buca",
    rooms: "3+1", grossM2: 130, netM2: 115, price: 5_350_000, dues: 600, floor: "4", buildingAge: 0, heating: "Doğalgaz kombi + yerden ısıtma",
    facade: "Güney-Doğu", creditEligible: true, deedStatus: "Kat mülkiyetli, iskânlı",
    transport: ["Şirinyer Metro/İZBAN 700 m", "Buca Belediyesi 10 dk", "Okullara yürüme mesafesi"],
    features: ["Asansör", "Kapalı otopark", "Ankastre mutfak", "Akıllı ev sistemi"],
    agentId: "a2", ownerName: "Yapı firması (Ercan Bey)", ownerPhone: "0533 000 10 08", qrScans: 18, scansThisWeek: 7, marketPricePerM2: 42_000, listedDaysAgo: 20,
  },
  {
    id: "p9", title: "Çiğli Ataşehir'de Site İçinde 3+1", type: "satilik", district: "Çiğli", neighborhood: "Ataşehir", areaKey: "cigli",
    rooms: "3+1", grossM2: 140, netM2: 120, price: 5_900_000, dues: 1_100, floor: "3", buildingAge: 6, heating: "Doğalgaz kombi",
    facade: "Güney", creditEligible: true, deedStatus: "Kat mülkiyetli, iskânlı",
    transport: ["Çiğli Tramvayı 500 m", "Egekent 5 dk", "Okullara yürüme mesafesi"],
    features: ["Site içi, 7/24 güvenlik", "Çocuk parkı", "Kapalı otopark", "Asansör"],
    agentId: "a4", ownerName: "Hülya Hanım", ownerPhone: "0533 000 10 09", qrScans: 74, scansThisWeek: 10, marketPricePerM2: 38_000, listedDaysAgo: 51,
  },
  {
    id: "p10", title: "Karşıyaka Bahariye'de Çarşıya Yakın 3+1", type: "satilik", district: "Karşıyaka", neighborhood: "Bahariye", areaKey: "karsiyaka",
    rooms: "3+1", grossM2: 135, netM2: 120, price: 8_750_000, dues: 900, floor: "3", buildingAge: 14, heating: "Doğalgaz kombi",
    facade: "Doğu", creditEligible: true, deedStatus: "Kat mülkiyetli, iskânlı",
    transport: ["Karşıyaka Çarşı 5 dk", "Karşıyaka İskelesi 900 m", "Tramvay 400 m"],
    features: ["Asansör", "Geniş balkon", "Ankastre mutfak"],
    agentId: "a1", ownerName: "Fikret Bey", ownerPhone: "0533 000 10 10", qrScans: 40, scansThisWeek: 9, marketPricePerM2: 64_000, listedDaysAgo: 25,
  },
];

const LEADS_RAW: { name: string; phone: string; note: string; daysAgo: number; status: Lead["status"]; source: Lead["source"] }[] = [
  { name: "Ahmet Y.", phone: "0532 111 22 14", note: "Bornova'da 3+1 arıyor, max 6.5M, kredi kullanacak, metroya yakın olsun", daysAgo: 62, status: "soguk", source: "telefon" },
  { name: "Zeynep K.", phone: "0541 222 33 27", note: "Bostanlı / Mavişehir 2+1 kiralık, 36 bine kadar, eşyalı", daysAgo: 20, status: "ilik", source: "qr" },
  { name: "Murat D.", phone: "0505 333 44 61", note: "Alsancak veya Göztepe 2+1, 7M civarı, peşin alacak", daysAgo: 45, status: "soguk", source: "telefon" },
  { name: "Elif S.", phone: "0533 444 55 03", note: "Çiğli 3+1 site içi, max 5.5M, kredi", daysAgo: 70, status: "soguk", source: "ofis" },
  { name: "Hakan T.", phone: "0542 555 66 90", note: "Bostanlı 3+1 deniz manzaralı, 12M bütçe", daysAgo: 4, status: "sicak", source: "qr" },
  { name: "Gamze A.", phone: "0530 666 77 18", note: "Buca veya Bornova 3+1 sıfır bina, 5.5M max, kredi kullanacak", daysAgo: 33, status: "soguk", source: "telefon" },
];

const NAMES = ["Canan B.", "Mert Ö.", "Ayşe T.", "Okan E.", "Sibel A.", "Kerem U.", "Gizem P.", "Tolga R.", "Burcu N.", "Serkan İ.", "Pınar G.", "Levent K.", "Derya M.", "Cem H.", "Nur S."];

export function buildSeed(now = new Date()): DBState {
  const today = startOfDay(now);
  let nameIdx = 0;
  const nextName = () => NAMES[nameIdx++ % NAMES.length];

  const properties: Property[] = PROPS.map(({ listedDaysAgo, ...p }) => ({
    ...p,
    listedAt: addDays(today, -listedDaysAgo).toISOString(),
    status: "aktif",
  }));

  const appointments: Appointment[] = [];
  const mk = (
    dayOffset: number, time: string, agentId: string, propertyId: string, status: AppointmentStatus, source: AppointmentSource, extra: Partial<Appointment> = {},
  ) => {
    const [h, m] = time.split(":").map(Number);
    const start = new Date(addDays(today, dayOffset));
    start.setHours(h, m, 0, 0);
    const created = new Date(start.getTime() - (dayOffset > 0 ? 20 : 30) * 3600_000);
    appointments.push({
      id: uid("apt"),
      propertyId, agentId,
      customerName: nextName(),
      customerPhone: `05${30 + (nameIdx % 20)} ${100 + nameIdx * 7} ${10 + nameIdx} ${20 + (nameIdx % 70)}`,
      start: start.toISOString(),
      durationMin: OFFICE.showingMin,
      status, source,
      isBackupAgent: false,
      createdAt: (created < now ? created : now).toISOString(),
      ...extra,
    });
  };

  // ── Geçmiş (tamamlanmış) gösterimler — KPI ve raporlar için
  mk(-6, "11:00", "a1", "p1", "completed", "qr");
  mk(-5, "14:30", "a4", "p2", "completed", "sekreterya");
  mk(-4, "16:00", "a3", "p5", "completed", "qr");
  mk(-3, "10:30", "a2", "p4", "completed", "sekreterya");
  mk(-3, "15:00", "a1", "p10", "completed", "qr");
  mk(-2, "12:00", "a4", "p9", "completed", "sekreterya");
  mk(-2, "17:00", "a1", "p1", "completed", "qr");
  mk(-1, "11:30", "a4", "p2", "completed", "danisman");
  mk(-1, "14:00", "a3", "p6", "completed", "qr");
  mk(-1, "16:30", "a2", "p8", "completed", "sekreterya");

  // ── Bugün
  mk(0, "10:00", "a1", "p7", "confirmed", "sekreterya");
  mk(0, "13:30", "a2", "p3", "confirmed", "qr");
  mk(0, "15:00", "a3", "p5", "confirmed", "sekreterya");
  mk(0, "17:00", "a4", "p9", "pending", "qr");

  // ── Yarın: Selin Hanım (Bostanlı) tamamen dolu → QR ekranında nöbetçi devreye girer
  const selinTomorrow = ["09:00", "10:15", "11:30", "12:45", "14:00", "15:15", "16:30", "17:45"];
  const selinProps = ["p1", "p7", "p10", "p1", "p10", "p7", "p1", "p10"];
  selinTomorrow.forEach((t, i) =>
    mk(1, t, "a1", selinProps[i], i === 6 ? "pending" : "confirmed", i % 3 === 0 ? "qr" : i % 3 === 1 ? "sekreterya" : "danisman"),
  );
  mk(1, "10:00", "a2", "p3", "pending", "qr");
  mk(1, "14:00", "a2", "p8", "confirmed", "sekreterya");
  mk(1, "11:00", "a3", "p5", "confirmed", "sekreterya");
  mk(1, "13:00", "a4", "p9", "confirmed", "qr");
  mk(1, "16:00", "a4", "p2", "pending", "qr");

  // ── Sonraki günler
  mk(2, "11:00", "a1", "p1", "confirmed", "qr");
  mk(2, "15:00", "a3", "p6", "pending", "qr");
  mk(2, "10:30", "a4", "p2", "confirmed", "sekreterya");
  mk(3, "12:00", "a2", "p4", "confirmed", "danisman");
  mk(3, "16:00", "a1", "p10", "pending", "sekreterya");

  const leads: Lead[] = LEADS_RAW.map((l, i) => ({
    id: `l${i + 1}`,
    name: l.name,
    phone: l.phone,
    rawNote: l.note,
    criteria: parseCriteria(l.note),
    createdAt: addDays(today, -l.daysAgo).toISOString(),
    lastContactAt: addDays(today, -l.daysAgo).toISOString(),
    source: l.source,
    status: l.status,
  }));

  const fbSeed: { pid: string; aid: string; note: string; daysAgo: number }[] = [
    { pid: "p1", aid: "a1", note: "Müşteri çok beğendi, manzarayı sevdi ama aidatı yüksek buldu, 11.4M teklif ediyor", daysAgo: 2 },
    { pid: "p1", aid: "a1", note: "Salonu ferah buldu, mutfağı küçük buldu, eşiyle tekrar gelmek istiyor", daysAgo: 6 },
    { pid: "p2", aid: "a4", note: "Havuzu ve siteyi beğendiler ama fiyatı yüksek buldular, 14.5M teklif dedi", daysAgo: 1 },
    { pid: "p2", aid: "a4", note: "Manzarayı sevdi ama fiyatı pahalı buldu, aidat da yüksek", daysAgo: 5 },
    { pid: "p5", aid: "a3", note: "Konumu çok sevdi ama bina eski, kredi çıkmadığı için vazgeçti", daysAgo: 4 },
    { pid: "p9", aid: "a4", note: "Siteyi beğendi ama fiyatı pahalı buldu, 5.3M teklif ediyor", daysAgo: 2 },
    { pid: "p6", aid: "a3", note: "Manzaraya bayıldı, ev aydınlık, 40 bin teklif ediyor", daysAgo: 1 },
  ];
  const feedbacks: FeedbackReport[] = fbSeed.map((f) => {
    const p = properties.find((x) => x.id === f.pid)!;
    return {
      id: uid("fb"),
      agentId: f.aid,
      createdAt: addDays(now, -f.daysAgo).toISOString(),
      customerName: nextName(),
      ...parseFieldNote(f.note, p),
    };
  });

  return {
    version: DB_VERSION,
    seededAt: now.toISOString(),
    properties,
    agents: AGENTS,
    appointments,
    leads,
    feedbacks,
    notifications: [
      { id: uid("n"), target: "danisman", agentId: "a4", title: "Yeni QR ön rezervasyonu", body: "Çiğli Ataşehir 3+1 — bugün 17:00. Onayınız bekleniyor.", createdAt: addDays(now, 0).toISOString(), read: false, kind: "randevu" },
      { id: uid("n"), target: "danisman", agentId: "a2", title: "Yeni QR ön rezervasyonu", body: "Özkanlar 3+1 — yarın 10:00. Onayınız bekleniyor.", createdAt: now.toISOString(), read: false, kind: "randevu" },
    ],
    activity: [
      { id: uid("ac"), at: new Date(now.getTime() - 25 * 60000).toISOString(), text: "Özkanlar 3+1 brandası okutuldu (QR)", kind: "qr" },
      { id: uid("ac"), at: new Date(now.getTime() - 50 * 60000).toISOString(), text: "Burak Şahin, Çiğli Ataşehir gösterimi için saha notu girdi", kind: "not" },
      { id: uid("ac"), at: new Date(now.getTime() - 95 * 60000).toISOString(), text: "Yeni portföy eklendi: Bornova Özkanlar 3+1", kind: "portfoy" },
    ],
    rrPointer: 0,
  };
}
