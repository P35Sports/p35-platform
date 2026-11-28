/* ============================================================
   Copertura coach — portato fedelmente dal planner P35.
   I coach vivono in profiles.prefs.coaches; le strutture per
   categoria in profiles.prefs.facByCat.
   Convenzione weekday = JS getDay() (0=dom .. 6=sab).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */

export const FACILITIES = ["Sigirino", "Cornèr", "Reseghina"];

export type Slot = { wd: number; from?: string; to?: string; fac?: string };
export type Absence = { from?: string; to?: string; reason?: string };
export type Coach = {
  id: string;
  name: string;
  role?: string;
  color?: string;
  self?: boolean;
  allPort?: boolean;
  alwaysAvail?: boolean;
  monthly?: Record<string, Slot[]>;
  absences?: Absence[];
};
export type FacByCat = Record<string, string[]>;

export function ymd(d: Date): string {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
export function hm2min(t?: string | null): number | null {
  if (!t) return null;
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}
export function facOf(loc?: string | null): string | null {
  if (!loc) return null;
  const s = String(loc).toLowerCase();
  if (s.includes("sigirino")) return "Sigirino";
  if (s.includes("reseghina")) return "Reseghina";
  if (s.includes("corner") || s.includes("cornèr") || s.includes("cornér")) return "Cornèr";
  return null;
}
export function eventFacs(e: any, facByCat: FacByCat): string[] | null {
  const exact = facOf(e && e.location);
  if (exact) return [exact];
  if (e && e.category && facByCat[e.category] && facByCat[e.category].length) return facByCat[e.category];
  return null;
}
function coachAbsentOn(c: Coach, d: Date): boolean {
  if (!c.absences || !c.absences.length) return false;
  const ds = ymd(d);
  return c.absences.some((a) => !!a.from && !!a.to && ds >= a.from! && ds <= a.to!);
}
function slotsFor(c: Coach, ym: string): Slot[] {
  return (c.monthly && c.monthly[ym]) || [];
}

export function coachCovers(c: Coach, e: any, d: Date, facByCat: FacByCat): boolean {
  if (e.__school || e.event_type === "partita") return false;
  if (coachAbsentOn(c, d)) return false;
  if (c.alwaysAvail) return true;
  if (c.allPort && !e.category) return true;
  const ym = ymd(d).slice(0, 7);
  const slots = slotsFor(c, ym);
  if (!slots.length) return false;
  const wd = d.getDay();
  const es = hm2min(e.start_time), ee = hm2min(e.end_time), efs = eventFacs(e, facByCat);
  // Cornèr e Reseghina le copre solo il head coach (self)
  if (!c.self && efs && !efs.includes("Sigirino")) return false;
  return slots.some((s) => {
    if (Number(s.wd) !== wd) return false;
    if (efs && s.fac && !efs.includes(s.fac)) return false;
    const ss = hm2min(s.from), se = hm2min(s.to);
    if (es == null || ss == null) return true;
    return es < (se || 1440) && (ee || es) > ss;
  });
}
