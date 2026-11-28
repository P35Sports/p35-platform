"use client";

/* ============================================================
   Staff (coach) — gestione assistenti e disponibilità.
   - Crea account assistente (edge function create-staff).
   - Elenca lo staff del club.
   - Per i prossimi allenamenti ghiaccio, mostra chi è
     disponibile (da staff_schedule + eccezioni).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { DOW, MONTHS, ymd, addDays, isoWeekday } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;

function hm(t: string | null): number | null {
  if (!t) return null;
  const [h, m] = t.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}
function overlaps(aS: number, aE: number, bS: number | null, bE: number | null): boolean {
  // blocco senza orari (null) = tutto il giorno
  if (bS === null || bE === null) return true;
  return aS < bE && bS < aE;
}

export function StaffCoach({ userId }: { userId: string }) {
  const [clubId, setClubId] = useState<string>("");
  const [staff, setStaff] = useState<Row[]>([]);
  const [sched, setSched] = useState<Row[]>([]);
  const [exc, setExc] = useState<Row[]>([]);
  const [iceEvents, setIceEvents] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [dlg, setDlg] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: me } = await sb.from("club_members").select("club_id").eq("user_id", userId).in("role", ["head_coach", "team_manager"]).maybeSingle();
    const cid = me?.club_id || "";
    setClubId(cid);
    if (!cid) { setLoading(false); return; }
    const from = ymd(new Date());
    const to = ymd(addDays(new Date(), 14));
    const [st, sc, ex, ev] = await Promise.all([
      sb.from("club_members").select("user_id, role, display_name").eq("club_id", cid).in("role", ["assistant_coach", "team_manager", "coach"]).order("display_name"),
      sb.from("staff_schedule").select("owner_id, weekday, start_time, end_time, label, active").eq("club_id", cid),
      sb.from("staff_schedule_exception").select("owner_id, on_date, start_time, end_time, status").eq("club_id", cid).gte("on_date", from).lte("on_date", to),
      sb.from("calendar_events").select("id, event_date, start_time, end_time, title, category").eq("club_id", cid).eq("event_type", "allenamento").gte("event_date", from).lte("event_date", to).order("event_date").order("start_time"),
    ]);
    setStaff(st.data || []);
    setSched(sc.data || []);
    setExc(ex.data || []);
    setIceEvents(ev.data || []);
    setLoading(false);
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  // disponibilità di uno staff per una sessione (data + orario)
  function available(ownerId: string, e: Row): boolean {
    const s = hm(e.start_time) ?? 0;
    const en = hm(e.end_time) ?? (s + 90);
    const isoW = isoWeekday(new Date(e.event_date + "T00:00:00"));
    // eccezioni del giorno
    const dayExc = exc.filter((x) => x.owner_id === ownerId && x.on_date === e.event_date);
    const busyEx = dayExc.filter((x) => x.status === "busy").some((x) => overlaps(s, en, hm(x.start_time), hm(x.end_time)));
    if (busyEx) return false;
    const freeEx = dayExc.filter((x) => x.status === "free").some((x) => overlaps(s, en, hm(x.start_time), hm(x.end_time)));
    if (freeEx) return true;
    // ricorrenti
    const busyRec = sched.filter((x) => x.owner_id === ownerId && x.active && x.weekday === isoW)
      .some((x) => overlaps(s, en, hm(x.start_time), hm(x.end_time)));
    return !busyRec;
  }

  // uno staff ha orari inseriti?
  const hasSchedule = (ownerId: string) =>
    sched.some((x) => x.owner_id === ownerId) || exc.some((x) => x.owner_id === ownerId);

  if (loading) return <section className="card muted">Caricamento…</section>;
  if (!clubId) return <section className="card">Devi essere head coach o team manager di un club per gestire lo staff.</section>;

  return (
    <section>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
          <h3 style={{ margin: 0 }}>Staff</h3>
          <button className="btn sm" onClick={() => setDlg(true)}>+ Nuovo assistente</button>
        </div>
        {staff.length === 0 ? (
          <p className="muted" style={{ fontSize: 13, marginBottom: 0 }}>Nessun assistente/staff ancora. Creane uno con il pulsante qui sopra.</p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginTop: 8 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--mut)", fontSize: 11, textTransform: "uppercase" }}>
                <th style={{ padding: "4px" }}>Nome</th><th style={{ padding: "4px" }}>Ruolo</th><th style={{ padding: "4px" }}>Orari</th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.user_id} style={{ borderTop: "1px solid var(--line-soft)" }}>
                  <td style={{ padding: "6px 4px", fontWeight: 600 }}>{s.display_name || "—"}</td>
                  <td style={{ padding: "6px 4px" }}>{s.role === "assistant_coach" ? "Assistente" : s.role === "team_manager" ? "Team manager" : "Coach"}</td>
                  <td style={{ padding: "6px 4px" }}>{hasSchedule(s.user_id) ? <span style={{ color: "var(--ok)" }}>inseriti</span> : <span className="muted">non ancora</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Disponibilità per allenamento */}
      <div className="card">
        <h3 style={{ margin: "0 0 4px", fontSize: 15 }}>Chi è disponibile — prossimi allenamenti ghiaccio</h3>
        <p className="muted" style={{ fontSize: 12, margin: "0 0 10px" }}>
          Verde = disponibile, rosso = occupato (dai suoi orari). Grigio = orari non ancora inseriti.
        </p>
        {iceEvents.length === 0 ? (
          <span className="muted" style={{ fontSize: 13 }}>Nessun allenamento ghiaccio nei prossimi 14 giorni.</span>
        ) : staff.length === 0 ? (
          <span className="muted" style={{ fontSize: 13 }}>Nessuno staff da mostrare.</span>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr>
                  <th style={{ position: "sticky", left: 0, background: "var(--panel)", textAlign: "left", padding: "4px 8px" }}>Allenamento</th>
                  {staff.map((s) => <th key={s.user_id} style={{ padding: "4px 6px", textAlign: "center", whiteSpace: "nowrap" }}>{(s.display_name || "—").split(" ")[0]}</th>)}
                </tr>
              </thead>
              <tbody>
                {iceEvents.map((e) => {
                  const d = new Date(e.event_date + "T00:00:00");
                  return (
                    <tr key={e.id} style={{ borderTop: "1px solid var(--line-soft)" }}>
                      <td style={{ position: "sticky", left: 0, background: "var(--panel)", padding: "5px 8px", whiteSpace: "nowrap" }}>
                        {DOW[d.getDay()]} {d.getDate()} {MONTHS[d.getMonth()].slice(0, 3)} · {(e.start_time || "").slice(0, 5)} {e.category ? "· " + e.category : ""}
                      </td>
                      {staff.map((s) => {
                        if (!hasSchedule(s.user_id)) return <td key={s.user_id} style={{ textAlign: "center" }}><span style={{ color: "var(--mut)" }}>·</span></td>;
                        const ok = available(s.user_id, e);
                        return (
                          <td key={s.user_id} style={{ textAlign: "center", padding: "4px 6px" }}>
                            <span title={ok ? "disponibile" : "occupato"} style={{ display: "inline-block", width: 16, height: 16, borderRadius: 4, background: ok ? "var(--ok)" : "#e0675a" }} />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {dlg && <NewAssistant clubId={clubId} onClose={() => setDlg(false)} onCreated={load} />}
    </section>
  );
}

function NewAssistant({ clubId, onClose, onCreated }: { clubId: string; onClose: () => void; onCreated: () => void }) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ email: string; password: string; reused: boolean } | null>(null);
  const [copyMsg, setCopyMsg] = useState("");

  async function create() {
    setErr("");
    if (!fullName.trim()) { setErr("Inserisci il nome."); return; }
    if (!email || !/.+@.+\..+/.test(email)) { setErr("Email non valida."); return; }
    setBusy(true);
    const { data, error } = await sb.functions.invoke("create-staff", {
      body: { club_id: clubId, email, full_name: fullName, role: "assistant_coach" },
    });
    setBusy(false);
    const e = error?.message || (data as any)?.error;
    if (e) { setErr(e); return; }
    const d = data as any;
    setResult({ email: d.email || email, password: d.password_once || "", reused: !!d.reused });
    onCreated();
  }

  async function copy() {
    if (!result) return;
    const txt = `Email: ${result.email}\nPassword: ${result.password}\nAccesso: https://p35-platform-e7b1.vercel.app`;
    try { await navigator.clipboard.writeText(txt); setCopyMsg("Copiato ✓"); } catch { setCopyMsg("Copia manualmente."); }
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Nuovo assistente</div>
        <div className="dlg-b">
          {!result ? (
            <>
              <label className="fld"><div className="lab">Nome e cognome</div><input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Mario Rossi" /></label>
              <label className="fld"><div className="lab">Email</div><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="assistente@esempio.com" /></label>
              <div className="muted" style={{ fontSize: 12 }}>L&apos;assistente vedrà solo gli allenamenti ghiaccio, inserirà i propri orari e valuterà i portieri delle sue sessioni.</div>
              <div className="err">{err}</div>
            </>
          ) : (
            <>
              {result.reused ? (
                <p>Esisteva già un account con questa email: l&apos;ho collegato come assistente del club.</p>
              ) : (
                <>
                  <p>Account creato. Comunica queste credenziali all&apos;assistente (mostrate una volta sola):</p>
                  <div style={{ fontFamily: "var(--font-mono)", fontSize: 13, background: "var(--panel2)", padding: 10, borderRadius: 8 }}>
                    <div>Email: {result.email}</div>
                    <div>Password: {result.password}</div>
                  </div>
                  <button className="btn ghost sm" style={{ marginTop: 8 }} onClick={copy}>Copia</button>
                  {copyMsg && <span className="muted" style={{ fontSize: 12, marginLeft: 8 }}>{copyMsg}</span>}
                </>
              )}
            </>
          )}
        </div>
        <div className="dlg-f">
          {!result ? (
            <>
              <button className="btn ghost" onClick={onClose}>Annulla</button>
              <button className="btn" onClick={create} disabled={busy}>{busy ? "Creazione…" : "Crea"}</button>
            </>
          ) : (
            <button className="btn" onClick={onClose}>Chiudi</button>
          )}
        </div>
      </div>
    </div>
  );
}
