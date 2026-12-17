// ─────────────────────────────────────────────────────────────
// Startkey City AI OS — Veri Modelleri
// Tek merkezi "veritabanı" (DBState) bu tiplerden oluşur.
// ─────────────────────────────────────────────────────────────

export type Role = "musteri" | "asistan" | "danisman" | "mudur";

export type ListingType = "satilik" | "kiralik";

/** Portföydeki mülk. QR kodu `id` alanını taşır: /qr/{id} */
export interface Property {
  id: string;
  title: string;
  type: ListingType;
  district: string; // İlçe (Karşıyaka, Bornova...)
  neighborhood: string; // Mahalle / semt (Bostanlı, Özkanlar...)
  areaKey: string; // eşleştirme motorundaki bölge anahtarı
  rooms: string; // "3+1"
  grossM2: number;
  netM2: number;
  price: number; // satışta TL, kiralıkta aylık kira TL
  dues: number; // aylık aidat TL
  floor: string; // "4 / 6"
  buildingAge: number;
  heating: string;
  facade: string;
  view?: string;
  creditEligible: boolean;
  deedStatus: string;
  transport: string[];
  features: string[];
  furnished?: boolean;
  agentId: string; // sorumlu danışman
  ownerName: string;
  ownerPhone: string;
  listedAt: string; // ISO
  qrScans: number; // brandadan toplam okutma
  scansThisWeek: number;
  marketPricePerM2: number; // bölge emsal brüt m² fiyatı (mock)
  status: "aktif" | "opsiyonlu" | "kapandi";
  isNew?: boolean;
}

/** Saha danışmanı — müsaitlik penceresi dakika cinsinden (540 = 09:00) */
export interface Agent {
  id: string;
  name: string;
  title: string;
  phone: string;
  districts: string[];
  workStart: number;
  workEnd: number;
  onDuty: boolean; // nöbetçi havuzunda mı
  color: string; // tailwind renk anahtarı
  initials: string;
}

export type AppointmentStatus =
  | "pending" // Soft-booking / ön rezervasyon
  | "confirmed"
  | "alternative" // danışman alternatif saat önerdi
  | "completed"
  | "cancelled";

export type AppointmentSource = "qr" | "sekreterya" | "danisman";

/** Randevu — oluşturulurken çakışma + 45 dk tampon kontrolünden geçer */
export interface Appointment {
  id: string;
  propertyId: string;
  agentId: string;
  customerName: string;
  customerPhone: string;
  start: string; // ISO
  durationMin: number;
  status: AppointmentStatus;
  source: AppointmentSource;
  isBackupAgent: boolean; // nöbetçi / round-robin ile atandıysa
  createdAt: string;
  proposedStart?: string; // alternatif saat önerisi
  leadId?: string;
  note?: string;
}

export interface LeadCriteria {
  areas: string[];
  rooms: string[];
  maxPrice?: number;
  minPrice?: number;
  type?: ListingType;
  credit?: boolean;
  cash?: boolean;
  minM2?: number;
  keywords: string[];
}

export type LeadTemperature = "sicak" | "ilik" | "soguk";

export interface Lead {
  id: string;
  name: string;
  phone: string;
  rawNote: string;
  criteria: LeadCriteria;
  createdAt: string;
  lastContactAt: string;
  source: "telefon" | "qr" | "ofis";
  status: LeadTemperature;
  assignedAgentId?: string;
}

/** Saha notundan yapılandırılmış geri bildirim (mülk sahibi raporuna girer) */
export interface FeedbackReport {
  id: string;
  propertyId: string;
  agentId: string;
  appointmentId?: string;
  customerName?: string;
  rawNote: string;
  createdAt: string;
  sentiment: "olumlu" | "notr" | "olumsuz";
  interest: number; // 0-100 alım ilgisi skoru
  positives: string[];
  objections: string[];
  offer?: number;
  offerRatio?: number;
  summary: string;
  nextStep: string;
}

export interface AppNotification {
  id: string;
  target: Role;
  agentId?: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  kind: "randevu" | "lead" | "onay" | "uyari" | "bilgi";
}

export interface ActivityItem {
  id: string;
  at: string;
  text: string;
  kind: "qr" | "randevu" | "onay" | "lead" | "not" | "portfoy" | "uyari";
}

export interface DBState {
  version: number;
  seededAt: string;
  properties: Property[];
  agents: Agent[];
  appointments: Appointment[];
  leads: Lead[];
  feedbacks: FeedbackReport[];
  notifications: AppNotification[];
  activity: ActivityItem[];
  rrPointer: number; // nöbetçi round-robin sırası
}
