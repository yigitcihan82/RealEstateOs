"use client";
import {
  Bell, CalendarClock, CalendarDays, Check, ClipboardList, FileSignature, FileText, MapPin, MessageCircle, Mic, MicOff, Phone, Printer, Repeat, Sparkles, StickyNote,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildOwnerReport, parseFieldNote } from "@/lib/ai";
import { OFFICE } from "@/lib/config";
import { addDays, dateLong, dayLabel, hm, pct, priceLabel, relTime, startOfDay, tl, tlShort } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Appointment, FeedbackReport, Property } from "@/lib/types";
import { SlotPicker } from "../shared/SlotPicker";
import { Avatar, Badge, Button, Card, CardHeader, CopyButton, Empty, Field, Modal, SourceBadge, StatusBadge, Tabs, cx, inputCls } from "../shared/ui";

type Tab = "takvim" | "not" | "rapor";

export function AgentPanel() {
  const { db, currentAgentId, setCurrentAgentId, markRead } = useStore();
  const agent = db.agents.find((a) => a.id === currentAgentId) ?? db.agents[0];
  const [tab, setTab] = useState<Tab>("takvim");
  const [noteFor, setNoteFor] = useState<string | undefined>();
  const notifications = db.notifications.filter((n) => n.target === "danisman" && n.agentId === agent.id);
  const unread = notifications.filter((n) => !n.read);
  const pendingCount = db.appointments.filter((a) => a.agentId === agent.id && a.status === "pending").length;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Giriş yapan danışman:</span>
        {db.agents.map((a) => {
          const c = db.appointments.filter((x) => x.agentId === a.id && x.status === "pending").length;
          return (
            <button
              key={a.id}
              onClick={() => setCurrentAgentId(a.id)}
              className={cx(
                "flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm ring-1 ring-inset transition",
                a.id === agent.id ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50",
              )}
            >
              <Avatar agent={a} size={24} />
              {a.name.split(" ")[0]}
              {c > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold text-navy-950">{c}</span>}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        {/* Mobil panel */}
        <div className="mx-auto w-full max-w-xl space-y-4">
          <div className="rounded-2xl bg-navy-900 p-4 text-white">
            <div className="flex items-center gap-3">
              <Avatar agent={agent} size={44} />
              <div>
                <div className="font-semibold">{agent.name}</div>
                <div className="text-xs text-white/60">
                  {agent.title} · {agent.districts.join(", ")}
                </div>
              </div>
              <div className="ml-auto text-right">
                <div className="text-2xl font-bold text-gold-300">{pendingCount}</div>
                <div className="text-[10px] text-white/60">onay bekleyen</div>
              </div>
            </div>
          </div>
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            tabs={[
              { id: "takvim", label: "Takvimim", icon: <CalendarDays size={15} />, count: pendingCount },
              { id: "not", label: "Saha Notu", icon: <StickyNote size={15} /> },
              { id: "rapor", label: "Mülk Sahibi Raporu", icon: <FileText size={15} /> },
            ]}
          />
          {tab === "takvim" && (
            <MyCalendar
              agentId={agent.id}
              onWriteNote={(id) => {
                setNoteFor(id);
                setTab("not");
              }}
            />
          )}
          {tab === "not" && <FieldNote agentId={agent.id} preselect={noteFor} />}
          {tab === "rapor" && <OwnerReports agentId={agent.id} />}
        </div>

        {/* Bildirimler */}
        <Card className="h-fit">
          <CardHeader
            icon={<Bell size={16} />}
            title="Bildirimler"
            subtitle={`${unread.length} okunmamış`}
            right={
              unread.length > 0 && (
                <button className="text-xs text-slate-500 underline" onClick={() => markRead("danisman", agent.id)}>
                  Tümünü okundu say
                </button>
              )
            }
          />
          <div className="max-h-[560px] divide-y divide-slate-100 overflow-y-auto">
            {notifications.length === 0 && <div className="p-4"><Empty>Bildirim yok</Empty></div>}
            {notifications.slice(0, 20).map((n) => (
              <div key={n.id} className={cx("px-4 py-3", !n.read && "bg-amber-50/60")}>
                <div className="flex items-center gap-1.5 text-sm font-medium text-slate-900">
                  {!n.read && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                  {n.title}
                </div>
                <div className="mt-0.5 text-xs text-slate-600">{n.body}</div>
                <div className="mt-1 text-[10px] text-slate-400">{relTime(n.createdAt)}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

// ── Kişisel Takvim & Ön Rezervasyon Onayı ────────────────────
function MyCalendar({ agentId, onWriteNote }: { agentId: string; onWriteNote: (apptId: string) => void }) {
  const { db, confirmAppointment, proposeAlternative, pushToast } = useStore();
  const [alt, setAlt] = useState<Appointment | null>(null);
  const [doc, setDoc] = useState<Appointment | null>(null);
  const [showPast, setShowPast] = useState(false);
  const today = startOfDay(new Date());

  const mine = db.appointments.filter((a) => a.agentId === agentId && a.status !== "cancelled").sort((a, b) => +new Date(a.start) - +new Date(b.start));
  const upcoming = mine.filter((a) => startOfDay(a.start) >= today);
  const past = mine.filter((a) => startOfDay(a.start) < today).reverse();
  const pending = upcoming.filter((a) => a.status === "pending");

  const groups = useMemo(() => {
    const map = new Map<string, Appointment[]>();
    upcoming.forEach((a) => {
      const k = startOfDay(a.start).toISOString();
      map.set(k, [...(map.get(k) ?? []), a]);
    });
    return Array.from(map.entries());
  }, [upcoming]);

  const card = (a: Appointment) => {
    const p = db.properties.find((x) => x.id === a.propertyId)!;
    const hasNote = db.feedbacks.some((f) => f.appointmentId === a.id);
    return (
      <div key={a.id} className={cx("animate-pop rounded-2xl border bg-white p-3.5", a.status === "pending" ? "border-amber-300 shadow-[0_0_0_3px_rgba(251,191,36,0.15)]" : "border-slate-200")}>
        <div className="flex items-start gap-3">
          <div className="w-14 shrink-0 rounded-xl bg-slate-50 py-1.5 text-center">
            <div className="text-base font-bold tabular-nums text-navy-900">{hm(a.start)}</div>
            <div className="text-[10px] text-slate-500">{a.durationMin} dk</div>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <StatusBadge status={a.status} />
              <SourceBadge source={a.source} />
              {a.isBackupAgent && <Badge tone="violet"><Repeat size={10} /> Nöbetçi ataması</Badge>}
            </div>
            <div className="mt-1 font-medium text-slate-900">{p.title}</div>
            <div className="flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
              <span className="flex items-center gap-1"><MapPin size={11} /> {p.neighborhood}</span>
              <span>{a.customerName}</span>
              <a href={`tel:${a.customerPhone.replace(/\s/g, "")}`} className="flex items-center gap-1 text-navy-700 underline"><Phone size={11} /> {a.customerPhone}</a>
            </div>
            {a.status === "alternative" && a.proposedStart && (
              <div className="mt-1.5 text-xs text-violet-700">Önerilen yeni saat: {dayLabel(a.proposedStart)} {hm(a.proposedStart)} · müşteri teyidi bekleniyor</div>
            )}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {a.status === "pending" && (
            <>
              <Button size="sm" variant="success" onClick={() => confirmAppointment(a.id)}>
                <Check size={14} /> Onayla
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setAlt(a)}>
                <CalendarClock size={14} /> Alternatif Saat Öner
              </Button>
            </>
          )}
          {(a.status === "confirmed" || a.status === "completed") && (
            <Button size="sm" variant="secondary" onClick={() => setDoc(a)}>
              <FileSignature size={14} /> Yer Gösterme Belgesi
            </Button>
          )}
          {(a.status === "confirmed" || a.status === "completed") && !hasNote && (
            <Button size="sm" onClick={() => onWriteNote(a.id)}>
              <StickyNote size={14} /> Çıkış notu gir
            </Button>
          )}
          {hasNote && <Badge tone="green">✓ Rapora işlendi</Badge>}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {pending.length > 0 && (
        <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          <b>{pending.length} ön rezervasyon</b> onayınızı bekliyor. Onaylanmayan QR randevuları müşteriye teyit edilemez.
        </div>
      )}
      {groups.length === 0 && <Empty>Önümüzdeki günlerde randevunuz yok.</Empty>}
      {groups.map(([k, list]) => (
        <div key={k}>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-500">
            {dayLabel(k)} <span className="font-normal">· {new Date(k).toLocaleDateString("tr-TR", { day: "numeric", month: "long" })}</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>
          <div className="space-y-2">{list.map(card)}</div>
        </div>
      ))}
      <button onClick={() => setShowPast((x) => !x)} className="text-xs text-slate-500 underline">
        {showPast ? "Geçmiş gösterimleri gizle" : `Geçmiş gösterimler (${past.length})`}
      </button>
      {showPast && <div className="space-y-2">{past.map(card)}</div>}

      <Modal open={!!alt} onClose={() => setAlt(null)} title="Alternatif saat öner">
        {alt && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Yalnızca takviminizdeki gerçek boşluklar listelenir. Seçtiğiniz saat sekreteryaya düşer; müşteri aranıp teyit alınır.
            </p>
            <SlotPicker
              property={db.properties.find((p) => p.id === alt.propertyId)!}
              fixedAgent={db.agents.find((a) => a.id === agentId)!}
              ignoreAppointmentId={alt.id}
              onPick={(_, start) => {
                const r = proposeAlternative(alt.id, start);
                if (r.ok) setAlt(null);
                else pushToast({ title: "Çakışma", body: r.error, tone: "warning" });
              }}
            />
          </div>
        )}
      </Modal>
      <ShowingDocument appointment={doc} onClose={() => setDoc(null)} />
    </div>
  );
}

// ── Dijital Yer Gösterme Belgesi ─────────────────────────────
function ShowingDocument({ appointment, onClose }: { appointment: Appointment | null; onClose: () => void }) {
  const { db } = useStore();
  if (!appointment) return null;
  const p = db.properties.find((x) => x.id === appointment.propertyId)!;
  const agent = db.agents.find((x) => x.id === appointment.agentId)!;
  const commission =
    p.type === "satilik"
      ? `satış bedelinin %${OFFICE.saleCommissionRate * 100}'si + KDV`
      : `${OFFICE.rentCommissionMonths} aylık kira bedeli + KDV`;
  const docNo = `YG-${new Date(appointment.start).getFullYear()}-${appointment.id.slice(-5).toUpperCase()}`;
  const Row = ({ k, v }: { k: string; v: string }) => (
    <div className="flex border-b border-slate-200 py-1.5 text-[13px]">
      <div className="w-44 shrink-0 text-slate-500">{k}</div>
      <div className="font-medium text-slate-900">{v}</div>
    </div>
  );
  return (
    <Modal open onClose={onClose} title="Yer Gösterme Belgesi" wide>
      <div className="print-area rounded-xl border border-slate-200 p-7 font-serif text-slate-900">
        <div className="flex items-start justify-between border-b-2 border-navy-900 pb-3">
          <div>
            <div className="font-sans text-lg font-bold text-navy-900">{OFFICE.name}</div>
            <div className="font-sans text-xs text-slate-500">
              {OFFICE.tagline} · {OFFICE.address} · {OFFICE.phone}
            </div>
            <div className="font-sans text-xs text-slate-500">Yetki Belgesi No: {OFFICE.authorizationNo}</div>
          </div>
          <div className="text-right font-sans text-xs text-slate-500">
            Belge No: <b className="text-slate-800">{docNo}</b>
            <br />
            Düzenlenme: {new Date().toLocaleDateString("tr-TR")}
          </div>
        </div>
        <h2 className="my-4 text-center font-sans text-xl font-bold tracking-wide">TAŞINMAZ YER GÖSTERME BELGESİ</h2>

        <div className="grid gap-6 font-sans md:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-bold uppercase text-navy-800">Gösterilen Taşınmaz</div>
            <Row k="Adres" v={`${p.neighborhood} Mah., ${p.district} / İzmir`} />
            <Row k="Nitelik" v={`${p.rooms} daire, ${p.grossM2} m² brüt, ${p.floor}. kat`} />
            <Row k="Ada / Parsel" v="........ / ........" />
            <Row k="İşlem türü" v={p.type === "satilik" ? "Satış" : "Kiralama"} />
            <Row k="İlan bedeli" v={priceLabel(p.price, p.type)} />
          </div>
          <div>
            <div className="mb-1 text-xs font-bold uppercase text-navy-800">Taraflar</div>
            <Row k="Alıcı / Kiracı adayı" v={appointment.customerName} />
            <Row k="Telefon" v={appointment.customerPhone} />
            <Row k="T.C. Kimlik No" v="..............................." />
            <Row k="Yer gösteren danışman" v={agent.name} />
            <Row k="Gösterim tarihi / saati" v={`${dateLong(appointment.start)}, ${hm(appointment.start)}`} />
          </div>
        </div>

        <div className="mt-5 space-y-2 text-[13px] leading-relaxed">
          <p>
            Yukarıda bilgileri yer alan taşınmaz, {OFFICE.name} tarafından alıcı/kiracı adayına belirtilen tarih ve saatte gösterilmiştir. Alıcı/kiracı adayı;
            bu taşınmazı, gösterim tarihinden itibaren doğrudan veya dolaylı olarak (eşi, birinci derece yakınları ya da üçüncü kişiler aracılığıyla dahil) satın
            alması veya kiralaması hâlinde, {OFFICE.name}&apos;e <b>{commission}</b> tutarında hizmet bedeli ödemeyi kabul ve taahhüt eder.
          </p>
          <p>Bu belge Taşınmaz Ticareti Hakkında Yönetmelik kapsamında düzenlenmiş olup iki nüsha hâlinde imza altına alınmıştır.</p>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-10 font-sans text-sm">
          <div className="border-t border-slate-400 pt-2 text-center">
            Alıcı / Kiracı Adayı
            <div className="text-xs text-slate-500">{appointment.customerName} · İmza</div>
          </div>
          <div className="border-t border-slate-400 pt-2 text-center">
            Yetkili Danışman
            <div className="text-xs text-slate-500">{agent.name} · İmza / Kaşe</div>
          </div>
        </div>
      </div>
      <div className="no-print mt-3 flex items-center justify-between gap-3">
        <p className="text-[11px] text-slate-500">Örnek metindir; ofisin kullandığı formla birebir eşlemek ve hukuken kontrol ettirmek için avukatınıza onaylatın.</p>
        <Button onClick={() => window.print()}>
          <Printer size={14} /> PDF / Yazdır
        </Button>
      </div>
    </Modal>
  );
}

// ── Sesli/Hızlı Saha Notu → Yapılandırılmış Geri Bildirim ────
const NOTE_EXAMPLES = [
  "Müşteri beğendi ama mutfağı küçük buldu, 6.2M teklif ediyor",
  "Manzaraya bayıldı, salonu ferah buldu, eşiyle tekrar gelmek istiyor",
  "Aidatı yüksek buldu, bina eski, ilgilenmedi",
];

function FieldNote({ agentId, preselect }: { agentId: string; preselect?: string }) {
  const { db, addFeedback } = useStore();
  const candidates = db.appointments
    // Yalnızca gerçekleşmiş (ya da birkaç saat içinde başlayan) gösterimler için not girilir
    .filter(
      (a) =>
        a.agentId === agentId &&
        (a.status === "completed" || (a.status === "confirmed" && +new Date(a.start) <= Date.now() + 3 * 3600_000) || a.id === preselect) &&
        !db.feedbacks.some((f) => f.appointmentId === a.id),
    )
    .sort((a, b) => +new Date(b.start) - +new Date(a.start));
  const myProps = db.properties.filter((p) => p.agentId === agentId);
  const [apptId, setApptId] = useState<string>(preselect ?? candidates[0]?.id ?? "");
  const [propId, setPropId] = useState<string>(myProps[0]?.id ?? db.properties[0].id);
  const [note, setNote] = useState("");
  const [result, setResult] = useState<ReturnType<typeof parseFieldNote> | null>(null);
  const [saved, setSaved] = useState<FeedbackReport | null>(null);
  const [listening, setListening] = useState(false);
  const recRef = useRef<any>(null);

  useEffect(() => {
    if (preselect) setApptId(preselect);
  }, [preselect]);

  const appt = db.appointments.find((a) => a.id === apptId);
  const property = db.properties.find((p) => p.id === (appt?.propertyId ?? propId))!;

  const toggleMic = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      alert("Bu tarayıcı sesli girişi desteklemiyor. Chrome ya da telefonun klavye mikrofonunu kullanabilirsiniz.");
      return;
    }
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = new SR();
    rec.lang = "tr-TR";
    rec.interimResults = true;
    rec.continuous = true;
    const base = note ? note + " " : "";
    rec.onresult = (e: any) => {
      const t = Array.from(e.results).map((r: any) => r[0].transcript).join(" ");
      setNote(base + t);
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    rec.start();
    setListening(true);
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="space-y-3 p-4">
          <Field label="Hangi gösterim?">
            <select className={inputCls} value={apptId} onChange={(e) => setApptId(e.target.value)}>
              <option value="">— Randevusuz / genel not —</option>
              {candidates.map((a) => {
                const p = db.properties.find((x) => x.id === a.propertyId)!;
                return (
                  <option key={a.id} value={a.id}>
                    {dayLabel(a.start)} {hm(a.start)} · {p.neighborhood} {p.rooms} · {a.customerName}
                  </option>
                );
              })}
            </select>
          </Field>
          {!apptId && (
            <Field label="Daire">
              <select className={inputCls} value={propId} onChange={(e) => setPropId(e.target.value)}>
                {db.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.neighborhood} {p.rooms}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Çıkış notu (yazın ya da mikrofona söyleyin)">
            <div className="relative">
              <textarea
                className={cx(inputCls, "min-h-[96px] pr-12")}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setResult(null);
                  setSaved(null);
                }}
                placeholder="Müşteri beğendi ama mutfağı küçük buldu, 6.2M teklif ediyor"
              />
              <button
                onClick={toggleMic}
                className={cx("absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-full", listening ? "animate-pulse bg-rose-600 text-white" : "bg-navy-900 text-white")}
                aria-label="Sesli not"
              >
                {listening ? <MicOff size={16} /> : <Mic size={16} />}
              </button>
            </div>
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {NOTE_EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => setNote(ex)} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600 hover:bg-slate-200">
                {ex}
              </button>
            ))}
          </div>
          <Button className="w-full" disabled={!note.trim()} onClick={() => setResult(parseFieldNote(note, property))}>
            <Sparkles size={15} /> AI ile yapılandır
          </Button>
        </div>
      </Card>

      {result && (
        <Card className="animate-pop">
          <CardHeader
            icon={<ClipboardList size={16} />}
            title="Yapılandırılmış geri bildirim"
            subtitle={`${property.neighborhood} ${property.rooms}${appt ? ` · ${appt.customerName}` : ""}`}
            right={<Badge tone={result.sentiment === "olumlu" ? "green" : result.sentiment === "notr" ? "amber" : "red"}>{result.sentiment === "olumlu" ? "Olumlu" : result.sentiment === "notr" ? "Nötr" : "Olumsuz"}</Badge>}
          />
          <div className="space-y-3 p-4 text-sm">
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-500">
                <span>Alım ilgisi</span>
                <span className="font-semibold text-slate-800">%{result.interest}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div className={cx("h-full rounded-full", result.interest >= 60 ? "bg-emerald-500" : result.interest >= 40 ? "bg-amber-500" : "bg-rose-500")} style={{ width: `${result.interest}%` }} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-emerald-50 p-3">
                <div className="mb-1 text-xs font-semibold text-emerald-800">Beğenilenler</div>
                {result.positives.length ? result.positives.map((x) => <div key={x} className="text-emerald-900">+ {x}</div>) : <div className="text-xs text-emerald-700">Genel olumlu izlenim</div>}
              </div>
              <div className="rounded-xl bg-rose-50 p-3">
                <div className="mb-1 text-xs font-semibold text-rose-800">Çekinceler</div>
                {result.objections.length ? result.objections.map((x) => <div key={x} className="text-rose-900">– {x}</div>) : <div className="text-xs text-rose-700">Belirtilmedi</div>}
              </div>
            </div>
            {result.offer && (
              <div className="flex items-center justify-between rounded-xl bg-navy-900 p-3 text-white">
                <div>
                  <div className="text-xs text-white/60">Sözlü teklif</div>
                  <div className="text-xl font-bold">{property.type === "satilik" ? tlShort(result.offer) : tl(result.offer)}</div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-white/60">Liste fiyatına oranı</div>
                  <div className="text-xl font-bold text-gold-300">{pct(result.offerRatio!)}</div>
                </div>
              </div>
            )}
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="text-xs font-semibold text-slate-500">Önerilen sonraki adım</div>
              <div className="text-slate-800">{result.nextStep}</div>
            </div>
            {saved ? (
              <div className="rounded-xl bg-emerald-50 p-3 text-center text-sm font-medium text-emerald-800">✓ Mülk sahibi haftalık raporuna eklendi</div>
            ) : (
              <Button
                variant="success"
                className="w-full"
                onClick={() => setSaved(addFeedback({ ...result, agentId, appointmentId: appt?.id, customerName: appt?.customerName }))}
              >
                <FileText size={15} /> Mülk sahibi raporuna ekle
              </Button>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

// ── Mülk Sahibi Haftalık Performans Raporu ───────────────────
function OwnerReports({ agentId }: { agentId: string }) {
  const { db } = useStore();
  const agent = db.agents.find((a) => a.id === agentId)!;
  const props = db.properties.filter((p) => p.agentId === agentId);
  const [pid, setPid] = useState(props[0]?.id);
  const p = props.find((x) => x.id === pid) ?? props[0];
  if (!p) return <Empty>Size atanmış portföy yok.</Empty>;
  const report = buildOwnerReport(p, agent, db.feedbacks, db.appointments);
  const fbs = db.feedbacks.filter((f) => f.propertyId === p.id);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {props.map((x) => (
          <button
            key={x.id}
            onClick={() => setPid(x.id)}
            className={cx("rounded-full px-3 py-1 text-xs ring-1 ring-inset", x.id === p.id ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-600 ring-slate-200")}
          >
            {x.neighborhood} {x.rooms}
          </button>
        ))}
      </div>
      <Card className="print-area">
        <div className="border-b border-slate-100 p-4">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Haftalık Performans Raporu</div>
          <div className="text-lg font-semibold text-navy-900">
            {p.title}
          </div>
          <div className="text-xs text-slate-500">Mülk sahibi: {p.ownerName} · {OFFICE.name}</div>
        </div>
        <div className="grid grid-cols-4 divide-x divide-slate-100 border-b border-slate-100 text-center">
          {[
            ["QR okutma", p.scansThisWeek],
            ["Gösterim", report.weekShowings],
            ["Planlı randevu", report.upcoming],
            ["Teklif", report.offers],
          ].map(([k, v]) => (
            <div key={k as string} className="py-3">
              <div className="text-xl font-bold text-navy-900">{v}</div>
              <div className="text-[11px] text-slate-500">{k}</div>
            </div>
          ))}
        </div>
        <div className="space-y-3 p-4 text-sm">
          <div>
            <div className="mb-1 text-xs font-semibold text-slate-500">Ziyaretçi geri bildirimleri</div>
            {fbs.length === 0 && <div className="text-xs text-slate-400">Henüz saha notu yok.</div>}
            <div className="space-y-1.5">
              {fbs.slice(0, 5).map((f) => (
                <div key={f.id} className="flex gap-2 rounded-lg bg-slate-50 p-2 text-[13px]">
                  <Badge tone={f.sentiment === "olumlu" ? "green" : f.sentiment === "notr" ? "amber" : "red"}>{relTime(f.createdAt)}</Badge>
                  <span className="text-slate-700">{f.summary}</span>
                </div>
              ))}
            </div>
          </div>
          {report.topObjections.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-semibold text-slate-500">En sık çekinceler:</span>
              {report.topObjections.map(([k, n]) => (
                <Badge key={k} tone="red">
                  {k} ×{n}
                </Badge>
              ))}
            </div>
          )}
          <div className="rounded-xl bg-navy-50 p-3 text-[13px] text-navy-900">
            <b>Değerlendirmemiz:</b> {report.assessment}
          </div>
        </div>
      </Card>
      <div className="no-print flex flex-wrap gap-2">
        <CopyButton text={report.text} label="Rapor metnini kopyala" />
        <a
          href={`https://wa.me/90${p.ownerPhone.replace(/\D/g, "").replace(/^0/, "")}?text=${encodeURIComponent(report.text)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
        >
          <MessageCircle size={14} /> Mülk sahibine WhatsApp
        </a>
        <Button size="sm" variant="secondary" onClick={() => window.print()}>
          <Printer size={14} /> PDF
        </Button>
      </div>
    </div>
  );
}
