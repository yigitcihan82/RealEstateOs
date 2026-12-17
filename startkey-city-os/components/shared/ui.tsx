"use client";
import { Check, Copy, X } from "lucide-react";
import React, { useState } from "react";
import type { Agent, AppointmentSource, AppointmentStatus } from "@/lib/types";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cx("rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ icon, title, subtitle, right }: { icon?: React.ReactNode; title: string; subtitle?: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
      <div className="flex items-start gap-3">
        {icon && <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-navy-50 text-navy-800">{icon}</div>}
        <div>
          <h3 className="text-[15px] font-semibold text-slate-900">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

const TONES = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  green: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-rose-50 text-rose-700 ring-rose-200",
  blue: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-violet-50 text-violet-700 ring-violet-200",
  navy: "bg-navy-900 text-white ring-navy-900",
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone = "slate", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset", TONES[tone], className)}>
      {children}
    </span>
  );
}

const STATUS: Record<AppointmentStatus, { label: string; tone: Tone }> = {
  pending: { label: "Ön Rezervasyon", tone: "amber" },
  confirmed: { label: "Onaylandı", tone: "green" },
  alternative: { label: "Alternatif Önerildi", tone: "violet" },
  completed: { label: "Gösterildi", tone: "slate" },
  cancelled: { label: "İptal", tone: "red" },
};
export const statusMeta = (s: AppointmentStatus) => STATUS[s];
export function StatusBadge({ status }: { status: AppointmentStatus }) {
  const m = STATUS[status];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}

const SOURCE: Record<AppointmentSource, string> = { qr: "QR Branda", sekreterya: "Sekreterya", danisman: "Danışman" };
export function SourceBadge({ source }: { source: AppointmentSource }) {
  return <Badge tone={source === "qr" ? "blue" : "slate"}>{SOURCE[source]}</Badge>;
}

type BtnVariant = "primary" | "secondary" | "ghost" | "success" | "danger" | "accent";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-navy-900 text-white hover:bg-navy-800 shadow-sm",
  secondary: "bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50",
  ghost: "text-slate-600 hover:bg-slate-100",
  success: "bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm",
  danger: "bg-white text-rose-700 ring-1 ring-inset ring-rose-200 hover:bg-rose-50",
  accent: "bg-gold-400 text-navy-950 hover:bg-gold-300 shadow-sm",
};
export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      className={cx(
        "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "px-2.5 py-1.5 text-xs" : size === "lg" ? "px-5 py-3 text-sm" : "px-3.5 py-2 text-sm",
        BTN[variant],
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; icon?: React.ReactNode; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition",
            value === t.id ? "bg-white text-navy-900 shadow-sm" : "text-slate-600 hover:text-slate-900",
          )}
        >
          {t.icon}
          {t.label}
          {!!t.count && <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-semibold text-white">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="modal-root fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/60 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className={cx("my-8 w-full rounded-2xl bg-white shadow-2xl", wide ? "max-w-3xl" : "max-w-lg")} onClick={(e) => e.stopPropagation()}>
        <div className="no-print flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h3 className="font-semibold text-slate-900">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" aria-label="Kapat">
            <X size={18} />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

export function CopyButton({ text, label = "Kopyala" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={() => {
        navigator.clipboard?.writeText(text).catch(() => {});
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <Check size={14} /> : <Copy size={14} />}
      {done ? "Kopyalandı" : label}
    </Button>
  );
}

const AVATAR: Record<string, string> = {
  sky: "bg-sky-100 text-sky-800 ring-sky-200",
  emerald: "bg-emerald-100 text-emerald-800 ring-emerald-200",
  violet: "bg-violet-100 text-violet-800 ring-violet-200",
  amber: "bg-amber-100 text-amber-800 ring-amber-200",
  rose: "bg-rose-100 text-rose-800 ring-rose-200",
};
export const agentBar: Record<string, string> = {
  sky: "bg-sky-500",
  emerald: "bg-emerald-500",
  violet: "bg-violet-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
};
export function Avatar({ agent, size = 32 }: { agent: Agent; size?: number }) {
  return (
    <div
      className={cx("grid shrink-0 place-items-center rounded-full font-semibold ring-2", AVATAR[agent.color] ?? AVATAR.sky)}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {agent.initials}
    </div>
  );
}

export function ScoreBar({ value }: { value: number }) {
  const color = value >= 80 ? "bg-emerald-500" : value >= 60 ? "bg-sky-500" : "bg-amber-500";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={cx("h-full rounded-full transition-all", color)} style={{ width: `${value}%` }} />
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">{children}</div>;
}

export function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="mb-1 block text-xs font-medium text-slate-600">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-navy-700 focus:ring-2 focus:ring-navy-700/15";

/** Mülk için görsel yer tutucu (fotoğraflar gelince <img> ile değiştirilir) */
export function PropertyCover({ seed, className, children }: { seed: string; className?: string; children?: React.ReactNode }) {
  const palettes = [
    "from-sky-700 via-sky-900 to-navy-950",
    "from-teal-600 via-teal-900 to-navy-950",
    "from-indigo-600 via-indigo-900 to-navy-950",
    "from-slate-500 via-slate-800 to-navy-950",
    "from-cyan-600 via-blue-900 to-navy-950",
  ];
  const i = seed.split("").reduce((a, c) => a + c.charCodeAt(0), 0) % palettes.length;
  return (
    <div className={cx("relative overflow-hidden bg-gradient-to-br", palettes[i], className)}>
      <svg className="absolute inset-0 h-full w-full opacity-[0.18]" viewBox="0 0 200 120" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <rect x="18" y="40" width="40" height="80" fill="white" />
        <rect x="64" y="20" width="34" height="100" fill="white" />
        <rect x="104" y="52" width="46" height="68" fill="white" />
        <rect x="156" y="34" width="30" height="86" fill="white" />
      </svg>
      {children}
    </div>
  );
}
