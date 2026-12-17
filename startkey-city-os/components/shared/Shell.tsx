"use client";
import { Bot, Headset, KeyRound, LineChart, MapPin, RotateCcw, Smartphone, X } from "lucide-react";
import { useEffect, useState } from "react";
import { aiEnabled } from "@/lib/aiClient";
import { OFFICE } from "@/lib/config";
import { useStore } from "@/lib/store";
import type { Role } from "@/lib/types";
import { AgentPanel } from "../agent/AgentPanel";
import { AssistantCockpit } from "../assistant/AssistantCockpit";
import { CustomerQR } from "../customer/CustomerQR";
import { ManagerCockpit } from "../manager/ManagerCockpit";
import { cx } from "./ui";

const ROLES: { id: Role; label: string; short: string; icon: React.ReactNode }[] = [
  { id: "musteri", label: "Müşteri QR Ekranı", short: "Müşteri", icon: <Smartphone size={16} /> },
  { id: "asistan", label: "Ofis Asistanı", short: "Asistan", icon: <Headset size={16} /> },
  { id: "danisman", label: "Saha Danışmanı", short: "Danışman", icon: <MapPin size={16} /> },
  { id: "mudur", label: "Müdür Kokpiti", short: "Müdür", icon: <LineChart size={16} /> },
];

export function Shell() {
  const { db, hydrated, role, setRole, toasts, dismissToast, resetDemo } = useStore();
  const [ai, setAi] = useState<boolean | null>(null);
  useEffect(() => {
    aiEnabled().then(setAi);
  }, []);

  const badge = (r: Role) => {
    if (r === "asistan") return db.appointments.filter((a) => a.status === "pending" || a.status === "alternative").length;
    if (r === "danisman") return db.notifications.filter((n) => n.target === "danisman" && !n.read).length;
    if (r === "mudur") return db.notifications.filter((n) => n.target === "mudur" && !n.read).length;
    return 0;
  };

  return (
    <div className="min-h-dvh">
      <header className="no-print sticky top-0 z-40 border-b border-navy-800 bg-navy-950 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-gold-400 text-navy-950">
              <KeyRound size={18} />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold">{OFFICE.name}</div>
              <div className="text-[10px] uppercase tracking-[0.18em] text-white/50">AI Emlak Ofisi OS</div>
            </div>
          </div>

          <nav className="order-3 flex w-full gap-1 overflow-x-auto rounded-xl bg-white/5 p-1 md:order-none md:ml-6 md:w-auto">
            {ROLES.map((r) => {
              const n = badge(r.id);
              return (
                <button
                  key={r.id}
                  onClick={() => setRole(r.id)}
                  className={cx(
                    "relative flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition",
                    role === r.id ? "bg-white text-navy-950 shadow" : "text-white/70 hover:bg-white/10 hover:text-white",
                  )}
                >
                  {r.icon}
                  <span className="hidden lg:inline">{r.label}</span>
                  <span className="lg:hidden">{r.short}</span>
                  {n > 0 && <span className="rounded-full bg-gold-400 px-1.5 text-[10px] font-bold text-navy-950">{n}</span>}
                </button>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-300 sm:flex">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" /> Canlı demo
            </span>
            <span
              title={ai ? "Sohbet, ilan ve Reels metinleri Claude ile üretiliyor" : "API anahtarı yok: yerleşik kural motoru çalışıyor"}
              className="hidden items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-white/70 sm:flex"
            >
              <Bot size={12} /> {ai ? "AI: Claude" : "AI: Yerel motor"}
            </span>
            <button
              onClick={() => confirm("Demo verileri başlangıç durumuna dönsün mü?") && resetDemo()}
              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs text-white/60 hover:bg-white/10 hover:text-white"
              title="Demoyu sıfırla"
            >
              <RotateCcw size={14} /> <span className="hidden sm:inline">Sıfırla</span>
            </button>
          </div>
        </div>
      </header>

      <main className="px-4 py-6">
        {!hydrated ? (
          <div className="mx-auto mt-20 h-8 w-8 animate-spin rounded-full border-2 border-navy-900 border-t-transparent" />
        ) : role === "musteri" ? (
          <CustomerQR />
        ) : role === "asistan" ? (
          <AssistantCockpit />
        ) : role === "danisman" ? (
          <AgentPanel />
        ) : (
          <ManagerCockpit />
        )}
      </main>

      {/* Canlı bildirim balonları */}
      <div className="no-print pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cx(
              "pointer-events-auto animate-pop rounded-xl border-l-4 bg-white p-3 shadow-xl ring-1 ring-slate-200",
              t.tone === "success" ? "border-emerald-500" : t.tone === "warning" ? "border-amber-500" : "border-navy-700",
            )}
          >
            <div className="flex items-start gap-2">
              <div className="flex-1">
                <div className="text-sm font-semibold text-slate-900">{t.title}</div>
                {t.body && <div className="mt-0.5 text-xs text-slate-600">{t.body}</div>}
              </div>
              <button onClick={() => dismissToast(t.id)} className="text-slate-400 hover:text-slate-600">
                <X size={14} />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
