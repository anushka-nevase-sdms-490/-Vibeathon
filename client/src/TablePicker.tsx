import { memo } from "react";

export type PickTable = { id: number; name: string; capacity: number; zone: string; x: number; y: number; ok: boolean; why: string };

const u = (n: number) => `${n / 10}cqw`;
const fz = (n: number, min = 9) => `max(${min}px, ${n / 10}cqw)`;
const DIM: Record<number, { w: number; h: number }> = { 2: { w: 62, h: 62 }, 4: { w: 92, h: 66 }, 6: { w: 124, h: 66 }, 8: { w: 156, h: 70 } };
const dim = (cap: number) => DIM[cap <= 2 ? 2 : cap <= 4 ? 4 : cap <= 6 ? 6 : 8];

/** Mini floor plan inside the booking form: click a free table to choose it. */
export const TablePicker = memo(function TablePicker({ tables, bestId, chosen, onChoose, party }: {
  tables: PickTable[]; bestId: number | null; chosen: number | null; onChoose: (id: number | null) => void; party: number;
}) {
  const active = chosen ?? bestId;
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-muted">Choose a table on the floor plan</span>
        <span className="flex items-center gap-3 text-muted">
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-emerald" /> Selected</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-full border-2 border-sage bg-white" /> Available</span>
          <span className="flex items-center gap-1"><span className="size-2.5 rounded-full bg-gray-300" /> Unavailable</span>
        </span>
      </div>
      <div style={{ containerType: "inline-size" }}>
        <div className="relative aspect-[1000/520] w-full overflow-hidden rounded-lg border border-line bg-[#fbfbfc]">
          {/* zones */}
          <div className="absolute rounded-[0.8cqw] border border-dashed border-sky-200 bg-sky-50/70" style={{ left: u(14), top: u(14), width: u(190), bottom: u(14) }} />
          <div className="absolute rounded-[0.8cqw] border border-dashed border-green-200 bg-green-50/50" style={{ right: u(14), top: u(14), width: u(190), bottom: u(14) }} />
          {([["Window", 26], ["Main dining", 230]] as const).map(([l, x]) => (
            <span key={l} className="absolute font-semibold uppercase tracking-[0.14em] text-muted" style={{ left: u(x), top: u(22), fontSize: fz(10, 8) }}>{l}</span>
          ))}
          <span className="absolute font-semibold uppercase tracking-[0.14em] text-green-700" style={{ right: u(26), top: u(22), fontSize: fz(10, 8) }}>Patio</span>
          {tables.map((t) => {
            const { w, h } = dim(t.capacity);
            const sel = active === t.id;
            const best = bestId === t.id;
            const spare = t.capacity - party;
            // Squash the room's y axis a little: picker is 1000x520 vs the 1000x600 main plan
            const top = `${8 + t.y * 0.86}%`;
            return (
              <button key={t.id} type="button" disabled={!t.ok} onClick={() => onChoose(t.id === bestId ? null : t.id)}
                title={t.ok ? `${t.name} · ${t.capacity} seats${spare > 0 ? ` · ${spare} spare` : " · exact fit"}` : `${t.name}: ${t.why}`}
                aria-label={`Table ${t.name}, ${t.capacity} seats, ${t.ok ? "available" : t.why}${sel ? ", selected" : ""}`} aria-pressed={sel}
                className={`absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center transition
                  ${t.ok ? "cursor-pointer hover:scale-105" : "cursor-not-allowed"}
                  ${sel ? "bg-emerald text-white shadow-md" : t.ok ? "bg-white text-cream" : "bg-gray-100 text-gray-400"}`}
                style={{
                  left: `${t.x}%`, top, width: u(w), height: u(h), borderRadius: t.capacity <= 2 ? "9999px" : u(12),
                  boxShadow: sel ? `0 0 0 ${u(5)} rgb(15 118 110 / .2)` : t.ok ? `0 0 0 ${u(2.5)} var(--color-sage)` : `0 0 0 ${u(1.5)} #d1d5db`,
                }}>
                <span className="font-bold leading-none" style={{ fontSize: fz(15, 11) }}>{t.name}</span>
                <span className="font-medium leading-tight opacity-80" style={{ fontSize: fz(9.5, 8) }}>{t.ok ? `${t.capacity} seats` : t.why === "Taken at that time" ? "Taken" : `${t.capacity} seats`}</span>
                {best && (
                  <span className="absolute whitespace-nowrap rounded-full bg-amber px-1.5 font-semibold text-[#3a2500] shadow-sm" style={{ top: u(-16), fontSize: fz(9, 8) }}>★ Best</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
});
