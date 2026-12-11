import { memo } from "react";
import { Receipt } from "lucide-react";
import type { Reservation, Table } from "./types";
import { hhmm, minsBetween } from "./api";

/** Made-up demo menu (₹). Bills are generated from party size, so every table has a believable bill. */
const MENU = [
  { name: "Tandoori Paneer Tikka", price: 495, per: "share" },
  { name: "Galouti Kebab", price: 645, per: "share" },
  { name: "Dal Makhani", price: 425, per: "share" },
  { name: "Butter Chicken", price: 695, per: "share" },
  { name: "Lamb Rogan Josh", price: 845, per: "share" },
  { name: "Garlic Naan", price: 125, per: "guest" },
  { name: "Saffron Pulao", price: 345, per: "share" },
  { name: "Fresh Lime Soda", price: 195, per: "guest" },
  { name: "Gulab Jamun Brûlée", price: 395, per: "share" },
  { name: "Masala Chai", price: 165, per: "guest" },
] as const;
const GST = 0.05, SERVICE = 0.1;
const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** Deterministic order: same table + guest always gives the same bill. Fewer items while the meal is young. */
function order(seed: string, party: number, progress: number) {
  let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const shares = Math.max(2, Math.ceil(party / 2) + 1);
  const picks = MENU.filter((_, i) => ((h >> i) & 1) === 1 || i === 5 || i === 7);
  const count = Math.max(3, Math.round(picks.length * Math.min(1, 0.35 + progress)));
  return picks.slice(0, count).map((m) => {
    const qty = m.per === "guest" ? party : Math.max(1, Math.round(shares / 2));
    return { name: m.name, qty, amount: qty * m.price };
  });
}

type Bill = { table: Table; guest: string; party: number; status: "open" | "paid"; since: string; lines: ReturnType<typeof order> };

export const Bills = memo(function Bills({ tables, reservations, now }: { tables: Table[]; reservations: Reservation[]; now: string }) {
  const bills: (Bill | { table: Table; empty: true })[] = tables.map((t) => {
    if (t.view === "seated" && t.seated_name) {
      const left = t.seated_until ? minsBetween(t.seated_until, now) : 45;
      const progress = Math.min(1, Math.max(0, (90 - left) / 90));
      return { table: t, guest: t.seated_name, party: t.seated_size ?? 2, status: "open" as const, since: t.seated_until ?? now, lines: order(t.name + t.seated_name, t.seated_size ?? 2, progress) };
    }
    const done = reservations.filter((r) => r.table_name === t.name && r.status === "completed").sort((a, b) => b.start_at.localeCompare(a.start_at))[0];
    if (done) return { table: t, guest: done.guest_name, party: done.party_size, status: "paid" as const, since: done.start_at, lines: order(t.name + done.guest_name, done.party_size, 1) };
    return { table: t, empty: true as const };
  });
  const total = (b: Bill) => { const sub = b.lines.reduce((s, l) => s + l.amount, 0); return { sub, gst: sub * GST, svc: sub * SERVICE, all: sub * (1 + GST + SERVICE) }; };
  const real = bills.filter((b): b is Bill => !("empty" in b));
  const openSum = real.filter((b) => b.status === "open").reduce((s, b) => s + total(b).all, 0);
  const paidSum = real.filter((b) => b.status === "paid").reduce((s, b) => s + total(b).all, 0);

  return (
    <div className="space-y-3 p-1">
      <div className="grid grid-cols-3 gap-2">
        {[["Running bills", inr(openSum), "text-amber-700"], ["Paid tonight", inr(paidSum), "text-green-700"], ["Total sales", inr(openSum + paidSum), "text-cream"]].map(([l, v, c]) => (
          <div key={l} className="rounded-lg border border-line bg-white p-3"><p className="text-xs text-muted">{l}</p><p className={`text-xl font-semibold ${c}`}>{v}</p></div>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {bills.map((b) => "empty" in b ? (
          <div key={b.table.id} className="rounded-lg border border-dashed border-line bg-white/60 p-3 text-sm text-muted">
            <p className="font-semibold text-cream">{b.table.name} <span className="font-normal text-muted">· {b.table.capacity} seats</span></p>
            <p className="mt-1">No bill yet</p>
          </div>
        ) : (() => { const t = total(b); return (
          <article key={b.table.id} className="rounded-lg border border-line bg-white p-3 text-sm shadow-sm">
            <header className="flex items-center gap-2">
              <Receipt className="size-4 text-emerald" />
              <p className="font-semibold">{b.table.name} · {b.guest}</p>
              <span className={`ml-auto rounded px-1.5 py-0.5 text-[11px] font-semibold ${b.status === "open" ? "bg-amber-100 text-amber-800" : "bg-green-100 text-green-800"}`}>{b.status === "open" ? "Running" : "Paid"}</span>
            </header>
            <p className="text-xs text-muted">{b.party} guests · {b.status === "open" ? `until ${hhmm(b.since)}` : `seated ${hhmm(b.since)}`}</p>
            <ul className="mt-2 space-y-0.5 border-t border-dashed border-line pt-2">
              {b.lines.map((l) => <li key={l.name} className="flex justify-between gap-2"><span className="truncate">{l.qty} × {l.name}</span><span className="tabular-nums">{inr(l.amount)}</span></li>)}
            </ul>
            <div className="mt-2 space-y-0.5 border-t border-dashed border-line pt-2 text-xs text-muted">
              <p className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{inr(t.sub)}</span></p>
              <p className="flex justify-between"><span>GST 5%</span><span className="tabular-nums">{inr(t.gst)}</span></p>
              <p className="flex justify-between"><span>Service charge 10%</span><span className="tabular-nums">{inr(t.svc)}</span></p>
            </div>
            <p className="mt-1 flex justify-between border-t border-line pt-1.5 font-semibold"><span>Total</span><span className="tabular-nums">{inr(t.all)}</span></p>
          </article>
        ); })())}
      </div>
      <p className="text-center text-xs text-muted">Demo bills from a made-up menu. Running bills grow as the meal goes on.</p>
    </div>
  );
});
