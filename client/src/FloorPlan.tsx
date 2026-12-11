import { memo } from "react";
import { CookingPot, DoorOpen, Wine, Trees } from "lucide-react";
import type { Suggestion, Table, View } from "./types";
import { STATUS } from "./ui";
import { hhmm, minsBetween } from "./api";

/**
 * Architectural floor plan. Everything is sized in container-width units (cqw),
 * designed on a 1000-unit-wide canvas, so the room scales cleanly from laptop to big screen.
 */
const u = (n: number) => `${n / 10}cqw`;
/** Font size that scales with the room but never drops below a readable minimum. */
const fz = (n: number, min = 10) => `max(${min}px, ${n / 10}cqw)`;

const DIM: Record<number, { w: number; h: number }> = { 2: { w: 62, h: 62 }, 4: { w: 92, h: 66 }, 6: { w: 124, h: 66 }, 8: { w: 156, h: 70 } };
const dim = (cap: number) => DIM[cap <= 2 ? 2 : cap <= 4 ? 4 : cap <= 6 ? 6 : 8];

function chairs(cap: number, w: number, h: number) {
  const gap = 11;
  if (cap <= 2) return [{ x: -w / 2 - gap, y: 0, v: true }, { x: w / 2 + gap, y: 0, v: true }];
  const top = Math.ceil(cap / 2), bottom = cap - top;
  const row = (n: number, y: number) => Array.from({ length: n }, (_, i) => ({ x: -w / 2 + (w / n) * (i + 0.5), y, v: false }));
  return [...row(top, -h / 2 - gap), ...row(bottom, h / 2 + gap)];
}

const RING: Record<View, string> = {
  free: "var(--color-sage)", soon: "var(--color-amber)", seated: "var(--color-terracotta)", cleaning: "var(--color-slate)",
};

export const FloorPlan = memo(function FloorPlan({ tables, suggestions, selected, onSelect, now }: {
  tables: Table[]; suggestions: Suggestion[]; selected: number | null; onSelect: (id: number) => void; now: string;
}) {
  const suggested = new Map(suggestions.map((s) => [s.tableId, s]));
  return (
    // Outer box is a size container; the plan takes the largest 1000x600 rectangle that fits in it.
    <div className="grid h-full w-full place-items-center" style={{ containerType: "size" }}>
      <div className="plan relative aspect-[1000/600] overflow-hidden rounded-xl" style={{ width: "min(100cqw, 166.667cqh)", containerType: "inline-size" }}>
        {/* ---------- Architecture ---------- */}
        <div className="absolute rounded-[0.6cqw] bg-[#eaf3f8]" style={{ left: u(18), top: u(18), width: u(190), bottom: u(18) }} aria-hidden />
        <div className="absolute rounded-[0.6cqw] bg-[#fbf8f2]" style={{ left: u(214), top: u(18), right: u(214), bottom: u(18) }} aria-hidden />
        <div className="plan-patio absolute rounded-[0.6cqw]" style={{ right: u(18), top: u(18), width: u(190), bottom: u(18) }} aria-hidden />
        {/* window glazing on the left wall */}
        {[60, 190, 320, 450].map((y) => (
          <div key={y} className="absolute bg-sky-400/70" style={{ left: u(4), top: u(y), width: u(6), height: u(90), borderRadius: u(3) }} aria-hidden />
        ))}
        {/* kitchen block */}
        <div className="absolute flex items-center justify-center gap-[0.6cqw] rounded-b-[0.8cqw] bg-[#2b3330] font-bold uppercase tracking-[0.2em] text-white/80"
          style={{ left: u(390), top: 0, width: u(220), height: u(40), fontSize: u(11) }}>
          <CookingPot style={{ width: u(14), height: u(14) }} aria-hidden /> Kitchen
        </div>
        {/* bar counter + stools */}
        <div className="absolute flex items-center justify-center gap-[0.6cqw] rounded-full bg-gradient-to-b from-[#7a5634] to-[#57391f] font-bold uppercase tracking-[0.2em] text-[#f6e3c3] shadow-md"
          style={{ left: u(300), bottom: u(52), width: u(300), height: u(26), fontSize: u(10) }}>
          <Wine style={{ width: u(12), height: u(12) }} aria-hidden /> Bar
        </div>
        {[330, 375, 420, 465, 510, 555].map((x) => (
          <span key={x} className="absolute rounded-full border-2 border-[#57391f]/40 bg-white" style={{ left: u(x), bottom: u(34), width: u(14), height: u(14) }} aria-hidden />
        ))}
        {/* entrance */}
        <div className="absolute flex items-center justify-center gap-[0.6cqw] rounded-t-[0.8cqw] bg-emerald font-bold uppercase tracking-[0.2em] text-white"
          style={{ left: u(640), bottom: 0, width: u(140), height: u(26), fontSize: u(10) }}>
          <DoorOpen style={{ width: u(12), height: u(12) }} aria-hidden /> Entrance
        </div>
        {/* zone labels */}
        {([["Window", 30], ["Main dining", 232]] as const).map(([l, x]) => (
          <span key={l} className="absolute font-bold uppercase tracking-[0.22em] text-muted" style={{ left: u(x), top: u(28), fontSize: u(10) }}>{l}</span>
        ))}
        <span className="absolute flex items-center gap-[0.4cqw] font-bold uppercase tracking-[0.22em] text-[#4f6b4a]" style={{ right: u(30), top: u(28), fontSize: u(10) }}>
          <Trees style={{ width: u(11), height: u(11) }} aria-hidden /> Patio
        </span>

        {/* ---------- Tables ---------- */}
        {tables.map((t) => {
          const s = STATUS[t.view];
          const { w, h } = dim(t.capacity);
          const isSel = selected === t.id;
          const sug = suggested.get(t.id);
          const seatedCount = t.view === "seated" ? (t.seated_size ?? 0) : 0;
          const left = t.view === "seated" && t.seated_until ? minsBetween(t.seated_until, now) : null;
          const used = left !== null ? Math.min(1, Math.max(0, 1 - left / 90)) : 0;
          const over = left !== null && left < 0;
          const small = t.capacity <= 2;
          const sub =
            t.view === "seated" ? (over ? `${-left}m over` : small ? `${left}m` : `${left}m left`)
            : small && t.view === "soon" && t.nextBooking ? hhmm(t.nextBooking.start_at)
            : small && t.view === "free" ? `${t.capacity} seats`
            : t.view === "soon" && t.nextBooking ? `${hhmm(t.nextBooking.start_at)} · ${t.nextBooking.party_size}p`
            : t.view === "cleaning" ? "Resetting"
            : `${t.capacity} seats`;
          return (
            <div key={t.id} className="absolute" style={{ left: `${t.x}%`, top: `${t.y}%` }}>
              {chairs(t.capacity, w, h).map((c, i) => (
                <span key={i} aria-hidden className="absolute transition-colors"
                  style={{
                    left: u(c.x), top: u(c.y), width: u(c.v ? 12 : 20), height: u(c.v ? 20 : 12), borderRadius: u(5),
                    transform: "translate(-50%,-50%)",
                    background: i < seatedCount ? "var(--color-terracotta)" : "#ffffff",
                    border: `${u(2)} solid ${i < seatedCount ? "var(--color-terracotta)" : "#d9d2c5"}`,
                  }} />
              ))}
              {sug && (
                <span aria-hidden className="suggest-pulse absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ width: u(w), height: u(h), borderRadius: t.capacity <= 2 ? "9999px" : u(14) }} />
              )}
              <button onClick={() => onSelect(t.id)}
                aria-label={`Table ${t.name}, ${t.capacity} seats, ${s.label}${sug ? `, suggested: ${sug.name}` : ""}`} aria-pressed={isSel}
                className={`table-top absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center overflow-hidden transition-transform duration-200 hover:scale-[1.06]`}
                style={{
                  width: u(w), height: u(h), borderRadius: t.capacity <= 2 ? "9999px" : u(14),
                  boxShadow: `0 0 0 ${u(3)} ${RING[t.view]}${isSel ? `, 0 0 0 ${u(8)} rgb(14 59 49 / .25)` : ""}, 0 ${u(8)} ${u(18)} -${u(8)} rgb(40 30 10 / .35)`,
                  outline: t.view === "cleaning" ? `${u(2)} dashed var(--color-slate)` : undefined, outlineOffset: u(-7),
                }}>
                <span className="font-extrabold leading-none text-cream" style={{ fontSize: fz(17, 13) }}>{t.name}</span>
                <span className={`mt-[0.3cqw] flex items-center gap-[0.3cqw] whitespace-nowrap font-bold ${over ? "text-terracotta" : s.text}`} style={{ fontSize: fz(9.5, 9) }}>
                  <s.Icon style={{ width: u(10), height: u(10) }} aria-hidden />{sub}
                </span>
                {t.view === "seated" && (
                  <span className="absolute inset-x-0 bottom-0 bg-[#efe9df]" style={{ height: u(4) }} aria-hidden>
                    <span className={`block h-full ${over ? "bg-terracotta" : left! < 15 ? "bg-amber" : "bg-sage"}`} style={{ width: `${used * 100}%` }} />
                  </span>
                )}
              </button>
              {sug && (
                <span className="pointer-events-none absolute z-10 whitespace-nowrap rounded-full bg-emerald font-bold text-white shadow-md"
                  style={{ left: 0, transform: "translateX(-50%)", top: u(-h / 2 - 34), fontSize: fz(9.5, 9), padding: `${u(2)} ${u(7)}` }}>
                  ★ Next: {sug.name.split(" ")[0]}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
});
