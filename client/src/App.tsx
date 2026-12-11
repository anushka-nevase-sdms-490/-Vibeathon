import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  CalendarPlus, Loader2, RotateCcw, UserPlus, Wand2, AlertTriangle, Inbox, LayoutGrid, CalendarRange,
  Users, CalendarClock, Hourglass, Heart, Cake, Baby, Star, ChevronRight, X,
} from "lucide-react";
import { api, ApiError, hhmm, minsBetween } from "./api";
import type { Reservation, State, Suggestion, Table } from "./types";
import { FloorPlan } from "./FloorPlan";
import { Timeline } from "./Timeline";
import { Forecast, forecastTables } from "./Forecast";
import { BookingDialog } from "./BookingDialog";
import { Avatar, Badge, Button, Field, inputCls, STATUS, Toasts, type ToastMsg } from "./ui";

type Act = (fn: () => Promise<unknown>, ok: string) => Promise<void>;

export default function App() {
  const [state, setState] = useState<State | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<"bookings" | "walkins">("bookings");
  const [view, setView] = useState<"floor" | "timeline">("floor");
  const [at, setAt] = useState<string | null>(null); // forecast time; null = live
  const [booking, setBooking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const toastId = useRef(0);

  const toast = useCallback((kind: ToastMsg["kind"], text: string) => setToasts((t) => [...t, { id: ++toastId.current, kind, text }]), []);
  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const load = useCallback(async () => {
    try { setState(await api<State>("/state")); setLoadError(""); }
    catch (e) { setLoadError(e instanceof Error ? e.message : "Could not load"); }
  }, []);

  useEffect(() => { load(); const h = setInterval(load, 15000); return () => clearInterval(h); }, [load]);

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
      <Sidebar view={view} setView={setView} state={state} onReset={reset} />

      <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 lg:min-h-0 lg:p-5">
        <TopBar state={state} onNew={() => setBooking(true)} onReset={reset} />
        {loadError && <p role="alert" className="rounded-xl border border-terracotta/40 bg-terracotta/10 px-4 py-2 text-sm font-semibold text-terracotta">Connection lost — showing the last known floor. {loadError}</p>}
        <Kpis state={state} />

        <div className="grid gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
          {/* Floor / timeline */}
          <section aria-label="Floor plan" className="card relative flex min-h-[420px] flex-col rounded-2xl p-4 lg:min-h-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-2xl font-bold">{view === "floor" ? "Dining room" : "Tonight's timeline"}</h2>
                <div role="tablist" aria-label="Floor view" className="flex rounded-full bg-raised p-1">
                  {(["floor", "timeline"] as const).map((v) => (
                    <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
                      className={`rounded-full px-3 py-1 text-xs font-bold capitalize transition ${view === v ? "bg-panel text-cream shadow" : "text-muted hover:text-cream"}`}>{v}</button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(["free", "soon", "seated", "cleaning"] as const).map((v) => <Badge key={v} view={v} />)}
              </div>
            </div>
            <div className="min-h-0 flex-1">
              {view === "floor"
                ? <div className="flex h-full flex-col">
                    <Forecast tables={state.tables} reservations={state.reservations} now={state.now} at={at} setAt={(v) => { setAt(v); setSelected(null); }} />
                    <div className="relative min-h-0 flex-1">
                      <FloorPlan tables={at ? forecastTables(state.tables, state.reservations, at) : state.tables}
                        suggestions={at ? [] : state.suggestions} selected={at ? null : selected}
                        onSelect={at ? () => {} : setSelected} now={at ?? state.now} />
                      {at && (
                        <div className="pointer-events-none absolute left-1/2 top-[8%] -translate-x-1/2 rounded-full bg-emerald/90 px-4 py-1.5 text-xs font-extrabold uppercase tracking-[0.18em] text-white shadow-lg backdrop-blur">
                          Forecast · {hhmm(at)}
                        </div>
                      )}
                    </div>
                  </div>
                : <div className="h-full overflow-auto"><Timeline tables={state.tables} reservations={state.reservations} now={state.now} onSelect={(id) => { setSelected(id); setView("floor"); }} /></div>}
            </div>
            {view === "floor" && !at && <TableDetail table={table} state={state} busy={busy} act={act} onClose={() => setSelected(null)} />}
          </section>

          {/* Right column: scrolls inside itself */}
          <aside className="flex flex-col gap-4 lg:min-h-0">
            <NextUp state={state} busy={busy} act={act} onPick={(id) => { setSelected(id); setView("floor"); }} />
            <div className="card flex flex-col overflow-hidden rounded-2xl lg:min-h-0 lg:flex-1">
              <div role="tablist" className="flex shrink-0 gap-1 border-b border-line bg-raised/60 p-1.5">
                {([["bookings", "Reservations", state.reservations.filter((r) => r.status === "booked").length], ["walkins", "Walk-ins", state.waitlist.length]] as const).map(([k, label, n]) => (
                  <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition ${tab === k ? "bg-panel text-cream shadow-sm" : "text-muted hover:text-cream"}`}>
                    {label}<span className={`rounded-full px-2 py-0.5 text-[11px] ${tab === k ? "bg-emerald text-white" : "bg-line text-muted"}`}>{n}</span>
                  </button>
                ))}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {tab === "bookings"
                  ? <Bookings list={state.reservations} now={state.now} busy={busy} act={act} onPick={(id) => { setSelected(id); setView("floor"); }} />
                  : <Walkins state={state} act={act} toast={toast} reload={load} />}
              </div>
            </div>
          </aside>
        </div>
      </main>

      {booking && <BookingDialog today={state.now.slice(0, 10)} onClose={() => setBooking(false)}
        onBooked={(m) => { setBooking(false); toast("ok", m); load(); }} />}
      <Toasts items={toasts} dismiss={dismiss} />
    </div>
  );
}

/* ------------------------------ Layout ------------------------------ */

function Sidebar({ view, setView, state, onReset }: { view: "floor" | "timeline"; setView: (v: "floor" | "timeline") => void; state: State; onReset: () => void }) {
  const nav = [
    { k: "floor" as const, label: "Floor plan", Icon: LayoutGrid, hint: `${state.tables.filter((t) => t.view === "free").length} free` },
    { k: "timeline" as const, label: "Timeline", Icon: CalendarRange, hint: `${state.reservations.length} today` },
  ];
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col overflow-y-auto bg-emerald p-5 text-white lg:flex">
      <div className="flex items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#f1cd7a] to-gold font-display text-xl font-bold italic text-emerald shadow-lg" aria-hidden>ML</div>
        <div>
          <p className="whitespace-nowrap font-display text-[17px] font-bold leading-tight">Maison Lumière</p>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">TableFlow</p>
        </div>
      </div>

      <nav aria-label="Views" className="mt-9 space-y-1">
        <p className="mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.16em] text-white/40">Service</p>
        {nav.map(({ k, label, Icon, hint }) => (
          <button key={k} onClick={() => setView(k)} aria-current={view === k ? "page" : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${view === k ? "bg-white text-emerald shadow-lg" : "text-white/75 hover:bg-white/10 hover:text-white"}`}>
            <Icon className="size-4.5" aria-hidden /> <span className="flex-1 text-left">{label}</span>
            <span className={`text-[11px] ${view === k ? "text-emerald/60" : "text-white/40"}`}>{hint}</span>
          </button>
        ))}
      </nav>

      <div className="mt-auto space-y-3 pt-4">
        <div className="rounded-2xl bg-white/[.07] p-4 ring-1 ring-white/10 [@media(max-height:720px)]:hidden">
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-white/45">Tonight's service</p>
          <p className="mt-1 font-display text-2xl font-bold">12:00 – 23:00</p>
          <p className="mt-1 text-xs text-white/60">90-min seatings · last seating 22:30</p>
        </div>
        <button onClick={onReset} className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-3 py-2 text-sm font-semibold text-white/80 hover:bg-white/10">
          <RotateCcw className="size-4" /> Reset demo evening
        </button>
      </div>
    </aside>
  );
}

function TopBar({ state, onNew, onReset }: { state: State; onNew: () => void; onReset: () => void }) {
  const h = Number(state.now.slice(11, 13));
  const greet = h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return (
    <header className="flex shrink-0 flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm font-semibold text-muted">{greet} · {new Date(state.now).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight">Tonight at <span className="italic text-emerald-2">Maison Lumière</span></h1>
      </div>
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-2 rounded-full bg-panel px-4 py-2 text-sm font-bold shadow-sm ring-1 ring-line">
          <span className="relative flex size-2.5"><span className="absolute inline-flex size-full animate-ping rounded-full bg-sage opacity-60" /><span className="relative inline-flex size-2.5 rounded-full bg-sage" /></span>
          Live · {hhmm(state.now)}
        </span>
        <Button onClick={onReset} className="lg:hidden"><RotateCcw className="size-4" /> Reset</Button>
        <Button variant="primary" onClick={onNew} className="min-h-11 px-5 text-sm"><CalendarPlus className="size-4" /> New reservation</Button>
      </div>
    </header>
  );
}

function Ring({ value, total }: { value: number; total: number }) {
  const r = 26, c = 2 * Math.PI * r, p = total ? value / total : 0;
  return (
    <svg viewBox="0 0 64 64" className="size-14 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-raised)" strokeWidth="8" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-terracotta)" strokeWidth="8" strokeLinecap="round"
        strokeDasharray={`${c * p} ${c}`} style={{ transition: "stroke-dasharray .6s ease" }} />
    </svg>
  );
}

function Kpis({ state }: { state: State }) {
  const s = state.stats;
  const avgWait = state.waitlist.length ? Math.round(state.waitlist.reduce((a, w) => a + w.liveWait, 0) / state.waitlist.length) : 0;
  const pct = Math.round((s.seatedNow / Math.max(1, s.tables)) * 100);
  const cards = [
    { label: "Covers tonight", value: s.covers, sub: "guests seated so far", Icon: Users, tint: "bg-[#d4efe2] text-sage" },
    { label: "Upcoming", value: s.upcoming, sub: `${s.noShows} no-show${s.noShows === 1 ? "" : "s"} today`, Icon: CalendarClock, tint: "bg-[#fde9c8] text-saffron" },
    { label: "Walk-ins waiting", value: state.waitlist.length, sub: state.waitlist.length ? `~${avgWait} min average wait` : "nobody waiting", Icon: Hourglass, tint: "bg-[#e3e0fb] text-[#4b3fb0]" },
  ];
  return (
    <section aria-label="Tonight in numbers" className="grid shrink-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className="card flex items-center gap-4 rounded-2xl px-4 py-3">
        <div className="relative"><Ring value={s.seatedNow} total={s.tables} /><span className="absolute inset-0 grid place-items-center text-sm font-extrabold">{pct}%</span></div>
        <div><p className="eyebrow">Occupancy</p><p className="display-num text-[26px] leading-tight">{s.seatedNow}<span className="text-lg text-muted">/{s.tables}</span></p><p className="text-xs text-muted">tables in use</p></div>
      </div>
      {cards.map(({ label, value, sub, Icon, tint }) => (
        <div key={label} className="card flex items-center gap-4 rounded-2xl px-4 py-3">
          <span className={`grid size-12 shrink-0 place-items-center rounded-2xl ${tint}`}><Icon className="size-5" aria-hidden /></span>
          <div><p className="eyebrow">{label}</p><p className="display-num text-[26px] leading-tight">{value}</p><p className="text-xs text-muted">{sub}</p></div>
        </div>
      ))}
    </section>
  );
}

/* ------------------------------ Who's next ------------------------------ */

function seatSuggestion(s: Suggestion) {
  return s.kind === "reservation"
    ? api(`/reservations/${s.id}`, { method: "PATCH", body: { status: "seated" } })
    : api(`/waitlist/${s.id}/seat`, { method: "POST", body: { tableId: s.tableId } });
}

function NextUp({ state, busy, act, onPick }: { state: State; busy: boolean; act: Act; onPick: (id: number) => void }) {
  const byId = useMemo(() => new Map(state.tables.map((t) => [t.id, t])), [state.tables]);
  return (
    <section aria-labelledby="next-title" className="relative flex shrink-0 flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-emerald to-emerald-2 p-4 text-white shadow-[0_20px_40px_-20px_rgb(14_59_49/.9)] lg:max-h-[52%]">
      <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-amber/25 blur-2xl" aria-hidden />
      <div className="relative flex min-h-0 flex-col">
        <h2 id="next-title" className="flex items-center gap-2 font-display text-2xl font-bold"><Wand2 className="size-5 text-amber" /> Who's next?</h2>
        <p className="mb-3 text-xs text-white/65">Best party for every free table — bookings first, then walk-ins by wait and fit.</p>
        {state.suggestions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/25 p-4 text-sm text-white/70">No one to seat right now. Free tables appear here as soon as a party fits.</p>
        ) : (
          <ul className="-mr-1 min-h-0 space-y-2 overflow-y-auto pr-1">
            {state.suggestions.map((s, i) => {
              const t = byId.get(s.tableId)!;
              return (
                <li key={`${s.kind}${s.id}`} className="rise flex items-center gap-3 rounded-xl bg-white p-2.5 text-cream shadow-sm" style={{ animationDelay: `${i * 50}ms` }}>
                  <button onClick={() => onPick(t.id)} aria-label={`Show table ${t.name}`}
                    className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#d4efe2] font-display text-lg font-bold text-sage hover:ring-2 hover:ring-sage">{t.name}</button>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold leading-tight">{s.name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs">
                      <span className={`rounded-full px-1.5 py-px text-[10px] font-bold ${s.kind === "reservation" ? "bg-[#fde9c8] text-saffron" : "bg-[#e3e0fb] text-[#4b3fb0]"}`}>{s.kind === "reservation" ? "Booking" : "Walk-in"}</span>
                      <span className="font-semibold text-muted">{s.partySize} guests</span>
                    </p>
                    <p className="mt-0.5 text-[11px] leading-snug text-muted">{s.reason}</p>
                  </div>
                  <Button variant="primary" disabled={busy} onClick={() => act(() => seatSuggestion(s), `Seated ${s.name} at ${t.name}.`)}>Seat <ChevronRight className="size-3.5" /></Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

/* ------------------------------ Table detail ------------------------------ */

function TableDetail({ table, state, busy, act, onClose }: { table: Table | null; state: State; busy: boolean; act: Act; onClose: () => void }) {
  if (!table) return null;
  const sug = state.suggestions.find((s) => s.tableId === table.id);
  const fitting = state.waitlist.filter((w) => w.party_size <= table.capacity);
  const setStatus = (status: "free" | "cleaning", msg: string) => act(() => api(`/tables/${table.id}`, { method: "PATCH", body: { status } }), msg);
  return (
    <section aria-label={`Table ${table.name}`} className="rise absolute bottom-4 left-1/2 z-20 w-[min(720px,calc(100%-2rem))] -translate-x-1/2 rounded-2xl border border-line bg-panel/95 p-3 shadow-[0_24px_60px_-20px_rgb(29_36_34/.55)] backdrop-blur">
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
            ? <p className="mt-1 flex items-center gap-2"><Avatar name={table.seated_name ?? "?"} size="size-7" /><b>{table.seated_name}</b> · {table.seated_size} guests · due out {table.seated_until ? hhmm(table.seated_until) : "—"}</p>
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
              <li key={r.id} className={`rounded-xl border p-3 transition hover:shadow-md ${late > 15 ? "border-terracotta/50 bg-[#fff6f4]" : "border-line bg-panel"}`}>
                <div className="flex items-center gap-3">
                  <div className="w-12 shrink-0 text-center">
                    <p className="display-num text-lg leading-none">{hhmm(r.start_at)}</p>
                  </div>
                  <Avatar name={r.guest_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold leading-tight">{r.guest_name}</p>
                    <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-muted">
                      <span className="shrink-0 font-semibold">{r.party_size} guests</span>·
                      {r.table_id ? <button className="shrink-0 font-semibold text-emerald-2 underline decoration-dotted underline-offset-2" onClick={() => onPick(r.table_id!)}>{r.table_name}</button> : "No table"}
                      <NoteTag notes={r.notes} />
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${cls}`}>{label}</span>
                </div>
                {late > 15 && <p className="mt-2 text-xs font-bold text-terracotta">{late} min late — call them or mark no-show.</p>}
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
      <form onSubmit={add} noValidate className="grid grid-cols-[1fr_1fr_72px] gap-2 rounded-xl bg-raised/60 p-3">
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
              <li key={w.id} className="flex items-center gap-3 rounded-xl border border-line bg-panel p-3">
                <span className="grid size-7 place-items-center rounded-full bg-emerald text-xs font-extrabold text-white">{i + 1}</span>
                <Avatar name={w.guest_name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{w.guest_name} <span className="font-semibold text-muted">· {w.party_size} guests</span></p>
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
