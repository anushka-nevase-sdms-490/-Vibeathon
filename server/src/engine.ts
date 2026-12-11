import { db, type ReservationRow, type TableRow, type WaitRow } from "./db.js";
import { addMin, diffMin, nowLocal, toLocal, SLOT_MIN, LAST_SEATING, SERVICE_OPEN } from "./time.js";

const CLEAN_MIN = 10;

export const allTables = () => db.prepare("SELECT * FROM tables ORDER BY id").all() as TableRow[];
const liveResForTable = (tableId: number) =>
  db.prepare("SELECT * FROM reservations WHERE table_id = ? AND status IN ('booked','seated')")
    .all(tableId) as ReservationRow[];

const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart < bEnd && aEnd > bStart;

/** Is the table free for the whole window [start, end)? Considers bookings and who is sitting there now. */
export function tableFreeFor(t: TableRow, start: string, end: string, ignoreResId?: number): boolean {
  const now = nowLocal();
  if (t.status === "seated" && t.seated_until && overlaps(now, t.seated_until, start, end)) return false;
  if (t.status === "cleaning" && overlaps(now, addMin(now, CLEAN_MIN), start, end)) return false;
  return !liveResForTable(t.id).some(
    (r) => r.id !== ignoreResId && r.status === "booked" && overlaps(r.start_at, addMin(r.start_at, r.duration_min), start, end),
  );
}

export type Pick = { table: TableRow; reason: string };

/** Best fit: smallest table that fits the party and is free for the whole slot. */
export function pickTable(partySize: number, start: string, duration = SLOT_MIN): Pick | null {
  const end = addMin(start, duration);
  const fits = allTables()
    .filter((t) => t.capacity >= partySize && tableFreeFor(t, start, end))
    .sort((a, b) => a.capacity - partySize - (b.capacity - partySize) || a.id - b.id);
  const t = fits[0];
  if (!t) return null;
  const spare = t.capacity - partySize;
  const reason =
    spare === 0
      ? `${t.name} (${t.zone}) fits ${partySize} exactly — no seats wasted.`
      : `${t.name} (${t.zone}, ${t.capacity} seats) is the smallest free table for ${partySize}; ${fits.length - 1} other option(s) kept free for bigger groups.`;
  return { table: t, reason };
}

/** If a slot is full, suggest nearby times that work (same day, within service hours). */
export function alternatives(partySize: number, start: string): string[] {
  const d0 = new Date(start); d0.setMinutes(Math.round(d0.getMinutes() / 15) * 15);
  start = toLocal(d0);
  const day = start.slice(0, 10);
  const out: string[] = [];
  for (const step of [15, -15, 30, -30, 45, -45, 60, -60, 90, -90, 120, 150, 180]) {
    const s = addMin(start, step);
    const hhmm = s.slice(11);
    if (s.slice(0, 10) !== day || hhmm < SERVICE_OPEN || hhmm > LAST_SEATING || s < nowLocal()) continue;
    if (pickTable(partySize, s)) out.push(s);
    if (out.length === 3) break;
  }
  return out.sort();
}

/** When could a walk-in of this size sit down? Returns minutes from now. */
export function estimateWait(partySize: number, self?: WaitRow): number {
  const now = nowLocal();
  // Only parties who joined earlier AND compete for the same size of table count as "ahead".
  const ahead = (db.prepare("SELECT * FROM waitlist WHERE status = 'waiting' ORDER BY added_at").all() as WaitRow[])
    .filter((w) => w.id !== self?.id && (!self || w.added_at < self.added_at || (w.added_at === self.added_at && w.id < self.id)))
    .filter((w) => Math.abs(w.party_size - partySize) <= 1).length;
  // Earliest time each fitting table can host a 90-minute walk-in, checked in 5-minute steps over 4 hours.
  const times: number[] = [];
  for (const t of allTables().filter((t) => t.capacity >= partySize)) {
    for (let m = 0; m <= 240; m += 5) {
      const s = addMin(now, m);
      if (tableFreeFor(t, s, addMin(s, SLOT_MIN))) { times.push(m); break; }
    }
  }
  times.sort((a, b) => a - b);
  if (!times.length) return 240;
  const i = Math.min(ahead, times.length - 1);
  return times[i] + Math.max(0, ahead - (times.length - 1)) * 30;
}

export type Suggestion = {
  tableId: number;
  kind: "reservation" | "walkin";
  id: number;
  name: string;
  partySize: number;
  reason: string;
};

/** "Who's next?": for each table that is free now, the best party to seat there and why. */
export function suggestions(): Suggestion[] {
  const now = nowLocal();
  const out: Suggestion[] = [];
  const waiting = db.prepare("SELECT * FROM waitlist WHERE status = 'waiting' ORDER BY added_at").all() as WaitRow[];
  const dueRes = (db.prepare("SELECT * FROM reservations WHERE status = 'booked' AND table_id IS NOT NULL").all() as ReservationRow[])
    .filter((r) => { const d = diffMin(r.start_at, now); return d <= 15 && d >= -20; });

  const candidates: TableRow[] = [];
  for (const t of allTables().filter((t) => t.status === "free")) {
    const booked = dueRes.find((r) => r.table_id === t.id);
    if (booked) {
      const d = diffMin(booked.start_at, now);
      out.push({
        tableId: t.id, kind: "reservation", id: booked.id, name: booked.guest_name, partySize: booked.party_size,
        reason: d >= 0 ? `Booking due in ${d} min — this is their table.` : `Booking ${-d} min late — guest may be at the door.`,
      });
      continue;
    }
    candidates.push(t);
  }
  // Walk-ins: score every (free table, waiting party) pair, then assign best pairs first
  // so a party of 2 lands on the 2-top, not the 4-top. Table must be free for a full slot.
  const pairs: { t: (typeof candidates)[number]; w: WaitRow; score: number; waited: number }[] = [];
  for (const t of candidates) {
    if (!tableFreeFor(t, now, addMin(now, SLOT_MIN))) continue;
    for (const w of waiting) {
      if (w.party_size > t.capacity) continue;
      const waited = Math.max(0, diffMin(now, w.added_at));
      pairs.push({ t, w, waited, score: waited * 2 - (t.capacity - w.party_size) * 12 });
    }
  }
  pairs.sort((a, b) => b.score - a.score);
  const usedT = new Set<number>(), usedW = new Set<number>();
  for (const p of pairs) {
    if (usedT.has(p.t.id) || usedW.has(p.w.id)) continue;
    usedT.add(p.t.id); usedW.add(p.w.id);
    const waste = p.t.capacity - p.w.party_size;
    out.push({
      tableId: p.t.id, kind: "walkin", id: p.w.id, name: p.w.guest_name, partySize: p.w.party_size,
      reason: `Waiting ${p.waited} min · ${waste === 0 ? "fits exactly" : `${waste} spare seat${waste > 1 ? "s" : ""}`} · free for the next ${SLOT_MIN} min.`,
    });
  }
  return out;
}

/** Status the host sees: stored status plus "booked soon" if a booking starts within 30 min. */
export function viewStatus(t: TableRow): { status: "free" | "soon" | "seated" | "cleaning"; nextBooking: ReservationRow | null } {
  const now = nowLocal();
  const next = liveResForTable(t.id)
    .filter((r) => r.status === "booked" && addMin(r.start_at, 20) >= now)
    .sort((a, b) => a.start_at.localeCompare(b.start_at))[0] ?? null;
  if (t.status !== "free") return { status: t.status, nextBooking: next };
  const soon = next && diffMin(next.start_at, now) <= 30;
  return { status: soon ? "soon" : "free", nextBooking: next };
}

/** Phone numbers compared by their last 10 digits, so "+91 98200 11111" == "9820011111". */
export const phoneKey = (p: string) => p.replace(/\D/g, "").slice(-10);

export type GuestProfile = { visits: number; noShows: number; vip: boolean; risk: boolean; lastVisit: string | null; name: string | null };

/** Guest memory: everything we know about a phone number from past reservations. */
export function guestProfile(phone: string): GuestProfile {
  const key = phoneKey(phone);
  const rows = (db.prepare("SELECT guest_name, phone, status, start_at FROM reservations").all() as ReservationRow[])
    .filter((r) => phoneKey(r.phone) === key && key.length >= 7);
  const past = rows.filter((r) => r.start_at.slice(0, 10) < nowLocal().slice(0, 10)); // earlier days only
  const visits = past.filter((r) => r.status === "completed" || r.status === "seated").length;
  const noShows = past.filter((r) => r.status === "no_show").length;
  const last = past.filter((r) => r.status === "completed").sort((a, b) => b.start_at.localeCompare(a.start_at))[0];
  return { visits, noShows, vip: visits >= 5 && noShows === 0, risk: noShows >= 2, lastVisit: last?.start_at ?? null, name: rows[0]?.guest_name ?? null };
}
