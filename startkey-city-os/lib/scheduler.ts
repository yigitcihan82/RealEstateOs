// ─────────────────────────────────────────────────────────────
// ÇAKIŞMA ÖNLEYİCİ TAKVİM MOTORU
//  • Danışmanın dolu saatleri + randevular arası 45 dk yol/tampon
//    süresi hariç tutularak yalnızca gerçekten boş saatler üretilir.
//  • Ana danışman doluysa Nöbetçi/Yedek danışman Round-Robin ile seçilir.
// ─────────────────────────────────────────────────────────────
import { OFFICE } from "./config";
import { startOfDay } from "./format";
import type { Agent, Appointment, Property } from "./types";

const MIN = 60_000;

export const isActive = (a: Appointment) => a.status !== "cancelled";

/** Randevunun takvimde kapladığı aralık (alternatif önerilmişse önerilen saat de bloklanır) */
const blocks = (a: Appointment): { start: number; end: number }[] => {
  const out = [{ start: +new Date(a.start), end: +new Date(a.start) + a.durationMin * MIN }];
  if (a.status === "alternative" && a.proposedStart) {
    out.push({ start: +new Date(a.proposedStart), end: +new Date(a.proposedStart) + a.durationMin * MIN });
  }
  return out;
};

/**
 * Bir danışman için [start, start+dur] aralığı mevcut randevularla
 * (tampon süresi dahil) çakışıyor mu? Çakışan randevuyu döner.
 */
export function findConflict(
  agentId: string,
  start: Date,
  durationMin: number,
  appointments: Appointment[],
  ignoreId?: string,
  bufferMin = OFFICE.bufferMin,
): Appointment | undefined {
  const s = start.getTime();
  const e = s + durationMin * MIN;
  const buf = bufferMin * MIN;
  return appointments.find((a) => {
    if (a.agentId !== agentId || !isActive(a) || a.id === ignoreId) return false;
    return blocks(a).some((b) => s < b.end + buf && e + buf > b.start);
  });
}

export function withinWorkHours(agent: Agent, start: Date, durationMin: number) {
  const minutes = start.getHours() * 60 + start.getMinutes();
  return minutes >= agent.workStart && minutes + durationMin <= agent.workEnd;
}

/** Danışmanın belirli bir gündeki gerçekten boş saatleri */
export function getFreeSlots(
  agent: Agent,
  day: Date,
  appointments: Appointment[],
  opts: { now?: Date; ignoreId?: string; durationMin?: number } = {},
): Date[] {
  const now = opts.now ?? new Date();
  const dur = opts.durationMin ?? OFFICE.showingMin;
  const base = startOfDay(day).getTime();
  const earliest = now.getTime() + OFFICE.minLeadMinutes * MIN;
  const slots: Date[] = [];
  for (let m = agent.workStart; m + dur <= agent.workEnd; m += OFFICE.slotStepMin) {
    const s = new Date(base + m * MIN);
    if (s.getTime() < earliest) continue;
    if (!findConflict(agent.id, s, dur, appointments, opts.ignoreId)) slots.push(s);
  }
  return slots;
}

/** Danışmanın o gün takvimde dolu olduğu süre oranı (0-1) — matris görünümü için */
export function dayLoad(agent: Agent, day: Date, appointments: Appointment[]) {
  const total = agent.workEnd - agent.workStart;
  const used = appointments
    .filter((a) => a.agentId === agent.id && isActive(a) && startOfDay(a.start).getTime() === startOfDay(day).getTime())
    .reduce((sum, a) => sum + a.durationMin + OFFICE.bufferMin, 0);
  return Math.min(1, used / total);
}

/** Round-robin sırası: işaretçiden başlayarak döndür, nöbetçileri öne al, bölgeyi bilenleri öne al */
export function rotationOrder(pool: Agent[], pointer: number, property?: Property): Agent[] {
  if (pool.length === 0) return [];
  const k = ((pointer % pool.length) + pool.length) % pool.length;
  const rotated = [...pool.slice(k), ...pool.slice(0, k)];
  const score = (a: Agent) =>
    (a.onDuty ? 2 : 0) + (property && a.districts.includes(property.district) ? 1 : 0);
  // Stabil sıralama: aynı puandakiler round-robin sırasını korur
  return rotated
    .map((a, i) => ({ a, i }))
    .sort((x, y) => score(y.a) - score(x.a) || x.i - y.i)
    .map((x) => x.a);
}

export interface SlotSuggestion {
  mode: "primary" | "backup" | "none";
  primary: Agent;
  agent?: Agent; // slotları sunulan danışman
  slots: Date[];
  primaryFull: boolean;
  nextPrimaryDay?: Date; // ana danışmanın ilk boş günü
}

/**
 * Müşteriye önerilecek saatler:
 * 1) Sorumlu danışman o gün müsaitse → onun boş saatleri
 * 2) Değilse → nöbetçi/yedek danışman (round-robin) boş saatleri
 */
export function suggestSlots(
  property: Property,
  day: Date,
  agents: Agent[],
  appointments: Appointment[],
  rrPointer: number,
  now = new Date(),
): SlotSuggestion {
  const primary = agents.find((a) => a.id === property.agentId) ?? agents[0];
  const primarySlots = getFreeSlots(primary, day, appointments, { now });
  if (primarySlots.length > 0) {
    return { mode: "primary", primary, agent: primary, slots: primarySlots, primaryFull: false };
  }

  let nextPrimaryDay: Date | undefined;
  for (let i = 1; i <= 10; i++) {
    const d = new Date(startOfDay(day).getTime() + i * 86400000);
    if (getFreeSlots(primary, d, appointments, { now }).length) {
      nextPrimaryDay = d;
      break;
    }
  }

  const pool = rotationOrder(
    agents.filter((a) => a.id !== primary.id),
    rrPointer,
    property,
  );
  for (const backup of pool) {
    const slots = getFreeSlots(backup, day, appointments, { now });
    if (slots.length) {
      return { mode: "backup", primary, agent: backup, slots, primaryFull: true, nextPrimaryDay };
    }
  }
  return { mode: "none", primary, slots: [], primaryFull: true, nextPrimaryDay };
}
