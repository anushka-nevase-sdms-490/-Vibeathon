import { db } from "./db.js";
import { addMin, nowLocal, toLocal } from "./time.js";

// Made-up demo data only. Times are relative to "now" so the floor always looks live.
export function seed() {
  const now = nowLocal();
  const round = (s: string) => { const d = new Date(s); d.setMinutes(Math.floor(d.getMinutes() / 15) * 15); return toLocal(d); };
  const base = round(now);

  db.exec("DELETE FROM reservations; DELETE FROM waitlist; DELETE FROM tables;");

  const tables: [string, number, string, number, number][] = [
    ["W1", 2, "Window", 11, 20], ["W2", 2, "Window", 11, 41], ["W3", 4, "Window", 11, 63], ["W4", 4, "Window", 11, 84],
    ["M1", 4, "Main", 30, 25], ["M2", 4, "Main", 30, 50], ["M3", 6, "Main", 31, 74],
    ["M4", 2, "Main", 50, 25], ["M5", 6, "Main", 50, 50], ["M6", 8, "Main", 69, 50],
    ["P1", 4, "Patio", 89, 32], ["P2", 2, "Patio", 89, 64],
  ];
  const insT = db.prepare("INSERT INTO tables (name, capacity, zone, x, y) VALUES (?,?,?,?,?)");
  tables.forEach((t) => insT.run(...t));
  const id = (name: string) => (db.prepare("SELECT id FROM tables WHERE name = ?").get(name) as { id: number }).id;

  const seat = db.prepare("UPDATE tables SET status='seated', seated_name=?, seated_size=?, seated_until=? WHERE id=?");
  const insR = db.prepare(
    "INSERT INTO reservations (guest_name, phone, party_size, start_at, duration_min, table_id, status, notes, created_at) VALUES (?,?,?,?,90,?,?,?,?)",
  );
  const res = (name: string, phone: string, size: number, offset: number, table: string, status: string, notes = "") => {
    const start = addMin(base, offset);
    insR.run(name, phone, size, start, id(table), status, notes, addMin(now, -1440));
    if (status === "seated") seat.run(name, size, addMin(start, 90), id(table));
  };

  // Already eating
  res("Aarav Mehta", "+91 98200 11111", 4, -60, "M1", "seated", "Anniversary");
  res("Sara Khan", "+91 98200 22222", 2, -30, "W1", "seated");
  res("The Iyer family", "+91 98200 33333", 6, -45, "M3", "seated", "High chair");
  res("Leo Fernandes", "+91 98200 44444", 2, -75, "M4", "seated");
  // Earlier today
  res("Neha Joshi", "+91 98200 55555", 4, -180, "W3", "completed");
  res("Kabir Rao", "+91 98200 66666", 2, -150, "W2", "no_show");
  // Coming up
  res("Priya Nair", "+91 98200 77777", 4, 15, "W3", "booked", "Window seat please");
  res("Rohan Das", "+91 98200 88888", 2, 30, "W2", "booked");
  res("Team Offsite (Zed Corp)", "+91 98200 99999", 8, 60, "M6", "booked", "Birthday cake at 9");
  res("Ananya Singh", "+91 98201 12345", 4, 90, "M2", "booked");
  res("Vikram Patel", "+91 98201 23456", 6, 120, "M5", "booked");
  res("Meera Pillai", "+91 98201 34567", 2, 150, "P2", "booked");
  // The dinner rush (made-up guests) so the forecast shows a real peak
  res("Ishaan Verma", "+91 98201 45678", 4, 120, "W3", "booked");
  res("Kavya Reddy", "+91 98201 56789", 2, 120, "M4", "booked", "Anniversary");
  res("Nikhil Bhatt", "+91 98201 67890", 2, 135, "W2", "booked");
  res("Sharma family", "+91 98201 78901", 6, 135, "M3", "booked", "High chair");
  res("Tara Menon", "+91 98201 89012", 3, 135, "P1", "booked");
  res("Omar Siddiqui", "+91 98201 90123", 2, 150, "W1", "booked");
  res("Lina D'Souza", "+91 98202 01234", 4, 150, "W4", "booked", "Birthday");
  res("Rahul & Anjali", "+91 98202 12345", 4, 165, "M1", "booked");
  res("Zoya Ahmed", "+91 98202 23456", 3, 195, "M2", "booked");

  db.prepare("UPDATE tables SET status='cleaning' WHERE id=?").run(id("P1"));

  // Guest memory: made-up history on earlier days (not shown on tonight's lists)
  const past = (name: string, phone: string, size: number, daysAgo: number, table: string, status: string) =>
    insR.run(name, phone, size, addMin(base, -daysAgo * 1440), id(table), status, "", addMin(base, -daysAgo * 1440 - 2880));
  [7, 14, 21, 35, 49, 63].forEach((d) => past("Priya Nair", "+91 98200 77777", 4, d, "W3", "completed"));     // regular -> VIP
  [10, 30, 45, 60, 90].forEach((d) => past("Aarav Mehta", "+91 98200 11111", 4, d, "M1", "completed"));      // regular -> VIP
  [5, 19].forEach((d) => past("Rohan Das", "+91 98200 88888", 2, d, "W2", "no_show"));                        // 2 no-shows -> risk
  past("Rohan Das", "+91 98200 88888", 2, 40, "W2", "completed");
  [12, 33].forEach((d) => past("Vikram Patel", "+91 98201 23456", 6, d, "M5", "completed"));
  [8, 22].forEach((d) => past("Dev Malhotra", "+91 98202 11111", 2, d, "P2", "no_show"));                     // walk-in with risk
  [6, 13, 27, 41, 55].forEach((d) => past("Fatima Shaikh", "+91 98202 22222", 4, d, "W4", "completed"));      // VIP walk-in

  const insW = db.prepare("INSERT INTO waitlist (guest_name, phone, party_size, added_at, quoted_min) VALUES (?,?,?,?,?)");
  insW.run("Dev Malhotra", "+91 98202 11111", 2, addMin(now, -22), 15);
  insW.run("Fatima Shaikh", "+91 98202 22222", 4, addMin(now, -12), 20);
  insW.run("Arjun & friends", "+91 98202 33333", 5, addMin(now, -5), 35);
}

if (process.argv[1]?.endsWith("seed.ts")) {
  seed();
  console.log("Seeded demo data.");
}
