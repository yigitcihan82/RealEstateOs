"use client";
// ─────────────────────────────────────────────────────────────
// MERKEZİ VERİTABANI (reaktif state)
// Tüm roller aynı store'u kullanır → QR'dan alınan randevu anında
// Asistan, Danışman ve Müdür ekranlarına yansır. localStorage ile
// kalıcıdır ve aynı tarayıcıdaki diğer sekmelerle canlı senkronize olur.
// Üretimde bu katman bir API + veritabanı (ör. Supabase/Postgres) ile değişir.
// ─────────────────────────────────────────────────────────────
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { OFFICE } from "./config";
import { dayLabel, hm, sameDay, uid } from "./format";
import { DB_VERSION, buildSeed } from "./mockData";
import { coldLeadAlerts, parseCriteria } from "./matching";
import { findConflict, withinWorkHours } from "./scheduler";
import type {
  ActivityItem, AppNotification, Appointment, AppointmentSource, DBState, FeedbackReport, Lead, Property, Role,
} from "./types";

const KEY = "startkey-city-os";

export interface Toast {
  id: string;
  title: string;
  body?: string;
  tone: "info" | "success" | "warning";
}

export interface NewAppointmentInput {
  propertyId: string;
  agentId: string;
  customerName: string;
  customerPhone: string;
  start: Date;
  source: AppointmentSource;
  isBackupAgent?: boolean;
  leadId?: string;
  note?: string;
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

interface Ctx {
  db: DBState;
  hydrated: boolean;
  role: Role;
  setRole: (r: Role) => void;
  currentAgentId: string;
  setCurrentAgentId: (id: string) => void;
  toasts: Toast[];
  dismissToast: (id: string) => void;
  pushToast: (t: Omit<Toast, "id">) => void;

  recordScan: (propertyId: string) => void;
  createAppointment: (input: NewAppointmentInput) => Result<Appointment>;
  confirmAppointment: (id: string) => void;
  proposeAlternative: (id: string, start: Date) => Result<Appointment>;
  acceptAlternative: (id: string) => void;
  completeAppointment: (id: string) => void;
  cancelAppointment: (id: string) => void;
  saveLead: (input: { name: string; phone: string; rawNote: string; source: Lead["source"]; assignedAgentId?: string }) => Lead;
  notifyAgent: (agentId: string, title: string, body: string, kind?: AppNotification["kind"]) => void;
  addFeedback: (fb: Omit<FeedbackReport, "id" | "createdAt">) => FeedbackReport;
  addProperty: (p: Omit<Property, "id" | "listedAt" | "qrScans" | "scansThisWeek" | "status">) => Property;
  markRead: (target: Role, agentId?: string) => void;
  resetDemo: () => void;
}

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = useState<DBState>(() => buildSeed());
  const ref = useRef(db);
  const [hydrated, setHydrated] = useState(false);
  const [role, setRoleState] = useState<Role>("musteri");
  const [currentAgentId, setCurrentAgentId] = useState("a1");
  const [toasts, setToasts] = useState<Toast[]>([]);

  // Yükle (günü geçmiş demo verisi otomatik tazelenir)
  useEffect(() => {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as DBState;
        if (saved.version === DB_VERSION && sameDay(saved.seededAt, new Date())) {
          ref.current = saved;
          setDb(saved);
        }
      }
      const r = localStorage.getItem(`${KEY}:role`) as Role | null;
      if (r) setRoleState(r);
    } catch {
      /* bozuk kayıt → seed ile devam */
    }
    setHydrated(true);
  }, []);

  // Kaydet
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(db));
    } catch {}
  }, [db, hydrated]);

  // Diğer sekmelerden gelen değişiklikler (ör. bir sekmede QR ekranı, diğerinde müdür kokpiti)
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEY || !e.newValue) return;
      try {
        const next = JSON.parse(e.newValue) as DBState;
        ref.current = next;
        setDb(next);
      } catch {}
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const commit = useCallback((fn: (s: DBState) => DBState) => {
    const next = fn(ref.current);
    ref.current = next;
    setDb(next);
    return next;
  }, []);

  const pushToast = useCallback((t: Omit<Toast, "id">) => {
    const id = uid("t");
    setToasts((x) => [...x.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), 5200);
  }, []);
  const dismissToast = useCallback((id: string) => setToasts((x) => x.filter((y) => y.id !== id)), []);

  const setRole = useCallback((r: Role) => {
    setRoleState(r);
    try {
      localStorage.setItem(`${KEY}:role`, r);
    } catch {}
  }, []);

  const act = (text: string, kind: ActivityItem["kind"]): ActivityItem => ({ id: uid("ac"), at: new Date().toISOString(), text, kind });
  const note = (n: Omit<AppNotification, "id" | "createdAt" | "read">): AppNotification => ({
    ...n, id: uid("n"), createdAt: new Date().toISOString(), read: false,
  });
  const propName = (s: DBState, id: string) => {
    const p = s.properties.find((x) => x.id === id);
    return p ? `${p.neighborhood} ${p.rooms}` : "Daire";
  };
  const agentName = (s: DBState, id: string) => s.agents.find((a) => a.id === id)?.name ?? "Danışman";

  const recordScan = useCallback(
    (propertyId: string) => {
      commit((s) => ({
        ...s,
        properties: s.properties.map((p) => (p.id === propertyId ? { ...p, qrScans: p.qrScans + 1, scansThisWeek: p.scansThisWeek + 1 } : p)),
        activity: [act(`${propName(s, propertyId)} brandası okutuldu (QR)`, "qr"), ...s.activity].slice(0, 60),
      }));
    },
    [commit],
  );

  const createAppointment = useCallback(
    (input: NewAppointmentInput): Result<Appointment> => {
      const s = ref.current;
      const agent = s.agents.find((a) => a.id === input.agentId);
      if (!agent) return { ok: false, error: "Danışman bulunamadı" };
      if (!withinWorkHours(agent, input.start, OFFICE.showingMin)) return { ok: false, error: "Danışmanın çalışma saatleri dışında" };
      const clash = findConflict(agent.id, input.start, OFFICE.showingMin, s.appointments);
      if (clash) {
        return { ok: false, error: `Bu saat az önce doldu (${hm(clash.start)} randevusu + ${OFFICE.bufferMin} dk yol tamponu). Lütfen başka bir saat seçin.` };
      }
      const appt: Appointment = {
        id: uid("apt"),
        propertyId: input.propertyId,
        agentId: input.agentId,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        start: input.start.toISOString(),
        durationMin: OFFICE.showingMin,
        status: "pending",
        source: input.source,
        isBackupAgent: !!input.isBackupAgent,
        createdAt: new Date().toISOString(),
        leadId: input.leadId,
        note: input.note,
      };
      const when = `${dayLabel(input.start)} ${hm(input.start)}`;
      const srcLabel = input.source === "qr" ? "QR branda" : input.source === "sekreterya" ? "Sekreterya" : "Danışman";
      commit((st) => {
        // QR'dan gelen müşteri otomatik sıcak lead olur
        let leads = st.leads;
        if (input.source === "qr" && !input.leadId) {
          const p = st.properties.find((x) => x.id === input.propertyId);
          const raw = p ? `${p.neighborhood} ${p.rooms} ${p.type === "satilik" ? "satılık" : "kiralık"} — QR branda üzerinden randevu` : "QR randevu";
          leads = [
            {
              id: uid("l"), name: input.customerName, phone: input.customerPhone, rawNote: raw, criteria: parseCriteria(raw),
              createdAt: appt.createdAt, lastContactAt: appt.createdAt, source: "qr", status: "sicak", assignedAgentId: input.agentId,
            },
            ...leads,
          ];
        }
        return {
          ...st,
          appointments: [...st.appointments, appt],
          leads,
          rrPointer: input.isBackupAgent ? st.rrPointer + 1 : st.rrPointer,
          notifications: [
            note({
              target: "danisman", agentId: input.agentId, kind: "randevu",
              title: `${input.isBackupAgent ? "Nöbetçi ataması · " : ""}Yeni ${srcLabel} ön rezervasyonu`,
              body: `${propName(st, input.propertyId)} — ${when}, ${input.customerName}. Onayınız bekleniyor.`,
            }),
            note({ target: "asistan", kind: "randevu", title: `Yeni ön rezervasyon (${srcLabel})`, body: `${propName(st, input.propertyId)} · ${agentName(st, input.agentId)} · ${when}` }),
            ...st.notifications,
          ],
          activity: [
            act(
              `${srcLabel} randevusu: ${propName(st, input.propertyId)} · ${when} → ${agentName(st, input.agentId)}${input.isBackupAgent ? " (nöbetçi)" : ""}`,
              "randevu",
            ),
            ...st.activity,
          ].slice(0, 60),
        };
      });
      pushToast({ title: `Yeni ön rezervasyon · ${srcLabel}`, body: `${propName(ref.current, input.propertyId)} — ${when} · ${agentName(ref.current, input.agentId)}`, tone: "success" });
      return { ok: true, value: appt };
    },
    [commit, pushToast],
  );

  const updateAppt = (id: string, patch: (a: Appointment) => Partial<Appointment>, activity?: (a: Appointment, s: DBState) => ActivityItem, extraNote?: (a: Appointment, s: DBState) => AppNotification | null) =>
    commit((s) => {
      const a = s.appointments.find((x) => x.id === id);
      if (!a) return s;
      const updated = { ...a, ...patch(a) };
      const n = extraNote?.(updated, s);
      return {
        ...s,
        appointments: s.appointments.map((x) => (x.id === id ? updated : x)),
        activity: activity ? [activity(updated, s), ...s.activity].slice(0, 60) : s.activity,
        notifications: n ? [n, ...s.notifications] : s.notifications,
      };
    });

  const confirmAppointment = useCallback(
    (id: string) => {
      updateAppt(
        id,
        () => ({ status: "confirmed" }),
        (a, s) => act(`${agentName(s, a.agentId)} randevuyu onayladı: ${propName(s, a.propertyId)} · ${dayLabel(a.start)} ${hm(a.start)}`, "onay"),
        (a, s) => note({ target: "asistan", kind: "onay", title: "Randevu onaylandı", body: `${agentName(s, a.agentId)} · ${propName(s, a.propertyId)} · ${dayLabel(a.start)} ${hm(a.start)} — müşteriye SMS ile teyit gönderilebilir.` }),
      );
      pushToast({ title: "Randevu onaylandı", body: "Müşteriye teyit mesajı kuyruğa alındı.", tone: "success" });
    },
    [commit, pushToast],
  );

  const proposeAlternative = useCallback(
    (id: string, start: Date): Result<Appointment> => {
      const s = ref.current;
      const a = s.appointments.find((x) => x.id === id);
      if (!a) return { ok: false, error: "Randevu bulunamadı" };
      const clash = findConflict(a.agentId, start, a.durationMin, s.appointments, a.id);
      if (clash) return { ok: false, error: "Önerilen saat başka bir randevuyla çakışıyor." };
      updateAppt(
        id,
        () => ({ status: "alternative", proposedStart: start.toISOString() }),
        (x, st) => act(`${agentName(st, x.agentId)} alternatif saat önerdi: ${dayLabel(start)} ${hm(start)} (${propName(st, x.propertyId)})`, "onay"),
        (x, st) => note({ target: "asistan", kind: "onay", title: "Alternatif saat önerildi", body: `${x.customerName} aranmalı → ${dayLabel(start)} ${hm(start)} · ${propName(st, x.propertyId)}` }),
      );
      pushToast({ title: "Alternatif saat önerildi", body: "Sekreterya müşteriyi arayıp teyit alacak.", tone: "info" });
      return { ok: true, value: a };
    },
    [commit, pushToast],
  );

  const acceptAlternative = useCallback(
    (id: string) => {
      updateAppt(
        id,
        (a) => ({ status: "confirmed", start: a.proposedStart ?? a.start, proposedStart: undefined }),
        (a, s) => act(`Müşteri alternatif saati kabul etti: ${propName(s, a.propertyId)} · ${dayLabel(a.start)} ${hm(a.start)}`, "onay"),
        (a) => note({ target: "danisman", agentId: a.agentId, kind: "onay", title: "Müşteri yeni saati kabul etti", body: `${a.customerName} · ${dayLabel(a.start)} ${hm(a.start)}` }),
      );
    },
    [commit],
  );

  const completeAppointment = useCallback(
    (id: string) => {
      updateAppt(id, () => ({ status: "completed" }), (a, s) => act(`Yer gösterme tamamlandı: ${propName(s, a.propertyId)} (${agentName(s, a.agentId)})`, "randevu"));
    },
    [commit],
  );

  const cancelAppointment = useCallback(
    (id: string) => {
      updateAppt(id, () => ({ status: "cancelled" }), (a, s) => act(`Randevu iptal edildi: ${propName(s, a.propertyId)} · ${a.customerName}`, "randevu"));
    },
    [commit],
  );

  const saveLead = useCallback<Ctx["saveLead"]>(
    (input) => {
      const lead: Lead = {
        id: uid("l"),
        name: input.name || "İsimsiz arayan",
        phone: input.phone,
        rawNote: input.rawNote,
        criteria: parseCriteria(input.rawNote),
        createdAt: new Date().toISOString(),
        lastContactAt: new Date().toISOString(),
        source: input.source,
        status: "sicak",
        assignedAgentId: input.assignedAgentId,
      };
      commit((s) => ({
        ...s,
        leads: [lead, ...s.leads],
        activity: [act(`Yeni müşteri kartı (telefon): ${lead.name} — "${input.rawNote.slice(0, 50)}"`, "lead"), ...s.activity].slice(0, 60),
      }));
      return lead;
    },
    [commit],
  );

  const notifyAgent = useCallback<Ctx["notifyAgent"]>(
    (agentId, title, body, kind = "lead") => {
      commit((s) => ({
        ...s,
        notifications: [note({ target: "danisman", agentId, kind, title, body }), ...s.notifications],
        activity: [act(`${agentName(s, agentId)} bilgilendirildi: ${title}`, "lead"), ...s.activity].slice(0, 60),
      }));
      pushToast({ title: "Danışmana bildirim gönderildi", body: `${agentName(ref.current, agentId)} · ${title}`, tone: "success" });
    },
    [commit, pushToast],
  );

  const addFeedback = useCallback<Ctx["addFeedback"]>(
    (fb) => {
      const full: FeedbackReport = { ...fb, id: uid("fb"), createdAt: new Date().toISOString() };
      commit((s) => ({
        ...s,
        feedbacks: [full, ...s.feedbacks],
        appointments: fb.appointmentId
          ? s.appointments.map((a) => (a.id === fb.appointmentId && a.status !== "completed" ? { ...a, status: "completed" } : a))
          : s.appointments,
        activity: [act(`${agentName(s, fb.agentId)} saha notu girdi: ${propName(s, fb.propertyId)}${fb.offer ? " — TEKLİF VAR" : ""}`, "not"), ...s.activity].slice(0, 60),
        notifications: fb.offer
          ? [note({ target: "mudur", kind: "uyari", title: "Yeni teklif", body: `${propName(s, fb.propertyId)}: ${fb.summary}` }), ...s.notifications]
          : s.notifications,
      }));
      pushToast({ title: "Mülk sahibi raporuna eklendi", body: fb.offer ? "Teklif müdür kokpitine de düştü." : undefined, tone: "success" });
      return full;
    },
    [commit, pushToast],
  );

  const addProperty = useCallback<Ctx["addProperty"]>(
    (input) => {
      const p: Property = { ...input, id: uid("p"), listedAt: new Date().toISOString(), qrScans: 0, scansThisWeek: 0, status: "aktif", isNew: true };
      const next = commit((s) => ({
        ...s,
        properties: [p, ...s.properties],
        activity: [act(`Yeni portföy eklendi: ${p.neighborhood} ${p.rooms}`, "portfoy"), ...s.activity].slice(0, 60),
      }));
      const matches = coldLeadAlerts([p], next.leads);
      if (matches.length) {
        commit((s) => ({
          ...s,
          notifications: [
            ...matches.map((m) => note({ target: "mudur", kind: "uyari", title: "Soğuk müşteri eşleşmesi", body: m.message })),
            note({ target: "danisman", agentId: p.agentId, kind: "lead", title: `${matches.length} eski müşteri yeni portföyünle eşleşti`, body: matches.map((m) => `${m.lead.name} (%${m.score})`).join(", ") }),
            ...s.notifications,
          ],
          activity: [act(`Radar: ${matches.length} soğuk müşteri yeni portföyle eşleşti`, "uyari"), ...s.activity].slice(0, 60),
        }));
        pushToast({ title: `Radar: ${matches.length} eski müşteri eşleşti`, body: matches[0].message, tone: "warning" });
      }
      return p;
    },
    [commit, pushToast],
  );

  const markRead = useCallback(
    (target: Role, agentId?: string) => {
      commit((s) => ({
        ...s,
        notifications: s.notifications.map((n) => (n.target === target && (!agentId || n.agentId === agentId) ? { ...n, read: true } : n)),
      }));
    },
    [commit],
  );

  const resetDemo = useCallback(() => {
    const fresh = buildSeed();
    ref.current = fresh;
    setDb(fresh);
    pushToast({ title: "Demo sıfırlandı", tone: "info" });
  }, [pushToast]);

  const value = useMemo<Ctx>(
    () => ({
      db, hydrated, role, setRole, currentAgentId, setCurrentAgentId, toasts, dismissToast, pushToast,
      recordScan, createAppointment, confirmAppointment, proposeAlternative, acceptAlternative, completeAppointment, cancelAppointment,
      saveLead, notifyAgent, addFeedback, addProperty, markRead, resetDemo,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, hydrated, role, currentAgentId, toasts],
  );

  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const c = useContext(StoreCtx);
  if (!c) throw new Error("useStore must be used within StoreProvider");
  return c;
}
