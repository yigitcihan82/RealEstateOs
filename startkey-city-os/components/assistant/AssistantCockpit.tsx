"use client";
import {
  BellRing, Building2, Film, CalendarClock, CalendarDays, Clapperboard, Headset, Megaphone, MessageCircle, Phone, PhoneIncoming,
  Printer, QrCode, Search, Sparkles, UserPlus, Wand2,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useMemo, useState } from "react";
import { generateListing, generateReels, parseRawListing, type ListingInput } from "@/lib/ai";
import { callAI } from "@/lib/aiClient";
import { OFFICE } from "@/lib/config";
import { daysBetween, dayLabel, hm, priceLabel, relTime, tl, tlShort } from "@/lib/format";
import { areaLabel, keywordLabel, parseCriteria, topMatches } from "@/lib/matching";
import { useStore } from "@/lib/store";
import type { Lead, Property } from "@/lib/types";
import { OfficeCalendar } from "../shared/OfficeCalendar";
import { VideoStudio } from "./VideoStudio";
import { SlotPicker } from "../shared/SlotPicker";
import {
  Avatar, Badge, Button, Card, CardHeader, CopyButton, Empty, Field, Modal, PropertyCover, ScoreBar, SourceBadge, StatusBadge, Tabs, cx, inputCls,
} from "../shared/ui";

type Tab = "telefon" | "ilan" | "video" | "takvim" | "portfoy";

export function AssistantCockpit() {
  const { db } = useStore();
  const [tab, setTab] = useState<Tab>("telefon");
  const pending = db.appointments.filter((a) => a.status === "pending" || a.status === "alternative");
  const todayCount = db.appointments.filter((a) => a.status !== "cancelled" && daysBetween(new Date(), a.start) === 0).length;
  const newLeads = db.leads.filter((l) => daysBetween(l.createdAt, new Date()) <= 1).length;

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Headset size={14} /> Ofis Asistanı & Sekreterya
          </div>
          <h1 className="text-2xl font-semibold text-navy-950">Telefon & İlan Operasyon Merkezi</h1>
        </div>
        <div className="flex gap-2">
          {[
            ["Bugünkü randevu", todayCount],
            ["Onay bekleyen", pending.length],
            ["Son 24 saat yeni müşteri", newLeads],
          ].map(([l, v]) => (
            <div key={l as string} className="rounded-xl bg-white px-4 py-2 text-right ring-1 ring-slate-200">
              <div className="text-lg font-semibold text-navy-900 tabular-nums">{v}</div>
              <div className="text-[11px] text-slate-500">{l}</div>
            </div>
          ))}
        </div>
      </div>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "telefon", label: "Canlı Telefon Karşılama", icon: <PhoneIncoming size={15} /> },
          { id: "ilan", label: "İlan & Sosyal Medya Fabrikası", icon: <Megaphone size={15} /> },
          { id: "video", label: "Video Stüdyosu", icon: <Film size={15} /> },
          { id: "takvim", label: "Ortak Takvim & Trafik", icon: <CalendarDays size={15} />, count: pending.length },
          { id: "portfoy", label: "Portföy & QR Brandaları", icon: <QrCode size={15} /> },
        ]}
      />

      {tab === "telefon" && <PhoneIntake />}
      {tab === "ilan" && <ListingFactory />}
      {tab === "video" && <VideoStudio />}
      {tab === "takvim" && <TrafficControl />}
      {tab === "portfoy" && <PortfolioQR />}
    </div>
  );
}

// ── 1) Canlı Telefon Karşılama & AI Eşleştirici ───────────────
const EXAMPLES = [
  "Bornova, 3+1, max 6M, kredi kullanacak",
  "Bostanlı 2+1 kiralık, 36 bine kadar, eşyalı",
  "Karşıyaka 3+1 deniz manzaralı 12M bütçe",
  "Çiğli site içi 3+1, 6M civarı, otopark",
];

function PhoneIntake() {
  const { db, saveLead, notifyAgent, createAppointment, pushToast } = useStore();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [lead, setLead] = useState<Lead | null>(null);
  const [booking, setBooking] = useState<Property | null>(null);

  const criteria = useMemo(() => parseCriteria(note), [note]);
  const matches = useMemo(() => (note.trim().length > 3 ? topMatches(criteria, db.properties, 3) : []), [criteria, db.properties, note]);

  const ensureLead = (agentId?: string) => {
    if (lead) return lead;
    const l = saveLead({ name: name || "İsimsiz arayan", phone, rawNote: note, source: "telefon", assignedAgentId: agentId });
    setLead(l);
    return l;
  };

  const chips: string[] = [
    ...criteria.areas.map(areaLabel),
    ...criteria.rooms,
    criteria.type ? (criteria.type === "satilik" ? "Satılık" : "Kiralık") : "",
    criteria.maxPrice ? `max ${tlShort(criteria.maxPrice)}` : "",
    criteria.credit ? "Kredi kullanacak" : "",
    criteria.cash ? "Peşin" : "",
    criteria.minM2 ? `${criteria.minM2}+ m²` : "",
    ...criteria.keywords.map(keywordLabel),
  ].filter(Boolean);

  const reset = () => {
    setName("");
    setPhone("");
    setNote("");
    setLead(null);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[420px_1fr]">
      <Card>
        <CardHeader icon={<Phone size={16} />} title="Gelen arama" subtitle="Telefonda konuşurken anahtar kelimeleri yazın" right={<Badge tone="green">● Hat açık</Badge>} />
        <div className="space-y-3 p-5">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Arayan">
              <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ad Soyad" />
            </Field>
            <Field label="Telefon">
              <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05xx…" />
            </Field>
          </div>
          <Field label="Müşterinin ağzından çıkanlar">
            <textarea
              className={cx(inputCls, "min-h-[110px] font-medium")}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setLead(null);
              }}
              placeholder='Örn: "Bornova, 3+1, max 6M, kredi kullanacak"'
              autoFocus
            />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => setNote(ex)} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-200">
                {ex}
              </button>
            ))}
          </div>
          {chips.length > 0 && (
            <div className="rounded-xl bg-navy-50 p-3">
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-navy-700">
                <Sparkles size={12} /> AI'ın anladığı kriterler
              </div>
              <div className="flex flex-wrap gap-1">
                {chips.map((c) => (
                  <Badge key={c} tone="navy">
                    {c}
                  </Badge>
                ))}
              </div>
            </div>
          )}
          <div className="flex gap-2">
            <Button
              variant="primary"
              disabled={!note.trim() || !!lead}
              onClick={() => {
                ensureLead(matches[0]?.property.agentId);
                pushToast({ title: "Müşteri kartı oluşturuldu", body: `${name || "İsimsiz arayan"} — sıcak müşteri`, tone: "success" });
              }}
            >
              <UserPlus size={15} /> {lead ? "Kart kaydedildi" : "Müşteri kartını kaydet"}
            </Button>
            <Button variant="ghost" onClick={reset}>
              Yeni arama
            </Button>
          </div>
          {lead && (
            <div className="animate-pop rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              <div className="font-semibold">Müşteri kartı: {lead.name}</div>
              <div className="mt-0.5 text-emerald-800">
                {lead.phone || "telefon yok"} · Sıcak müşteri · {relTime(lead.createdAt)}
              </div>
              <div className="mt-1 italic text-emerald-700">“{lead.rawNote}”</div>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <CardHeader icon={<Search size={16} />} title="Portföydeki en uygun 3 daire" subtitle="Bölge, oda, bütçe, kredi ve özelliklere göre puanlanır" />
        <div className="space-y-3 p-5">
          {matches.length === 0 && <Empty>Arayanın kriterlerini yazdıkça eşleşen daireler burada anında belirir.</Empty>}
          {matches.map((m, i) => {
            const agent = db.agents.find((a) => a.id === m.property.agentId)!;
            const p = m.property;
            return (
              <div key={p.id} className="animate-pop rounded-2xl border border-slate-200 p-3">
                <div className="flex gap-3">
                  <PropertyCover seed={p.id} className="grid h-20 w-24 shrink-0 place-items-center rounded-xl text-white">
                    <div className="relative text-center">
                      <div className="text-xl font-bold">#{i + 1}</div>
                      <div className="text-[10px] opacity-80">%{m.score}</div>
                    </div>
                  </PropertyCover>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{p.title}</div>
                        <div className="text-xs text-slate-500">
                          {p.neighborhood}, {p.district} · {p.grossM2} m² · {p.floor}. kat · {p.buildingAge === 0 ? "sıfır bina" : `${p.buildingAge} yaş`}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-semibold text-navy-900">{priceLabel(p.price, p.type)}</div>
                        <div className="text-[11px] text-slate-500">uyum %{m.score}</div>
                      </div>
                    </div>
                    <div className="mt-1.5">
                      <ScoreBar value={m.score} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1">
                      {m.reasons.map((r) => (
                        <Badge key={r} tone="green">
                          ✓ {r}
                        </Badge>
                      ))}
                      {m.warnings.map((r) => (
                        <Badge key={r} tone="amber">
                          ! {r}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                  <Avatar agent={agent} size={26} />
                  <span className="text-xs text-slate-600">{agent.name}</span>
                  <div className="ml-auto flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const l = ensureLead(agent.id);
                        notifyAgent(agent.id, `Telefon müşterisi: ${l.name}`, `${p.neighborhood} ${p.rooms} ile %${m.score} eşleşti. Not: "${note}". Tel: ${phone || "—"}`);
                      }}
                    >
                      <BellRing size={13} /> Sistem bildirimi
                    </Button>
                    <a
                      href={`https://wa.me/90${agent.phone.replace(/\D/g, "").replace(/^0/, "")}?text=${encodeURIComponent(
                        `Merhaba ${agent.name.split(" ")[0]}, ofisi arayan ${name || "bir müşteri"} (${phone || "tel yok"}) ${p.neighborhood} ${p.rooms} (${priceLabel(p.price, p.type)}) ilanınla %${m.score} eşleşti. Not: ${note}`,
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => ensureLead(agent.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
                    >
                      <MessageCircle size={13} /> WhatsApp
                    </a>
                    <Button size="sm" onClick={() => setBooking(p)}>
                      <CalendarClock size={13} /> Randevu ver
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Modal open={!!booking} onClose={() => setBooking(null)} title={booking ? `Randevu · ${booking.neighborhood} ${booking.rooms}` : ""}>
        {booking && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Telefondaki müşteriye yalnızca gerçekten boş saatleri okuyun. Seçilen saat danışmana <b>ön rezervasyon</b> olarak düşer.
            </p>
            <SlotPicker
              property={booking}
              onPick={(agent, start, isBackup) => {
                const l = ensureLead(agent.id);
                const r = createAppointment({
                  propertyId: booking.id, agentId: agent.id, customerName: l.name, customerPhone: l.phone || phone,
                  start, source: "sekreterya", isBackupAgent: isBackup, leadId: l.id,
                });
                if (r.ok) setBooking(null);
                else pushToast({ title: "Çakışma engellendi", body: r.error, tone: "warning" });
              }}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}

// ── 2) Tek Tıkla İlan & Sosyal Medya Fabrikası ────────────────
const toInput = (p: Property): ListingInput => ({
  type: p.type, district: p.district, neighborhood: p.neighborhood, rooms: p.rooms, grossM2: p.grossM2, netM2: p.netM2, price: p.price,
  dues: p.dues, floor: p.floor, buildingAge: p.buildingAge, heating: p.heating, facade: p.facade, view: p.view, creditEligible: p.creditEligible,
  deedStatus: p.deedStatus, features: p.features, transport: p.transport, furnished: p.furnished,
});

function ListingFactory() {
  const { db } = useStore();
  const [pid, setPid] = useState(db.properties[0].id);
  const [form, setForm] = useState<ListingInput>(() => toInput(db.properties[0]));
  const [raw, setRaw] = useState("");
  const [listing, setListing] = useState<{ title: string; body: string } | null>(null);
  const [reels, setReels] = useState<ReturnType<typeof generateReels> | null>(null);
  const [aiText, setAiText] = useState<{ listing?: string; reels?: string }>({});
  const [busy, setBusy] = useState<"" | "listing" | "reels">("");

  useEffect(() => {
    const p = db.properties.find((x) => x.id === pid);
    if (p) setForm(toInput(p));
    setListing(null);
    setReels(null);
    setAiText({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid]);

  const set = <K extends keyof ListingInput>(k: K, v: ListingInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  const run = async (kind: "listing" | "reels") => {
    setBusy(kind);
    const [ai] = await Promise.all([callAI(kind, { property: form }), new Promise((r) => setTimeout(r, 500))]);
    if (kind === "listing") setListing(generateListing(form));
    else setReels(generateReels(form));
    setAiText((x) => ({ ...x, [kind]: ai ?? undefined }));
    setBusy("");
  };

  const reelsText = reels
    ? [
        "KANCA ALTERNATİFLERİ",
        ...reels.hooks.map((h, i) => `${i + 1}. ${h}`),
        "",
        "15 SN SENARYO",
        ...reels.script.map((s) => `[${s.t}] Çekim: ${s.shot}\n  Ekran: ${s.text}\n  Ses: ${s.voice}`),
        "",
        `Müzik: ${reels.music}`,
        "",
        "AÇIKLAMA",
        reels.caption,
        reels.tags.join(" "),
      ].join("\n")
    : "";

  return (
    <div className="grid gap-5 xl:grid-cols-[440px_1fr]">
      <Card>
        <CardHeader icon={<Wand2 size={16} />} title="Ham daire bilgisi" subtitle="Portföyden seçin ya da ham notu yapıştırın" />
        <div className="space-y-3 p-5">
          <Field label="Portföyden doldur">
            <select className={inputCls} value={pid} onChange={(e) => setPid(e.target.value)}>
              {db.properties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.neighborhood} {p.rooms} — {priceLabel(p.price, p.type)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="…veya ham not yapıştırın">
            <div className="flex gap-2">
              <textarea
                className={cx(inputCls, "min-h-[60px]")}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                placeholder="bostanlı 3+1 145m2 130m2 11.9M 4. kat 8 yaş asansör otopark doğalgaz güney deniz"
              />
              <Button variant="secondary" disabled={!raw.trim()} onClick={() => setForm((f) => ({ ...f, ...parseRawListing(raw) }))}>
                Ayrıştır
              </Button>
            </div>
          </Field>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Tür">
              <select className={inputCls} value={form.type} onChange={(e) => set("type", e.target.value as ListingInput["type"])}>
                <option value="satilik">Satılık</option>
                <option value="kiralik">Kiralık</option>
              </select>
            </Field>
            <Field label="İlçe">
              <input className={inputCls} value={form.district} onChange={(e) => set("district", e.target.value)} />
            </Field>
            <Field label="Semt">
              <input className={inputCls} value={form.neighborhood} onChange={(e) => set("neighborhood", e.target.value)} />
            </Field>
            <Field label="Oda">
              <input className={inputCls} value={form.rooms} onChange={(e) => set("rooms", e.target.value)} />
            </Field>
            <Field label="Brüt m²">
              <input type="number" className={inputCls} value={form.grossM2} onChange={(e) => set("grossM2", +e.target.value)} />
            </Field>
            <Field label="Net m²">
              <input type="number" className={inputCls} value={form.netM2} onChange={(e) => set("netM2", +e.target.value)} />
            </Field>
            <Field label={form.type === "kiralik" ? "Kira (TL)" : "Fiyat (TL)"}>
              <input type="number" className={inputCls} value={form.price} onChange={(e) => set("price", +e.target.value)} />
            </Field>
            <Field label="Aidat">
              <input type="number" className={inputCls} value={form.dues} onChange={(e) => set("dues", +e.target.value)} />
            </Field>
            <Field label="Kat">
              <input className={inputCls} value={form.floor} onChange={(e) => set("floor", e.target.value)} />
            </Field>
            <Field label="Bina yaşı">
              <input type="number" className={inputCls} value={form.buildingAge} onChange={(e) => set("buildingAge", +e.target.value)} />
            </Field>
            <Field label="Cephe">
              <input className={inputCls} value={form.facade} onChange={(e) => set("facade", e.target.value)} />
            </Field>
            <Field label="Manzara">
              <input className={inputCls} value={form.view ?? ""} onChange={(e) => set("view", e.target.value || undefined)} />
            </Field>
          </div>
          <Field label="Özellikler (virgülle)">
            <input className={inputCls} value={form.features.join(", ")} onChange={(e) => set("features", e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} />
          </Field>
          <Field label="Ulaşım (virgülle)">
            <input className={inputCls} value={form.transport.join(", ")} onChange={(e) => set("transport", e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} />
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Tapu">
              <input className={inputCls} value={form.deedStatus} onChange={(e) => set("deedStatus", e.target.value)} />
            </Field>
            <label className="mt-5 flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={form.creditEligible} onChange={(e) => set("creditEligible", e.target.checked)} /> Krediye uygun
            </label>
          </div>
          <div className="flex gap-2 pt-1">
            <Button className="flex-1" onClick={() => run("listing")} disabled={!!busy}>
              <Sparkles size={15} /> {busy === "listing" ? "Yazılıyor…" : "İlan metni üret"}
            </Button>
            <Button variant="accent" className="flex-1" onClick={() => run("reels")} disabled={!!busy}>
              <Clapperboard size={15} /> {busy === "reels" ? "Yazılıyor…" : "Reels senaryosu üret"}
            </Button>
          </div>
        </div>
      </Card>

      <div className="space-y-5">
        <Card>
          <CardHeader
            icon={<Building2 size={16} />}
            title="Sahibinden / Hepsiemlak ilanı"
            subtitle="SEO uyumlu başlık + bölümlü açıklama"
            right={listing && <CopyButton text={aiText.listing ?? `${listing.title}\n\n${listing.body}`} />}
          />
          <div className="p-5">
            {!listing ? (
              <Empty>Soldan &quot;İlan metni üret&quot;e basın.</Empty>
            ) : aiText.listing ? (
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">{aiText.listing}</pre>
            ) : (
              <div className="animate-pop">
                <div className="rounded-lg bg-navy-50 px-3 py-2 text-sm font-semibold text-navy-900">{listing.title}</div>
                <div className="mt-1 text-[11px] text-slate-400">{listing.title.length} karakter (Sahibinden sınırı: 70)</div>
                <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">{listing.body}</pre>
              </div>
            )}
          </div>
        </Card>
        <Card>
          <CardHeader
            icon={<Clapperboard size={16} />}
            title="Instagram Reels / Story · 15 sn"
            subtitle="Kanca metinleri, sahne planı, açıklama ve hashtagler"
            right={reels && <CopyButton text={aiText.reels ?? reelsText} />}
          />
          <div className="p-5">
            {!reels ? (
              <Empty>Soldan &quot;Reels senaryosu üret&quot;e basın.</Empty>
            ) : aiText.reels ? (
              <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-800">{aiText.reels}</pre>
            ) : (
              <div className="animate-pop space-y-4">
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-slate-500">KANCA (HOOK) ALTERNATİFLERİ</div>
                  <div className="grid gap-2 md:grid-cols-3">
                    {reels.hooks.map((h, i) => (
                      <div key={i} className="rounded-xl bg-navy-900 p-3 text-sm font-medium text-white">
                        <span className="text-gold-300">#{i + 1}</span> {h}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="grid gap-2 md:grid-cols-4">
                  {reels.script.map((s) => (
                    <div key={s.t} className="rounded-xl border border-slate-200 p-3 text-xs">
                      <div className="font-semibold text-navy-900">{s.t}</div>
                      <div className="mt-1 text-slate-500">🎥 {s.shot}</div>
                      <div className="mt-1.5 rounded bg-slate-100 px-1.5 py-1 font-semibold text-slate-800">{s.text}</div>
                      <div className="mt-1.5 italic text-slate-600">🎙 {s.voice}</div>
                    </div>
                  ))}
                </div>
                <div className="rounded-xl bg-slate-50 p-3 text-sm">
                  <div className="whitespace-pre-line text-slate-800">{reels.caption}</div>
                  <div className="mt-1 text-sky-700">{reels.tags.join(" ")}</div>
                  <div className="mt-2 text-xs text-slate-500">🎵 {reels.music}</div>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ── 3) Ortak Takvim & Randevu Trafik Kontrolü ─────────────────
function TrafficControl() {
  const { db, acceptAlternative, cancelAppointment, notifyAgent } = useStore();
  const waiting = db.appointments
    .filter((a) => a.status === "pending" || a.status === "alternative")
    .sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const latest = [...db.appointments].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))[0];

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader icon={<CalendarDays size={16} />} title="Ofis ortak takvimi" subtitle="Tüm danışmanlar tek matriste · taralı alanlar yol/tampon süresi" />
        <div className="p-5">
          <OfficeCalendar highlightId={latest?.id} />
        </div>
      </Card>
      <Card>
        <CardHeader icon={<CalendarClock size={16} />} title="Onay bekleyen randevular" subtitle="QR ve sekreterya ön rezervasyonları · alternatif saat önerileri" right={<Badge tone="amber">{waiting.length} bekliyor</Badge>} />
        <div className="divide-y divide-slate-100">
          {waiting.length === 0 && <div className="p-5"><Empty>Bekleyen randevu yok.</Empty></div>}
          {waiting.map((a) => {
            const p = db.properties.find((x) => x.id === a.propertyId)!;
            const agent = db.agents.find((x) => x.id === a.agentId)!;
            return (
              <div key={a.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <div className="w-28 text-sm">
                  <div className="font-semibold text-navy-900">{dayLabel(a.start)}</div>
                  <div className="text-slate-500 tabular-nums">
                    {hm(a.start)}
                    {a.status === "alternative" && a.proposedStart && <span className="text-violet-700"> → {dayLabel(a.proposedStart)} {hm(a.proposedStart)}</span>}
                  </div>
                </div>
                <div className="min-w-[180px] flex-1">
                  <div className="text-sm font-medium text-slate-900">
                    {p.neighborhood} {p.rooms} · {a.customerName}
                  </div>
                  <div className="text-xs text-slate-500">
                    {a.customerPhone} · oluşturuldu {relTime(a.createdAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Avatar agent={agent} size={26} />
                  <span className="text-xs text-slate-600">{agent.name}</span>
                  {a.isBackupAgent && <Badge tone="violet">Nöbetçi</Badge>}
                </div>
                <SourceBadge source={a.source} />
                <StatusBadge status={a.status} />
                <div className="flex gap-1.5">
                  {a.status === "alternative" ? (
                    <Button size="sm" variant="success" onClick={() => acceptAlternative(a.id)}>
                      Müşteri kabul etti
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => notifyAgent(agent.id, "Onay hatırlatması", `${p.neighborhood} ${p.rooms} · ${dayLabel(a.start)} ${hm(a.start)} · ${a.customerName} onayınızı bekliyor.`, "onay")}>
                      <BellRing size={13} /> Hatırlat
                    </Button>
                  )}
                  <Button size="sm" variant="danger" onClick={() => cancelAppointment(a.id)}>
                    İptal
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

// ── 4) Portföy & QR Brandaları ────────────────────────────────
function PortfolioQR() {
  const { db } = useStore();
  const [print, setPrint] = useState<Property | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {db.properties.map((p) => {
          const agent = db.agents.find((a) => a.id === p.agentId)!;
          const qrAppts = db.appointments.filter((a) => a.propertyId === p.id && a.source === "qr" && a.status !== "cancelled").length;
          return (
            <Card key={p.id} className="overflow-hidden">
              <div className="flex gap-3 p-4">
                <div className="rounded-xl bg-white p-1.5 ring-1 ring-slate-200">
                  <QRCodeSVG value={`${origin}/qr/${p.id}`} size={88} fgColor="#0d1f3d" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <Badge tone={p.type === "satilik" ? "amber" : "blue"}>{p.type === "satilik" ? "Satılık" : "Kiralık"}</Badge>
                    {p.isNew && <Badge tone="green">Yeni</Badge>}
                  </div>
                  <div className="mt-1 truncate font-semibold text-slate-900">{p.neighborhood} {p.rooms}</div>
                  <div className="text-sm text-navy-900">{priceLabel(p.price, p.type)}</div>
                  <div className="mt-1 text-[11px] text-slate-500">
                    {p.qrScans} okutma · {qrAppts} QR randevu · {daysBetween(p.listedAt, new Date())} gün
                  </div>
                  <div className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                    <Avatar agent={agent} size={16} /> {agent.name}
                  </div>
                </div>
              </div>
              <div className="flex border-t border-slate-100">
                <a href={`/qr/${p.id}`} target="_blank" className="flex-1 py-2 text-center text-xs font-medium text-slate-600 hover:bg-slate-50">
                  QR sayfasını aç
                </a>
                <button onClick={() => setPrint(p)} className="flex flex-1 items-center justify-center gap-1 border-l border-slate-100 py-2 text-xs font-medium text-navy-900 hover:bg-slate-50">
                  <Printer size={13} /> Branda tasarımı
                </button>
              </div>
            </Card>
          );
        })}
      </div>
      <Modal open={!!print} onClose={() => setPrint(null)} title="Branda baskı önizlemesi" wide>
        {print && (
          <div className="space-y-3">
            <div className="print-area mx-auto aspect-[3/2] w-full overflow-hidden rounded-xl bg-navy-900 p-8 text-white">
              <div className="flex h-full items-center gap-8">
                <div className="flex-1">
                  <div className="text-sm font-semibold tracking-[0.3em] text-gold-300">{OFFICE.name.toUpperCase()}</div>
                  <div className="mt-2 text-6xl font-black tracking-tight">{print.type === "satilik" ? "SATILIK" : "KİRALIK"}</div>
                  <div className="mt-2 text-2xl font-semibold">
                    {print.rooms} · {print.grossM2} m²
                  </div>
                  <div className="mt-6 text-xl">
                    Fiyat, aidat, kredi… <span className="text-gold-300">QR&apos;ı okut, sor, hemen randevu al.</span>
                  </div>
                  <div className="mt-4 text-3xl font-bold">{OFFICE.phone}</div>
                </div>
                <div className="rounded-2xl bg-white p-4">
                  <QRCodeSVG value={`${origin}/qr/${print.id}`} size={210} fgColor="#0d1f3d" />
                  <div className="mt-2 text-center text-sm font-bold text-navy-900">7/24 AI ASİSTAN</div>
                </div>
              </div>
            </div>
            <div className="no-print flex items-center justify-between text-xs text-slate-500">
              <span>QR adresi: {origin}/qr/{print.id} — canlıya alınınca ofis alan adınızla değişir.</span>
              <Button onClick={() => window.print()}>
                <Printer size={14} /> Yazdır / PDF
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
