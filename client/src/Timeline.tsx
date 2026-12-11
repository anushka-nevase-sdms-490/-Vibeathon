import { memo } from "react";
import type { Reservation, Table } from "./types";
import { hhmm } from "./api";

const OPEN = 12 * 60, CLOSE = 24 * 60, SPAN = CLOSE - OPEN;
const toMin = (s: string) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));
const pct = (m: number) => `${((Math.min(Math.max(m, OPEN), CLOSE) - OPEN) / SPAN) * 100}%`;

const BAR: Record<string, string> = {
  booked: "bg-amber/20 border-amber text-[#7a4a00]",
  seated: "bg-terracotta/15 border-terracotta text-terracotta",
  completed: "bg-raised border-line text-muted",
};

export const Timeline = memo(function Timeline({ tables, reservations, now, onSelect }: {
  tables: Table[]; reservations: Reservation[]; now: string; onSelect: (id: number) => void;
}) {
  const live = reservations.filter((r) => r.status === "booked" || r.status === "seated" || r.status === "completed");
  const nowM = toMin(now);
  const hours = Array.from({ length: 12 }, (_, i) => 12 + i);
  return (
    <div className="overflow-x-auto rounded-xl bg-raised/40 p-3 ring-1 ring-line">
      <div className="min-w-[760px]">
        <div className="relative ml-14 h-6 text-[11px] text-muted">
          {hours.map((h) => <span key={h} className="absolute -translate-x-1/2" style={{ left: pct(h * 60) }}>{h % 12 || 12} {h < 12 ? "AM" : "PM"}</span>)}
        </div>
        <div className="relative">
          {tables.map((t) => (
            <div key={t.id} className="flex h-9 items-center border-t border-line/60">
              <button onClick={() => onSelect(t.id)} className="w-14 shrink-0 text-left font-display text-lg font-semibold hover:text-saffron">
                {t.name}<span className="ml-1 font-sans text-[10px] font-normal text-muted">{t.capacity}</span>
              </button>
              <div className="relative h-7 flex-1">
                {live.filter((r) => r.table_id === t.id).map((r) => {
                  const s = toMin(r.start_at);
                  return (
                    <div key={r.id} title={`${r.guest_name} · ${r.party_size}p · ${hhmm(r.start_at)}`}
                      className={`absolute inset-y-0 truncate rounded-md border px-1.5 text-[11px] font-semibold leading-7 ${BAR[r.status]}`}
                      style={{ left: pct(s), width: `calc(${pct(s + r.duration_min)} - ${pct(s)})` }}>
                      {hhmm(r.start_at)} {r.guest_name} · {r.party_size}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {nowM >= OPEN && nowM <= CLOSE && (
            <div className="pointer-events-none absolute inset-y-0 left-14 right-0">
              <div className="absolute inset-y-0 w-0.5 bg-sage" style={{ left: pct(nowM) }}>
                <span className="absolute -top-1 left-1 rounded bg-sage px-1 text-[10px] font-bold text-white">now</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
