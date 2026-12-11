import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Check, Clock, Loader2, MapPin, Minus, Phone, Plus, Sparkles, Star, Users, X } from "lucide-react";
import { api, ApiError, t12 } from "./api";
import type { Guest } from "./types";

/** Public page for guests: book a table at Marigold Lounge. Writes into the same system the host sees live. */
type Avail = { ok: boolean };
type Done = { id: number; table: string; name: string; party: number; date: string; time: string };

const pad = (n: number) => String(n).padStart(2, "0");
const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const SLOTS = Array.from({ length: 22 }, (_, i) => { const m = 12 * 60 + i * 30; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; }); // 12:00 … 22:30

type Theme = Record<"accent" | "accentText" | "accentSoft" | "accentBorder" | "accentBorderHover" | "onAccent" | "muted" | "faint" | "card" | "input" | "chipOff" | "disabled" | "err" | "primaryBtn" | "ticketWrap", string>;
const DARK: Theme = {
  accent: "text-[#f5b83d]", accentText: "text-[#f8d58a]", accentSoft: "bg-[#f5b83d]/15", accentBorder: "border-[#f5b83d]/30", accentBorderHover: "hover:border-[#f5b83d] hover:bg-[#f5b83d]/10",
  onAccent: "border-[#f5b83d] bg-[#f5b83d] text-[#2a1708]", muted: "text-[#e9dcc5]/70", faint: "text-[#e9dcc5]/50",
  card: "rounded-3xl border border-[#f5b83d]/20 bg-[#1f1410]/80 p-5 shadow-2xl shadow-black/40 backdrop-blur sm:p-7",
  input: "guest-input", chipOff: "border-white/15 text-[#e9dcc5]/70 hover:border-[#f5b83d]/50", disabled: "cursor-not-allowed border-white/5 text-white/25 line-through",
  err: "border-red-400/30 bg-red-500/10 text-red-200",
  primaryBtn: "bg-gradient-to-r from-[#f5b83d] to-[#e8892b] text-[#2a1708] shadow-xl shadow-[#e8892b]/25",
  ticketWrap: "",
};
const LIGHT: Theme = {
  accent: "text-emerald", accentText: "text-emerald-2", accentSoft: "bg-emerald/10", accentBorder: "border-line", accentBorderHover: "hover:border-emerald hover:bg-emerald/5",
  onAccent: "border-emerald bg-emerald text-white", muted: "text-muted", faint: "text-muted",
  card: "rounded-xl border border-line bg-white p-5",
  input: "rounded-md border border-line bg-white px-3 py-2 text-sm outline-none focus:border-emerald focus:ring-2 focus:ring-emerald/20",
  chipOff: "border-line text-muted hover:border-emerald/50", disabled: "cursor-not-allowed border-line/60 bg-raised text-gray-300 line-through",
  err: "border-red-200 bg-red-50 text-red-700",
  primaryBtn: "bg-emerald text-white shadow-sm hover:bg-emerald-2",
  ticketWrap: "",
};

const OCCASIONS = ["Birthday", "Anniversary", "Business", "Date night"];

export default function GuestBooking({ embedded = false, onBooked }: { embedded?: boolean; onBooked?: () => void } = {}) {
  const T = embedded ? LIGHT : DARK;
  const today = useMemo(() => new Date(), []);
  useEffect(() => { if (!embedded) document.title = "Book a table — Marigold Lounge, Koregaon Park"; }, [embedded]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(d.getDate() + i); return d; }), [today]);
  const [party, setParty] = useState(2);
  const [date, setDate] = useState(isoDay(today));
  const [time, setTime] = useState<string | null>(null);
  const [avail, setAvail] = useState<Record<string, boolean | undefined>>({});
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [occasion, setOccasion] = useState<string | null>(null); const [notes, setNotes] = useState("");
  const [guest, setGuest] = useState<Guest | null>(null);
  const [saving, setSaving] = useState(false); const [err, setErr] = useState("");
  const [done, setDone] = useState<Done | null>(null); const [cancelled, setCancelled] = useState(false);

  // Check every time slot for this party + day (fast: one small query each)
  useEffect(() => {
    let stop = false;
    setAvail({}); setTime(null);
    const now = new Date(); const nowHm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const open = SLOTS.filter((s) => date !== isoDay(now) || s > nowHm);
    Promise.all(open.map((s) => api<Avail>(`/availability?partySize=${party}&date=${date}&time=${s}`).then((r) => [s, r.ok] as const).catch(() => [s, false] as const)))
      .then((rows) => { if (!stop) setAvail(Object.fromEntries(rows)); });
    return () => { stop = true; };
  }, [party, date]);

  // Guest memory: welcome back regulars by phone
  useEffect(() => {
    if (!/^\+?[0-9 ()-]{7,18}$/.test(phone.trim())) { setGuest(null); return; }
    const h = setTimeout(() => api<Guest>(`/guest?phone=${encodeURIComponent(phone.trim())}`).then((g) => {
      setGuest(g.visits ? g : null);
      if (g.name && !name.trim()) setName(g.name);
    }).catch(() => setGuest(null)), 350);
    return () => clearTimeout(h);
  }, [phone]); // eslint-disable-line react-hooks/exhaustive-deps

  const loaded = Object.keys(avail).length > 0;
  const slots = SLOTS.filter((s) => s in avail);
  const submit = async () => {
    setErr("");
    if (!time) return setErr("Please choose a time.");
    if (name.trim().length < 2) return setErr("Please enter your name.");
    if (!/^\+?[0-9 ()-]{7,18}$/.test(phone.trim())) return setErr("Please enter a valid phone number.");
    setSaving(true);
    try {
      const r = await api<{ id: number; table: string }>("/reservations", { method: "POST",
        body: { guestName: name.trim(), phone: phone.trim(), partySize: party, date, time, notes: [occasion, notes.trim()].filter(Boolean).join(" · ") } });
      setDone({ id: r.id, table: r.table, name: name.trim(), party, date, time }); onBooked?.();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Something went wrong. Please try again."); }
    finally { setSaving(false); }
  };
  const cancel = async () => {
    if (!done) return;
    setSaving(true);
    try { await api(`/reservations/${done.id}`, { method: "PATCH", body: { status: "cancelled" } }); setCancelled(true); onBooked?.(); }
    catch { setErr("Could not cancel. Please call us."); }
    finally { setSaving(false); }
  };

  const form = (<>
          {done ? (
      <Ticket T={T} done={done} cancelled={cancelled} saving={saving} onCancel={cancel} onNew={() => { setDone(null); setCancelled(false); setTime(null); setNotes(""); setOccasion(null); }} />
    ) : (
      <div className={embedded ? "space-y-5" : "space-y-6"}>
        <Step T={T} n={1} title="How many guests?" Icon={Users}>
          <div className="flex items-center gap-3">
            <button aria-label="Fewer guests" onClick={() => setParty((p) => Math.max(1, p - 1))} className={`grid size-11 place-items-center rounded-full border ${T.accentBorder} ${T.accentBorderHover}`}><Minus className="size-4" /></button>
            <span className={`w-16 text-center text-4xl tabular-nums ${embedded ? "font-semibold" : "font-serif"}`} aria-live="polite">{party}</span>
            <button aria-label="More guests" onClick={() => setParty((p) => Math.min(8, p + 1))} className={`grid size-11 place-items-center rounded-full border ${T.accentBorder} ${T.accentBorderHover}`}><Plus className="size-4" /></button>
            <span className={`text-sm ${T.muted}`}>{party === 8 ? "For 9+ please call us" : "guests"}</span>
          </div>
        </Step>

        <Step T={T} n={2} title="Choose a day" Icon={CalendarDays}>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {days.map((d, i) => { const v = isoDay(d); const on = v === date; return (
              <button key={v} onClick={() => setDate(v)} aria-pressed={on}
                className={`min-w-[64px] rounded-2xl border px-3 py-2 text-center transition ${on ? T.onAccent : `${T.accentBorder} ${T.accentBorderHover}`}`}>
                <span className="block text-[11px] font-semibold uppercase tracking-wider opacity-80">{i === 0 ? "Today" : i === 1 ? "Tmrw" : d.toLocaleDateString("en-IN", { weekday: "short" })}</span>
                <span className={`block text-2xl leading-tight ${embedded ? "font-semibold" : "font-serif"}`}>{d.getDate()}</span>
                <span className="block text-[11px] opacity-70">{d.toLocaleDateString("en-IN", { month: "short" })}</span>
              </button>); })}
          </div>
        </Step>

        <Step T={T} n={3} title="Pick a time" Icon={Clock}>
          {!loaded ? <p className={`flex items-center gap-2 text-sm ${T.muted}`}><Loader2 className="size-4 animate-spin" /> Checking live table availability…</p>
            : slots.length === 0 ? <p className={`text-sm ${T.muted}`}>No more seatings today — please choose another day.</p>
            : <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
                {slots.map((s) => { const ok = avail[s]; const on = time === s; return (
                  <button key={s} disabled={!ok} onClick={() => setTime(s)} aria-pressed={on}
                    title={ok ? "Table available" : "Fully booked"}
                    className={`rounded-xl border px-1 py-2 text-sm font-semibold tabular-nums transition ${on ? `${T.onAccent} shadow-md` : ok ? `${T.accentBorder} ${T.accentBorderHover}` : T.disabled}`}>
                    {t12(s)}
                  </button>); })}
              </div>}
          {loaded && slots.length > 0 && <p className={`mt-2 text-xs ${T.faint}`}>Live from our floor — crossed-out times are fully booked for {party}.</p>}
        </Step>

        <Step T={T} n={4} title="Your details" Icon={Star}>
          <div className="grid gap-3 sm:grid-cols-2">
            <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="Phone number" aria-label="Phone number" className={T.input} />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" aria-label="Full name" className={T.input} />
          </div>
          {guest && (guest.risk
            ? <p className={`mt-2 text-sm ${T.accentText}`}>Welcome back! We'll send a reminder before your visit.</p>
            : <p className={`mt-2 flex items-center gap-2 text-sm ${T.accentText}`}><Star className="size-4 fill-amber-400 text-amber-500" /> Welcome back{guest.name ? `, ${guest.name.split(" ")[0]}` : ""}! {guest.visits} visits{guest.vip ? " — you're one of our regulars ✨" : ""}</p>)}
          <div className="mt-3 flex flex-wrap gap-2">
            {OCCASIONS.map((o) => (
              <button key={o} onClick={() => setOccasion(occasion === o ? null : o)} aria-pressed={occasion === o}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${occasion === o ? T.onAccent : T.chipOff}`}>{o}</button>
            ))}
          </div>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={150} placeholder="Allergies or requests (optional)" aria-label="Requests" className={`${T.input} mt-3 w-full`} />
        </Step>

        {err && <p role="alert" className={`rounded-xl border px-3 py-2 text-sm ${T.err}`}>{err}</p>}
        <button onClick={submit} disabled={saving}
          className={`flex w-full items-center justify-center gap-2 py-3.5 text-base font-bold transition hover:brightness-110 disabled:opacity-60 ${embedded ? "rounded-lg" : "rounded-2xl"} ${T.primaryBtn}`}>
          {saving && <Loader2 className="size-5 animate-spin" />}
          {time ? `Reserve for ${party} · ${t12(time)}` : "Reserve a table"}
        </button>
      </div>
    )}
  </>);

  if (embedded) return (
    <div className="grid gap-4 p-1 xl:grid-cols-[minmax(0,1fr)_280px]">
      <section aria-label="Book a table" className={T.card}>{form}</section>
      <aside className="h-fit space-y-3 rounded-xl border border-line bg-raised/40 p-4 text-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-emerald">Guest booking</p>
        <p className="text-muted">The same flow guests use online. Bookings land on the floor plan and in Reservations instantly.</p>
        <ul className="space-y-1.5 text-muted">
          <li className="flex items-center gap-2"><MapPin className="size-4 text-emerald" /> Lane 6, Koregaon Park, Pune</li>
          <li className="flex items-center gap-2"><Clock className="size-4 text-emerald" /> Open daily · 12 PM – 11 PM</li>
        </ul>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {["Instant confirmation", "Best table picked", "Free cancellation"].map((t) => (
            <span key={t} className="flex items-center gap-1 rounded-full bg-emerald/10 px-2 py-0.5 font-medium text-emerald-2"><Check className="size-3" /> {t}</span>
          ))}
        </div>
        <a href="/book" target="_blank" rel="noreferrer" className="inline-block text-xs font-semibold text-emerald hover:underline">Open the public guest page ↗</a>
      </aside>
    </div>
  );

  return (
    <div className="guest-page min-h-screen text-[#fbf3e4]">
      <div className="mx-auto grid min-h-screen max-w-6xl gap-8 px-5 py-8 lg:grid-cols-[1fr_1.15fr] lg:items-center lg:py-12">
        {/* ---------- Story side ---------- */}
        <section className="relative">
          <div className="marigold-bloom" aria-hidden />
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.3em] text-[#f5b83d]"><Sparkles className="size-4" /> Reservations</p>
          <h1 className="mt-3 font-serif text-5xl leading-[1.05] sm:text-6xl">Marigold<br /><span className="italic text-[#f5b83d]">Lounge</span></h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#e9dcc5]/85">
            Modern Indian plates, slow-cooked curries and saffron cocktails under warm marigold light. Pick a time — we'll hold the right table for you.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-[#e9dcc5]/80">
            <li className="flex items-center gap-2"><MapPin className="size-4 text-[#f5b83d]" /> Lane 6, Koregaon Park, Pune</li>
            <li className="flex items-center gap-2"><Clock className="size-4 text-[#f5b83d]" /> Open daily · 12 PM – 11 PM</li>
            <li className="flex items-center gap-2"><Phone className="size-4 text-[#f5b83d]" /> +91 20 0000 0000 (demo)</li>
          </ul>
          <div className="mt-6 flex flex-wrap gap-2 text-xs">
            {["Instant confirmation", "Best table picked for you", "Free cancellation"].map((t) => (
              <span key={t} className="flex items-center gap-1.5 rounded-full border border-[#f5b83d]/30 bg-[#f5b83d]/10 px-3 py-1 text-[#f8d58a]"><Check className="size-3.5" /> {t}</span>
            ))}
          </div>
          <a href="/" className="mt-8 inline-block text-xs text-[#e9dcc5]/50 underline-offset-4 hover:text-[#f5b83d] hover:underline">Staff? Open the host dashboard →</a>
        </section>

        {/* ---------- Booking card ---------- */}
        <section aria-label="Book a table" className={T.card}>{form}</section>
      </div>
    </div>
  );
}

function Step({ T, n, title, Icon, children }: { T: Theme; n: number; title: string; Icon: typeof Users; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2.5 flex items-center gap-2 text-sm font-semibold">
        <span className={`grid size-6 place-items-center rounded-full text-xs ${T.accentSoft} ${T.accent}`}>{n}</span>
        <Icon className={`size-4 ${T.accent}`} /> {title}
      </p>
      {children}
    </div>
  );
}

function Ticket({ T, done, cancelled, saving, onCancel, onNew }: { T: Theme; done: Done; cancelled: boolean; saving: boolean; onCancel: () => void; onNew: () => void }) {
  const code = `MGL-${String(done.id).padStart(4, "0")}`;
  const day = new Date(`${done.date}T00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  return (
    <div className="rise text-center">
      <div className={`mx-auto grid size-16 place-items-center rounded-full ${cancelled ? "bg-gray-400/20" : "bg-[#f5b83d] text-[#2a1708] shadow-xl shadow-[#f5b83d]/40"}`}>
        {cancelled ? <X className="size-8" /> : <Check className="size-8" strokeWidth={3} />}
      </div>
      <h2 className="mt-4 font-serif text-3xl">{cancelled ? "Booking cancelled" : `See you soon, ${done.name.split(" ")[0]}!`}</h2>
      <p className={`mt-1 text-sm ${T.muted}`}>{cancelled ? "Your table has been released. We hope to see you another time." : "Your table is confirmed and held for you."}</p>

      <div className={`ticket mx-auto mt-6 max-w-sm text-left ${cancelled ? "opacity-50" : ""}`}>
        <div className="flex items-center justify-between border-b border-dashed border-[#2a1708]/30 pb-3">
          <div><p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#8a5a1c]">Marigold Lounge</p><p className="font-serif text-xl text-[#2a1708]">Table {done.table}</p></div>
          <div className="text-right"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#8a5a1c]">Booking</p><p className="font-mono text-sm font-bold text-[#2a1708]">{code}</p></div>
        </div>
        <dl className="grid grid-cols-3 gap-2 pt-3 text-[#2a1708]">
          <div><dt className="text-[10px] uppercase tracking-wider text-[#8a5a1c]">Date</dt><dd className="text-sm font-semibold">{day}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider text-[#8a5a1c]">Time</dt><dd className="text-sm font-semibold">{t12(done.time)}</dd></div>
          <div><dt className="text-[10px] uppercase tracking-wider text-[#8a5a1c]">Guests</dt><dd className="text-sm font-semibold">{done.party}</dd></div>
        </dl>
        <p className="mt-3 text-[11px] text-[#6b4a1f]">Koregaon Park, Pune · Please arrive within 15 minutes of your time.</p>
      </div>

      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {!cancelled && <button onClick={onCancel} disabled={saving} className={`rounded-xl border px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${T.err}`}>{saving ? "Cancelling…" : "Cancel booking"}</button>}
        <button onClick={onNew} className="rounded-xl bg-[#f5b83d] px-4 py-2.5 text-sm font-bold text-[#2a1708] hover:brightness-110">Book another table</button>
      </div>
    </div>
  );
}
