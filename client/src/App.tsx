import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Bot, CalendarPlus, Sparkles, Loader2, Maximize2, Minimize2, RotateCcw, UserPlus, Wand2, AlertTriangle, Inbox, LayoutGrid, CalendarRange,
  Heart, Cake, Baby, Star, X,
} from "lucide-react";
import { api, ApiError, hhmm, minsBetween } from "./api";
import type { Reservation, State, Suggestion, Table } from "./types";
import { FloorPlan } from "./FloorPlan";
const FloorPlan3D = lazy(() => import("./FloorPlan3D")); // Three.js loads only when 3D is shown
import { Timeline } from "./Timeline";
import { Forecast, forecastTables } from "./Forecast";
import { BookingDialog, type Booked } from "./BookingDialog";
import { BookingReplay } from "./BookingReplay";
import { Avatar, Badge, Button, Field, inputCls, STATUS, Toasts, type ToastMsg } from "./ui";

type Act = (fn: () => Promise<unknown>, ok: string) => Promise<void>;

export default function App() {
  const [state, setState] = useState<State | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<"next" | "bookings" | "walkins" | "auto">("next");
  const [auto, setAuto] = useState(false); // Autopilot: the system seats, holds and releases tables by itself
  const [log, setLog] = useState<AutoEntry[]>([]);
  const [replay, setReplay] = useState<Booked | null>(null); // animated replay after a booking
  const [brief, setBrief] = useState<Brief | "loading" | null>(null);
  const [view, setView] = useState<"floor" | "timeline">("floor");
  const [at, setAt] = useState<string | null>(null); // forecast time; null = live
  const [mode, setMode] = useState<"2d" | "3d">("3d"); // floor camera
  const [big, setBig] = useState(false); // full-screen floor
  useEffect(() => {
    if (!big) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [big]);
  const [booking, setBooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const toastId = useRef(0);

  const toast = useCallback((kind: ToastMsg["kind"], text: string) => setToasts((t) => [...t, { id: ++toastId.current, kind, text }]), []);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const getBrief = useCallback(async () => {
    setBrief("loading");
    try { setBrief(await api<Brief>("/ai/briefing")); }
    catch { setBrief(null); toast("err", "Could not build the briefing"); }
  }, [toast]);

  const load = useCallback(async () => {
    try { setState(await api<State>("/state")); setLoadError(""); }
    catch (e) { setLoadError(e instanceof Error ? e.message : "Could not load"); }
  }, []);

  useEffect(() => { load(); const h = setInterval(load, 15000); return () => clearInterval(h); }, [load]);

  // Autopilot loop: every 8 s the server decides and acts; we show each decision with its reason.
  useEffect(() => {
    if (!auto) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await api<{ at: string; actions: Omit<AutoEntry, "id" | "at">[] }>("/autopilot/tick", { method: "POST" });
        if (stop) return;
        setLog((old) => {
          const fresh = r.actions.filter((a) => a.kind !== "hold" || !old.some((o) => o.text === a.text));
          return [...fresh.map((a) => ({ ...a, at: r.at, id: ++toastId.current })), ...old].slice(0, 60);
        });
        if (r.actions.some((a) => a.kind !== "hold")) load();
      } catch { /* next tick retries */ }
    };
    tick(); const h = setInterval(tick, 8000);
    return () => { stop = true; clearInterval(h); };
  }, [auto, load]);

  const act = useCallback<Act>(async (fn, ok) => {
    setBusy(true);
    try { await fn(); toast("ok", ok); }
    catch (e) { toast("err", e instanceof ApiError ? e.message : "Something went wrong"); }
    finally { setBusy(false); load(); }
  }, [load, toast]);

  if (!state) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        {loadError ? (
          <div className="card space-y-3 rounded-2xl p-8">
            <AlertTriangle className="mx-auto size-10 text-terracotta" />
            <p className="font-display text-2xl font-bold">Can't load the floor</p>
            <p className="text-muted">{loadError}</p>
            <Button variant="primary" onClick={load}>Try again</Button>
          </div>
        ) : <p className="flex items-center gap-2 text-muted"><Loader2 className="animate-spin" /> Setting the tables…</p>}
      </div>
    );
  }

  const table = state.tables.find((t) => t.id === selected) ?? null;
  const reset = () => act(() => api("/reset", { method: "POST" }), "Demo data reset to a fresh evening.");

  return (
    <div className="flex min-h-full lg:h-screen lg:overflow-hidden">
      <Sidebar view={view} setView={setView} state={state} onReset={reset}
        forecast={<Forecast compact tables={state.tables} reservations={state.reservations} now={state.now} at={at} setAt={(v) => { setAt(v); setSelected(null); if (v) setView("floor"); }} />} />

      <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 lg:min-h-0 lg:p-5">
        <TopBar state={state} onNew={() => setBooking(true)} onReset={reset} auto={auto} setAuto={(v) => { setAuto(v); if (v) setTab("auto"); }} onBrief={getBrief} />
        {loadError && <p role="alert" className="rounded-xl border border-terracotta/40 bg-terracotta/10 px-4 py-2 text-sm font-semibold text-terracotta">Connection lost — showing the last known floor. {loadError}</p>}
        <Kpis state={state} />
        {brief && <BriefCard brief={brief} onClose={() => setBrief(null)} onRefresh={getBrief} />}

        <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_420px]">
          {/* Floor / timeline */}
          <section aria-label="Floor plan" className={`card flex flex-col rounded-xl p-4 ${big ? "fixed inset-3 z-40 shadow-2xl" : "relative min-h-[420px] lg:min-h-0"}`}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-base font-semibold">{view === "floor" ? "Dining room" : "Timeline"}</h2>
                <div role="tablist" aria-label="Floor view" className="flex rounded-md bg-raised p-0.5">
                  {(["floor", "timeline"] as const).map((v) => (
                    <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
                      className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition ${view === v ? "bg-panel text-cream shadow-sm" : "text-muted hover:text-cream"}`}>{v}</button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {view === "floor" && (
                  <div role="group" aria-label="Camera" className="mr-1 flex rounded-md bg-raised p-0.5">
                    {(["3d", "2d"] as const).map((m) => (
                      <button key={m} onClick={() => setMode(m)} aria-pressed={mode === m}
                        className={`rounded px-2.5 py-1 text-xs font-semibold uppercase transition ${mode === m ? "bg-emerald text-white shadow-sm" : "text-muted hover:text-cream"}`}>{m}</button>
                    ))}
                  </div>
                )}
                {view === "floor" && (
                  <button onClick={() => setBig((b) => !b)} aria-pressed={big} title={big ? "Exit full screen (Esc)" : "Full screen"}
                    className="mr-1 flex items-center gap-1 rounded-md border border-line bg-white px-2.5 py-1 text-xs font-semibold text-cream shadow-sm hover:bg-raised">
                    {big ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}{big ? "Exit" : "Full screen"}
                  </button>
                )}
                {(["free", "soon", "seated", "cleaning"] as const).map((v) => <Badge key={v} view={v} />)}
              </div>
            </div>
            <div className="min-h-0 flex-1">
              {view === "floor"
                ? <div className="flex h-full flex-col">
                    <div className="lg:hidden"><Forecast tables={state.tables} reservations={state.reservations} now={state.now} at={at} setAt={(v) => { setAt(v); setSelected(null); }} /></div>
                    <div className="relative min-h-0 flex-1">
                      {mode === "3d" ? (
                        <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted"><Loader2 className="size-5 animate-spin" /> Building 3D room…</div>}>
                          <FloorPlan3D tables={at ? forecastTables(state.tables, state.reservations, at) : state.tables}
                            suggestions={at ? [] : state.suggestions} selected={at ? null : selected}
                            onSelect={at ? () => {} : setSelected} now={at ?? state.now} />
                        </Suspense>
                      ) : (
                        <FloorPlan tables={at ? forecastTables(state.tables, state.reservations, at) : state.tables}
                          suggestions={at ? [] : state.suggestions} selected={at ? null : selected}
                          onSelect={at ? () => {} : setSelected} now={at ?? state.now} mode="2d" />
                      )}
                      {at && (
                        <div className="pointer-events-none absolute left-1/2 top-[6%] -translate-x-1/2 rounded-md bg-cream/90 px-3 py-1 text-xs font-semibold text-white shadow">
                          Forecast · {hhmm(at)}
                        </div>
                      )}
                    </div>
                  </div>
                : <div className="h-full overflow-auto"><Timeline tables={state.tables} reservations={state.reservations} now={state.now} onSelect={(id) => { setSelected(id); setView("floor"); }} /></div>}
            </div>
            {view === "floor" && !at && <TableDetail table={table} state={state} busy={busy} act={act} onClose={() => setSelected(null)} />}
          </section>

          {/* Right column: one panel, three tabs, scrolls inside itself */}
          <aside className="card flex flex-col overflow-hidden rounded-xl lg:min-h-0">
            <div role="tablist" className="flex shrink-0 overflow-x-auto border-b border-line px-1">
              {([["next", "Next up", state.suggestions.length], ["bookings", "Reservations", state.reservations.filter((r) => r.status === "booked").length], ["walkins", "Walk-ins", state.waitlist.length], ["auto", "AI log", log.length]] as const).map(([k, label, n]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`-mb-px flex items-center gap-1 whitespace-nowrap border-b-2 px-2 py-3 text-[13px] font-medium transition ${tab === k ? "border-emerald text-cream" : "border-transparent text-muted hover:text-cream"}`}>
                  {label}<span className={`rounded-full px-1.5 text-[11px] font-semibold ${tab === k ? "bg-emerald text-white" : "bg-raised text-muted"}`}>{n}</span>
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {tab === "next" ? <NextUp state={state} busy={busy} act={act} onPick={(id) => { setSelected(id); setView("floor"); }} />
                : tab === "bookings" ? <Bookings list={state.reservations} now={state.now} busy={busy} act={act} onPick={(id) => { setSelected(id); setView("floor"); }} />
                : tab === "walkins" ? <Walkins state={state} act={act} toast={toast} reload={load} />
                : <AutoFeed log={log} auto={auto} setAuto={setAuto} />}
            </div>
          </aside>
        </div>
      </main>

      {booking && <BookingDialog today={state.now.slice(0, 10)} onClose={() => setBooking(false)}
        onBooked={(m, info) => { setBooking(false); toast("ok", m); setReplay(info); load(); }} />}
      {replay && <BookingReplay info={replay} tables={state.tables} busy={busy} onClose={() => setReplay(null)}
        onCancel={() => { const r = replay; setReplay(null); act(() => api(`/reservations/${r.id}`, { method: "PATCH", body: { status: "cancelled" } }), `Cancelled ${r.name}'s booking — table ${r.table} released.`); }} />}
      <Toasts items={toasts} dismiss={dismiss} />
    </div>
  );
}

/* ------------------------------ AI briefing ------------------------------ */

type Brief = { source: "ai" | "fallback"; model: string; points: string[] };
function BriefCard({ brief, onClose, onRefresh }: { brief: Brief | "loading"; onClose: () => void; onRefresh: () => void }) {
  return (
    <section aria-label="AI shift briefing" className="rise shrink-0 rounded-xl border border-violet-200 bg-gradient-to-r from-violet-50 to-white p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-violet-600" />
        <h2 className="text-sm font-semibold text-violet-900">AI shift briefing</h2>
        {brief !== "loading" && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-700">{brief.source === "ai" ? `Written by AI · ${brief.model}` : "Offline · built-in rules"}</span>}
        <div className="ml-auto flex gap-1">
          <button onClick={onRefresh} className="rounded-md px-2 py-1 text-xs font-semibold text-violet-700 hover:bg-violet-100">Refresh</button>
          <button onClick={onClose} aria-label="Close briefing" className="rounded-md p-1 text-muted hover:bg-violet-100"><X className="size-4" /></button>
        </div>
      </div>
      {brief === "loading"
        ? <p className="mt-2 flex items-center gap-2 text-sm text-violet-800"><Loader2 className="size-4 animate-spin" /> AI is reading tonight's bookings, guests and floor…</p>
        : <ul className="mt-2 grid gap-x-6 gap-y-1 text-sm text-gray-800 md:grid-cols-2">{brief.points.map((p, i) => <li key={i} className="flex gap-2"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-violet-500" />{p}</li>)}</ul>}
    </section>
  );
}

/* ------------------------------ Autopilot ------------------------------ */

type AutoEntry = { id: number; at: string; kind: "seat" | "noshow" | "ready" | "hold"; text: string; why: string };
const AUTO_STYLE: Record<AutoEntry["kind"], { label: string; cls: string }> = {
  seat: { label: "Seated", cls: "bg-green-100 text-green-800" },
  noshow: { label: "No-show", cls: "bg-red-100 text-red-800" },
  ready: { label: "Ready", cls: "bg-sky-100 text-sky-800" },
  hold: { label: "Held", cls: "bg-amber-100 text-amber-800" },
};

function AutoFeed({ log, auto, setAuto }: { log: AutoEntry[]; auto: boolean; setAuto: (v: boolean) => void }) {
  return (
    <div className="space-y-2 p-3">
      <div className="rounded-lg border border-violet-200 bg-violet-50 p-3 text-sm text-violet-900">
        <p className="flex items-center gap-2 font-semibold"><Bot className="size-4" /> Autopilot {auto ? "is running the floor" : "is off"}</p>
        <p className="mt-1 text-xs leading-relaxed text-violet-800">
          Every few seconds it decides by itself: seats arriving bookings, gives free tables to the best walk-in, holds tables for upcoming bookings,
          releases no-shows (stricter for guests with past no-shows, kinder to VIPs) and marks reset tables ready. Every decision is logged with its reason.
        </p>
        {!auto && <button onClick={() => setAuto(true)} className="mt-2 rounded-md bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700">Turn on Autopilot</button>}
      </div>
      {log.length === 0 ? <p className="p-4 text-center text-sm text-muted">{auto ? "Watching the floor… no action needed yet." : "No decisions yet."}</p>
        : log.map((e) => (
          <div key={e.id} className="rise rounded-lg border border-line bg-white p-3">
            <div className="flex items-center gap-2">
              <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${AUTO_STYLE[e.kind].cls}`}>{AUTO_STYLE[e.kind].label}</span>
              <span className="text-sm font-medium">{e.text}</span>
              <span className="ml-auto text-xs text-muted">{hhmm(e.at)}</span>
            </div>
            <p className="mt-1 text-xs text-muted"><b className="font-semibold text-violet-700">Why:</b> {e.why}</p>
          </div>
        ))}
    </div>
  );
}

/* ------------------------------ Layout ------------------------------ */

function Sidebar({ view, setView, state, onReset, forecast }: { view: "floor" | "timeline"; setView: (v: "floor" | "timeline") => void; state: State; onReset: () => void; forecast: React.ReactNode }) {
  const nav = [
    { k: "floor" as const, label: "Floor plan", Icon: LayoutGrid, hint: state.tables.filter((t) => t.view === "free").length },
    { k: "timeline" as const, label: "Timeline", Icon: CalendarRange, hint: state.reservations.length },
  ];
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-line bg-panel p-4 lg:flex">
      <div className="flex items-center gap-2.5 px-1">
        <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald text-sm font-bold text-white" aria-hidden>TF</div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">TableFlow</p>
          <p className="truncate text-xs text-muted">Maison Lumière</p>
        </div>
      </div>
      <nav aria-label="Views" className="mt-7 space-y-0.5">
        <p className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">Service</p>
        {nav.map(({ k, label, Icon, hint }) => (
          <button key={k} onClick={() => setView(k)} aria-current={view === k ? "page" : undefined}
            className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-sm font-medium transition ${view === k ? "bg-raised text-cream" : "text-muted hover:bg-raised/60 hover:text-cream"}`}>
            <Icon className={`size-4 ${view === k ? "text-emerald" : ""}`} aria-hidden /> <span className="flex-1 text-left">{label}</span>
            <span className="text-xs text-muted">{hint}</span>
          </button>
        ))}
      </nav>
      <div className="mt-6">{forecast}</div>
      <div className="mt-auto space-y-2 pt-4">
        <p className="px-2 text-xs text-muted">Service 12 PM – 11 PM · 90-min seatings</p>
        <button onClick={onReset} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm font-medium text-muted hover:bg-raised hover:text-cream">
          <RotateCcw className="size-4" /> Reset demo evening
        </button>
      </div>
    </aside>
  );
}

function TopBar({ state, onNew, onReset, auto, setAuto, onBrief }: { state: State; onNew: () => void; onReset: () => void; auto: boolean; setAuto: (v: boolean) => void; onBrief: () => void }) {
  return (
    <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald">Maison Lumière · Fine Dining · Mumbai</p>
        <h1 className="text-xl font-semibold tracking-tight">Tonight's service</h1>
        <p className="text-sm text-muted">{new Date(state.now).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
      </div>
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-1.5 text-sm font-medium">
          <span className="relative flex size-2"><span className="absolute inline-flex size-full animate-ping rounded-full bg-sage opacity-60" /><span className="relative inline-flex size-2 rounded-full bg-sage" /></span>
          Live · {hhmm(state.now)}
        </span>
        <button onClick={onBrief} className="flex items-center gap-2 rounded-md border border-violet-200 bg-white px-3 py-1.5 text-sm font-semibold text-violet-700 shadow-sm hover:bg-violet-50">
          <Sparkles className="size-4" /> AI briefing
        </button>
        <button role="switch" aria-checked={auto} onClick={() => setAuto(!auto)}
          className={`flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-semibold transition ${auto ? "border-violet-300 bg-violet-600 text-white shadow-md shadow-violet-600/30" : "border-line bg-panel text-cream hover:bg-raised"}`}>
          <Bot className={`size-4 ${auto ? "animate-pulse" : "text-violet-600"}`} /> Autopilot {auto ? "ON" : "OFF"}
          <span className={`relative h-4 w-7 rounded-full transition ${auto ? "bg-white/30" : "bg-gray-300"}`}><span className={`absolute top-0.5 size-3 rounded-full bg-white shadow transition-all ${auto ? "left-3.5" : "left-0.5"}`} /></span>
        </button>
        <Button onClick={onReset} className="lg:hidden"><RotateCcw className="size-4" /> Reset</Button>
        <Button variant="primary" onClick={onNew}><CalendarPlus className="size-4" /> New reservation</Button>
      </div>
    </header>
  );
}

function Ring({ value, total }: { value: number; total: number }) {
  const r = 26, c = 2 * Math.PI * r, p = total ? value / total : 0;
  return (
    <svg viewBox="0 0 64 64" className="size-9 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-raised)" strokeWidth="9" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-emerald)" strokeWidth="9" strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`} style={{ transition: "stroke-dasharray .6s ease" }} />
    </svg>
  );
}

function Kpis({ state }: { state: State }) {
  const s = state.stats;
  const avgWait = state.waitlist.length ? Math.round(state.waitlist.reduce((a, w) => a + w.liveWait, 0) / state.waitlist.length) : 0;
  const vips = state.reservations.filter((r) => r.guest?.vip && (r.status === "booked" || r.status === "seated")).length;
  const items: [string, string | number, string][] = [
    ["Covers tonight", s.covers, "guests seated"],
    ["Upcoming", s.upcoming, `${s.noShows} no-show${s.noShows === 1 ? "" : "s"}`],
    ["Walk-ins", state.waitlist.length, state.waitlist.length ? `~${avgWait} min wait` : "none waiting"],
    ["VIPs tonight", vips, "returning regulars"],
  ];
  return (
    <section aria-label="Tonight in numbers" className="card grid shrink-0 grid-cols-2 divide-line rounded-xl sm:grid-cols-5 sm:divide-x">
      <div className="flex items-center gap-3 px-4 py-3">
        <Ring value={s.seatedNow} total={s.tables} />
        <div><p className="text-xs text-muted">Occupancy</p><p className="display-num text-xl leading-tight">{s.seatedNow}<span className="text-sm font-medium text-muted"> / {s.tables} tables</span></p></div>
      </div>
      {items.map(([label, value, sub]) => (
        <div key={label} className="px-4 py-3">
          <p className="text-xs text-muted">{label}</p>
          <p className="display-num text-xl leading-tight">{value} <span className="text-xs font-medium text-muted">{sub}</span></p>
        </div>
      ))}
    </section>
  );
}

/* ------------------------------ Guest memory ------------------------------ */

export function GuestBadge({ g }: { g?: State["reservations"][number]["guest"] }) {
  if (!g) return null;
  if (g.risk) return <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-50 px-1.5 py-px text-[10px] font-semibold text-red-700 ring-1 ring-red-200" title={`${g.noShows} past no-shows`}><AlertTriangle className="size-3" aria-hidden />{g.noShows} no-shows</span>;
  if (g.vip) return <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-1.5 py-px text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200" title={`${g.visits} past visits`}><Star className="size-3 fill-amber-400 text-amber-500" aria-hidden />VIP · {g.visits} visits</span>;
  if (g.visits > 0) return <span className="inline-flex shrink-0 rounded-full bg-raised px-1.5 py-px text-[10px] font-semibold text-muted">{g.visits} visit{g.visits > 1 ? "s" : ""}</span>;
  return null;
}

/* ------------------------------ Who's next ------------------------------ */

function seatSuggestion(s: Suggestion) {
  return s.kind === "reservation"
    ? api(`/reservations/${s.id}`, { method: "PATCH", body: { status: "seated" } })
    : api(`/waitlist/${s.id}/seat`, { method: "POST", body: { tableId: s.tableId } });
}

function NextUp({ state, busy, act, onPick }: { state: State; busy: boolean; act: Act; onPick: (id: number) => void }) {
  const byId = useMemo(() => new Map(state.tables.map((t) => [t.id, t])), [state.tables]);
  const guestOf = (s: Suggestion) => s.kind === "reservation" ? state.reservations.find((r) => r.id === s.id)?.guest : state.waitlist.find((w) => w.id === s.id)?.guest;
  return (
    <div className="p-3">
      <p className="mb-2 flex items-center gap-1.5 px-1 text-xs text-muted"><Wand2 className="size-3.5 text-emerald" /> Best party for each free table — bookings first, then walk-ins by wait and fit.</p>
      {state.suggestions.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-muted">No one to seat right now.</p>
      ) : (
        <ul className="space-y-2">
          {state.suggestions.map((s) => {
            const t = byId.get(s.tableId)!;
            return (
              <li key={`${s.kind}${s.id}`} className="flex items-center gap-3 rounded-lg border border-line bg-panel p-2.5 transition hover:border-emerald/40">
                <button onClick={() => onPick(t.id)} aria-label={`Show table ${t.name}`}
                  className="grid size-10 shrink-0 place-items-center rounded-md bg-emerald/10 text-sm font-bold text-emerald hover:bg-emerald/15">{t.name}</button>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold leading-tight"><span className="truncate">{s.name}</span><GuestBadge g={guestOf(s)} /></p>
                  <p className="mt-0.5 text-xs text-muted">{s.kind === "reservation" ? "Booking" : "Walk-in"} · {s.partySize} guests · {s.reason}</p>
                </div>
                <Button variant="primary" disabled={busy} onClick={() => act(() => seatSuggestion(s), `Seated ${s.name} at ${t.name}.`)}>Seat</Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------ Table detail ------------------------------ */

function TableDetail({ table, state, busy, act, onClose }: { table: Table | null; state: State; busy: boolean; act: Act; onClose: () => void }) {
  if (!table) return null;
  const sug = state.suggestions.find((s) => s.tableId === table.id);
  const fitting = state.waitlist.filter((w) => w.party_size <= table.capacity);
  const setStatus = (status: "free" | "cleaning", msg: string) => act(() => api(`/tables/${table.id}`, { method: "PATCH", body: { status } }), msg);
  return (
    <section aria-label={`Table ${table.name}`} className="rise absolute bottom-4 left-1/2 z-20 w-[min(720px,calc(100%-2rem))] -translate-x-1/2 rounded-xl border border-line bg-panel p-3 shadow-xl">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-raised text-base font-extrabold">{table.name}</span>
        <div>
          <h3 className="text-base font-extrabold leading-tight">Table {table.name}</h3>
          <p className="text-sm text-muted">{table.capacity} seats · {table.zone}</p>
        </div>
        <Badge view={table.view} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {table.status === "seated" && <Button disabled={busy} onClick={() => setStatus("cleaning", `${table.name}: party left, now being reset.`)}>Party left → reset table</Button>}
          {table.status === "cleaning" && <Button variant="primary" disabled={busy} onClick={() => setStatus("free", `${table.name} is ready for guests.`)}>Mark ready</Button>}
          {table.status === "free" && <Button disabled={busy} onClick={() => setStatus("cleaning", `${table.name} marked for reset.`)}>Needs reset</Button>}
          <button onClick={onClose} aria-label="Close table details" className="grid size-9 place-items-center rounded-lg text-muted hover:bg-raised hover:text-cream"><X className="size-4" /></button>
        </div>
      </div>
      <div className="mt-2 grid gap-2 text-[13px] sm:grid-cols-2">
        <div className="rounded-lg bg-raised/70 px-3 py-1.5">
          <p className="eyebrow">At the table now</p>
          {table.status === "seated"
            ? <p className="mt-1 flex items-center gap-2"><Avatar name={table.seated_name ?? "?"} size="size-7" /><b>{table.seated_name}</b><GuestBadge g={state.reservations.find((r) => r.table_id === table.id && r.status === "seated")?.guest} /> · {table.seated_size} guests · due out {table.seated_until ? hhmm(table.seated_until) : "—"}</p>
            : <p className="mt-1">{STATUS[table.view].label}</p>}
        </div>
        <div className="rounded-lg bg-raised/70 px-3 py-1.5">
          <p className="eyebrow">Next reservation</p>
          {table.nextBooking
            ? <p className="mt-1 flex items-center gap-2"><Avatar name={table.nextBooking.guest_name} size="size-7" /><b>{table.nextBooking.guest_name}</b> · {table.nextBooking.party_size} at {hhmm(table.nextBooking.start_at)}</p>
            : <p className="mt-1 text-muted">None today</p>}
        </div>
      </div>
      {table.status === "free" && (sug || fitting.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {sug && <Button variant="primary" disabled={busy} onClick={() => act(() => seatSuggestion(sug), `Seated ${sug.name} at ${table.name}.`)}><Wand2 className="size-4" /> Seat {sug.name}</Button>}
          {fitting.filter((w) => !(sug?.kind === "walkin" && sug.id === w.id)).map((w) => (
            <Button key={w.id} disabled={busy} onClick={() => act(() => api(`/waitlist/${w.id}/seat`, { method: "POST", body: { tableId: table.id } }), `Seated ${w.guest_name} at ${table.name}.`)}>
              Seat {w.guest_name} ({w.party_size})
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}

/* ------------------------------ Reservations ------------------------------ */

const RES_STYLE: Record<Reservation["status"], [string, string]> = {
  booked: ["Booked", "bg-[#fde9c8] text-saffron"],
  seated: ["Seated", "bg-[#fbd9d5] text-terracotta"],
  completed: ["Done", "bg-raised text-muted"],
  no_show: ["No-show", "bg-raised text-muted line-through"],
  cancelled: ["Cancelled", "bg-raised text-muted line-through"],
};

function NoteTag({ notes }: { notes: string }) {
  if (!notes) return null;
  const n = notes.toLowerCase();
  const [Icon, cls] = n.includes("anniversary") ? [Heart, "bg-[#fbd9d5] text-terracotta"]
    : n.includes("birthday") || n.includes("cake") ? [Cake, "bg-[#fde9c8] text-saffron"]
    : n.includes("chair") || n.includes("kid") ? [Baby, "bg-[#d6ecf7] text-[#1e6a8c]"]
    : [Star, "bg-[#e3e0fb] text-[#4b3fb0]"];
  return <span className={`inline-flex max-w-full items-center gap-1 truncate rounded-full px-2 py-0.5 text-[11px] font-bold ${cls}`}><Icon className="size-3 shrink-0" aria-hidden />{notes}</span>;
}

function Bookings({ list, now, busy, act, onPick }: { list: Reservation[]; now: string; busy: boolean; act: Act; onPick: (id: number) => void }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? list : list.filter((r) => r.status === "booked" || r.status === "seated");
  const patch = (r: Reservation, status: string, msg: string) => act(() => api(`/reservations/${r.id}`, { method: "PATCH", body: { status } }), msg);
  return (
    <div className="p-3">
      <label className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold text-muted">
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="accent-emerald" /> Show finished, no-shows and cancelled
      </label>
      {shown.length === 0 ? (
        <div className="grid place-items-center gap-2 p-10 text-center text-sm text-muted"><Inbox className="size-9 text-line" /> No reservations to show.<br />Use “New reservation” to add one.</div>
      ) : (
        <ul className="space-y-2">
          {shown.map((r) => {
            const late = r.status === "booked" ? minsBetween(now, r.start_at) : 0;
            const [label, cls] = RES_STYLE[r.status];
            return (
              <li key={r.id} className={`rounded-lg border p-3 transition hover:border-emerald/30 ${late > 15 ? "border-red-200 bg-red-50/40" : "border-line bg-panel"}`}>
                <div className="flex items-center gap-3">
                  <div className="w-12 shrink-0 text-center">
                    <p className="text-sm font-semibold tabular-nums">{hhmm(r.start_at)}</p>
                  </div>
                  <Avatar name={r.guest_name} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-sm font-semibold leading-tight"><span className="truncate">{r.guest_name}</span><GuestBadge g={r.guest} /></p>
                    <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-muted">
                      <span className="shrink-0 font-semibold">{r.party_size} guests</span>·
                      {r.table_id ? <button className="shrink-0 font-semibold text-emerald-2 underline decoration-dotted underline-offset-2" onClick={() => onPick(r.table_id!)}>{r.table_name}</button> : "No table"}
                      <NoteTag notes={r.notes} />
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>
                </div>
                {late > 15 && <p className="mt-2 text-xs font-bold text-terracotta">{late} min late — call them or mark no-show.</p>}
                {r.status === "booked" && r.guest?.risk && late <= 15 && <p className="mt-2 rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700">Guest memory: {r.guest.noShows} past no-shows — call to confirm before holding the table.</p>}
                {r.status === "booked" && r.guest?.vip && <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">Regular guest — {r.guest.visits} visits. Greet by name{r.notes ? ` · ${r.notes}` : ""}.</p>}
                {r.status === "booked" && (
                  <div className="mt-2.5 flex gap-2 pl-[6.25rem]">
                    <Button variant="primary" disabled={busy} onClick={() => patch(r, "seated", `Seated ${r.guest_name} at ${r.table_name}.`)}>Seat</Button>
                    <Button disabled={busy} onClick={() => patch(r, "no_show", `${r.guest_name} marked no-show. Table ${r.table_name} released.`)}>No-show</Button>
                    <Button variant="danger" disabled={busy} onClick={() => patch(r, "cancelled", `Cancelled ${r.guest_name}'s reservation.`)}>Cancel</Button>
                  </div>
                )}
                {r.status === "seated" && (
                  <div className="mt-2.5 pl-[6.25rem]"><Button disabled={busy} onClick={() => patch(r, "completed", `${r.guest_name} finished. ${r.table_name} is being reset.`)}>Finished → reset table</Button></div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------ Walk-ins ------------------------------ */

function Walkins({ state, act, toast, reload }: { state: State; act: Act; toast: (k: "ok" | "err", t: string) => void; reload: () => void }) {
  const [f, setF] = useState({ guestName: "", phone: "", partySize: "2" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (f.guestName.trim().length < 2) errs.guestName = "At least 2 letters";
    if (!/^\+?[0-9 ()-]{7,18}$/.test(f.phone.trim())) errs.phone = "Valid phone please";
    const n = Number(f.partySize);
    if (!Number.isInteger(n) || n < 1 || n > 8) errs.partySize = "1 to 8";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const r = await api<{ quotedMin: number }>("/waitlist", { method: "POST", body: { ...f, partySize: n } });
      toast("ok", r.quotedMin === 0 ? `${f.guestName} can be seated now — see “Who's next?”.` : `Added ${f.guestName}. Quote them about ${r.quotedMin} min.`);
      setF({ guestName: "", phone: "", partySize: "2" });
      reload();
    } catch (err) {
      if (err instanceof ApiError) { setErrors((err.data.fields as Record<string, string>) ?? {}); toast("err", err.message); }
    } finally { setSaving(false); }
  }

  return (
    <div className="space-y-3 p-3">
      <form onSubmit={add} noValidate className="grid grid-cols-[1fr_1fr_72px] gap-2 rounded-lg border border-line bg-raised/40 p-3">
        <Field label="Name" error={errors.guestName}><input className={inputCls(errors.guestName)} value={f.guestName} onChange={(e) => setF({ ...f, guestName: e.target.value })} placeholder="Walk-in name" /></Field>
        <Field label="Phone" error={errors.phone}><input className={inputCls(errors.phone)} inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+91…" /></Field>
        <Field label="Guests" error={errors.partySize}><input type="number" min={1} max={8} className={inputCls(errors.partySize)} value={f.partySize} onChange={(e) => setF({ ...f, partySize: e.target.value })} /></Field>
        <Button type="submit" variant="primary" disabled={saving} className="col-span-3">{saving ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />} Add to waitlist & quote wait</Button>
      </form>
      {state.waitlist.length === 0 ? (
        <p className="p-8 text-center text-sm text-muted">Nobody waiting. Lovely.</p>
      ) : (
        <ol className="space-y-2">
          {state.waitlist.map((w, i) => {
            const waited = Math.max(0, minsBetween(state.now, w.added_at));
            return (
              <li key={w.id} className="flex items-center gap-3 rounded-lg border border-line bg-panel p-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-raised text-xs font-semibold text-muted">{i + 1}</span>
                <Avatar name={w.guest_name} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm font-semibold leading-tight"><span className="truncate">{w.guest_name}</span><GuestBadge g={w.guest} /></p>
                  <p className="text-xs text-muted">{w.party_size} guests</p>
                  <p className="text-xs text-muted">Waiting {waited} min · quoted {w.quoted_min} · <span className="font-bold text-saffron">now ~{w.liveWait} min</span></p>
                </div>
                <Button variant="danger" onClick={() => act(() => api(`/waitlist/${w.id}`, { method: "PATCH", body: { status: "left" } }), `${w.guest_name} removed from the waitlist.`)}>Left</Button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
