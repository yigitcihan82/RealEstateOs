"use client";
import {
  Activity, AlertTriangle, BellRing, Building2, CalendarCheck2, Flame, Gauge, LineChart, Plus, QrCode, Snowflake, Target, TrendingDown, Trophy, Wallet,
} from "lucide-react";
import { useMemo, useState } from "react";
import { OFFICE } from "@/lib/config";
import { addDays, daysBetween, dayLabel, pct, priceLabel, relTime, startOfDay, tl, tlShort } from "@/lib/format";
import { AREAS, coldLeadAlerts, priceAlerts } from "@/lib/matching";
import { useStore } from "@/lib/store";
import type { DBState, Property } from "@/lib/types";
import { OfficeCalendar } from "../shared/OfficeCalendar";
import { Avatar, Badge, Button, Card, CardHeader, Empty, Field, Modal, PropertyCover, cx, inputCls } from "../shared/ui";

// ── KPI hesapları ─────────────────────────────────────────────
const commissionFor = (p: Property) =>
  p.type === "satilik" ? p.price * OFFICE.saleCommissionRate * 2 : p.price * OFFICE.rentCommissionMonths;

/** Kapanış olasılığı: teklif seviyesi + onaylı randevular + son gösterimler */
function closeProbability(p: Property, db: DBState, now: Date) {
  let prob = 0.04;
  const best = Math.max(0, ...db.feedbacks.filter((f) => f.propertyId === p.id && f.offerRatio).map((f) => f.offerRatio!));
  if (best >= 0.95) prob = 0.55;
  else if (best >= 0.9) prob = 0.35;
  else if (best >= 0.85) prob = 0.2;
  const upcoming = db.appointments.filter((a) => a.propertyId === p.id && a.status === "confirmed" && +new Date(a.start) > +now).length;
  const recent = db.appointments.filter((a) => a.propertyId === p.id && a.status === "completed" && daysBetween(a.start, now) <= 14).length;
  prob += Math.min(0.2, upcoming * 0.05) + Math.min(0.12, recent * 0.03);
  return Math.min(0.85, prob);
}

function useKpis() {
  const { db } = useStore();
  return useMemo(() => {
    const now = new Date();
    const active = db.properties.filter((p) => p.status === "aktif");
    const sale = active.filter((p) => p.type === "satilik");
    const portfolioValue = sale.reduce((s, p) => s + p.price, 0);
    const expected = active.reduce((s, p) => s + commissionFor(p) * closeProbability(p, db, now), 0);
    const scans = active.reduce((s, p) => s + p.qrScans, 0);
    const qrAppts = db.appointments.filter((a) => a.source === "qr" && a.status !== "cancelled");
    const conversion = qrAppts.length / Math.max(1, scans);
    const hotLeads = db.leads.filter((l) => l.status === "sicak").length;
    const pending = db.appointments.filter((a) => a.status === "pending").length;
    const weekShowings = db.appointments.filter((a) => a.status === "completed" && daysBetween(a.start, now) <= 7).length;
    const offers = db.feedbacks.filter((f) => f.offer).length;

    const leaderboard = db.agents
      .map((agent) => {
        const mine = db.appointments.filter((a) => a.agentId === agent.id && a.status !== "cancelled");
        const confirmed = mine.filter((a) => a.status === "confirmed").length;
        const completed = mine.filter((a) => a.status === "completed").length;
        const myOffers = db.feedbacks.filter((f) => f.agentId === agent.id && f.offer).length;
        const notes = db.feedbacks.filter((f) => f.agentId === agent.id).length;
        const pendingMine = mine.filter((a) => a.status === "pending").length;
        const myProps = active.filter((p) => p.agentId === agent.id);
        const pipeline = myProps.reduce((s, p) => s + commissionFor(p) * closeProbability(p, db, now), 0);
        const score = completed * 15 + confirmed * 10 + myOffers * 25 + notes * 5 - pendingMine * 3;
        return { agent, confirmed, completed, offers: myOffers, notes, pending: pendingMine, pipeline, score, portfolio: myProps.length };
      })
      .sort((a, b) => b.score - a.score);

    const week = Array.from({ length: 7 }, (_, i) => {
      const d = addDays(startOfDay(now), i);
      const list = db.appointments.filter((a) => a.status !== "cancelled" && startOfDay(a.start).getTime() === d.getTime());
      return { d, total: list.length, qr: list.filter((a) => a.source === "qr").length };
    });

    return { portfolioValue, expected, scans, qrAppts: qrAppts.length, conversion, hotLeads, pending, weekShowings, offers, leaderboard, week, saleCount: sale.length, rentCount: active.length - sale.length };
  }, [db]);
}

export function ManagerCockpit() {
  const { db, notifyAgent } = useStore();
  const k = useKpis();
  const [adding, setAdding] = useState(false);
  const price = useMemo(() => priceAlerts(db.properties, db.appointments, db.feedbacks), [db.properties, db.appointments, db.feedbacks]);
  const cold = useMemo(() => coldLeadAlerts(db.properties, db.leads), [db.properties, db.leads]);
  const maxWeek = Math.max(1, ...k.week.map((w) => w.total));

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <LineChart size={14} /> Müdür & Patron Kokpiti
          </div>
          <h1 className="text-2xl font-semibold text-navy-950">Stratejik Radar</h1>
        </div>
        <Button onClick={() => setAdding(true)}>
          <Plus size={15} /> Yeni portföy ekle
        </Button>
      </div>

      {/* KPI şeridi */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={<Building2 size={18} />} label="Aktif satılık portföy değeri" value={tlShort(k.portfolioValue)} sub={`${k.saleCount} satılık · ${k.rentCount} kiralık`} dark />
        <Kpi icon={<Wallet size={18} />} label="Bu ay beklenen komisyon" value={tlShort(k.expected)} sub="Olasılık ağırlıklı, KDV hariç" accent />
        <Kpi icon={<QrCode size={18} />} label="QR → randevu dönüşümü" value={pct(k.conversion, 1)} sub={`${k.scans} okutma · ${k.qrAppts} QR randevu`} />
        <Kpi icon={<Flame size={18} />} label="Sıcak müşteri" value={String(k.hotLeads)} sub={`${k.pending} onay bekleyen · ${k.offers} teklif · 7 günde ${k.weekShowings} gösterim`} />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        {/* AI Portföy Uyarı Sistemi */}
        <Card>
          <CardHeader icon={<AlertTriangle size={16} />} title="AI Portföy Uyarı Sistemi" subtitle="Fiyat revizyonu ve soğuk müşteri radarı" right={<Badge tone="red">{price.length + cold.length} uyarı</Badge>} />
          <div className="space-y-5 p-5">
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Snowflake size={13} /> Soğuk müşteri uyandırıcı
              </div>
              {cold.length === 0 && <Empty>Yeni portföylerle eşleşen eski müşteri yok.</Empty>}
              <div className="space-y-2">
                {cold.slice(0, 4).map((c) => {
                  const agent = db.agents.find((a) => a.id === c.property.agentId)!;
                  return (
                    <div key={c.lead.id + c.property.id} className="animate-pop flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50/60 p-3">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sky-600 text-sm font-bold text-white">%{c.score}</div>
                      <div className="min-w-0 flex-1 text-sm">
                        <div className="text-slate-800">{c.message}</div>
                        <div className="mt-1 text-xs italic text-slate-500">Eski not: “{c.lead.rawNote}”</div>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => notifyAgent(agent.id, `Soğuk müşteriyi ara: ${c.lead.name}`, `${c.message} Tel: ${c.lead.phone}`)}>
                        <BellRing size={13} /> {agent.name.split(" ")[0]}&apos;e ata
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <TrendingDown size={13} /> Fiyat revizyon önerisi
              </div>
              {price.length === 0 && <Empty>Revizyon gerektiren ilan yok.</Empty>}
              <div className="space-y-2">
                {price.map((a) => (
                  <div key={a.property.id} className={cx("rounded-xl border p-3", a.severity === "yuksek" ? "border-rose-200 bg-rose-50/60" : "border-amber-200 bg-amber-50/60")}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-slate-900">
                          {a.property.neighborhood} {a.property.rooms} · {priceLabel(a.property.price, a.property.type)}
                        </div>
                        <div className="mt-0.5 text-sm text-slate-700">{a.message}</div>
                        {a.suggestedMin && (
                          <div className="mt-1 text-xs text-slate-600">
                            Emsal bazlı önerilen bant: <b>{tlShort(a.suggestedMin)} – {tlShort(a.suggestedMax!)}</b>
                          </div>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <div className={cx("text-xl font-bold", a.overPct > 0.03 ? "text-rose-600" : "text-amber-600")}>{a.overPct > 0 ? "+" : ""}{pct(a.overPct)}</div>
                        <div className="text-[10px] text-slate-500">emsale göre</div>
                      </div>
                    </div>
                    <div className="mt-2 flex gap-4 text-[11px] text-slate-500">
                      <span>{a.daysOnMarket} gün ilanda</span>
                      <span>{a.scans} QR okutma</span>
                      <span>{a.qrAppointments} QR randevu</span>
                      <span>dönüşüm {pct(a.conversion, 1)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </Card>

        <div className="space-y-5">
          {/* Danışman sıralaması */}
          <Card>
            <CardHeader icon={<Trophy size={16} />} title="Danışman performans sıralaması" subtitle="Gösterim, onay, teklif ve saha notu disiplini" />
            <div className="divide-y divide-slate-100">
              {k.leaderboard.map((r, i) => (
                <div key={r.agent.id} className="flex items-center gap-3 px-5 py-3">
                  <div className={cx("w-5 text-center text-sm font-bold", i === 0 ? "text-gold-500" : "text-slate-400")}>{i + 1}</div>
                  <Avatar agent={r.agent} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900">{r.agent.name}</div>
                    <div className="text-[11px] text-slate-500">
                      {r.completed} gösterim · {r.confirmed} onaylı · {r.offers} teklif · {r.notes} not
                      {r.pending > 0 && <span className="text-amber-600"> · {r.pending} bekleyen</span>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-navy-900">{tlShort(r.pipeline)}</div>
                    <div className="text-[10px] text-slate-500">beklenen komisyon</div>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* 7 günlük randevu yükü */}
          <Card>
            <CardHeader icon={<CalendarCheck2 size={16} />} title="Önümüzdeki 7 gün randevu yükü" subtitle="Koyu: toplam · altın: QR'dan gelen" />
            <div className="flex h-40 items-end gap-2 px-5 pb-4 pt-5">
              {k.week.map((w) => (
                <div key={w.d.toISOString()} className="flex flex-1 flex-col items-center gap-1">
                  <div className="text-[11px] font-semibold tabular-nums text-slate-700">{w.total}</div>
                  <div className="relative w-full overflow-hidden rounded-t-md bg-navy-800" style={{ height: `${(w.total / maxWeek) * 90}px` }}>
                    <div className="absolute inset-x-0 bottom-0 bg-gold-400" style={{ height: `${w.total ? (w.qr / w.total) * 100 : 0}%` }} />
                  </div>
                  <div className="text-[10px] text-slate-500">{dayLabel(w.d)}</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader icon={<Gauge size={16} />} title="Portföy sağlık tablosu" subtitle="İlanda kalma süresi, QR ilgisi ve emsal fiyat konumu" />
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2 font-medium">Daire</th>
                  <th className="px-2 py-2 font-medium">Fiyat</th>
                  <th className="px-2 py-2 text-right font-medium">Gün</th>
                  <th className="px-2 py-2 text-right font-medium">QR</th>
                  <th className="px-2 py-2 text-right font-medium">Randevu</th>
                  <th className="px-2 py-2 text-right font-medium">Emsale göre</th>
                  <th className="px-4 py-2 text-right font-medium">Kapanış ol.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.properties.map((p) => {
                  const appts = db.appointments.filter((a) => a.propertyId === p.id && a.status !== "cancelled").length;
                  const diff = p.price / p.grossM2 / p.marketPricePerM2 - 1;
                  const prob = closeProbability(p, db, new Date());
                  return (
                    <tr key={p.id} className={cx(p.isNew && daysBetween(p.listedAt, new Date()) <= 1 && "bg-emerald-50/50")}>
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          <PropertyCover seed={p.id} className="h-7 w-7 shrink-0 rounded-md" />
                          <div>
                            <div className="font-medium text-slate-900">
                              {p.neighborhood} {p.rooms} {p.isNew && <Badge tone="green">Yeni</Badge>}
                            </div>
                            <div className="text-[11px] text-slate-500">{db.agents.find((a) => a.id === p.agentId)?.name}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-2 py-2 tabular-nums text-slate-700">{p.type === "satilik" ? tlShort(p.price) : `${tlShort(p.price)}/ay`}</td>
                      <td className={cx("px-2 py-2 text-right tabular-nums", daysBetween(p.listedAt, new Date()) > 30 ? "font-semibold text-rose-600" : "text-slate-700")}>
                        {daysBetween(p.listedAt, new Date())}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-slate-700">{p.qrScans}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-slate-700">{appts}</td>
                      <td className={cx("px-2 py-2 text-right tabular-nums", diff > 0.05 ? "text-rose-600" : diff < -0.03 ? "text-emerald-600" : "text-slate-600")}>
                        {diff > 0 ? "+" : ""}
                        {pct(diff)}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <div className="ml-auto h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-navy-700" style={{ width: `${prob * 100}%` }} />
                        </div>
                        <div className="text-[10px] text-slate-500">{pct(prob)}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader icon={<Activity size={16} />} title="Canlı ofis akışı" subtitle="Tüm rollerden gelen olaylar anlık düşer" right={<Badge tone="green">● Canlı</Badge>} />
          <div className="max-h-[430px] divide-y divide-slate-100 overflow-y-auto">
            {db.activity.slice(0, 30).map((a, i) => (
              <div key={a.id} className={cx("flex gap-3 px-5 py-2.5", i === 0 && "animate-pop")}>
                <div
                  className={cx(
                    "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                    a.kind === "qr" ? "bg-sky-500" : a.kind === "randevu" ? "bg-gold-500" : a.kind === "onay" ? "bg-emerald-500" : a.kind === "uyari" ? "bg-rose-500" : a.kind === "portfoy" ? "bg-violet-500" : "bg-slate-400",
                  )}
                />
                <div className="min-w-0 flex-1 text-[13px] text-slate-700">{a.text}</div>
                <div className="shrink-0 text-[10px] text-slate-400">{relTime(a.at)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader icon={<Target size={16} />} title="Ofis takvim matrisi" subtitle="Danışman doluluğu ve tampon süreleri" />
        <div className="p-5">
          <OfficeCalendar />
        </div>
      </Card>

      <AddPropertyModal open={adding} onClose={() => setAdding(false)} />
    </div>
  );
}

function Kpi({ icon, label, value, sub, dark, accent }: { icon: React.ReactNode; label: string; value: string; sub: string; dark?: boolean; accent?: boolean }) {
  return (
    <div className={cx("rounded-2xl p-4 ring-1", dark ? "bg-navy-900 text-white ring-navy-900" : accent ? "bg-gold-400 text-navy-950 ring-gold-400" : "bg-white text-slate-900 ring-slate-200")}>
      <div className={cx("flex items-center gap-2 text-xs font-medium", dark ? "text-white/60" : accent ? "text-navy-900/70" : "text-slate-500")}>
        {icon} {label}
      </div>
      <div className="mt-2 text-[26px] font-bold tracking-tight tabular-nums">{value}</div>
      <div className={cx("text-[11px]", dark ? "text-white/50" : accent ? "text-navy-900/60" : "text-slate-500")}>{sub}</div>
    </div>
  );
}

// ── Yeni portföy (Soğuk müşteri radarını canlı tetikler) ──────
function AddPropertyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, addProperty } = useStore();
  const [f, setF] = useState({
    type: "satilik" as Property["type"], areaKey: "cigli", neighborhood: "Ataşehir", rooms: "3+1", grossM2: 135, netM2: 118, price: 5_400_000, dues: 900,
    floor: "2", buildingAge: 4, creditEligible: true, agentId: "a4", features: "Site içi, 7/24 güvenlik, Kapalı otopark, Asansör", transport: "Çiğli Tramvayı 300 m, Okullara yürüme mesafesi",
  });
  const set = (k: keyof typeof f, v: any) => setF((x) => ({ ...x, [k]: v }));
  const area = AREAS.find((a) => a.key === f.areaKey)!;

  return (
    <Modal open={open} onClose={onClose} title="Yeni portföy ekle">
      <div className="space-y-3">
        <p className="text-xs text-slate-500">Kaydedildiği anda AI, eski müşteri notlarını tarar ve eşleşenleri radara düşürür.</p>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Tür">
            <select className={inputCls} value={f.type} onChange={(e) => set("type", e.target.value)}>
              <option value="satilik">Satılık</option>
              <option value="kiralik">Kiralık</option>
            </select>
          </Field>
          <Field label="Bölge">
            <select className={inputCls} value={f.areaKey} onChange={(e) => {
              const a = AREAS.find((x) => x.key === e.target.value)!;
              setF((x) => ({ ...x, areaKey: a.key, neighborhood: a.label }));
            }}>
              {AREAS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label} ({a.district})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Semt / mahalle">
            <input className={inputCls} value={f.neighborhood} onChange={(e) => set("neighborhood", e.target.value)} />
          </Field>
          <Field label="Oda">
            <input className={inputCls} value={f.rooms} onChange={(e) => set("rooms", e.target.value)} />
          </Field>
          <Field label="Brüt / Net m²">
            <div className="flex gap-1">
              <input type="number" className={inputCls} value={f.grossM2} onChange={(e) => set("grossM2", +e.target.value)} />
              <input type="number" className={inputCls} value={f.netM2} onChange={(e) => set("netM2", +e.target.value)} />
            </div>
          </Field>
          <Field label={f.type === "satilik" ? "Fiyat (TL)" : "Kira (TL)"}>
            <input type="number" className={inputCls} value={f.price} onChange={(e) => set("price", +e.target.value)} />
          </Field>
          <Field label="Aidat">
            <input type="number" className={inputCls} value={f.dues} onChange={(e) => set("dues", +e.target.value)} />
          </Field>
          <Field label="Kat / Bina yaşı">
            <div className="flex gap-1">
              <input className={inputCls} value={f.floor} onChange={(e) => set("floor", e.target.value)} />
              <input type="number" className={inputCls} value={f.buildingAge} onChange={(e) => set("buildingAge", +e.target.value)} />
            </div>
          </Field>
          <Field label="Sorumlu danışman">
            <select className={inputCls} value={f.agentId} onChange={(e) => set("agentId", e.target.value)}>
              {db.agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
          <label className="mt-5 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.creditEligible} onChange={(e) => set("creditEligible", e.target.checked)} /> Krediye uygun
          </label>
        </div>
        <Field label="Özellikler (virgülle)">
          <input className={inputCls} value={f.features} onChange={(e) => set("features", e.target.value)} />
        </Field>
        <Field label="Ulaşım (virgülle)">
          <input className={inputCls} value={f.transport} onChange={(e) => set("transport", e.target.value)} />
        </Field>
        <Button
          className="w-full"
          onClick={() => {
            // Emsal m² fiyatı: aynı bölgedeki portföylerin ortalaması (yoksa ilanın kendisi)
            const same = db.properties.filter((p) => p.areaKey === f.areaKey && p.type === f.type);
            const market = same.length ? same.reduce((s, p) => s + p.marketPricePerM2, 0) / same.length : f.price / f.grossM2;
            addProperty({
              title: `${f.neighborhood} ${f.rooms} ${f.type === "satilik" ? "Satılık" : "Kiralık"}`,
              type: f.type, district: area.district, neighborhood: f.neighborhood, areaKey: f.areaKey, rooms: f.rooms, grossM2: f.grossM2, netM2: f.netM2,
              price: f.price, dues: f.dues, floor: f.floor, buildingAge: f.buildingAge, heating: "Doğalgaz kombi", facade: "Güney", creditEligible: f.creditEligible,
              deedStatus: "Kat mülkiyetli, iskânlı", transport: f.transport.split(",").map((x) => x.trim()).filter(Boolean),
              features: f.features.split(",").map((x) => x.trim()).filter(Boolean), agentId: f.agentId, ownerName: "Mülk sahibi", ownerPhone: "0533 000 00 00",
              marketPricePerM2: Math.round(market),
            });
            onClose();
          }}
        >
          <Plus size={15} /> Portföye ekle ve radarı çalıştır
        </Button>
      </div>
    </Modal>
  );
}
