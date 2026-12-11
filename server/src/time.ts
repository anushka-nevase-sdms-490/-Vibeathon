// Local "YYYY-MM-DDTHH:mm" strings: easy to read, sort and store.
const pad = (n: number) => String(n).padStart(2, "0");

export const toLocal = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const parseLocal = (s: string) => new Date(s); // no "Z" => local time

export const addMin = (s: string, m: number) => toLocal(new Date(parseLocal(s).getTime() + m * 60_000));

export const diffMin = (a: string, b: string) =>
  Math.round((parseLocal(a).getTime() - parseLocal(b).getTime()) / 60_000);

export const nowLocal = () => toLocal(new Date());
export const todayLocal = () => nowLocal().slice(0, 10);

export const SERVICE_OPEN = "12:00";
export const LAST_SEATING = "22:30";
export const SLOT_MIN = 90;
