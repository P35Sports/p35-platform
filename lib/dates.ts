// Helper date condivisi — porting dal Journal Genesis.

export const DOW = [
  "domenica",
  "lunedì",
  "martedì",
  "mercoledì",
  "giovedì",
  "venerdì",
  "sabato",
];
export const DOWS = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
export const MONTHS = [
  "gen",
  "feb",
  "mar",
  "apr",
  "mag",
  "giu",
  "lug",
  "ago",
  "set",
  "ott",
  "nov",
  "dic",
];
export const MONTHS_FULL = [
  "gennaio",
  "febbraio",
  "marzo",
  "aprile",
  "maggio",
  "giugno",
  "luglio",
  "agosto",
  "settembre",
  "ottobre",
  "novembre",
  "dicembre",
];

export function ymd(d: Date): string {
  return (
    d.getFullYear() +
    "-" +
    String(d.getMonth() + 1).padStart(2, "0") +
    "-" +
    String(d.getDate()).padStart(2, "0")
  );
}

export function parseYMD(s: string): Date {
  const [a, b, c] = s.split("-").map(Number);
  return new Date(a, b - 1, c);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function startOfWeek(d: Date): Date {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - day);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function thisYear(): number {
  return new Date().getFullYear();
}

// Giorno della settimana ISO: 1=lunedì ... 7=domenica
export function isoWeekday(d: Date): number {
  const w = d.getDay(); // 0=dom..6=sab
  return w === 0 ? 7 : w;
}

export function isMinor(year?: number | null): boolean {
  return !!year && thisYear() - year < 18;
}

export function minutesBetween(
  a?: string | null,
  b?: string | null
): number | null {
  if (!a || !b) return null;
  const [h1, m1] = a.split(":").map(Number);
  const [h2, m2] = b.split(":").map(Number);
  return h2 * 60 + m2 - (h1 * 60 + m1);
}
