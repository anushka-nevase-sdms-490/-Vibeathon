import { memo } from "react";
import { Leaf, Wine, CookingPot, DoorOpen } from "lucide-react";
import type { Suggestion, Table } from "./types";
import { STATUS } from "./ui";
import { hhmm, minsBetween } from "./api";

// Table body size in px by seats; 2-tops are round.
const DIM: Record<number, { w: number; h: number }> = { 2: { w: 64, h: 64 }, 4: { w: 92, h: 70 }, 6: { w: 124, h: 70 }, 8: { w: 156, h: 78 } };
const dim = (cap: number) => DIM[cap] ?? DIM[cap <= 2 ? 2 : cap <= 4 ? 4 : cap <= 6 ? 6 : 8];

/** Chair positions around the table (relative to table centre). 2-tops: left/right; others: split top/bottom. */
function chairs(cap: number, w: number, h: number) {
  if (cap <= 2) return [{ x: -w / 2 - 9, y: 0, r: 90 }, { x: w / 2 + 9, y: 0, r: 90 }];
  const top = Math.ceil(cap / 2), bottom = cap - top;
  const row = (n: number, y: number) => Array.from({ length: n }, (_, i) => ({ x: -w / 2 + (w / n) * (i + 0.5), y, r: 0 }));
  return [...row(top, -h / 2 - 9), ...row(bottom, h / 2 + 9)];
}

const CHAIR_FILL: Record<string, string> = {
  seated: "bg-terracotta border-terracotta",
  soon: "bg-transparent border-saffron/80",
  free: "bg-transparent border-sage/70",
  cleaning: "bg-transparent border-slate/60",
};

export const FloorPlan = memo(function FloorPlan({ tables, suggestions, selected, onSelect, now }: {
  tables: Table[]; suggestions: Suggestion[]; selected: number | null; onSelect: (id: number) => void; now: string;
}) {
  const suggested = new Map(suggestions.map((s) => [s.tableId, s]));
  return (
    <div className="floor-wood relative h-[540px] overflow-hidden rounded-lg border border-line">
      {/* ---- Room features ---- */}
      {/* Window wall */}
      <div className="absolute inset-y-6 left-0 w-2 rounded-r bg-gradient-to-b from-sky-200/10 via-sky-200/30 to-sky-200/10" aria-hidden />
      <span className="absolute left-4 top-3 text-[11px] font-bold uppercase tracking-[0.2em] text-muted/80">Window</span>
      {/* Main room label + kitchen pass */}
      <span className="absolute left-[40%] top-3 text-[11px] font-bold uppercase tracking-[0.2em] text-muted/80">Main room</span>
      <div className="absolute left-[24%] right-[24%] top-0 flex h-2 items-center" aria-hidden><div className="h-full w-full rounded-b bg-raised" /></div>
      <div className="absolute right-[26%] top-2 flex items-center gap-1 rounded-md border border-line bg-raised/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted">
        <CookingPot className="size-3" aria-hidden /> Kitchen pass
      </div>
      {/* Bar counter */}
      <div className="absolute bottom-14 left-[26%] flex h-7 w-[30%] items-center justify-center gap-1.5 rounded-full border border-line bg-gradient-to-b from-[#3b2a1c] to-[#2a1e14] text-[10px] font-bold uppercase tracking-wider text-muted shadow-inner">
        <Wine className="size-3" aria-hidden /> Bar
      </div>
      {/* Patio: divider, label, plants */}
      <div className="absolute inset-y-0 right-[22%] w-px border-l-2 border-dashed border-line" aria-hidden />
      <div className="floor-patio absolute inset-y-0 right-0 w-[22%]" aria-hidden />
      <span className="absolute right-4 top-3 text-[11px] font-bold uppercase tracking-[0.2em] text-muted/80">Patio</span>
      {[["8%", "88%"], ["50%", "94%"], ["92%", "90%"], ["8%", "50%"]].map(([t, l], i) => (
        <Leaf key={i} className="absolute size-5 -translate-x-1/2 text-sage/50" style={{ top: t, left: l }} aria-hidden />
      ))}
      {/* Divider between window bay and main room */}
      <div className="absolute inset-y-10 left-[21%] w-px bg-line/70" aria-hidden />
      {/* Entrance */}
      <div className="absolute bottom-0 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-t-lg border border-b-0 border-saffron/40 bg-raised px-5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-saffron/90">
        <DoorOpen className="size-3.5" aria-hidden /> Entrance · Host stand
      </div>

      {/* ---- Tables ---- */}
      {tables.map((t) => {
        const s = STATUS[t.view];
        const { w, h } = dim(t.capacity);
        const isSel = selected === t.id;
        const sug = suggested.get(t.id);
        const seatedCount = t.view === "seated" ? (t.seated_size ?? 0) : 0;
        const left = t.view === "seated" && t.seated_until ? minsBetween(t.seated_until, now) : null;
        const used = left !== null ? Math.min(1, Math.max(0, 1 - left / 90)) : 0;
        const sub =
          t.view === "seated" ? (left !== null && left < 0 ? `${-left}m over` : `${left}m left`)
          : t.view === "soon" && t.nextBooking ? `${t.nextBooking.party_size}p · ${hhmm(t.nextBooking.start_at)}`
          : t.view === "cleaning" ? "resetting"
          : `${t.capacity} seats`;
        return (
          <div key={t.id} className="absolute" style={{ left: `${t.x}%`, top: `${t.y}%` }}>
            {/* chairs */}
            {chairs(t.capacity, w, h).map((c, i) => (
              <span key={i} aria-hidden
                className={`absolute h-3.5 w-5 rounded-md border-2 transition-colors ${i < seatedCount ? CHAIR_FILL.seated : CHAIR_FILL[t.view]}`}
                style={{ left: c.x, top: c.y, transform: `translate(-50%,-50%) rotate(${c.r}deg)` }} />
            ))}
            <button onClick={() => onSelect(t.id)}
              aria-label={`Table ${t.name}, ${t.capacity} seats, ${s.label}${sug ? `, suggested: ${sug.name}` : ""}`} aria-pressed={isSel}
              style={{ width: w, height: h }}
              className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center overflow-hidden border-2 shadow-[0_6px_16px_rgba(0,0,0,.45)] backdrop-blur-[1px]
                ${t.capacity <= 2 ? "rounded-full" : "rounded-md"} ${s.bg} ${s.border} bg-panel/85
                transition-transform duration-150 hover:scale-105 ${isSel ? "ring-2 ring-cream ring-offset-2 ring-offset-ink" : ""} ${sug ? "suggest-pulse" : ""}`}>
              <span className="font-display text-xl font-semibold leading-none">{t.name}</span>
              <span className={`mt-0.5 flex items-center gap-0.5 text-[10px] font-semibold ${s.text}`}><s.Icon className="size-3" aria-hidden />{t.capacity <= 2 ? "" : s.label}</span>
              <span className={`text-[10px] ${left !== null && left < 0 ? "font-bold text-terracotta" : "text-muted"}`}>{sub}</span>
              {/* time-used bar for seated tables */}
              {t.view === "seated" && (
                <span className="absolute inset-x-0 bottom-0 h-1 bg-ink/60" aria-hidden>
                  <span className={`block h-full ${left !== null && left < 0 ? "bg-terracotta" : left !== null && left < 15 ? "bg-saffron" : "bg-sage"}`} style={{ width: `${used * 100}%` }} />
                </span>
              )}
            </button>
            {sug && (
              <span className="pointer-events-none absolute z-10 whitespace-nowrap rounded-full bg-saffron px-2 py-0.5 text-[10px] font-black uppercase text-ink shadow"
                style={{ left: w / 2 - 6, top: -h / 2 - 20 }}>
                Next: {sug.name.split(" ")[0]}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
});
