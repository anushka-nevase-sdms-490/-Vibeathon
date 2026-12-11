import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH ?? join(here, "..", "data", "tableflow.db");
mkdirSync(dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS tables (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  capacity INTEGER NOT NULL,
  zone TEXT NOT NULL,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'free' CHECK (status IN ('free','seated','cleaning')),
  seated_name TEXT,
  seated_size INTEGER,
  seated_until TEXT
);
CREATE TABLE IF NOT EXISTS reservations (
  id INTEGER PRIMARY KEY,
  guest_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  party_size INTEGER NOT NULL,
  start_at TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 90,
  table_id INTEGER REFERENCES tables(id),
  status TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','seated','completed','no_show','cancelled')),
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS waitlist (
  id INTEGER PRIMARY KEY,
  guest_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  party_size INTEGER NOT NULL,
  added_at TEXT NOT NULL,
  quoted_min INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','seated','left'))
);
CREATE INDEX IF NOT EXISTS idx_res_table_time ON reservations(table_id, start_at);
`);

export type TableRow = {
  id: number; name: string; capacity: number; zone: string; x: number; y: number;
  status: "free" | "seated" | "cleaning";
  seated_name: string | null; seated_size: number | null; seated_until: string | null;
};
export type ReservationRow = {
  id: number; guest_name: string; phone: string; party_size: number; start_at: string;
  duration_min: number; table_id: number | null;
  status: "booked" | "seated" | "completed" | "no_show" | "cancelled";
  notes: string; created_at: string;
};
export type WaitRow = {
  id: number; guest_name: string; phone: string; party_size: number; added_at: string;
  quoted_min: number; status: "waiting" | "seated" | "left";
};
