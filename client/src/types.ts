export type Guest = { visits: number; noShows: number; vip: boolean; risk: boolean; lastVisit: string | null; name: string | null };
export type View = "free" | "soon" | "seated" | "cleaning";
export type Reservation = {
  id: number; guest_name: string; phone: string; party_size: number; start_at: string; duration_min: number;
  table_id: number | null; table_name?: string | null;
  status: "booked" | "seated" | "completed" | "no_show" | "cancelled"; notes: string; guest?: Guest;
};
export type Table = {
  id: number; name: string; capacity: number; zone: string; x: number; y: number;
  status: "free" | "seated" | "cleaning"; seated_name: string | null; seated_size: number | null; seated_until: string | null;
  view: View; nextBooking: Reservation | null;
};
export type Wait = { id: number; guest_name: string; phone: string; party_size: number; added_at: string; quoted_min: number; liveWait: number; guest?: Guest };
export type Suggestion = { tableId: number; kind: "reservation" | "walkin"; id: number; name: string; partySize: number; reason: string };
export type State = {
  now: string; date: string; tables: Table[]; reservations: Reservation[]; waitlist: Wait[]; suggestions: Suggestion[];
  stats: { covers: number; upcoming: number; noShows: number; seatedNow: number; tables: number };
};
