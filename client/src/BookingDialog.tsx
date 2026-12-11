import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, CalendarPlus, Loader2, Star, Wand2, X } from "lucide-react";
import type { Guest } from "./types";
export type Booked = { id: number; table: string; name: string; party: number; time: string; date: string; reason: string; guest: Guest | null };
import { TablePicker, type PickTable } from "./TablePicker";
import { api, ApiError, hhmm, t12 } from "./api";
import { Button, Field, inputCls } from "./ui";

type Preview = { ok: true; table: string; tableId: number; reason: string; tables: PickTable[] } | { ok: false; alternatives: string[]; tables?: PickTable[] } | null;

const nextQuarter = () => {
  const d = new Date(Date.now() + 30 * 60000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export function BookingDialog({ today, onClose, onBooked }: { today: string; onClose: () => void; onBooked: (msg: string, info: Booked) => void }) {
  const [f, setF] = useState({ guestName: "", phone: "", partySize: "2", date: today, time: nextQuarter(), notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<Preview>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [guest, setGuest] = useState<Guest | null>(null);
  const [chosen, setChosen] = useState<number | null>(null); // table picked on the floor plan (null = use the best one)
  const dlg = useRef<HTMLDialogElement>(null);

  // Guest memory: recognise the phone number as the host types it
  useEffect(() => {
    if (!/^\+?[0-9 ()-]{7,18}$/.test(f.phone.trim())) { setGuest(null); return; }
    const h = setTimeout(() => {
      api<Guest>(`/guest?phone=${encodeURIComponent(f.phone.trim())}`).then((g) => {
        setGuest(g.visits || g.noShows ? g : null);
        if (g.name) setF((p) => (p.guestName.trim() ? p : { ...p, guestName: g.name! }));
      }).catch(() => setGuest(null));
    }, 300);
    return () => clearTimeout(h);
  }, [f.phone]);

  useEffect(() => { dlg.current?.showModal(); }, []);

  // Live preview: which table would we get? (debounced)
  useEffect(() => {
    const n = Number(f.partySize);
    if (!f.date || !/^\d{2}:\d{2}$/.test(f.time) || !Number.isInteger(n) || n < 1 || n > 8) { setPreview(null); return; }
    setChecking(true);
    const ctl = setTimeout(() => {
      api<Preview>(`/availability?partySize=${n}&date=${f.date}&time=${f.time}`)
        .then((p) => { setPreview(p); setChosen((c) => (c && p?.tables?.find((t) => t.id === c)?.ok ? c : null)); })
        .catch(() => setPreview(null)).finally(() => setChecking(false));
    }, 250);
    return () => clearTimeout(ctl);
  }, [f.partySize, f.date, f.time]);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => {
    setF((p) => ({ ...p, [k]: e.target.value }));
    setErrors((p) => ({ ...p, [k]: "" }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (f.guestName.trim().length < 2) errs.guestName = "Name needs at least 2 letters";
    if (!/^\+?[0-9 ()-]{7,18}$/.test(f.phone.trim())) errs.phone = "Enter a valid phone number";
    const n = Number(f.partySize);
    if (!Number.isInteger(n) || n < 1 || n > 8) errs.partySize = "1 to 8 guests";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true); setFormError("");
    try {
      const r = await api<{ id: number; table: string; reason: string }>("/reservations", { method: "POST", body: { ...f, partySize: n, ...(chosen ? { tableId: chosen } : {}) } });
      onBooked(`Booked ${f.guestName.trim()} (${n}) at ${t12(f.time)} → table ${r.table}. ${r.reason}`,
        { id: r.id, table: r.table, name: f.guestName.trim(), party: n, time: f.time, date: f.date, reason: r.reason, guest });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors((err.data.fields as Record<string, string>) ?? {});
        setFormError(err.message);
        if (err.data.alternatives) setPreview({ ok: false, alternatives: err.data.alternatives as string[] });
      } else setFormError("Something went wrong");
    } finally { setSaving(false); }
  }

  return (
    <dialog ref={dlg} onClose={onClose} aria-labelledby="bk-title"
      className="m-auto max-h-[calc(100vh-2rem)] w-[min(1040px,calc(100vw-2rem))] rounded-lg card p-0 text-cream backdrop:bg-black/70">
      <form onSubmit={submit} noValidate className="grid gap-x-6 gap-y-4 p-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="flex items-center justify-between md:col-span-2">
          <h2 id="bk-title" className="flex items-center gap-2 text-lg font-semibold"><CalendarPlus className="size-5 text-emerald" /> New reservation</h2>
          <button type="button" onClick={() => dlg.current?.close()} aria-label="Close" className="rounded p-1 text-muted hover:text-cream"><X /></button>
        </div>
        <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Guest name" error={errors.guestName}>
            <input autoFocus className={inputCls(errors.guestName)} value={f.guestName} onChange={set("guestName")} placeholder="e.g. Priya Nair" />
          </Field>
          <Field label="Phone" error={errors.phone}>
            <input className={inputCls(errors.phone)} value={f.phone} onChange={set("phone")} inputMode="tel" placeholder="+91 98200 00000" />
          </Field>
          <div className="col-span-2 grid grid-cols-[100px_1fr_1fr] gap-3">
            <Field label="Party size" error={errors.partySize}>
              <input type="number" min={1} max={8} className={inputCls(errors.partySize)} value={f.partySize} onChange={set("partySize")} />
            </Field>
            <Field label="Date" error={errors.date}>
              <input type="date" min={today} className={inputCls(errors.date)} value={f.date} onChange={set("date")} />
            </Field>
            <Field label="Time" error={errors.time}>
              <input type="time" step={900} className={inputCls(errors.time)} value={f.time} onChange={set("time")} />
            </Field>
          </div>
        </div>
        {guest && (
          guest.risk ? (
            <div role="status" className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span><b>Guest memory:</b> {guest.name ?? "This guest"} has <b>{guest.noShows} past no-shows</b>{guest.visits ? ` and ${guest.visits} visit${guest.visits > 1 ? "s" : ""}` : ""}. Consider calling to confirm, or asking for a deposit.</span>
            </div>
          ) : (
            <div role="status" className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <Star className="mt-0.5 size-4 shrink-0 fill-amber-400 text-amber-500" />
              <span><b>Welcome back{guest.name ? `, ${guest.name}` : ""}!</b> {guest.visits} past visit{guest.visits > 1 ? "s" : ""}{guest.vip ? " — VIP regular" : ""}{guest.lastVisit ? `, last on ${new Date(guest.lastVisit).toLocaleDateString(undefined, { day: "numeric", month: "short" })}` : ""}.</span>
            </div>
          )
        )}
        <Field label="Notes (optional)" error={errors.notes}>
          <input className={inputCls(errors.notes)} value={f.notes} onChange={set("notes")} placeholder="Allergies, occasion, seating wish…" maxLength={200} />
        </Field>
        </div>

        {/* Live table preview */}
        <div className="min-h-16 self-start rounded-md border border-line bg-raised/60 p-3 text-sm" aria-live="polite">
          {checking ? <span className="flex items-center gap-2 text-muted"><Loader2 className="size-4 animate-spin" /> Checking tables…</span>
            : preview?.ok ? (
              <div className="space-y-3">
                {chosen && chosen !== preview.tableId ? (
                  <p className="flex gap-2"><Wand2 className="mt-0.5 size-4 shrink-0 text-emerald" /><span><b className="text-emerald-2">Table {preview.tables.find((t) => t.id === chosen)?.name}</b> — your choice ({preview.tables.find((t) => t.id === chosen)?.capacity} seats). Best fit was {preview.table}. <button type="button" className="font-semibold text-emerald underline" onClick={() => setChosen(null)}>Use best</button></span></p>
                ) : (
                  <p className="flex gap-2"><Wand2 className="mt-0.5 size-4 shrink-0 text-emerald" /><span><b className="text-emerald-2">Table {preview.table}</b> — {preview.reason}</span></p>
                )}
                <TablePicker tables={preview.tables} bestId={preview.tableId} chosen={chosen} onChoose={setChosen} party={Number(f.partySize)} />
              </div>
            ) : preview && !preview.ok ? (
              <div>
                <p className="font-semibold text-terracotta">Fully booked for {f.partySize} at {t12(f.time)}. No double-booking allowed.</p>
                {preview.alternatives.length ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-muted">Free instead:</span>
                    {preview.alternatives.map((a) => (
                      <button key={a} type="button" onClick={() => setF((p) => ({ ...p, time: hhmm(a) }))}
                        className="rounded-full border border-emerald/40 bg-white px-3 py-1 font-bold text-emerald-2 hover:bg-emerald hover:text-white">{hhmm(a)}</button>
                    ))}
                  </div>
                ) : <p className="mt-1 text-muted">No nearby time works — try another day.</p>}
              </div>
            ) : <span className="text-muted">Enter party size, date and time to see which table you'd get.</span>}
        </div>

        {formError && <p role="alert" className="text-sm font-semibold text-terracotta md:col-span-2">{formError}</p>}
        <div className="flex justify-end gap-2 md:col-span-2">
          <Button onClick={() => dlg.current?.close()}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving || (preview !== null && !preview.ok)}>
            {saving && <Loader2 className="size-4 animate-spin" />} Confirm reservation
          </Button>
        </div>
      </form>
    </dialog>
  );
}
