"use client";

/* ============================================================
   Valutazioni (assistente) — valuta i portieri delle sessioni
   ghiaccio recenti. Scrive su session_coach_ratings (owner_id =
   assistente, scala 1–5). Il coach le vede nel suo lato.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { DOW, MONTHS, ymd, addDays } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;
const SCALE = [1, 2, 3, 4, 5];

export function Evaluations({ userId, clubId }: { userId: string; clubId: string }) {
  const [events, setEvents] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [cdr, setCdr] = useState<Row[]>([]);
  const [ratings, setRatings] = useState<Record<string, Row>>({}); // key = goalie|event
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState<string>("");

  const key = (gid: string, eid: string) => gid + "|" + eid;

  const load = useCallback(async () => {
    setLoading(true);
    const from = ymd(addDays(new Date(), -30));
    const to = ymd(new Date());
    const [ev, g, r, sc] = await Promise.all([
      sb.from("calendar_events").select("id,event_date,category,title,start_time,goalie_id")
        .eq("club_id", clubId).eq("event_type", "allenamento")
        .gte("event_date", from).lte("event_date", to).order("event_date", { ascending: false }),
      sb.from("goalies").select("id,full_name,last_name").is("merged_into", null),
      sb.from("category_default_roster").select("category,goalie_id,for_training"),
      sb.from("session_coach_ratings").select("*").eq("owner_id", userId),
    ]);
    setEvents(ev.data || []);
    setGoalies(g.data || []);
    setCdr(r.data || []);
    const map: Record<string, Row> = {};
    (sc.data || []).forEach((x: Row) => { if (x.event_id) map[key(x.goalie_id, x.event_id)] = x; });
    setRatings(map);
    setLoading(false);
  }, [userId, clubId]);

  useEffect(() => { load(); }, [load]);

  const sessionGoalies = (e: Row): Row[] => {
    if (e.goalie_id) return goalies.filter((g) => g.id === e.goalie_id);
    if (!e.category || /\bGA\b/i.test(e.category)) {
      // GA o senza categoria: tutti i portieri per cui ho già una valutazione in questa sessione
      const ids = new Set(Object.values(ratings).filter((r) => r.event_id === e.id).map((r) => r.goalie_id));
      return goalies.filter((g) => ids.has(g.id));
    }
    const ids = new Set(cdr.filter((r) => r.category === e.category && r.for_training).map((r) => r.goalie_id));
    return goalies.filter((g) => ids.has(g.id));
  };

  async function saveRating(e: Row, gid: string, patch: Row) {
    const k = key(gid, e.id);
    const existing = ratings[k];
    const payload: Row = {
      owner_id: userId, goalie_id: gid, event_id: e.id, session_date: e.event_date,
      effort: existing?.effort ?? null, intensity: existing?.intensity ?? null,
      technical: existing?.technical ?? null, note: existing?.note ?? null,
      ...patch,
    };
    if (existing?.id) {
      const { error } = await sb.from("session_coach_ratings").update(patch).eq("id", existing.id);
      if (error) { alert(error.message); return; }
      setRatings((p) => ({ ...p, [k]: { ...existing, ...patch } }));
    } else {
      const { data, error } = await sb.from("session_coach_ratings").insert(payload).select("*").single();
      if (error) { alert(error.message); return; }
      setRatings((p) => ({ ...p, [k]: data }));
    }
  }

  if (loading) return <section className="card muted">Caricamento…</section>;

  return (
    <section>
      <div className="card">
        <h3 style={{ margin: 0 }}>Valutazioni</h3>
        <p className="muted" style={{ fontSize: 12, margin: "6px 0 0" }}>
          Valuta i portieri delle sessioni ghiaccio degli ultimi 30 giorni (scala 1–5). L&apos;allenatore responsabile le vede.
        </p>
      </div>

      {events.length === 0 && <div className="card muted">Nessun allenamento ghiaccio recente.</div>}

      {events.map((e) => {
        const d = new Date(e.event_date + "T00:00:00");
        const gs = sessionGoalies(e);
        const isOpen = open === e.id;
        const done = gs.filter((g) => ratings[key(g.id, e.id)]).length;
        return (
          <div key={e.id} className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", cursor: "pointer" }} onClick={() => setOpen(isOpen ? "" : e.id)}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>
                {DOW[d.getDay()]} {d.getDate()} {MONTHS[d.getMonth()]} · {(e.start_time || "").slice(0, 5)} {e.category ? "· " + e.category : ""}
              </div>
              <span className="muted" style={{ fontSize: 12 }}>{done}/{gs.length} valutati · {isOpen ? "▲" : "▼"}</span>
            </div>
            {isOpen && (
              <div style={{ marginTop: 10 }}>
                {gs.length === 0 ? (
                  <span className="muted" style={{ fontSize: 12 }}>Nessun portiere associato a questa sessione.</span>
                ) : (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                        <th style={{ padding: "4px" }}>Portiere</th>
                        <th style={{ padding: "4px", width: 70 }}>Impegno</th>
                        <th style={{ padding: "4px", width: 70 }}>Intensità</th>
                        <th style={{ padding: "4px", width: 70 }}>Tecnica</th>
                        <th style={{ padding: "4px" }}>Nota</th>
                      </tr>
                    </thead>
                    <tbody>
                      {gs.map((g) => {
                        const r = ratings[key(g.id, e.id)] || {};
                        return (
                          <tr key={g.id} style={{ borderTop: "1px solid var(--line-soft)" }}>
                            <td style={{ padding: "6px 4px", fontWeight: 600 }}>{g.full_name || g.last_name}</td>
                            {(["effort", "intensity", "technical"] as const).map((f) => (
                              <td key={f} style={{ padding: "6px 4px" }}>
                                <select value={r[f] ?? ""} onChange={(ev) => saveRating(e, g.id, { [f]: ev.target.value ? parseInt(ev.target.value) : null })} style={{ width: "auto" }}>
                                  <option value="">–</option>
                                  {SCALE.map((s) => <option key={s} value={s}>{s}</option>)}
                                </select>
                              </td>
                            ))}
                            <td style={{ padding: "6px 4px" }}>
                              <input defaultValue={r.note || ""} onBlur={(ev) => { if ((ev.target.value || "") !== (r.note || "")) saveRating(e, g.id, { note: ev.target.value || null }); }} placeholder="nota…" style={{ width: "100%" }} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
