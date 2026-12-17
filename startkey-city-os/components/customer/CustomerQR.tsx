"use client";
import { BadgeCheck, Bot, CalendarCheck2, CalendarClock, Check, Clock, MapPin, Phone, QrCode, Send, ShieldCheck, Sparkles } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { answerQuestion, detectIntents, welcomeMessage } from "@/lib/ai";
import { callAI } from "@/lib/aiClient";
import { OFFICE } from "@/lib/config";
import { dateLong, dayLabel, hm, loc, priceLabel, tl } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Agent, Property } from "@/lib/types";
import { SlotPicker } from "../shared/SlotPicker";
import { Avatar, Badge, PropertyCover, cx, inputCls } from "../shared/ui";

type Msg =
  | { id: string; from: "bot" | "user"; text: string }
  | { id: string; from: "bot"; widget: "slots" }
  | { id: string; from: "bot"; widget: "contact"; agent: Agent; start: string; isBackup: boolean }
  | { id: string; from: "bot"; widget: "done"; appointmentId: string };

const QUICK = ["Fiyatı nedir?", "Krediye uygun mu?", "Aidat ne kadar?", "Ulaşım nasıl?", "Tapu durumu?", "Bina kaç yaşında?"];
let mid = 0;
const nid = () => `m${++mid}`;

/** Müşterinin telefonunda açılan QR asistanı (mobil öncelikli) */
export function CustomerApp({ property, standalone }: { property: Property; standalone?: boolean }) {
  const { db, recordScan, createAppointment } = useStore();
  const agent = db.agents.find((a) => a.id === property.agentId)!;
  const scanned = useRef(false);
  const [messages, setMessages] = useState<Msg[]>(() => [{ id: nid(), from: "bot", text: welcomeMessage(property, agent) }]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const bookingOpen = messages.some((m) => "widget" in m && m.widget === "slots");
  const booked = messages.some((m) => "widget" in m && m.widget === "done");

  useEffect(() => {
    if (scanned.current) return;
    scanned.current = true;
    recordScan(property.id);
  }, [property.id, recordScan]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, typing]);

  const openBooking = () => {
    setMessages((m) => [
      ...m.filter((x) => !("widget" in x && (x.widget === "slots" || x.widget === "contact"))),
      { id: nid(), from: "bot", text: "Danışman takvimini kontrol ettim. Yalnızca gerçekten boş olan saatleri gösteriyorum:" },
      { id: nid(), from: "bot", widget: "slots" },
    ]);
  };

  const ask = async (q: string) => {
    if (!q.trim()) return;
    setMessages((m) => [...m, { id: nid(), from: "user", text: q }]);
    setInput("");
    setTyping(true);
    const wantsBooking = detectIntents(q).includes("visit");
    const history = messages.filter((m): m is Extract<Msg, { text: string }> => "text" in m).map((m) => ({ from: m.from, text: m.text }));
    const [ai] = await Promise.all([
      callAI("chat", { property, agent: { name: agent.name }, history, question: q }),
      new Promise((r) => setTimeout(r, 650)),
    ]);
    const text = ai ?? answerQuestion(property, agent, q).text;
    setTyping(false);
    setMessages((m) => [...m, { id: nid(), from: "bot", text }]);
    if (wantsBooking && !booked) setTimeout(openBooking, 300);
  };

  const pickSlot = (a: Agent, start: Date, isBackup: boolean) => {
    setMessages((m) => [
      ...m.filter((x) => !("widget" in x && (x.widget === "slots" || x.widget === "contact"))),
      { id: nid(), from: "user", text: `${dayLabel(start)} ${hm(start)} uygun` },
      { id: nid(), from: "bot", widget: "contact", agent: a, start: start.toISOString(), isBackup },
    ]);
  };

  return (
    <div className={cx("flex h-full flex-col bg-slate-50", standalone && "min-h-dvh")}>
      {/* Daire başlığı */}
      <PropertyCover seed={property.id} className={cx("shrink-0 px-4 pb-4 text-white", standalone ? "pt-5" : "pt-9")}>
        <div className="relative">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-gold-300">
              <QrCode size={13} /> {OFFICE.name.toUpperCase()} · AKILLI BRANDA
            </div>
            <Badge tone={property.type === "satilik" ? "amber" : "blue"}>{property.type === "satilik" ? "Satılık" : "Kiralık"}</Badge>
          </div>
          <h1 className="mt-3 text-lg font-semibold leading-tight">{property.title}</h1>
          <div className="mt-1 flex items-center gap-1 text-xs text-white/70">
            <MapPin size={12} /> {property.neighborhood}, {property.district} / İzmir
          </div>
          <div className="mt-3 text-2xl font-bold tracking-tight">{priceLabel(property.price, property.type)}</div>
          <div className="mt-3 grid grid-cols-4 gap-1.5 text-center text-[11px]">
            {[
              [`${property.grossM2} m²`, "brüt"],
              [property.rooms, "oda"],
              [`${property.floor}. kat`, `${property.buildingAge === 0 ? "sıfır" : property.buildingAge + " yaş"}`],
              [property.dues ? tl(property.dues) : "—", "aidat"],
            ].map(([a, b]) => (
              <div key={b} className="rounded-lg bg-white/10 px-1 py-1.5 backdrop-blur">
                <div className="font-semibold">{a}</div>
                <div className="text-white/60">{b}</div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-1">
            {property.type === "satilik" && (
              <span className={cx("rounded-full px-2 py-0.5 text-[10px] font-medium", property.creditEligible ? "bg-emerald-400/20 text-emerald-200" : "bg-white/10 text-white/70")}>
                {property.creditEligible ? "✓ Krediye uygun" : "Peşin satış"}
              </span>
            )}
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/80">{property.facade} cephe</span>
            {property.view && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-white/80">{property.view}</span>}
          </div>
        </div>
      </PropertyCover>

      {/* Sohbet */}
      <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-2.5 overflow-y-auto px-3 py-4">
        {messages.map((m) => {
          if ("text" in m) {
            return (
              <div key={m.id} className={cx("flex animate-pop", m.from === "user" ? "justify-end" : "justify-start gap-2")}>
                {m.from === "bot" && (
                  <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-navy-900 text-gold-300">
                    <Sparkles size={13} />
                  </div>
                )}
                <div
                  className={cx(
                    "max-w-[82%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed",
                    m.from === "user" ? "rounded-br-md bg-navy-900 text-white" : "rounded-bl-md bg-white text-slate-800 shadow-sm ring-1 ring-slate-100",
                  )}
                >
                  {m.text}
                </div>
              </div>
            );
          }
          if (m.widget === "slots") {
            return (
              <div key={m.id} className="animate-pop rounded-2xl bg-white p-3 shadow-sm ring-1 ring-slate-100">
                <div className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-navy-900">
                  <CalendarClock size={15} /> Yerinde görme randevusu
                </div>
                <SlotPicker property={property} onPick={pickSlot} compact />
              </div>
            );
          }
          if (m.widget === "contact") {
            return <ContactCard key={m.id} msg={m} property={property} onBack={openBooking} onDone={(id) =>
              setMessages((x) => [...x.filter((y) => y.id !== m.id), { id: nid(), from: "bot", widget: "done", appointmentId: id }])
            } onError={(err) =>
              setMessages((x) => [...x.filter((y) => y.id !== m.id), { id: nid(), from: "bot", text: err }, { id: nid(), from: "bot", widget: "slots" }])
            } createAppointment={createAppointment} />;
          }
          return <DoneCard key={m.id} appointmentId={m.appointmentId} />;
        })}
        {typing && (
          <div className="flex items-center gap-2 pl-9 text-xs text-slate-400">
            <span className="inline-flex gap-0.5">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:120ms]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-slate-400 [animation-delay:240ms]" />
            </span>
            Asistan yazıyor
          </div>
        )}
      </div>

      {/* Giriş */}
      <div className="shrink-0 border-t border-slate-200 bg-white px-3 pb-3 pt-2">
        <div className="scrollbar-thin -mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {!booked && !bookingOpen && (
            <button onClick={openBooking} className="flex shrink-0 items-center gap-1 rounded-full bg-gold-400 px-3 py-1.5 text-xs font-semibold text-navy-950">
              <CalendarCheck2 size={13} /> Hemen Randevu Al
            </button>
          )}
          {QUICK.map((q) => (
            <button key={q} onClick={() => ask(q)} className="shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-700 hover:bg-slate-200">
              {q}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="flex items-center gap-2"
        >
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Daire hakkında bir şey sorun…" className={cx(inputCls, "rounded-full")} />
          <button className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-navy-900 text-white disabled:opacity-40" disabled={!input.trim()} aria-label="Gönder">
            <Send size={16} />
          </button>
        </form>
        <div className="mt-1.5 flex items-center justify-center gap-1 text-[10px] text-slate-400">
          <Bot size={11} /> {OFFICE.name} yapay zekâ asistanı · Sorumlu danışman: {agent.name}
        </div>
      </div>
    </div>
  );
}

function ContactCard({
  msg, property, onBack, onDone, onError, createAppointment,
}: {
  msg: Extract<Msg, { widget: "contact" }>;
  property: Property;
  onBack: () => void;
  onDone: (id: string) => void;
  onError: (e: string) => void;
  createAppointment: ReturnType<typeof useStore>["createAppointment"];
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [kvkk, setKvkk] = useState(false);
  const valid = name.trim().length >= 2 && phone.replace(/\D/g, "").length >= 10 && kvkk;
  const start = new Date(msg.start);
  return (
    <div className="animate-pop rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-slate-100">
      <div className="flex items-center gap-2.5">
        <Avatar agent={msg.agent} size={34} />
        <div className="text-sm">
          <div className="font-semibold text-navy-900">
            {dayLabel(start)}, {hm(start)}
          </div>
          <div className="text-xs text-slate-500">
            {msg.agent.name}
            {msg.isBackup && " · nöbetçi danışman"}
          </div>
        </div>
        <button onClick={onBack} className="ml-auto text-xs text-slate-500 underline">
          Değiştir
        </button>
      </div>
      <div className="mt-3 space-y-2">
        <input className={inputCls} placeholder="Adınız Soyadınız" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={inputCls} placeholder="Cep telefonu (05xx xxx xx xx)" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <label className="flex items-start gap-2 text-[11px] leading-snug text-slate-500">
          <input type="checkbox" checked={kvkk} onChange={(e) => setKvkk(e.target.checked)} className="mt-0.5" />
          Kişisel verilerimin yalnızca bu randevunun planlanması amacıyla işlenmesini ve danışmanın benimle iletişime geçmesini kabul ediyorum (KVKK aydınlatma metni).
        </label>
        <button
          disabled={!valid}
          onClick={() => {
            const r = createAppointment({
              propertyId: property.id, agentId: msg.agent.id, customerName: name.trim(), customerPhone: phone.trim(),
              start, source: "qr", isBackupAgent: msg.isBackup,
            });
            if (r.ok) onDone(r.value.id);
            else onError(r.error);
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-navy-900 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        >
          <ShieldCheck size={15} /> Ön Rezervasyonu Oluştur
        </button>
      </div>
    </div>
  );
}

function DoneCard({ appointmentId }: { appointmentId: string }) {
  const { db } = useStore();
  const a = db.appointments.find((x) => x.id === appointmentId);
  const agent = db.agents.find((x) => x.id === a?.agentId);
  const p = db.properties.find((x) => x.id === a?.propertyId);
  if (!a || !agent || !p) return null;
  const confirmed = a.status === "confirmed";
  const alt = a.status === "alternative";
  return (
    <div className={cx("animate-pop rounded-2xl p-4 text-white shadow-lg", confirmed ? "bg-emerald-700" : "bg-navy-900")}>
      <div className="flex items-center gap-2 text-sm font-semibold">
        {confirmed ? <BadgeCheck size={18} className="text-emerald-200" /> : <Check size={18} className="text-gold-300" />}
        {confirmed ? "Randevunuz onaylandı" : alt ? "Danışmanınız yeni bir saat önerdi" : "Ön rezervasyonunuz alındı"}
      </div>
      <div className="mt-2 text-[13px] leading-relaxed text-white/85">
        {dateLong(alt && a.proposedStart ? a.proposedStart : a.start)}, saat <b>{hm(alt && a.proposedStart ? a.proposedStart : a.start)}</b> — {loc(p.neighborhood)}ki {p.rooms} daire.
        <br />
        {confirmed
          ? `${agent.name} sizi dairenin önünde karşılayacak.`
          : alt
            ? "Ofisimiz kısa süre içinde sizi arayıp teyit alacak."
            : `${agent.name} onayladığında SMS ile bilgilendirileceksiniz.`}
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-white/10 p-2 text-xs">
        <Avatar agent={agent} size={28} />
        <div>
          <div className="font-medium">{agent.name}</div>
          <div className="text-white/60">{agent.title}</div>
        </div>
        <a href={`tel:${agent.phone.replace(/\s/g, "")}`} className="ml-auto grid h-8 w-8 place-items-center rounded-full bg-white/15">
          <Phone size={14} />
        </a>
      </div>
      {!confirmed && (
        <div className="mt-2 flex items-center gap-1 text-[10px] text-white/50">
          <Clock size={11} /> Durum canlı güncellenir
        </div>
      )}
    </div>
  );
}

/** Demo kabuğu: sol tarafta QR simülatörü, sağda telefon çerçevesi */
export function CustomerQR() {
  const { db } = useStore();
  const [pid, setPid] = useState(db.properties[0]?.id);
  const property = useMemo(() => db.properties.find((p) => p.id === pid) ?? db.properties[0], [db.properties, pid]);
  if (!property) return null;

  return (
    <div className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1fr_400px]">
      <div className="space-y-4">
        <div className="rounded-2xl bg-navy-900 p-5 text-white">
          <div className="flex items-center gap-2 text-gold-300">
            <QrCode size={18} /> <span className="text-sm font-semibold">QR Branda Simülatörü</span>
          </div>
          <p className="mt-2 text-sm text-white/70">
            Gerçekte müşteri, balkondaki brandada yer alan daireye özel QR kodu okutur ve sağdaki ekran telefonunda açılır. Demoda okutulan brandayı aşağıdan seçin. Alınan randevu, rol değiştirdiğinizde Asistan, Danışman ve Müdür ekranlarına anında yansır.
          </p>
          <div className="mt-3 rounded-xl bg-white/5 p-3 text-xs text-white/70">
            <b className="text-gold-300">Demo ipucu:</b> <i>Bostanlı 3+1</i> brandasını okutup <b>Yarın</b>&apos;ı seçin. Selin Hanım yarın tamamen dolu olduğu için sistem nöbetçi danışmanı (round-robin) önerecek.
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {db.properties.filter((p) => p.status === "aktif").map((p) => (
            <button
              key={p.id}
              onClick={() => setPid(p.id)}
              className={cx(
                "flex items-center gap-3 rounded-xl border bg-white p-2.5 text-left transition",
                p.id === property.id ? "border-navy-900 ring-2 ring-navy-900/10" : "border-slate-200 hover:border-slate-300",
              )}
            >
              <PropertyCover seed={p.id} className="grid h-12 w-12 shrink-0 place-items-center rounded-lg text-white">
                <QrCode size={18} className="relative" />
              </PropertyCover>
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-slate-900">{p.neighborhood} {p.rooms}</div>
                <div className="text-xs text-slate-500">
                  {priceLabel(p.price, p.type)} · {p.qrScans} okutma
                </div>
              </div>
              {p.isNew && <Badge tone="green" className="ml-auto">Yeni</Badge>}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto w-full max-w-[400px]">
        <div className="rounded-[2.6rem] bg-navy-950 p-3 shadow-2xl ring-1 ring-black/10">
          <div className="relative h-[760px] overflow-hidden rounded-[2rem] bg-white">
            <div className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-navy-950" />
            <CustomerApp key={property.id} property={property} />
          </div>
        </div>
        <p className="mt-2 text-center text-xs text-slate-400">
          Gerçek telefon görünümü: <a className="underline" href={`/qr/${property.id}`} target="_blank">/qr/{property.id}</a>
        </p>
      </div>
    </div>
  );
}
