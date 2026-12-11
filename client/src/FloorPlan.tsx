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

/** 3D "diorama" camera: tilt the room back, turn it, and lift tables off the floor. */
const CAM = { tilt: 52, turn: -30 };
// Counter-rotation so labels stand upright and face the viewer in 3D
const BILLBOARD = `rotateZ(${-CAM.turn}deg) rotateX(${-CAM.tilt}deg)`;

export const FloorPlan = memo(function FloorPlan({ tables, suggestions, selected, onSelect, now, mode = "3d" }: {
  tables: Table[]; suggestions: Suggestion[]; selected: number | null; onSelect: (id: number) => void; now: string; mode?: "2d" | "3d";
}) {
  const suggested = new Map(suggestions.map((s) => [s.tableId, s]));
  const d3 = mode === "3d";
  return (
    // Outer box is a size container; the plan takes the largest 1000x600 rectangle that fits in it.
    <div className={`grid h-full w-full place-items-center ${d3 ? "diorama-stage overflow-hidden" : ""}`} style={{ containerType: "size", perspective: d3 ? "2400px" : undefined }}>
      <div className={`light-room plan relative aspect-[1000/600] rounded-xl ${d3 ? "plan-3d" : "overflow-hidden"}`}
        style={{
          width: d3 ? "min(78cqw, 118cqh)" : "min(100cqw, 166.667cqh)", containerType: "inline-size",
          transformStyle: "preserve-3d", transition: "transform .7s cubic-bezier(.2,.8,.2,1)",
          transform: d3 ? `translateY(-6%) rotateX(${CAM.tilt}deg) rotateZ(${CAM.turn}deg)` : "none",
        }}>
        {/* 3D walls: back and left walls stand up out of the floor */}
        {d3 && <>
          <div className="wall absolute left-0 right-0 top-0" style={{ height: u(70), transformOrigin: "top", transform: "rotateX(-90deg)" }} aria-hidden />
          <div className="wall absolute bottom-0 left-0 top-0" style={{ width: u(70), transformOrigin: "left", transform: "rotateY(90deg)" }} aria-hidden />
        </>}
        {/* ---------- Architecture ---------- */}
        <div className="absolute rounded-[0.8cqw] border border-dashed border-sky-200 bg-sky-50/70" style={{ left: u(18), top: u(18), width: u(190), bottom: u(18) }} aria-hidden />
        <div className="absolute rounded-[0.8cqw] border border-dashed border-line bg-white" style={{ left: u(214), top: u(18), right: u(214), bottom: u(18) }} aria-hidden />
        <div className="plan-patio absolute rounded-[0.8cqw] border border-dashed border-green-200" style={{ right: u(18), top: u(18), width: u(190), bottom: u(18) }} aria-hidden />
        {/* window glazing on the left wall */}
        {[60, 190, 320, 450].map((y) => (
          <div key={y} className="absolute bg-sky-300" style={{ left: u(4), top: u(y), width: u(6), height: u(90), borderRadius: u(3) }} aria-hidden />
        ))}
        {/* kitchen block */}
        <div className="absolute flex items-center justify-center gap-[0.6cqw] rounded-b-[0.8cqw] border border-t-0 border-line bg-raised font-semibold uppercase tracking-[0.16em] text-muted"
          style={{ left: u(390), top: 0, width: u(220), height: u(40), fontSize: u(11) }}>
          <CookingPot style={{ width: u(14), height: u(14) }} aria-hidden /> Kitchen
        </div>
        {/* bar counter + stools */}
        <div className="absolute flex items-center justify-center gap-[0.6cqw] rounded-full border border-line bg-raised font-semibold uppercase tracking-[0.16em] text-muted"
          style={{ left: u(300), bottom: u(52), width: u(300), height: u(26), fontSize: u(10) }}>
          <Wine style={{ width: u(12), height: u(12) }} aria-hidden /> Bar
        </div>
        {[330, 375, 420, 465, 510, 555].map((x) => (
          <span key={x} className="absolute rounded-full border border-line bg-white" style={{ left: u(x), bottom: u(34), width: u(14), height: u(14) }} aria-hidden />
        ))}
        {/* entrance */}
        <div className="absolute flex items-center justify-center gap-[0.6cqw] rounded-t-[0.8cqw] bg-emerald font-semibold uppercase tracking-[0.16em] text-white"
          style={{ left: u(640), bottom: 0, width: u(140), height: u(26), fontSize: u(10) }}>
          <DoorOpen style={{ width: u(12), height: u(12) }} aria-hidden /> Entrance
        </div>
        {/* zone labels */}
        {([["Window", 30], ["Main dining", 232]] as const).map(([l, x]) => (
          <span key={l} className="absolute font-semibold uppercase tracking-[0.16em] text-muted" style={{ left: u(x), top: u(28), fontSize: u(10) }}>{l}</span>
        ))}
        <span className="absolute flex items-center gap-[0.4cqw] font-semibold uppercase tracking-[0.16em] text-green-700" style={{ right: u(30), top: u(28), fontSize: u(10) }}>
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
            <div key={t.id} className="absolute" style={{ left: `${t.x}%`, top: `${t.y}%`, transformStyle: "preserve-3d" }}>
              {/* table legs / thickness in 3D: stacked slabs under the top */}
              {d3 && [3, 7, 11].map((z) => (
                <span key={z} aria-hidden className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ width: u(w), height: u(h), borderRadius: t.capacity <= 2 ? "9999px" : u(14), background: z === 3 ? "rgb(17 24 39 / .18)" : "#d6d3cc", transform: `translateZ(${u(z)})`, filter: z === 3 ? "blur(3px)" : undefined }} />
              ))}
              {chairs(t.capacity, w, h).map((c, i) => (
                <span key={i} aria-hidden className="absolute transition-colors"
                  style={{
                    left: u(c.x), top: u(c.y), width: u(c.v ? 12 : 20), height: u(c.v ? 20 : 12), borderRadius: u(5),
                    transform: "translate(-50%,-50%)",
                    background: i < seatedCount ? "var(--color-terracotta)" : "#ffffff",
                    border: `${u(1.5)} solid ${i < seatedCount ? "var(--color-terracotta)" : "#d1d5db"}`,
                  }} />
              ))}
              {sug && (
                <span aria-hidden className="suggest-pulse absolute -translate-x-1/2 -translate-y-1/2"
                  style={{ width: u(w), height: u(h), borderRadius: t.capacity <= 2 ? "9999px" : u(14) }} />
              )}
              <button onClick={() => onSelect(t.id)}
                aria-label={`Table ${t.name}, ${t.capacity} seats, ${s.label}${sug ? `, suggested: ${sug.name}` : ""}`} aria-pressed={isSel}
                className={`table-top absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center transition-transform duration-300 ${d3 ? "" : "overflow-hidden hover:scale-[1.06]"}`}
                style={{
                  width: u(w), height: u(h), borderRadius: t.capacity <= 2 ? "9999px" : u(14),
                  transformStyle: d3 ? "preserve-3d" : undefined,
                  transform: d3 ? `translateZ(${u(isSel ? 26 : 14)})` : undefined,
                  boxShadow: `0 0 0 ${u(2.5)} ${RING[t.view]}${isSel ? `, 0 0 0 ${u(7)} rgb(15 118 110 / .22)` : ""}, 0 ${u(2)} ${u(6)} rgb(17 24 39 / .10)`,
                  outline: t.view === "cleaning" ? `${u(2)} dashed var(--color-slate)` : undefined, outlineOffset: u(-7),
                }}>
                <span className={`flex flex-col items-center ${d3 ? "pointer-events-none rounded-md bg-white/95 px-[0.8cqw] py-[0.3cqw] shadow-md ring-1 ring-black/5" : ""}`}
                  style={d3 ? { transform: `translateZ(${u(18)}) ${BILLBOARD}`, transformOrigin: "bottom center" } : undefined}>
                  <span className="font-bold leading-none tracking-tight text-cream" style={{ fontSize: fz(16, 13) }}>{t.name}</span>
                  <span className={`mt-[0.3cqw] flex items-center gap-[0.3cqw] whitespace-nowrap font-bold ${over ? "text-terracotta" : s.text}`} style={{ fontSize: fz(9.5, 9) }}>
                    <s.Icon style={{ width: u(10), height: u(10) }} aria-hidden />{sub}
                  </span>
                </span>
                {t.view === "seated" && (
                  <span className="absolute inset-x-0 bottom-0 bg-raised" style={{ height: u(4) }} aria-hidden>
                    <span className={`block h-full ${over ? "bg-terracotta" : left! < 15 ? "bg-amber" : "bg-sage"}`} style={{ width: `${used * 100}%` }} />
                  </span>
                )}
              </button>
              {sug && (
                <span className="pointer-events-none absolute z-10 whitespace-nowrap rounded-full bg-emerald font-semibold text-white shadow-sm"
                  style={d3
                    ? { left: 0, top: 0, transform: `translate(-50%,-50%) translateZ(${u(70)}) ${BILLBOARD}`, fontSize: fz(9.5, 9), padding: `${u(2)} ${u(7)}` }
                    : { left: 0, transform: "translateX(-50%)", top: u(-h / 2 - 34), fontSize: fz(9.5, 9), padding: `${u(2)} ${u(7)}` }}>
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
