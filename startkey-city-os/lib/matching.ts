// ─────────────────────────────────────────────────────────────
// MÜŞTERİ ⇄ DAİRE EŞLEŞTİRME MOTORU
//  • Sekreterin telefonda yazdığı serbest metni kriterlere çevirir
//    ("Bornova, 3+1, max 6M, kredi kullanacak")
//  • Portföyü puanlar (0-100) ve gerekçeleriyle sıralar
//  • Soğuk müşteri uyandırıcı ve fiyat revizyon radarı
// ─────────────────────────────────────────────────────────────
import { tl, trLower, daysBetween, pct } from "./format";
import type { Appointment, FeedbackReport, Lead, LeadCriteria, Property } from "./types";

export interface Area {
  key: string;
  label: string;
  district: string;
  aliases: string[];
  near: string[];
}

export const AREAS: Area[] = [
  { key: "bostanli", label: "Bostanlı", district: "Karşıyaka", aliases: ["bostanlı", "bostanli"], near: ["mavisehir", "karsiyaka"] },
  { key: "mavisehir", label: "Mavişehir", district: "Karşıyaka", aliases: ["mavişehir", "mavisehir"], near: ["bostanli", "cigli"] },
  { key: "karsiyaka", label: "Karşıyaka", district: "Karşıyaka", aliases: ["karşıyaka", "karsiyaka", "bahariye", "alaybey", "donanmacı"], near: ["bostanli", "mavisehir", "bayrakli"] },
  { key: "bayrakli", label: "Bayraklı", district: "Bayraklı", aliases: ["bayraklı", "bayrakli", "manavkuyu"], near: ["karsiyaka", "bornova"] },
  { key: "bornova", label: "Bornova", district: "Bornova", aliases: ["bornova", "özkanlar", "ozkanlar", "evka", "kazımdirik", "erzene"], near: ["buca", "bayrakli"] },
  { key: "buca", label: "Buca", district: "Buca", aliases: ["buca", "şirinyer", "sirinyer"], near: ["bornova", "konak"] },
  { key: "alsancak", label: "Alsancak", district: "Konak", aliases: ["alsancak", "kordon"], near: ["konak", "goztepe"] },
  { key: "konak", label: "Konak", district: "Konak", aliases: ["konak", "hatay", "karataş"], near: ["alsancak", "goztepe", "buca"] },
  { key: "goztepe", label: "Göztepe", district: "Konak", aliases: ["göztepe", "goztepe", "güzelyalı", "guzelyali"], near: ["konak", "alsancak", "narlidere"] },
  { key: "cigli", label: "Çiğli", district: "Çiğli", aliases: ["çiğli", "cigli", "ataşehir", "atasehir"], near: ["mavisehir"] },
  { key: "narlidere", label: "Narlıdere", district: "Narlıdere", aliases: ["narlıdere", "narlidere", "balçova", "balcova"], near: ["goztepe"] },
];

export const areaLabel = (key: string) => AREAS.find((a) => a.key === key)?.label ?? key;

const KEYWORDS: { key: string; label: string; re: RegExp; test: (p: Property) => boolean }[] = [
  { key: "metro", label: "Metroya yakın", re: /metro/, test: (p) => p.transport.some((t) => /metro/i.test(t)) },
  { key: "tramvay", label: "Tramvaya yakın", re: /tramvay/, test: (p) => p.transport.some((t) => /tramvay/i.test(t)) },
  { key: "deniz", label: "Deniz / manzara", re: /deniz|manzara|sahil/, test: (p) => /deniz|manzara/i.test(`${p.view ?? ""} ${p.features.join(" ")}`) },
  { key: "site", label: "Site içi", re: /site/, test: (p) => p.features.some((f) => /site/i.test(f)) },
  { key: "havuz", label: "Havuz", re: /havuz/, test: (p) => p.features.some((f) => /havuz/i.test(f)) },
  { key: "otopark", label: "Otopark", re: /otopark|park yeri/, test: (p) => p.features.some((f) => /otopark/i.test(f)) },
  { key: "asansor", label: "Asansör", re: /asansör|asansor/, test: (p) => p.features.some((f) => /asansör/i.test(f)) },
  { key: "esyali", label: "Eşyalı", re: /eşyalı|esyali|mobilyalı/, test: (p) => !!p.furnished },
  { key: "sifir", label: "Sıfır / yeni bina", re: /sıfır|sifir|yeni bina|yeni yapı/, test: (p) => p.buildingAge <= 3 },
  { key: "okul", label: "Okula yakın", re: /okul/, test: (p) => p.transport.some((t) => /okul|üniversite/i.test(t)) },
];

export const keywordLabel = (k: string) => KEYWORDS.find((x) => x.key === k)?.label ?? k;

const num = (s: string) => parseFloat(s.replace(/\./g, "").replace(",", "."));

/** Serbest metinden fiyat ifadelerini yakalar: 6M, 6,5 milyon, 35 bin, 35k, 6.500.000 */
function extractAmounts(text: string): number[] {
  const out: number[] = [];
  const re = /(\d+(?:[.,]\d+)?)\s*(milyon|mn|m|bin|k)(?![a-zçğıöşü²\d])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const base = parseFloat(m[1].replace(",", "."));
    const unit = m[2];
    out.push(unit === "bin" || unit === "k" ? base * 1e3 : base * 1e6);
  }
  const plain = /(\d{1,3}(?:\.\d{3}){1,3})(?!\s*m²)/g;
  while ((m = plain.exec(text))) out.push(num(m[1]));
  return out.filter((n) => n >= 5000);
}

/** Sekreterin hızlı notunu yapılandırılmış kriterlere çevirir */
export function parseCriteria(raw: string): LeadCriteria {
  const text = trLower(raw);
  const areas = AREAS.filter((a) => a.aliases.some((al) => text.includes(al))).map((a) => a.key);

  const rooms = Array.from(new Set(Array.from(text.matchAll(/(\d)\s*\+\s*(\d)/g)).map((m) => `${m[1]}+${m[2]}`)));

  let type: LeadCriteria["type"];
  if (/kiralık|kiralik|kirada|kira\b|kiracı/.test(text)) type = "kiralik";
  else if (/satılık|satilik|almak|alacak|satın|yatırım|kredi/.test(text)) type = "satilik";

  const cash = /peşin|pesin|kredisiz|nakit/.test(text);
  const credit = !cash && /kredi/.test(text) ? true : undefined;

  const amounts = extractAmounts(text);
  let maxPrice: number | undefined;
  let minPrice: number | undefined;
  if (amounts.length >= 2 && /(\d)\s*-\s*(\d)|arası/.test(text)) {
    minPrice = Math.min(...amounts);
    maxPrice = Math.max(...amounts);
  } else if (amounts.length) {
    maxPrice = Math.max(...amounts);
    if (/civar|civarı|gibi|etrafı/.test(text)) maxPrice = maxPrice * 1.05;
  }
  if (!type && maxPrice) type = maxPrice < 300_000 ? "kiralik" : "satilik";

  const m2 = text.match(/(\d{2,3})\s*(m2|m²|metrekare|metre)/);
  const keywords = KEYWORDS.filter((k) => k.re.test(text)).map((k) => k.key);

  return { areas, rooms, maxPrice, minPrice, type, credit, cash, minM2: m2 ? +m2[1] : undefined, keywords };
}

export interface MatchResult {
  property: Property;
  score: number; // 0-100
  reasons: string[];
  warnings: string[];
}

/** Bir dairenin kriterlere uyumunu 0-100 arası puanlar */
export function scoreProperty(c: LeadCriteria, p: Property): MatchResult | null {
  if (p.status !== "aktif") return null;
  if (c.type && c.type !== p.type) return null;

  let got = 0;
  let max = 0;
  const reasons: string[] = [];
  const warnings: string[] = [];

  // Bölge (35)
  if (c.areas.length) {
    max += 35;
    const area = AREAS.find((a) => a.key === p.areaKey);
    // "Karşıyaka" / "Konak" gibi ilçe adı yazıldıysa o ilçedeki tüm semtler eşleşir
    const parentHit = c.areas.some((k) => {
      const ca = AREAS.find((x) => x.key === k);
      return !!ca && ca.label === ca.district && ca.district === p.district;
    });
    if (c.areas.includes(p.areaKey) || parentHit) {
      got += 35;
      reasons.push(`${p.neighborhood} — aranan bölge`);
    } else if (area && c.areas.some((k) => area.near.includes(k))) {
      got += 15;
      warnings.push(`${p.neighborhood}, aranan bölgeye komşu`);
    }
  }

  // Oda (20)
  if (c.rooms.length) {
    max += 20;
    if (c.rooms.includes(p.rooms)) {
      got += 20;
      reasons.push(`${p.rooms} oda`);
    } else {
      const want = Math.max(...c.rooms.map((r) => +r[0]));
      if (Math.abs(+p.rooms[0] - want) === 1) {
        got += 7;
        warnings.push(`${p.rooms} (istenen ${c.rooms.join("/")})`);
      }
    }
  }

  // Bütçe (25)
  if (c.maxPrice) {
    max += 25;
    if (p.price <= c.maxPrice && (!c.minPrice || p.price >= c.minPrice)) {
      got += 25;
      reasons.push(`Bütçe içinde (${tl(p.price)})`);
    } else if (p.price <= c.maxPrice * 1.1) {
      got += 12;
      warnings.push(`Bütçeyi ${pct(p.price / c.maxPrice - 1)} aşıyor — pazarlık payı`);
    }
  }

  // Kredi (10)
  if (c.credit) {
    max += 10;
    if (p.creditEligible) {
      got += 10;
      reasons.push("Krediye uygun");
    } else warnings.push("Krediye uygun değil");
  }

  // m² (5)
  if (c.minM2) {
    max += 5;
    if (p.netM2 >= c.minM2 * 0.95) {
      got += 5;
      reasons.push(`${p.netM2} m² net`);
    }
  }

  // Anahtar kelimeler (5 / adet, en çok 15)
  if (c.keywords.length) {
    const w = Math.min(15, c.keywords.length * 5);
    max += w;
    const hits = c.keywords.filter((k) => KEYWORDS.find((x) => x.key === k)?.test(p));
    got += (hits.length / c.keywords.length) * w;
    hits.forEach((h) => reasons.push(keywordLabel(h)));
  }

  // Tür (sabit 10)
  max += 10;
  got += 10;

  const score = Math.round((got / max) * 100);
  return { property: p, score, reasons, warnings };
}

export function topMatches(c: LeadCriteria, properties: Property[], n = 3): MatchResult[] {
  return properties
    .map((p) => scoreProperty(c, p))
    .filter((x): x is MatchResult => !!x && x.score >= 35)
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

// ── Soğuk Müşteri Uyandırıcı ────────────────────────────────
export interface ColdLeadAlert {
  lead: Lead;
  property: Property;
  score: number;
  ageDays: number;
  message: string;
}

export function coldLeadAlerts(properties: Property[], leads: Lead[], now = new Date()): ColdLeadAlert[] {
  const fresh = properties.filter((p) => p.status === "aktif" && daysBetween(p.listedAt, now) <= 14);
  const out: ColdLeadAlert[] = [];
  for (const p of fresh) {
    for (const lead of leads) {
      const ageDays = daysBetween(lead.lastContactAt, now);
      if (lead.status === "sicak" && ageDays < 21) continue;
      if (ageDays < 14) continue;
      const r = scoreProperty(lead.criteria, p);
      if (!r || r.score < 70) continue;
      const when = ageDays >= 45 ? `${Math.round(ageDays / 30)} ay` : `${Math.round(ageDays / 7)} hafta`;
      const where = lead.criteria.areas.map(areaLabel).join(" / ") || p.neighborhood;
      out.push({
        lead,
        property: p,
        score: r.score,
        ageDays,
        message: `${when} önce ${lead.name} ${where} bölgesinde ${lead.criteria.rooms.join("/") || "daire"} arıyordu — yeni ${p.neighborhood} ${p.rooms} portföyüyle eşleşme oranı %${r.score}.`,
      });
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

// ── Fiyat Revizyon Radarı ───────────────────────────────────
export interface PriceAlert {
  property: Property;
  daysOnMarket: number;
  scans: number;
  qrAppointments: number;
  conversion: number;
  overPct: number;
  suggestedMin?: number;
  suggestedMax?: number;
  message: string;
  severity: "yuksek" | "orta";
}

export function priceAlerts(
  properties: Property[],
  appointments: Appointment[],
  feedbacks: FeedbackReport[],
  now = new Date(),
): PriceAlert[] {
  const out: PriceAlert[] = [];
  for (const p of properties) {
    if (p.status !== "aktif") continue;
    const dom = daysBetween(p.listedAt, now);
    if (dom <= 30 || p.qrScans < 40) continue;
    const qrAppts = appointments.filter((a) => a.propertyId === p.id && a.source === "qr" && a.status !== "cancelled").length;
    const conversion = qrAppts / Math.max(1, p.qrScans);
    if (conversion >= 0.06) continue;

    const ppm2 = p.type === "satilik" ? p.price / p.grossM2 : p.price / p.grossM2;
    const overPct = ppm2 / p.marketPricePerM2 - 1;
    const priceObjections = feedbacks.filter(
      (f) => f.propertyId === p.id && f.objections.some((o) => /fiyat|pahalı/i.test(o)),
    ).length;

    let message: string;
    let suggestedMin: number | undefined;
    let suggestedMax: number | undefined;
    if (overPct > 0.03) {
      suggestedMin = Math.round((p.marketPricePerM2 * p.grossM2 * 0.98) / 50_000) * 50_000;
      suggestedMax = Math.round((p.marketPricePerM2 * p.grossM2 * 1.02) / 50_000) * 50_000;
      message = `${dom} gündür ilanda; ${p.qrScans} QR okutma var ama yalnızca ${qrAppts} randevuya döndü. Fiyat piyasanın %${Math.round(
        overPct * 100,
      )} üzerinde kalmış olabilir, mülk sahibiyle revizyon görüşmesi önerilir.${
        priceObjections ? ` (${priceObjections} gösterimde fiyat itirazı alındı)` : ""
      }`;
    } else {
      message = `${dom} gündür ilanda; ilgi yüksek (${p.qrScans} okutma) ama randevu dönüşümü ${pct(conversion, 1)}. Fiyat emsallerle uyumlu — fotoğraf, ilan metni ve QR sayfasındaki sunum yenilenmeli.`;
    }
    out.push({
      property: p,
      daysOnMarket: dom,
      scans: p.qrScans,
      qrAppointments: qrAppts,
      conversion,
      overPct,
      suggestedMin,
      suggestedMax,
      message,
      severity: overPct > 0.07 ? "yuksek" : "orta",
    });
  }
  return out.sort((a, b) => b.overPct - a.overPct);
}
