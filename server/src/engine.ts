import { db, type ReservationRow, type TableRow, type WaitRow } from "./db.js";
import { addMin, diffMin, nowLocal, toLocal, SLOT_MIN, LAST_SEATING, SERVICE_OPEN } from "./time.js";

const CLEAN_MIN = 10;

const allTables = () => db.prepare("SELECT * FROM tables ORDER BY id").all() as TableRow[];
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
  const taken = new Set<string>();
  const waiting = db.prepare("SELECT * FROM waitlist WHERE status = 'waiting' ORDER BY added_at").all() as WaitRow[];
  const dueRes = (db.prepare("SELECT * FROM reservations WHERE status = 'booked' AND table_id IS NOT NULL").all() as ReservationRow[])
    .filter((r) => { const d = diffMin(r.start_at, now); return d <= 15 && d >= -20; });

  for (const t of allTables().filter((t) => t.status === "free")) {
    const booked = dueRes.find((r) => r.table_id === t.id);
    if (booked) {
      const d = diffMin(booked.start_at, now);
      out.push({
        tableId: t.id, kind: "reservation", id: booked.id, name: booked.guest_name, partySize: booked.party_size,
        reason: d >= 0 ? `Booking due in ${d} min — this is their table.` : `Booking ${-d} min late — guest may be at the door.`,
      });
      taken.add(`r${booked.id}`);
      continue;
    }
    // Walk-ins: must fit, and table must be free for a full slot from now.
    if (!tableFreeFor(t, now, addMin(now, SLOT_MIN))) continue;
    let best: { w: WaitRow; score: number; waited: number } | null = null;
    for (const w of waiting) {
      if (w.party_size > t.capacity || taken.has(`w${w.id}`)) continue;
      const waited = Math.max(0, diffMin(now, w.added_at));
      const waste = t.capacity - w.party_size;
      const score = waited * 2 - waste * 12;
      if (!best || score > best.score) best = { w, score, waited };
    }
    if (best) {
      const waste = t.capacity - best.w.party_size;
      taken.add(`w${best.w.id}`);
      out.push({
        tableId: t.id, kind: "walkin", id: best.w.id, name: best.w.guest_name, partySize: best.w.party_size,
        reason: `Waiting ${best.waited} min · ${waste === 0 ? "fits exactly" : `${waste} spare seat${waste > 1 ? "s" : ""}`} · free for the next ${SLOT_MIN} min.`,
      });
    }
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
