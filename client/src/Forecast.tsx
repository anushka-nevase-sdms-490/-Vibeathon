import { memo, useMemo } from "react";
import { History, TrendingUp } from "lucide-react";
import type { Reservation, Table, View } from "./types";
import { hhmm } from "./api";

const pad = (n: number) => String(n).padStart(2, "0");
const toLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const addMin = (s: string, m: number) => toLocal(new Date(new Date(s).getTime() + m * 60000));
const live = (r: Reservation) => r.status === "booked" || r.status === "seated";

/** What the floor will look like at time `at`, from tonight's reservations and who is seated now. */
export function forecastTables(tables: Table[], reservations: Reservation[], at: string): Table[] {
  return tables.map((t) => {
    const mine = reservations.filter((r) => r.table_id === t.id && live(r));
    const covering = mine.find((r) => r.start_at <= at && at < addMin(r.start_at, r.duration_min));
    if (covering) {
      return { ...t, view: "seated" as View, status: "seated" as const, seated_name: covering.guest_name, seated_size: covering.party_size, seated_until: addMin(covering.start_at, covering.duration_min), nextBooking: null };
    }
    if (t.status === "seated" && t.seated_until && t.seated_until > at) return t;
    const next = mine.filter((r) => r.status === "booked" && r.start_at > at).sort((a, b) => a.start_at.localeCompare(b.start_at))[0] ?? null;
    const soon = next && (new Date(next.start_at).getTime() - new Date(at).getTime()) / 60000 <= 30;
    return { ...t, view: (soon ? "soon" : "free") as View, status: "free" as const, seated_name: null, seated_size: null, seated_until: null, nextBooking: next };
  });
}

/** 15-minute slots from now to close, each with how many tables are in use. */
function useSlots(tables: Table[], reservations: Reservation[], now: string) {
  return useMemo(() => {
    const start = new Date(now);
    start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15, 0, 0);
    const out: { at: string; used: number }[] = [];
    for (let s = toLocal(start); s.slice(11) <= "23:00" && s.slice(0, 10) === now.slice(0, 10); s = addMin(s, 15)) {
      out.push({ at: s, used: forecastTables(tables, reservations, s).filter((t) => t.view === "seated").length });
    }
    return out;
  }, [tables, reservations, now]);
}

export const Forecast = memo(function Forecast({ tables, reservations, now, at, setAt, compact = false }: {
  tables: Table[]; reservations: Reservation[]; now: string; at: string | null; setAt: (v: string | null) => void; compact?: boolean;
}) {
  const slots = useSlots(tables, reservations, now);
  if (slots.length === 0) return null;
  const peak = slots.reduce((a, b) => (b.used > a.used ? b : a), slots[0]);
  const idx = at ? Math.max(0, slots.findIndex((s) => s.at === at)) : -1;
  const current = idx >= 0 ? slots[idx] : null;
  const total = tables.length;

  return (
    <div className={compact ? "rounded-lg border border-line bg-raised/50 p-2.5" : "mb-2 shrink-0 rounded-xl border border-line bg-raised/50 px-3 py-1.5"}>
      <div className={compact ? "flex flex-col items-start gap-1" : "flex flex-wrap items-center gap-x-3 gap-y-1"}>
        <span className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-2">
          <TrendingUp className="size-4" aria-hidden /> Service forecast
        </span>
        <span className="text-xs text-muted">
          {current
            ? <>Showing the floor at <b className="text-cream">{hhmm(current.at)}</b> · {current.used} of {total} tables taken</>
            : <>Drag or tap a bar to see the floor later tonight · peak <b className="text-cream">{hhmm(peak.at)}</b> ({peak.used}/{total} tables)</>}
        </span>
        {at && (
          <button onClick={() => setAt(null)} className={`${compact ? "" : "ml-auto"} flex items-center gap-1 rounded-full bg-emerald px-3 py-1 text-xs font-bold text-white hover:bg-emerald-2`}>
            <History className="size-3.5" aria-hidden /> Back to live
          </button>
        )}
      </div>
      {/* Occupancy bars = a mini heat-map of the evening; tap to jump there */}
      <div className={`mt-1.5 flex items-end gap-px ${compact ? "h-16" : "h-7"}`} role="group" aria-label="Tables in use through the evening">
        {slots.map((s, i) => {
          const p = s.used / Math.max(1, total);
          const color = p >= 0.75 ? "bg-terracotta" : p >= 0.5 ? "bg-amber" : "bg-sage";
          const sel = i === idx;
          return (
            <button key={s.at} onClick={() => setAt(i === 0 ? null : s.at)} title={`${hhmm(s.at)} · ${s.used}/${total} tables`}
              aria-label={`${hhmm(s.at)}, ${s.used} of ${total} tables in use`}
              className={`group relative flex-1 rounded-t-sm transition-all ${color} ${sel ? "opacity-100 ring-2 ring-emerald ring-offset-1" : at ? "opacity-35 hover:opacity-80" : "opacity-80 hover:opacity-100"}`}
              style={{ height: `${Math.max(8, p * 100)}%` }} />
          );
        })}
      </div>
      <div className="relative flex items-center gap-2">
        <input type="range" min={0} max={slots.length - 1} value={Math.max(0, idx)} aria-label="Forecast time"
          onChange={(e) => { const i = Number(e.target.value); setAt(i === 0 ? null : slots[i].at); }}
          className="h-1.5 w-full cursor-pointer accent-emerald" />
      </div>
      <div className="flex justify-between text-[10px] font-semibold text-muted">
        <span>Now</span>
        {slots.filter((_, i) => i % (compact ? 12 : 8) === 0 && i > 0).map((s) => <span key={s.at}>{hhmm(s.at)}</span>)}
        <span>{hhmm(slots[slots.length - 1].at)}</span>
      </div>
    </div>
  );
});
