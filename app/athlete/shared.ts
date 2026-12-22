// Tipi e helper condivisi dell'app atleta (porting dal Journal Genesis).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { ymd } from "@/lib/dates";

export type Row = any;

export interface Data {
  G: Row;
  EVENTS: Row[];
  SESS: Row[];
  SCHOOL: Row[];
  HOLIDAYS: Row[];
  CALHOL: Row[];
  EXCL: Set<string>;
  ALOGS: Row[];
  AOVER: Row[];
  ABS_LIST: Row[];
  SX: Row[];
  PRESETS: Row[];
}

export function ageGAx(cat?: string | null): string | null {
  if (!cat) return null;
  const m = cat.match(/^(U\d+)[ET]$/);
  return m ? m[1] + " GA" : null;
}

export function catsForDay(ds: string, G: Row, AOVER: Row[]): Set<string> {
  const set = new Set<string>();
  if (G.category) {
    set.add(G.category);
    const ga = ageGAx(G.category);
    if (ga) set.add(ga);
  }
  (G.extra_categories || []).forEach((c: string) => {
    if (c) {
      set.add(c);
      const ga = ageGAx(c);
      if (ga) set.add(ga);
    }
  });
  AOVER.filter((o) => o.date_from <= ds && o.date_to >= ds).forEach((o) => {
    const ga = ageGAx(o.category);
    if (o.mode === "remove") {
      set.delete(o.category);
      if (ga) set.delete(ga);
    } else if (o.mode === "add") {
      set.add(o.category);
      if (ga) set.add(ga);
    }
  });
  return set;
}

export function weekendRuleViolated(dateStr: string, category?: string | null): boolean {
  if (!category) return false;
  const [a, b, c] = dateStr.split("-").map(Number);
  const wd = new Date(a, b - 1, c).getDay();
  if (wd !== 0 && wd !== 6) return false;
  const m = String(category).match(/U\s*(\d+)/i);
  if (!m) return false;
  const n = +m[1];
  if (wd === 6) return !(n === 16 || n === 18 || n === 21);
  if (wd === 0) return !(n === 12 || n === 14);
  return false;
}

export function reasonKind(r?: string): string {
  r = String(r || "").toLowerCase();
  if (r === "scuola") return "sch";
  if (r === "nazionale") return "naz";
  if (r === "infortunio" || r === "malattia") return "med";
  return "";
}

export function onHol(ds: string, data: Data): boolean {
  return (
    data.HOLIDAYS.some((h) => h.date_from <= ds && h.date_to >= ds) ||
    data.CALHOL.some((h) => h.date_from <= ds && h.date_to >= ds)
  );
}

export function absenceOn(ds: string, data: Data): Row | undefined {
  return data.ABS_LIST.find((a) => a.date_from <= ds && a.date_to >= ds);
}

export function myEvents(ds: string, data: Data): Row[] {
  const { G, EVENTS, EXCL, AOVER } = data;
  const cats = catsForDay(ds, G, AOVER);
  return EVENTS.filter((e) => {
    if (e.event_date !== ds || EXCL.has(e.id)) return false;
    if (e.goalie_id === G.id) return true;
    if (G.club_id && e.club_id && e.club_id !== G.club_id) return false;
    if (e.event_type === "allenamento" && weekendRuleViolated(ds, e.category))
      return false;
    return !e.category || cats.has(e.category);
  }).sort((a, b) => (a.start_time || "").localeCompare(b.start_time || ""));
}

export function schoolEvents(d: Date, data: Data): Row[] {
  const ds = ymd(d);
  if (onHol(ds, data)) return [];
  return data.SCHOOL.filter((s) => s.weekday === d.getDay()).map((s) => ({
    event_type: "scuola",
    start_time: s.start_time,
    end_time: s.end_time,
    title: s.label || "Scuola",
    location: "",
  }));
}
