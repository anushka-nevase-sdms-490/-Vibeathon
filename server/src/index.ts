import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import { z } from "zod";
import { db, type ReservationRow, type TableRow, type WaitRow } from "./db.js";
import { allTables, alternatives, estimateWait, guestProfile, pickTable, suggestions, tableFreeFor, viewStatus } from "./engine.js";
import { addMin, diffMin, nowLocal, todayLocal, LAST_SEATING, SERVICE_OPEN, SLOT_MIN } from "./time.js";
import { seed } from "./seed.js";

// API keys live only in the root .env (git-ignored). Missing file = AI falls back to built-in text.
try { process.loadEnvFile(new URL("../../.env", import.meta.url)); } catch { /* no .env */ }

if (!(db.prepare("SELECT COUNT(*) c FROM tables").get() as { c: number }).c) seed();

const app = express();
app.use(cors());
app.use(express.json());

class HttpError extends Error {
  constructor(public status: number, message: string, public extra: object = {}) { super(message); }
}

const name = z.string().trim().min(2, "Name needs at least 2 letters").max(60, "Name is too long");
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,18}$/, "Enter a valid phone number");
const party = z.coerce.number().int("Party size must be a whole number").min(1, "At least 1 guest").max(8, "Max 8 guests — call the manager for bigger groups");

const parse = <T>(schema: z.ZodType<T>, data: unknown): T => {
  const r = schema.safeParse(data);
  if (!r.success) {
    const fields: Record<string, string> = {};
    for (const i of r.error.issues) fields[String(i.path[0] ?? "form")] ??= i.message;
    throw new HttpError(400, Object.values(fields)[0], { fields });
  }
  return r.data;
};

const getTable = (id: number) => {
  const t = db.prepare("SELECT * FROM tables WHERE id = ?").get(id) as TableRow | undefined;
  if (!t) throw new HttpError(404, "Table not found");
  return t;
};

// ---- Read: everything the host screen needs in one call ----
app.get("/api/state", (req, res) => {
  const date = typeof req.query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date) ? req.query.date : todayLocal();
  const tables = (db.prepare("SELECT * FROM tables ORDER BY id").all() as TableRow[]).map((t) => {
    const v = viewStatus(t);
    return { ...t, view: v.status, nextBooking: v.nextBooking };
  });
  const reservations = (db.prepare(
    "SELECT r.*, t.name AS table_name FROM reservations r LEFT JOIN tables t ON t.id = r.table_id WHERE substr(r.start_at,1,10) = ? ORDER BY r.start_at",
  ).all(date) as ReservationRow[]).map((r) => ({ ...r, guest: guestProfile(r.phone) }));
  const sugg = suggestions();
  const seatableNow = new Set(sugg.filter((s) => s.kind === "walkin").map((s) => s.id));
  const waitlist = (db.prepare("SELECT * FROM waitlist WHERE status = 'waiting' ORDER BY added_at").all() as WaitRow[]).map((w) => ({
    ...w,
    guest: guestProfile(w.phone),
    // If "Who's next?" already has a table for them, their wait is 0 — keep both views consistent.
    liveWait: seatableNow.has(w.id) ? 0 : estimateWait(w.party_size, w),
  }));
  const all = reservations as ReservationRow[];
  const done = all.filter((r) => r.status === "seated" || r.status === "completed");
  const stats = {
    covers: done.reduce((s, r) => s + r.party_size, 0),
    upcoming: all.filter((r) => r.status === "booked").length,
    noShows: all.filter((r) => r.status === "no_show").length,
    seatedNow: tables.filter((t) => t.status === "seated").length,
    tables: tables.length,
  };
  res.json({ now: nowLocal(), date, tables, reservations, waitlist, suggestions: sugg, stats });
});

// ---- Guest memory: look up a phone number while typing ----
app.get("/api/guest", (req, res) => {
  const p = parse(z.object({ phone }), req.query);
  res.json(guestProfile(p.phone));
});

// ---- Check a slot before booking (live preview in the form) ----
app.get("/api/availability", (req, res) => {
  const q = parse(z.object({ partySize: party, date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/) }), req.query);
  const start = `${q.date}T${q.time}`;
  const pick = pickTable(q.partySize, start);
  const end = addMin(start, SLOT_MIN);
  // Every table with whether the host may pick it for this slot (for the floor-plan picker)
  const tables = allTables().map((t) => {
    const fits = t.capacity >= q.partySize;
    const free = fits && tableFreeFor(t, start, end);
    return { id: t.id, name: t.name, capacity: t.capacity, zone: t.zone, x: t.x, y: t.y, ok: free, why: !fits ? `Only ${t.capacity} seats` : !free ? "Taken at that time" : "" };
  });
  res.json(pick
    ? { ok: true, table: pick.table.name, tableId: pick.table.id, reason: pick.reason, tables }
    : { ok: false, alternatives: alternatives(q.partySize, start), tables });
});

// ---- Create a booking: validation + best-fit table, all in one transaction ----
const bookingSchema = z.object({
  guestName: name, phone, partySize: party,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Pick a time"),
  notes: z.string().trim().max(200, "Notes are too long").optional().default(""),
  tableId: z.coerce.number().int().positive().optional(),
});

const createBooking = db.transaction((b: z.infer<typeof bookingSchema>) => {
  const start = `${b.date}T${b.time}`;
  let pick: { table: TableRow; reason: string } | null;
  if (b.tableId) {
    // Host chose a table on the floor plan: re-check it inside the same transaction
    const t = getTable(b.tableId);
    if (t.capacity < b.partySize) throw new HttpError(409, `${t.name} only seats ${t.capacity}.`);
    if (!tableFreeFor(t, start, addMin(start, SLOT_MIN))) throw new HttpError(409, `${t.name} is already taken at that time.`);
    pick = { table: t, reason: `${t.name} (${t.zone}) chosen by the host on the floor plan.` };
  } else pick = pickTable(b.partySize, start);
  if (!pick) throw new HttpError(409, "No table free for that party at that time.", { alternatives: alternatives(b.partySize, start) });
  const info = db.prepare(
    "INSERT INTO reservations (guest_name, phone, party_size, start_at, duration_min, table_id, status, notes, created_at) VALUES (?,?,?,?,?,?,'booked',?,?)",
  ).run(b.guestName, b.phone, b.partySize, start, SLOT_MIN, pick.table.id, b.notes, nowLocal());
  return { id: Number(info.lastInsertRowid), table: pick.table.name, reason: pick.reason };
});

app.post("/api/reservations", (req, res) => {
  const b = parse(bookingSchema, req.body);
  if (b.time < SERVICE_OPEN || b.time > LAST_SEATING) throw new HttpError(400, `We seat between ${SERVICE_OPEN} and ${LAST_SEATING}`, { fields: { time: `Between ${SERVICE_OPEN} and ${LAST_SEATING}` } });
  if (`${b.date}T${b.time}` < addMin(nowLocal(), -5)) throw new HttpError(400, "That time has already passed", { fields: { time: "That time has already passed" } });
  res.status(201).json(createBooking(b));
});

// ---- Booking status: seat / no-show / cancel / complete ----
app.patch("/api/reservations/:id", (req, res) => {
  const { status } = parse(z.object({ status: z.enum(["seated", "no_show", "cancelled", "completed"]) }), req.body);
  const r = db.prepare("SELECT * FROM reservations WHERE id = ?").get(Number(req.params.id)) as ReservationRow | undefined;
  if (!r) throw new HttpError(404, "Booking not found");
  db.transaction(() => {
    if (status === "seated") {
      if (r.status !== "booked") throw new HttpError(409, "Only upcoming bookings can be seated");
      const t = getTable(r.table_id!);
      if (t.status === "seated") throw new HttpError(409, `${t.name} still has guests. Clear it first.`);
      const now = nowLocal();
      db.prepare("UPDATE tables SET status='seated', seated_name=?, seated_size=?, seated_until=? WHERE id=?")
        .run(r.guest_name, r.party_size, addMin(now > r.start_at ? now : r.start_at, r.duration_min), t.id);
    }
    if (status === "completed" && r.status === "seated") {
      db.prepare("UPDATE tables SET status='cleaning', seated_name=NULL, seated_size=NULL, seated_until=NULL WHERE id=?").run(r.table_id);
    }
    db.prepare("UPDATE reservations SET status = ? WHERE id = ?").run(status, r.id);
  })();
  res.json({ ok: true });
});

// ---- Table status from the floor plan ----
app.patch("/api/tables/:id", (req, res) => {
  const { status } = parse(z.object({ status: z.enum(["free", "cleaning"]) }), req.body);
  const t = getTable(Number(req.params.id));
  db.transaction(() => {
    if (t.status === "seated") {
      // Party has left: close their booking if they had one.
      db.prepare("UPDATE reservations SET status='completed' WHERE table_id=? AND status='seated'").run(t.id);
    }
    db.prepare("UPDATE tables SET status=?, seated_name=NULL, seated_size=NULL, seated_until=NULL WHERE id=?").run(status, t.id);
  })();
  res.json({ ok: true });
});

// ---- Walk-in waitlist ----
app.post("/api/waitlist", (req, res) => {
  const w = parse(z.object({ guestName: name, phone, partySize: party }), req.body);
  const quoted = estimateWait(w.partySize);
  const info = db.prepare("INSERT INTO waitlist (guest_name, phone, party_size, added_at, quoted_min) VALUES (?,?,?,?,?)")
    .run(w.guestName, w.phone, w.partySize, nowLocal(), quoted);
  res.status(201).json({ id: Number(info.lastInsertRowid), quotedMin: quoted });
});

app.post("/api/waitlist/:id/seat", (req, res) => {
  const { tableId } = parse(z.object({ tableId: z.coerce.number().int() }), req.body);
  const w = db.prepare("SELECT * FROM waitlist WHERE id = ?").get(Number(req.params.id)) as WaitRow | undefined;
  if (!w || w.status !== "waiting") throw new HttpError(404, "That party is no longer waiting");
  const t = getTable(tableId);
  if (t.capacity < w.party_size) throw new HttpError(409, `${t.name} only seats ${t.capacity}`);
  const now = nowLocal();
  if (t.status !== "free" || !tableFreeFor(t, now, addMin(now, SLOT_MIN)))
    throw new HttpError(409, `${t.name} is not free for the next ${SLOT_MIN} min`);
  db.transaction(() => {
    db.prepare("UPDATE tables SET status='seated', seated_name=?, seated_size=?, seated_until=? WHERE id=?")
      .run(w.guest_name, w.party_size, addMin(now, SLOT_MIN), t.id);
    db.prepare("UPDATE waitlist SET status='seated' WHERE id=?").run(w.id);
  })();
  res.json({ ok: true });
});

app.patch("/api/waitlist/:id", (req, res) => {
  parse(z.object({ status: z.literal("left") }), req.body);
  const info = db.prepare("UPDATE waitlist SET status='left' WHERE id=? AND status='waiting'").run(Number(req.params.id));
  if (!info.changes) throw new HttpError(404, "That party is no longer waiting");
  res.json({ ok: true });
});

// ---- Autopilot: the system runs the floor by itself and explains every decision ----
type AutoAction = { kind: "seat" | "noshow" | "ready" | "hold"; text: string; why: string };
app.post("/api/autopilot/tick", (_req, res) => {
  const now = nowLocal();
  const acts: AutoAction[] = [];
  db.transaction(() => {
    // 1. Tables being reset are ready again
    for (const t of allTables().filter((t) => t.status === "cleaning")) {
      db.prepare("UPDATE tables SET status='free' WHERE id=?").run(t.id);
      acts.push({ kind: "ready", text: `${t.name} reset and set to ready`, why: "Table was marked for cleaning; reset cycle finished." });
    }
    // 2. No-shows: late bookings are released. Guest memory makes the rule stricter for risky guests.
    const late = (db.prepare("SELECT * FROM reservations WHERE status='booked'").all() as ReservationRow[])
      .filter((r) => r.start_at.slice(0, 10) === now.slice(0, 10));
    for (const r of late) {
      const g = guestProfile(r.phone);
      const grace = g.risk ? 10 : g.vip ? 25 : 15;
      const lateBy = diffMin(now, r.start_at);
      if (lateBy > grace) {
        db.prepare("UPDATE reservations SET status='no_show' WHERE id=?").run(r.id);
        acts.push({ kind: "noshow", text: `${r.guest_name} marked no-show, table released`,
          why: `${lateBy} min late. Grace period ${grace} min${g.risk ? ` (shorter: ${g.noShows} past no-shows)` : g.vip ? " (longer: VIP regular)" : ""}.` });
      }
    }
  })();
  // 3. Seat the best party on every free table (same engine as "Who's next")
  for (const sg of suggestions()) {
    const t = db.prepare("SELECT * FROM tables WHERE id=?").get(sg.tableId) as TableRow;
    if (t.status !== "free") continue;
    if (sg.kind === "reservation") {
      const r = db.prepare("SELECT * FROM reservations WHERE id=?").get(sg.id) as ReservationRow;
      if (diffMin(r.start_at, now) > 0) {
        acts.push({ kind: "hold", text: `${t.name} held for ${r.guest_name}`, why: `Booking in ${diffMin(r.start_at, now)} min — not giving this table to walk-ins.` });
        continue;
      }
      db.prepare("UPDATE tables SET status='seated', seated_name=?, seated_size=?, seated_until=? WHERE id=?")
        .run(r.guest_name, r.party_size, addMin(now, r.duration_min), t.id);
      db.prepare("UPDATE reservations SET status='seated' WHERE id=?").run(r.id);
      const g = guestProfile(r.phone);
      acts.push({ kind: "seat", text: `Seated ${r.guest_name} (${r.party_size}) at ${t.name}`, why: `Their booking time has arrived. ${g.vip ? `VIP — ${g.visits} visits, greet by name.` : ""}`.trim() });
    } else {
      db.prepare("UPDATE tables SET status='seated', seated_name=?, seated_size=?, seated_until=? WHERE id=?")
        .run(sg.name, sg.partySize, addMin(now, SLOT_MIN), t.id);
      db.prepare("UPDATE waitlist SET status='seated' WHERE id=?").run(sg.id);
      acts.push({ kind: "seat", text: `Seated walk-in ${sg.name} (${sg.partySize}) at ${t.name}`, why: sg.reason });
    }
  }
  res.json({ at: now, actions: acts });
});

// ---- AI shift briefing (Groq LLM: openai/gpt-oss-120b), with a built-in fallback so the demo never breaks ----
const t12 = (hm: string) => { const [h, m] = hm.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
function briefingFacts() {
  const now = nowLocal(), today = now.slice(0, 10);
  const tables = allTables();
  const res = (db.prepare("SELECT r.*, t.name table_name FROM reservations r LEFT JOIN tables t ON t.id=r.table_id WHERE r.status='booked' AND substr(r.start_at,1,10)=? ORDER BY r.start_at").all(today) as (ReservationRow & { table_name: string })[])
    .filter((r) => r.start_at >= addMin(now, -20));
  const waiting = db.prepare("SELECT * FROM waitlist WHERE status='waiting'").all() as WaitRow[];
  // busiest half hour by bookings starting
  const byHalf = new Map<string, number>();
  for (const r of res) { const k = `${r.start_at.slice(11, 13)}:${Number(r.start_at.slice(14, 16)) < 30 ? "00" : "30"}`; byHalf.set(k, (byHalf.get(k) ?? 0) + r.party_size); }
  const peak = [...byHalf.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    time: t12(now.slice(11, 16)), seated: tables.filter((t) => t.status === "seated").length, totalTables: tables.length,
    peak: peak ? { at: t12(peak[0]), guests: peak[1] } : null,
    upcoming: res.slice(0, 14).map((r) => { const g = guestProfile(r.phone); return { name: r.guest_name, at: t12(r.start_at.slice(11, 16)), party: r.party_size, table: r.table_name, notes: r.notes || undefined, visits: g.visits, noShows: g.noShows, vip: g.vip, risk: g.risk }; }),
    walkins: waiting.map((w) => ({ name: w.guest_name, party: w.party_size, waitingMin: Math.max(0, diffMin(now, w.added_at)), ...(() => { const g = guestProfile(w.phone); return { vip: g.vip, risk: g.risk }; })() })),
  };
}

function fallbackBriefing(f: ReturnType<typeof briefingFacts>): string[] {
  const out: string[] = [];
  out.push(`${f.seated} of ${f.totalTables} tables seated at ${f.time}.${f.peak ? ` Busiest arrival wave around ${f.peak.at} (${f.peak.guests} guests) — have tables reset before then.` : ""}`);
  for (const r of f.upcoming.filter((u) => u.risk)) out.push(`Call ${r.name} (${r.at}, ${r.party}p) to confirm — ${r.noShows} past no-shows.`);
  for (const r of f.upcoming.filter((u) => u.vip)) out.push(`VIP ${r.name} at ${r.at} (${r.visits} visits) — greet by name, table ${r.table}.`);
  for (const r of f.upcoming.filter((u) => u.notes)) out.push(`${r.name} ${r.at}: ${r.notes}.`);
  if (f.walkins.length) out.push(`${f.walkins.length} walk-in${f.walkins.length > 1 ? "s" : ""} waiting, longest ${Math.max(...f.walkins.map((w) => w.waitingMin))} min.`);
  return out.slice(0, 6);
}

app.get("/api/ai/briefing", async (_req, res) => {
  const facts = briefingFacts();
  const key = process.env.GROQ_API_KEY;
  if (key) {
    try {
      const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST", signal: AbortSignal.timeout(12000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: "openai/gpt-oss-120b", temperature: 0.3, max_tokens: 1200,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: "Write all times in 12-hour format like 6:30 PM. You are the floor manager AI of a fine-dining restaurant. From the JSON facts, write a pre-shift briefing for the host team. Return JSON {\"points\": string[]} with 4-6 short, specific, actionable points (max 22 words each). Mention names, times and tables. Prioritise: the rush peak, guests with past no-shows (call to confirm), VIPs (greet by name), special notes (allergies, birthdays), long-waiting walk-ins. Only use facts given; never invent." },
            { role: "user", content: JSON.stringify(facts) },
          ],
        }),
      });
      if (!r.ok) throw new Error(`Groq ${r.status}`);
      const data = (await r.json()) as { choices: { message: { content: string } }[] };
      const points = (JSON.parse(data.choices[0].message.content) as { points?: unknown }).points;
      if (Array.isArray(points) && points.length) return res.json({ source: "ai", model: "GPT-OSS 120B on Groq", points: points.map(String).slice(0, 6) });
    } catch (e) { console.warn("AI briefing fell back:", (e as Error).message); }
  }
  res.json({ source: "fallback", model: "Built-in rules", points: fallbackBriefing(facts) });
});

app.post("/api/reset", (_req, res) => { seed(); res.json({ ok: true }); });

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...err.extra });
  if (err instanceof SyntaxError) return res.status(400).json({ error: "Bad JSON" });
  console.error(err);
  res.status(500).json({ error: "Something went wrong. Please try again." });
});

const port = Number(process.env.PORT ?? 4000);
app.listen(port, () => console.log(`TableFlow API on http://localhost:${port}`));
