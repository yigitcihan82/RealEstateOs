"use client";
import { useMemo, useState } from "react";
import { OFFICE } from "@/lib/config";
import { addDays, dayLabel, hm, startOfDay } from "@/lib/format";
import { dayLoad } from "@/lib/scheduler";
import { useStore } from "@/lib/store";
import type { Appointment } from "@/lib/types";
import { Avatar, cx, statusMeta } from "./ui";

const START = 9 * 60;
const END = 19 * 60;
const RANGE = END - START;

const blockColor: Record<Appointment["status"], string> = {
  pending: "bg-amber-100 text-amber-900 ring-amber-300",
  confirmed: "bg-emerald-100 text-emerald-900 ring-emerald-300",
  alternative: "bg-violet-100 text-violet-900 ring-violet-300",
  completed: "bg-slate-100 text-slate-600 ring-slate-300",
  cancelled: "hidden",
};

/** Tüm danışmanların günlük randevu matrisi — tampon süreler taralı gösterilir */
export function OfficeCalendar({ highlightId }: { highlightId?: string }) {
  const { db } = useStore();
  const today = startOfDay(new Date());
  const [offset, setOffset] = useState(0);
  const day = addDays(today, offset);
  const now = new Date();
  const nowPos = offset === 0 ? ((now.getHours() * 60 + now.getMinutes() - START) / RANGE) * 100 : -1;

  const dayAppts = useMemo(
    () => db.appointments.filter((a) => a.status !== "cancelled" && startOfDay(a.start).getTime() === day.getTime()),
    [db.appointments, day.getTime()],
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(today, i);
          const count = db.appointments.filter((a) => a.status !== "cancelled" && startOfDay(a.start).getTime() === d.getTime()).length;
          return (
            <button
              key={i}
              onClick={() => setOffset(i)}
              className={cx(
                "rounded-lg px-3 py-1.5 text-xs font-medium ring-1 ring-inset",
                offset === i ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50",
              )}
            >
              {dayLabel(d)} <span className="opacity-60">· {count}</span>
            </button>
          );
        })}
        <div className="ml-auto flex items-center gap-3 text-[11px] text-slate-500">
          {(["pending", "confirmed", "alternative", "completed"] as const).map((s) => (
            <span key={s} className="flex items-center gap-1">
              <span className={cx("h-2.5 w-2.5 rounded-sm ring-1", blockColor[s])} /> {statusMeta(s).label}
            </span>
          ))}
          <span className="flex items-center gap-1">
            <span className="buffer-stripes h-2.5 w-4 rounded-sm" /> {OFFICE.bufferMin} dk tampon
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[760px]">
          <div className="ml-[180px] flex text-[10px] text-slate-400">
            {Array.from({ length: (END - START) / 60 + 1 }, (_, i) => (
              <div key={i} className="flex-1 border-l border-slate-200 pl-1 last:flex-none">
                {String(9 + i).padStart(2, "0")}:00
              </div>
            ))}
          </div>
          <div className="mt-1 space-y-2">
            {db.agents.map((agent) => {
              const list = dayAppts.filter((a) => a.agentId === agent.id).sort((a, b) => +new Date(a.start) - +new Date(b.start));
              const load = dayLoad(agent, day, db.appointments);
              return (
                <div key={agent.id} className="flex items-stretch">
                  <div className="flex w-[180px] shrink-0 items-center gap-2 pr-3">
                    <Avatar agent={agent} size={30} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-900">{agent.name}</div>
                      <div className="text-[10px] text-slate-500">
                        {list.length} randevu · doluluk %{Math.round(load * 100)}
                        {agent.onDuty && <span className="ml-1 rounded bg-navy-50 px-1 text-navy-700">nöbetçi</span>}
                      </div>
                    </div>
                  </div>
                  <div className="relative h-14 flex-1 rounded-xl bg-slate-50 ring-1 ring-inset ring-slate-200">
                    {/* Mesai dışı */}
                    <div className="absolute inset-y-0 left-0 rounded-l-xl bg-slate-200/60" style={{ width: `${Math.max(0, ((agent.workStart - START) / RANGE) * 100)}%` }} />
                    <div className="absolute inset-y-0 right-0 rounded-r-xl bg-slate-200/60" style={{ width: `${Math.max(0, ((END - agent.workEnd) / RANGE) * 100)}%` }} />
                    {Array.from({ length: (END - START) / 60 - 1 }, (_, i) => (
                      <div key={i} className="absolute inset-y-0 border-l border-dashed border-slate-200" style={{ left: `${((i + 1) * 60 * 100) / RANGE}%` }} />
                    ))}
                    {list.map((a) => {
                      const s = new Date(a.start);
                      const m = s.getHours() * 60 + s.getMinutes();
                      const left = ((m - START) / RANGE) * 100;
                      const width = (a.durationMin / RANGE) * 100;
                      const buf = (OFFICE.bufferMin / RANGE) * 100;
                      const p = db.properties.find((x) => x.id === a.propertyId);
                      return (
                        <div key={a.id}>
                          <div className="buffer-stripes absolute inset-y-2 rounded-r-md" style={{ left: `${left + width}%`, width: `${buf}%` }} />
                          <div
                            title={`${hm(a.start)} · ${p?.neighborhood} ${p?.rooms} · ${a.customerName} · ${statusMeta(a.status).label}`}
                            className={cx(
                              "absolute inset-y-1.5 overflow-hidden rounded-md px-1.5 py-1 text-[10px] leading-tight ring-1",
                              blockColor[a.status],
                              a.id === highlightId && "animate-flash",
                            )}
                            style={{ left: `${left}%`, width: `${Math.max(width, 4.5)}%` }}
                          >
                            <div className="font-semibold">{hm(a.start)}</div>
                            <div className="truncate">{p?.neighborhood}</div>
                          </div>
                          {a.status === "alternative" && a.proposedStart && (() => {
                            const ps = new Date(a.proposedStart);
                            const pm = ps.getHours() * 60 + ps.getMinutes();
                            return startOfDay(ps).getTime() === day.getTime() ? (
                              <div
                                className="absolute inset-y-1.5 rounded-md border-2 border-dashed border-violet-400 bg-violet-50/70 px-1 text-[10px] text-violet-800"
                                style={{ left: `${((pm - START) / RANGE) * 100}%`, width: `${Math.max(width, 4.5)}%` }}
                              >
                                öneri {hm(ps)}
                              </div>
                            ) : null;
                          })()}
                        </div>
                      );
                    })}
                    {nowPos >= 0 && nowPos <= 100 && (
                      <div className="absolute inset-y-0 w-0.5 bg-rose-500" style={{ left: `${nowPos}%` }}>
                        <div className="-ml-1 -mt-1 h-2.5 w-2.5 rounded-full bg-rose-500" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
