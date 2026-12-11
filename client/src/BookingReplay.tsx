import { useEffect, useState } from "react";
import { CheckCircle2, Clapperboard, RotateCcw, Star, AlertTriangle, X } from "lucide-react";
import type { Table } from "./types";
import type { Booked } from "./BookingDialog";
import { t12 } from "./api";

/** After a booking: a short animated "replay" — the guest walks from the entrance to their table. */
const STEPS = ["Booking confirmed", "Table held", "Guest arrives", "Walked to table", "Seated & enjoying"];
const ENTRANCE = { x: 710, y: 590 };

export function BookingReplay({ info, tables, onClose, onCancel, busy }: {
  info: Booked; tables: Table[]; onClose: () => void; onCancel: () => void; busy: boolean;
}) {
  const [run, setRun] = useState(0);          // bump to replay
  const [step, setStep] = useState(0);
  useEffect(() => {
    setStep(0);
    const ids = STEPS.map((_, i) => setTimeout(() => setStep(i), i * 1100));
    return () => ids.forEach(clearTimeout);
  }, [run]);
  const target = tables.find((t) => t.name === info.table);
  const tx = (target?.x ?? 50) * 10, ty = (target?.y ?? 50) * 6;
  const path = `M ${ENTRANCE.x} ${ENTRANCE.y} L ${ENTRANCE.x} ${Math.min(520, ty + 70)} L ${tx} ${Math.min(520, ty + 70)} L ${tx} ${ty + 34}`;
  const walking = step >= 2;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-gray-900/50 p-4" role="dialog" aria-modal aria-label="Booking replay">
      <div className="rise w-[min(860px,100%)] rounded-xl border border-line bg-panel p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <Clapperboard className="mt-0.5 size-5 text-violet-600" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald">Marigold Lounge</p>
            <h2 className="text-lg font-semibold">Booking replay · {info.name}</h2>
            <p className="text-sm text-muted">{info.party} guests · {info.date} at {t12(info.time)} · table <b className="text-cream">{info.table}</b></p>
          </div>
          <button onClick={onClose} aria-label="Close" className="rounded p-1 text-muted hover:text-cream"><X className="size-5" /></button>
        </div>

        {info.guest && (info.guest.risk
          ? <p className="mt-3 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800"><AlertTriangle className="size-4" /> {info.guest.noShows} past no-shows — Autopilot gives only 10 min grace.</p>
          : info.guest.vip ? <p className="mt-3 flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900"><Star className="size-4 fill-amber-400 text-amber-500" /> VIP regular · {info.guest.visits} visits — greet by name.</p> : null)}

        {/* the "video": SVG floor with an animated guest */}
        <div className="relative mt-3 overflow-hidden rounded-lg border border-line bg-[#fbfbfc]">
          <svg key={run} viewBox="0 0 1000 600" className="block w-full" aria-hidden>
            <rect x="18" y="18" width="190" height="564" rx="8" fill="#f0f7fd" stroke="#bae6fd" strokeDasharray="6 5" />
            <rect x="792" y="18" width="190" height="564" rx="8" fill="#f0fbf2" stroke="#bbf7d0" strokeDasharray="6 5" />
            <rect x="390" y="0" width="220" height="40" rx="6" fill="#f3f4f6" stroke="#e5e7eb" />
            <text x="500" y="25" textAnchor="middle" fontSize="13" fill="#6b7280" fontWeight="600" letterSpacing="2">KITCHEN</text>
            <rect x="640" y="574" width="140" height="26" rx="5" fill="#0f766e" />
            <text x="710" y="592" textAnchor="middle" fontSize="12" fill="#fff" fontWeight="700" letterSpacing="2">ENTRANCE</text>
            {tables.map((t) => {
              const me = t.name === info.table;
              const w = t.capacity <= 2 ? 62 : t.capacity <= 4 ? 92 : t.capacity <= 6 ? 124 : 156;
              const h = t.capacity <= 2 ? 62 : 66;
              return (
                <g key={t.id} transform={`translate(${t.x * 10} ${t.y * 6})`}>
                  <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={t.capacity <= 2 ? 31 : 12}
                    fill={me ? (step >= 4 ? "#dcfce7" : "#ccfbf1") : "#ffffff"} stroke={me ? "#0f766e" : "#d1d5db"} strokeWidth={me ? 4 : 2}>
                    {me && step >= 1 && <animate attributeName="stroke-width" values="4;9;4" dur="1.2s" repeatCount="indefinite" />}
                  </rect>
                  <text y="5" textAnchor="middle" fontSize="18" fontWeight="700" fill={me ? "#115e59" : "#9ca3af"}>{t.name}</text>
                </g>
              );
            })}
            {/* walking path + guest */}
            {walking && <path d={path} fill="none" stroke="#7c3aed" strokeWidth="4" strokeDasharray="10 10" opacity=".5">
              <animate attributeName="stroke-dashoffset" from="200" to="0" dur="2.2s" fill="freeze" />
            </path>}
            {walking && (
              <g>
                <circle r="16" fill="#7c3aed" stroke="#fff" strokeWidth="4" />
                <text y="5" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">{info.party}</text>
                <animateMotion dur="2.2s" fill="freeze" path={path} />
              </g>
            )}
            {step >= 4 && <text x={tx} y={Math.max(70, ty - 50)} textAnchor="middle" fontSize="22">🎉</text>}
          </svg>
          <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-gray-900/80 px-2.5 py-1 text-xs font-semibold text-white">
            <span className="size-2 animate-pulse rounded-full bg-red-500" /> REPLAY
          </span>
        </div>

        {/* step timeline */}
        <ol className="mt-3 grid grid-cols-5 gap-2">
          {STEPS.map((s, i) => (
            <li key={s} className={`rounded-md border px-2 py-1.5 text-center text-xs font-medium transition ${i <= step ? "border-emerald/40 bg-emerald/10 text-emerald-2" : "border-line text-muted"}`}>
              {i <= step && <CheckCircle2 className="mx-auto mb-0.5 size-3.5" />}{s}
            </li>
          ))}
        </ol>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted">{info.reason}</p>
          <div className="flex gap-2">
            <button onClick={() => setRun((r) => r + 1)} className="flex items-center gap-1.5 rounded-md border border-line px-3 py-1.5 text-sm font-medium hover:bg-raised"><RotateCcw className="size-4" /> Replay</button>
            <button onClick={onCancel} disabled={busy} className="rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50">Cancel booking</button>
            <button onClick={onClose} className="rounded-md bg-emerald px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-2">Done</button>
          </div>
        </div>
      </div>
    </div>
  );
}
