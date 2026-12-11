import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { CalendarPlus, Loader2, RotateCcw, UserPlus, Wand2, AlertTriangle, Inbox } from "lucide-react";
import { api, ApiError, hhmm, minsBetween } from "./api";
import type { Reservation, State, Suggestion, Table } from "./types";
import { FloorPlan } from "./FloorPlan";
import { Timeline } from "./Timeline";
import { BookingDialog } from "./BookingDialog";
import { Badge, Button, Field, inputCls, STATUS, Toasts, type ToastMsg } from "./ui";

export default function App() {
  const [state, setState] = useState<State | null>(null);
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [tab, setTab] = useState<"bookings" | "walkins">("bookings");
  const [view, setView] = useState<"floor" | "timeline">("floor");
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

  const act = useCallback(async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast("ok", ok); }
    catch (e) { toast("err", e instanceof ApiError ? e.message : "Something went wrong"); }
    finally { setBusy(false); load(); }
  }, [load, toast]);

  if (!state) {
    return (
      <div className="grid h-full place-items-center p-6 text-center">
        {loadError ? (
          <div className="space-y-3">
            <AlertTriangle className="mx-auto size-10 text-terracotta" />
            <p className="font-display text-2xl">Can't load the floor</p>
            <p className="text-muted">{loadError}</p>
            <Button variant="primary" onClick={load}>Try again</Button>
          </div>
        ) : <p className="flex items-center gap-2 text-muted"><Loader2 className="animate-spin" /> Loading tonight's floor…</p>}
      </div>
    );
  }

  const table = state.tables.find((t) => t.id === selected) ?? null;

  return (
    <div className="mx-auto max-w-[1500px] space-y-4 p-4 lg:p-6">
      <Header state={state} onNew={() => setBooking(true)}
        onReset={() => act(() => api("/reset", { method: "POST" }), "Demo data reset to a fresh evening.")} />
      {loadError && <p role="alert" className="rounded-lg border border-terracotta/50 bg-terracotta/10 px-3 py-2 text-sm">Connection lost — showing last known floor. {loadError}</p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-4">
          <section aria-label="Floor plan" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div role="tablist" aria-label="Floor view" className="flex rounded-lg border border-line bg-panel p-0.5">
                {(["floor", "timeline"] as const).map((v) => (
                  <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}
                    className={`rounded-md px-3 py-1 font-display text-xl font-semibold capitalize tracking-wide ${view === v ? "bg-raised text-cream" : "text-muted hover:text-cream"}`}>{v}</button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">{(["free", "soon", "seated", "cleaning"] as const).map((v) => <Badge key={v} view={v} />)}</div>
            </div>
            {view === "floor"
              ? <FloorPlan tables={state.tables} suggestions={state.suggestions} selected={selected} onSelect={setSelected} now={state.now} />
              : <Timeline tables={state.tables} reservations={state.reservations} now={state.now} onSelect={(id) => { setSelected(id); }} />}
          </section>
          <TableDetail table={table} state={state} busy={busy} act={act} />
        </div>

        <aside className="space-y-4">
          <NextUp state={state} busy={busy} act={act} onPick={setSelected} />
          <div className="rounded-lg card">
            <div role="tablist" className="flex border-b border-line">
              {([["bookings", `Bookings (${state.reservations.filter((r) => r.status === "booked").length})`], ["walkins", `Walk-ins (${state.waitlist.length})`]] as const).map(([k, label]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`flex-1 px-4 py-3 text-xs font-bold uppercase tracking-[0.18em] ${tab === k ? "border-b border-saffron text-saffron" : "text-muted hover:text-cream"}`}>{label}</button>
              ))}
            </div>
            {tab === "bookings" ? <Bookings list={state.reservations} now={state.now} busy={busy} act={act} onPick={setSelected} />
              : <Walkins state={state} act={act} toast={toast} reload={load} />}
          </div>
        </aside>
      </div>

      {booking && <BookingDialog today={state.now.slice(0, 10)} onClose={() => setBooking(false)}
        onBooked={(m) => { setBooking(false); toast("ok", m); load(); }} />}
      <Toasts items={toasts} dismiss={dismiss} />
    </div>
  );
}

type Act = (fn: () => Promise<unknown>, ok: string) => Promise<void>;

function Header({ state, onNew, onReset }: { state: State; onNew: () => void; onReset: () => void }) {
  const s = state.stats;
  const stats = [
    ["Tables in use", `${s.seatedNow}/${s.tables}`], ["Covers today", s.covers], ["Upcoming", s.upcoming], ["No-shows", s.noShows],
  ] as const;
  return (
    <header className="card rounded-lg px-6 py-4">
      <div className="flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-full border border-saffron/60 font-display text-2xl font-semibold italic text-saffron shadow-[inset_0_0_12px_rgb(201_166_104/.15)]" aria-hidden>ML</div>
          <div>
            <p className="eyebrow">TableFlow · Host stand</p>
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-wide">Maison Lumière</h1>
          </div>
        </div>
        <div className="hidden h-12 w-px bg-line lg:block" />
        <div>
          <p className="eyebrow">Tonight</p>
          <p className="font-display text-xl">{new Date(state.now).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })} <span className="text-saffron">· {hhmm(state.now)}</span></p>
        </div>
        <dl className="flex flex-1 flex-wrap justify-center gap-x-8 gap-y-2">
          {stats.map(([k, v]) => (
            <div key={k} className="text-center"><dt className="eyebrow">{k}</dt><dd className="display-num text-3xl leading-none">{v}</dd></div>
          ))}
        </dl>
        <div className="flex gap-2">
          <Button onClick={onReset} title="Reload the made-up demo evening"><RotateCcw className="size-4" /> Reset demo</Button>
          <Button variant="primary" onClick={onNew}><CalendarPlus className="size-4" /> New reservation</Button>
        </div>
      </div>
      <div className="gold-rule mt-4" />
    </header>
  );
}

function seatSuggestion(s: Suggestion) {
  return s.kind === "reservation"
    ? api(`/reservations/${s.id}`, { method: "PATCH", body: { status: "seated" } })
    : api(`/waitlist/${s.id}/seat`, { method: "POST", body: { tableId: s.tableId } });
}

function NextUp({ state, busy, act, onPick }: { state: State; busy: boolean; act: Act; onPick: (id: number) => void }) {
  const byId = useMemo(() => new Map(state.tables.map((t) => [t.id, t])), [state.tables]);
  return (
    <section aria-labelledby="next-title" className="rounded-lg border border-saffron/40 bg-gradient-to-b from-saffron/[.07] to-panel p-4">
      <h2 id="next-title" className="flex items-center gap-2 font-display text-2xl font-semibold tracking-wide"><Wand2 className="size-5 text-saffron" /> Who's next?</h2>
      <p className="mb-3 text-xs text-muted">Best party for every free table — bookings first, then walk-ins by wait time and fit.</p>
      {state.suggestions.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line p-3 text-sm text-muted">No one to seat right now. Free tables will light up here when a party fits.</p>
      ) : (
        <ul className="space-y-2">
          {state.suggestions.map((s) => {
            const t = byId.get(s.tableId)!;
            return (
              <li key={`${s.kind}${s.id}`} className="flex items-center gap-3 rounded-md border border-line bg-ink/60 p-3">
                <button onClick={() => onPick(t.id)} className="grid size-11 shrink-0 place-items-center rounded-lg border-2 border-sage/60 bg-sage/10 font-display text-lg font-bold" aria-label={`Show table ${t.name}`}>{t.name}</button>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{s.name} <span className="text-muted">· {s.partySize}p · {s.kind === "reservation" ? "booking" : "walk-in"}</span></p>
                  <p className="text-xs text-muted">{s.reason}</p>
                </div>
                <Button variant="primary" disabled={busy} onClick={() => act(() => seatSuggestion(s), `Seated ${s.name} at ${t.name}.`)}>Seat</Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TableDetail({ table, state, busy, act }: { table: Table | null; state: State; busy: boolean; act: Act }) {
  if (!table) return <p className="rounded-lg border border-dashed border-line p-4 text-sm text-muted">Tap a table to see who's there, what's next, and to change its status.</p>;
  const sug = state.suggestions.find((s) => s.tableId === table.id);
  const fitting = state.waitlist.filter((w) => w.party_size <= table.capacity);
  const setStatus = (status: "free" | "cleaning", msg: string) => act(() => api(`/tables/${table.id}`, { method: "PATCH", body: { status } }), msg);
  return (
    <section aria-label={`Table ${table.name}`} className="rounded-lg card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="font-display text-3xl font-semibold">Table {table.name}</h3>
        <Badge view={table.view} />
        <span className="text-sm text-muted">{table.capacity} seats · {table.zone}</span>
        <div className="ml-auto flex flex-wrap gap-2">
          {table.status === "seated" && <Button disabled={busy} onClick={() => setStatus("cleaning", `${table.name}: party left, now cleaning.`)}>Party left → clean</Button>}
          {table.status === "cleaning" && <Button variant="primary" disabled={busy} onClick={() => setStatus("free", `${table.name} is ready.`)}>Mark ready</Button>}
          {table.status === "free" && <Button disabled={busy} onClick={() => setStatus("cleaning", `${table.name} marked for cleaning.`)}>Needs cleaning</Button>}
        </div>
      </div>
      <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
        <div className="rounded-md bg-ink/60 p-3">
          <p className="eyebrow">Now</p>
          {table.status === "seated" ? <p><b>{table.seated_name}</b> · {table.seated_size} guests · due out {table.seated_until ? hhmm(table.seated_until) : "—"}</p>
            : <p>{STATUS[table.view].label}</p>}
        </div>
        <div className="rounded-md bg-ink/60 p-3">
          <p className="eyebrow">Next booking</p>
          {table.nextBooking ? <p><b>{table.nextBooking.guest_name}</b> · {table.nextBooking.party_size} at {hhmm(table.nextBooking.start_at)}</p> : <p className="text-muted">None today</p>}
        </div>
      </div>
      {table.status === "free" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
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

const RES_LABEL: Record<Reservation["status"], string> = { booked: "Booked", seated: "Seated", completed: "Done", no_show: "No-show", cancelled: "Cancelled" };

function Bookings({ list, now, busy, act, onPick }: { list: Reservation[]; now: string; busy: boolean; act: Act; onPick: (id: number) => void }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? list : list.filter((r) => r.status === "booked" || r.status === "seated");
  const patch = (r: Reservation, status: string, msg: string) => act(() => api(`/reservations/${r.id}`, { method: "PATCH", body: { status } }), msg);
  return (
    <div className="p-3">
      <label className="mb-2 flex items-center gap-2 px-1 text-xs text-muted">
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="accent-saffron" /> Show finished, no-shows and cancelled
      </label>
      {shown.length === 0 ? (
        <div className="grid place-items-center gap-1 p-8 text-center text-sm text-muted"><Inbox className="size-8" /> No bookings to show. Use “New booking” to add one.</div>
      ) : (
        <ul className="max-h-[520px] space-y-2 overflow-y-auto pr-1">
          {shown.map((r) => {
            const late = r.status === "booked" ? minsBetween(now, r.start_at) : 0;
            return (
              <li key={r.id} className={`rounded-md border p-3 ${late > 15 ? "border-terracotta/60" : "border-line"} bg-ink/50`}>
                <div className="flex items-center gap-3">
                  <span className="display-num w-14 text-2xl text-saffron">{hhmm(r.start_at)}</span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.guest_name} <span className="text-muted">· {r.party_size}p</span></p>
                    <p className="truncate text-xs text-muted">
                      {r.table_id ? <button className="underline decoration-dotted hover:text-cream" onClick={() => onPick(r.table_id!)}>Table {r.table_name}</button> : "No table"}
                      {r.notes && ` · ${r.notes}`}
                    </p>
                  </div>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${r.status === "booked" ? "bg-saffron/15 text-saffron" : r.status === "seated" ? "bg-terracotta/15 text-terracotta" : "bg-raised text-muted"}`}>{RES_LABEL[r.status]}</span>
                </div>
                {late > 15 && <p className="mt-1 text-xs font-semibold text-terracotta">{late} min late — call them or mark no-show.</p>}
                {r.status === "booked" && (
                  <div className="mt-2 flex gap-2">
                    <Button variant="primary" disabled={busy} onClick={() => patch(r, "seated", `Seated ${r.guest_name} at ${r.table_name}.`)}>Seat</Button>
                    <Button disabled={busy} onClick={() => patch(r, "no_show", `${r.guest_name} marked no-show. Table ${r.table_name} released.`)}>No-show</Button>
                    <Button variant="danger" disabled={busy} onClick={() => patch(r, "cancelled", `Cancelled ${r.guest_name}'s booking.`)}>Cancel</Button>
                  </div>
                )}
                {r.status === "seated" && (
                  <div className="mt-2"><Button disabled={busy} onClick={() => patch(r, "completed", `${r.guest_name} finished. ${r.table_name} is being cleaned.`)}>Finished → clean table</Button></div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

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
      toast("ok", r.quotedMin === 0 ? `${f.guestName} can be seated now — see “Who's next?”.` : `Added ${f.guestName}. Tell them about ${r.quotedMin} min.`);
      setF({ guestName: "", phone: "", partySize: "2" });
      reload();
    } catch (err) {
      if (err instanceof ApiError) { setErrors((err.data.fields as Record<string, string>) ?? {}); toast("err", err.message); }
    } finally { setSaving(false); }
  }

  return (
    <div className="space-y-3 p-3">
      <form onSubmit={add} noValidate className="grid grid-cols-[1fr_1fr_70px] gap-2 rounded-md border border-line bg-ink/40 p-3">
        <Field label="Name" error={errors.guestName}><input className={inputCls(errors.guestName)} value={f.guestName} onChange={(e) => setF({ ...f, guestName: e.target.value })} placeholder="Walk-in name" /></Field>
        <Field label="Phone" error={errors.phone}><input className={inputCls(errors.phone)} inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+91…" /></Field>
        <Field label="Size" error={errors.partySize}><input type="number" min={1} max={8} className={inputCls(errors.partySize)} value={f.partySize} onChange={(e) => setF({ ...f, partySize: e.target.value })} /></Field>
        <Button type="submit" variant="primary" disabled={saving} className="col-span-3">{saving ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />} Add to waitlist & quote wait</Button>
      </form>
      {state.waitlist.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted">Nobody waiting. Nice.</p>
      ) : (
        <ol className="space-y-2">
          {state.waitlist.map((w, i) => {
            const waited = Math.max(0, minsBetween(state.now, w.added_at));
            return (
              <li key={w.id} className="flex items-center gap-3 rounded-md border border-line bg-ink/50 p-3">
                <span className="grid size-8 place-items-center rounded-full bg-raised text-sm font-bold">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{w.guest_name} <span className="text-muted">· {w.party_size}p</span></p>
                  <p className="text-xs text-muted">Waiting {waited} min · quoted {w.quoted_min} min · <span className="text-saffron">now ~{w.liveWait} min</span></p>
                </div>
                <Button variant="danger" onClick={() => act(() => api(`/waitlist/${w.id}`, { method: "PATCH", body: { status: "left" } }), `${w.guest_name} removed from waitlist.`)}>Left</Button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
