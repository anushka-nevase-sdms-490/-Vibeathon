import { memo } from "react";
import type { Suggestion, Table } from "./types";
import { STATUS } from "./ui";
import { hhmm } from "./api";

const size = (cap: number) => (cap <= 2 ? "w-24 h-[4.75rem]" : cap <= 4 ? "w-24 h-20" : cap <= 6 ? "w-32 h-20" : "w-40 h-24");

export const FloorPlan = memo(function FloorPlan({ tables, suggestions, selected, onSelect }: {
  tables: Table[]; suggestions: Suggestion[]; selected: number | null; onSelect: (id: number) => void;
}) {
  const suggested = new Set(suggestions.map((s) => s.tableId));
  return (
    <div className="floor-grid relative h-[460px] overflow-hidden rounded-2xl border border-line bg-panel">
      {/* zone labels */}
      <span className="absolute left-3 top-2 text-[11px] font-bold uppercase tracking-[0.2em] text-muted/70">Window</span>
      <span className="absolute left-[30%] top-2 text-[11px] font-bold uppercase tracking-[0.2em] text-muted/70">Main room</span>
      <span className="absolute right-3 top-2 text-[11px] font-bold uppercase tracking-[0.2em] text-muted/70">Patio</span>
      <div className="absolute inset-y-8 left-[22%] w-px bg-line" />
      <div className="absolute inset-y-8 right-[22%] w-px border-l border-dashed border-line" />
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 rounded-t-lg border border-b-0 border-line bg-raised px-6 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-muted">Entrance · Host stand</div>

      {tables.map((t) => {
        const s = STATUS[t.view];
        const isSel = selected === t.id;
        const sub =
          t.view === "seated" ? `${t.seated_size}/${t.capacity} · till ${t.seated_until ? hhmm(t.seated_until) : "—"}`
          : t.view === "soon" && t.nextBooking ? `${t.nextBooking.party_size} at ${hhmm(t.nextBooking.start_at)}`
          : t.view === "cleaning" ? "being reset"
          : `${t.capacity} seats`;
        return (
          <button key={t.id} onClick={() => onSelect(t.id)}
            aria-label={`Table ${t.name}, ${t.capacity} seats, ${s.label}`} aria-pressed={isSel}
            style={{ left: `${t.x}%`, top: `${t.y}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center rounded-xl border-2 ${size(t.capacity)} ${s.bg} ${s.border}
              transition-transform duration-150 hover:scale-105 ${isSel ? "ring-2 ring-cream ring-offset-2 ring-offset-panel" : ""} ${suggested.has(t.id) ? "suggest-pulse" : ""}`}>
            <span className="font-display text-xl font-bold leading-none">{t.name}</span>
            <span className={`mt-1 flex items-center gap-1 text-[11px] font-semibold ${s.text}`}><s.Icon className="size-3" aria-hidden />{s.label}</span>
            <span className="text-[10px] text-muted">{sub}</span>
            {suggested.has(t.id) && (
              <span className="absolute -right-2 -top-2 rounded-full bg-saffron px-1.5 py-0.5 text-[10px] font-black uppercase text-ink">Next</span>
            )}
          </button>
        );
      })}
    </div>
  );
});
