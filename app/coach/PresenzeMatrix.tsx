"use client";

/* ============================================================
   Matrice presenze (coach) — portiere × giorno, stati derivati.
   Stato = presente / assente / medico / nazionale / scuola /
   escluso / non previsto, da eventi categoria + excl + absences.
   Sola lettura (la marcatura si fa nella vista "Marca presenze").
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState } from "react";
import { DOWS, MONTHS, MONTHS_FULL, ymd, addDays, startOfWeek } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;

const ST = {
  presente: { c: "#3fcf96", l: "P", lab: "presente" },
  assente: { c: "#e0a23c", l: "A", lab: "assente" },
  medico: { c: "#f87171", l: "M", lab: "medico" },
  nazionale: { c: "#35b0e6", l: "N", lab: "nazionale" },
  scuola: { c: "#8a93b5", l: "S", lab: "scuola" },
  escluso: { c: "#9aa6b2", l: "E", lab: "escluso" },
  non_previsto: { c: "#2a3340", l: "", lab: "non previsto" },
} as const;
type StKey = keyof typeof ST;

function reasonState(reason: string): StKey {
  const r = (reason || "").toLowerCase();
  if (r === "infortunio" || r === "malattia") return "medico";
  if (r === "nazionale") return "nazionale";
  if (r === "scuola") return "scuola";
  return "assente";
}

export function PresenzeMatrix({ allowedCats = null }: { allowedCats?: string[] | null }) {
  const [cat, setCat] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState<Date>(new Date());
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [events, setEvents] = useState<Row[]>([]);
  const [excl, setExcl] = useState<Set<string>>(new Set());
  const [absences, setAbsences] = useState<Row[]>([]);
  const [cdr, setCdr] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    Promise.all([
      sb.from("goalies").select("id,full_name,last_name,category,extra_categories,club_id").is("merged_into", null).order("full_name"),
      sb.from("category_default_roster").select("category,goalie_id,for_training"),
    ]).then(([g, r]) => {
      setGoalies(g.data || []);
      setCdr(r.data || []);
      // categorie = gruppi con roster di allenamento (scope coach se presente)
      const arr = ([...new Set((r.data || []).filter((x: Row) => x.for_training).map((x: Row) => x.category))] as string[])
        .filter((c) => !allowedCats || allowedCats.includes(c)).sort();
      setCats(arr);
      if (!cat && arr.length) setCat(arr[0]);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const range = useMemo(() => {
    if (period === "week") {
      const s = startOfWeek(anchor);
      return { start: s, end: addDays(s, 6), label: `${s.getDate()} ${MONTHS[s.getMonth()]} – ${addDays(s, 6).getDate()} ${MONTHS[addDays(s, 6).getMonth()]}` };
    }
    const s = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const e = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    return { start: s, end: e, label: `${MONTHS_FULL[s.getMonth()]} ${s.getFullYear()}` };
  }, [period, anchor]);

  const days = useMemo(() => {
    const out: Date[] = [];
    for (let d = new Date(range.start); d <= range.end; d = addDays(d, 1)) out.push(new Date(d));
    return out;
  }, [range]);

  const load = useCallback(async () => {
    setLoading(true);
    const [ev, ab] = await Promise.all([
      sb.from("calendar_events").select("id,event_date,event_type,category,goalie_id").gte("event_date", ymd(range.start)).lte("event_date", ymd(range.end)).eq("event_type", "allenamento"),
      sb.from("absences").select("goalie_id,date_from,date_to,reason").lte("date_from", ymd(range.end)).gte("date_to", ymd(range.start)),
    ]);
    const evs = ev.data || [];
    setEvents(evs);
    setAbsences(ab.data || []);
    const ids = evs.map((e: Row) => e.id);
    if (ids.length) {
      const { data: ex } = await sb.from("goalie_event_excl").select("goalie_id,event_id").in("event_id", ids);
      setExcl(new Set((ex || []).map((x: Row) => x.goalie_id + "|" + x.event_id)));
    } else setExcl(new Set());
    setLoading(false);
  }, [range]);

  useEffect(() => { load(); }, [load]);

  // la matrice è sugli allenamenti → roster di gruppo (for_training)
  const trainIds = new Set(cdr.filter((r) => r.category === cat && r.for_training).map((r) => r.goalie_id));
  const catGoalies = goalies.filter((g) => trainIds.has(g.id));

  function stateFor(g: Row, ds: string): StKey {
    const dayEvents = events.filter((e) => e.event_date === ds && e.category === cat);
    if (dayEvents.length === 0) return "non_previsto";
    const ab = absences.find((a) => a.goalie_id === g.id && a.date_from <= ds && a.date_to >= ds);
    if (ab) return reasonState(ab.reason);
    const allExcl = dayEvents.every((e) => excl.has(g.id + "|" + e.id));
    return allExcl ? "escluso" : "presente";
  }

  function shift(dir: number) {
    const a = new Date(anchor);
    if (period === "week") a.setDate(a.getDate() + 7 * dir);
    else a.setMonth(a.getMonth() + dir);
    setAnchor(a);
  }

  const todayS = ymd(new Date());

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <label className="fld">
            Categoria
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              {cats.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="fld">
            Vista
            <select value={period} onChange={(e) => setPeriod(e.target.value as "week" | "month")}>
              <option value="week">Settimana</option>
              <option value="month">Mese</option>
            </select>
          </label>
          <div className="weeknav">
            <button className="btn ghost sm" onClick={() => shift(-1)}>←</button>
            <button className="btn ghost sm" onClick={() => setAnchor(new Date())}>Oggi</button>
            <button className="btn ghost sm" onClick={() => shift(1)}>→</button>
            <span className="wk">{range.label}</span>
          </div>
        </div>
        <div className="legend">
          {(Object.keys(ST) as StKey[]).map((k) => (
            <span key={k}><span style={{ display: "inline-block", width: 10, height: 10, background: ST[k].c, borderRadius: 2, verticalAlign: "middle", marginRight: 4 }} />{ST[k].lab}</span>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="muted">Caricamento…</p>
      ) : catGoalies.length === 0 ? (
        <div className="card muted">Nessun portiere in categoria {cat}.</div>
      ) : (
        <div className="card" style={{ overflowX: "auto" }}>
          <table style={{ borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ position: "sticky", left: 0, background: "var(--panel)", textAlign: "left" }}>Portiere</th>
                {days.map((d) => (
                  <th key={ymd(d)} style={{ textAlign: "center", fontSize: 10, padding: "4px 3px", color: ymd(d) === todayS ? "var(--gold)" : undefined }}>
                    {DOWS[d.getDay()]}<br />{d.getDate()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {catGoalies.map((g) => (
                <tr key={g.id}>
                  <td style={{ position: "sticky", left: 0, background: "var(--panel)", fontWeight: 600, fontSize: 12, whiteSpace: "nowrap" }}>
                    {g.full_name || g.last_name}
                  </td>
                  {days.map((d) => {
                    const st = ST[stateFor(g, ymd(d))];
                    return (
                      <td key={ymd(d)} style={{ padding: 2, textAlign: "center" }}>
                        <div title={st.lab} style={{ width: 22, height: 22, margin: "0 auto", borderRadius: 4, background: st.c, color: "#0b1013", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
                          {st.l}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
