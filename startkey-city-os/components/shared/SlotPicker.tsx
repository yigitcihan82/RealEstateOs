"use client";
import { ArrowRight, Info, Repeat } from "lucide-react";
import { useMemo, useState } from "react";
import { OFFICE } from "@/lib/config";
import { addDays, dayLabel, hm, startOfDay } from "@/lib/format";
import { getFreeSlots, suggestSlots } from "@/lib/scheduler";
import { useStore } from "@/lib/store";
import type { Agent, Property } from "@/lib/types";
import { Avatar, cx } from "./ui";

/**
 * Takvim motorunu kullanan saat seçici.
 *  • fixedAgent verilirse yalnızca o danışmanın boşlukları (alternatif saat önerisi)
 *  • verilmezse sorumlu danışman → doluysa nöbetçi danışman (round-robin)
 */
export function SlotPicker({
  property,
  fixedAgent,
  ignoreAppointmentId,
  onPick,
  dark,
  compact,
}: {
  property: Property;
  fixedAgent?: Agent;
  ignoreAppointmentId?: string;
  onPick: (agent: Agent, start: Date, isBackup: boolean) => void;
  dark?: boolean;
  compact?: boolean;
}) {
  const { db } = useStore();
  const today = startOfDay(new Date());
  const days = useMemo(() => Array.from({ length: OFFICE.bookingDays }, (_, i) => addDays(today, i)), [today.getTime()]);
  const [day, setDay] = useState<Date>(() => {
    // İlk açılışta slotu olan ilk günü seç
    for (const d of days) {
      const ok = fixedAgent
        ? getFreeSlots(fixedAgent, d, db.appointments, { ignoreId: ignoreAppointmentId }).length
        : suggestSlots(property, d, db.agents, db.appointments, db.rrPointer).slots.length;
      if (ok) return d;
    }
    return days[0];
  });

  const suggestion = useMemo(() => {
    if (fixedAgent) {
      return {
        mode: "primary" as const,
        agent: fixedAgent,
        primary: fixedAgent,
        slots: getFreeSlots(fixedAgent, day, db.appointments, { ignoreId: ignoreAppointmentId }),
        primaryFull: false,
        nextPrimaryDay: undefined as Date | undefined,
      };
    }
    return suggestSlots(property, day, db.agents, db.appointments, db.rrPointer);
  }, [fixedAgent, day, db.appointments, db.agents, db.rrPointer, property, ignoreAppointmentId]);

  const chip = (active: boolean) =>
    cx(
      "shrink-0 rounded-xl px-3 py-2 text-left text-xs font-medium transition ring-1 ring-inset",
      active
        ? dark
          ? "bg-gold-400 text-navy-950 ring-gold-400"
          : "bg-navy-900 text-white ring-navy-900"
        : dark
          ? "bg-white/5 text-white ring-white/15 hover:bg-white/10"
          : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50",
    );

  const morning = suggestion.slots.filter((s) => s.getHours() < 12);
  const afternoon = suggestion.slots.filter((s) => s.getHours() >= 12);

  return (
    <div className="space-y-3">
      <div className="scrollbar-thin -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {days.map((d) => (
          <button key={d.toISOString()} onClick={() => setDay(d)} className={chip(d.getTime() === day.getTime())}>
            <div className="text-[10px] opacity-70">{d.toLocaleDateString("tr-TR", { weekday: "short" })}</div>
            <div>{dayLabel(d) === "Bugün" || dayLabel(d) === "Yarın" ? dayLabel(d) : d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" })}</div>
          </button>
        ))}
      </div>

      {suggestion.agent && (
        <div
          className={cx(
            "flex items-start gap-2.5 rounded-xl p-2.5 text-xs",
            suggestion.mode === "backup"
              ? dark ? "bg-gold-400/15 text-gold-300" : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"
              : dark ? "bg-white/5 text-white/80" : "bg-slate-50 text-slate-600",
          )}
        >
          <Avatar agent={suggestion.agent} size={28} />
          <div className="leading-snug">
            {suggestion.mode === "backup" ? (
              <>
                <div className="flex items-center gap-1 font-semibold">
                  <Repeat size={12} /> Nöbetçi danışman devrede
                </div>
                {suggestion.primary.name} bu gün dolu. Bekletmemek için müsait nöbetçi danışmanımız <b>{suggestion.agent.name}</b> size eşlik edecek.
                {suggestion.nextPrimaryDay && (
                  <button className="ml-1 underline" onClick={() => setDay(suggestion.nextPrimaryDay!)}>
                    {suggestion.primary.name.split(" ")[0]} ile {dayLabel(suggestion.nextPrimaryDay)} <ArrowRight size={10} className="inline" />
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="font-semibold">{suggestion.agent.name}</div>
                {fixedAgent ? "Takviminizdeki boşluklar" : "Bu dairenin sorumlu danışmanı"}
              </>
            )}
          </div>
        </div>
      )}

      {suggestion.slots.length === 0 ? (
        <div className={cx("rounded-xl p-3 text-center text-xs", dark ? "bg-white/5 text-white/70" : "bg-slate-50 text-slate-500")}>
          Bu gün için uygun saat kalmadı. Lütfen başka bir gün seçin.
        </div>
      ) : (
        <div className="space-y-2">
          {[
            { label: "Öğleden önce", list: morning },
            { label: "Öğleden sonra", list: afternoon },
          ]
            .filter((g) => g.list.length)
            .map((g) => (
              <div key={g.label}>
                <div className={cx("mb-1 text-[11px] font-medium", dark ? "text-white/50" : "text-slate-400")}>{g.label}</div>
                <div className={cx("grid gap-1.5", compact ? "grid-cols-4" : "grid-cols-4 sm:grid-cols-6")}>
                  {g.list.map((s) => (
                    <button
                      key={s.toISOString()}
                      onClick={() => onPick(suggestion.agent!, s, suggestion.mode === "backup")}
                      className={cx(
                        "rounded-lg py-2 text-sm font-semibold tabular-nums transition ring-1 ring-inset",
                        dark ? "bg-white/10 text-white ring-white/15 hover:bg-gold-400 hover:text-navy-950" : "bg-white text-navy-900 ring-slate-200 hover:bg-navy-900 hover:text-white",
                      )}
                    >
                      {hm(s)}
                    </button>
                  ))}
                </div>
              </div>
            ))}
        </div>
      )}
      <div className={cx("flex items-center gap-1 text-[10px]", dark ? "text-white/40" : "text-slate-400")}>
        <Info size={11} /> Dolu saatler ve randevular arası {OFFICE.bufferMin} dk yol/tampon süresi otomatik hariç tutulur.
      </div>
    </div>
  );
}
