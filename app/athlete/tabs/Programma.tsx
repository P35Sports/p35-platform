"use client";

import { useState } from "react";
import {
  DOWS,
  MONTHS,
  MONTHS_FULL,
  ymd,
  addDays,
  startOfWeek,
  parseYMD,
} from "@/lib/dates";
import { type Data, type Row, myEvents, schoolEvents, absenceOn, reasonKind } from "../shared";
import { EvRow } from "../EvRow";
import { sb } from "../sb";

const REASONS = ["scuola", "nazionale", "infortunio", "malattia", "vacanza", "altro"];

export function ProgrammaTab({ data, reload }: { data: Data; reload: () => Promise<void> }) {
  const { G, ABS_LIST } = data;
  const [range, setRange] = useState<"week" | "month">("week");
  const [anchor, setAnchor] = useState<Date>(new Date());
  const [dlg, setDlg] = useState<{ abs?: Row; date?: string } | null>(null);
  const [sdlg, setSdlg] = useState<{ ev?: Row; date?: string } | null>(null);

  const todayS = ymd(new Date());
  let d1: Date, d2: Date, rangeLabel: string;
  if (range === "week") {
    d1 = startOfWeek(anchor);
    d2 = addDays(d1, 6);
    rangeLabel = `${d1.getDate()} ${MONTHS[d1.getMonth()]} → ${d2.getDate()} ${MONTHS[d2.getMonth()]}`;
  } else {
    d1 = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    d2 = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    rangeLabel = `${MONTHS_FULL[d1.getMonth()]} ${d1.getFullYear()}`;
  }

  const days: { d: Date; ds: string; evs: Row[]; abs?: Row }[] = [];
  for (let d = new Date(d1); d <= d2; d = addDays(d, 1)) {
    const ds = ymd(d);
    const evs = myEvents(ds, data)
      .concat(schoolEvents(d, data))
      .sort((a: Row, b: Row) => (a.start_time || "").localeCompare(b.start_time || ""));
    const abs = absenceOn(ds, data);
    if (evs.length || abs) days.push({ d: new Date(d), ds, evs, abs });
  }

  function prev() {
    setAnchor(
      range === "week"
        ? addDays(anchor, -7)
        : new Date(anchor.getFullYear(), anchor.getMonth() - 1, 1)
    );
  }
  function next() {
    setAnchor(
      range === "week"
        ? addDays(anchor, 7)
        : new Date(anchor.getFullYear(), anchor.getMonth() + 1, 1)
    );
  }

  const todayS2 = todayS;
  const upcoming = ABS_LIST.filter((a: Row) => a.date_to >= todayS2);
  const past = ABS_LIST.filter((a: Row) => a.date_to < todayS2).slice(0, 8);

  const absPeriod = (a: Row) => {
    const from = parseYMD(a.date_from),
      to = parseYMD(a.date_to);
    return a.date_from === a.date_to
      ? `${DOWS[from.getDay()]} ${from.getDate()}/${from.getMonth() + 1}`
      : `${from.getDate()}/${from.getMonth() + 1} → ${to.getDate()}/${to.getMonth() + 1}`;
  };

  return (
    <section>
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Il mio programma</h2>
          <div className="seg">
            <button className={range === "week" ? "active" : ""} onClick={() => setRange("week")}>
              Settimana
            </button>
            <button className={range === "month" ? "active" : ""} onClick={() => setRange("month")}>
              Mese
            </button>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 10 }}>
          <button className="btn ghost sm" onClick={prev}>◀</button>
          <div className="muted" style={{ flex: 1, textAlign: "center", fontWeight: 700, fontSize: 13 }}>
            {rangeLabel}
          </div>
          <button className="btn ghost sm" onClick={next}>▶</button>
        </div>

        <button className="btn ghost" style={{ marginBottom: 12 }} onClick={() => setSdlg({})}>
          + Aggiungi una mia sessione
        </button>

        {days.length === 0 && (
          <p className="muted" style={{ textAlign: "center", padding: "20px 0" }}>
            Niente in programma in questo periodo.
          </p>
        )}
        {days.map((day) => {
          const isToday = day.ds === todayS;
          return (
            <div key={day.ds}>
              <div className="day-h">
                <div className="dl">
                  {DOWS[day.d.getDay()]} {day.d.getDate()}/{day.d.getMonth() + 1}
                  {isToday && <span className="pill t-partita" style={{ marginLeft: 4 }}>oggi</span>}
                </div>
                <div className="da">{day.abs ? "• " + day.abs.reason : ""}</div>
              </div>
              {day.abs && (
                <div className={"absrow " + reasonKind(day.abs.reason)}>
                  <div style={{ flex: 1 }}>
                    <b>Assenza</b> <span className="muted">({day.abs.reason})</span>
                    {day.abs.note && (
                      <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{day.abs.note}</div>
                    )}
                  </div>
                  <button className="btn ghost sm" onClick={() => setDlg({ abs: day.abs })}>
                    Modifica
                  </button>
                </div>
              )}
              {day.evs.map((e: Row, j: number) => (
                <EvRow key={j} e={e} absented={!!day.abs} onEdit={(ev) => setSdlg({ ev })} />
              ))}
              {!day.abs && day.ds >= todayS && (
                <button
                  className="btn ghost sm"
                  style={{ marginBottom: 10, fontSize: 12 }}
                  onClick={() => setDlg({ date: day.ds })}
                >
                  ✎ Non ci sono quel giorno
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="card">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Le mie assenze</h2>
          <button className="btn sm" onClick={() => setDlg({})}>+ Assenza</button>
        </div>
        <div className="muted" style={{ fontSize: 12, marginBottom: 10 }}>
          Avvisa in anticipo quando non puoi venire. L&apos;allenatore vede le tue assenze in tempo reale.
        </div>
        {upcoming.length === 0 && past.length === 0 && (
          <p className="muted" style={{ fontSize: 13 }}>Nessuna assenza inserita.</p>
        )}
        {upcoming.length > 0 && <h3>Prossime / in corso</h3>}
        {upcoming.map((a: Row) => (
          <div key={a.id} className={"absrow " + reasonKind(a.reason)}>
            <div style={{ flex: 1 }}>
              <b>{a.reason}</b> <span className="muted">· {absPeriod(a)}</span>
              {a.note && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{a.note}</div>}
            </div>
            <button className="btn ghost sm" onClick={() => setDlg({ abs: a })}>Modifica</button>
          </div>
        ))}
        {past.length > 0 && <h3 style={{ marginTop: 14 }}>Passate</h3>}
        {past.map((a: Row) => (
          <div key={a.id} className={"absrow " + reasonKind(a.reason)}>
            <div style={{ flex: 1 }}>
              <b>{a.reason}</b> <span className="muted">· {absPeriod(a)}</span>
              {a.note && <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{a.note}</div>}
            </div>
            <button className="btn ghost sm" onClick={() => setDlg({ abs: a })}>Modifica</button>
          </div>
        ))}
      </div>

      {dlg && (
        <AbsenceDialog
          G={G}
          abs={dlg.abs}
          defaultDate={dlg.date}
          onClose={() => setDlg(null)}
          reload={reload}
        />
      )}
      {sdlg && (
        <SessionDialog
          G={G}
          ev={sdlg.ev}
          defaultDate={sdlg.date}
          onClose={() => setSdlg(null)}
          reload={reload}
        />
      )}
    </section>
  );
}

const EV_TYPES = [
  ["allenamento", "Allenamento"],
  ["palestra", "Palestra"],
  ["partita", "Partita"],
  ["video", "Video"],
  ["altro", "Altro"],
];

function SessionDialog({
  G,
  ev,
  defaultDate,
  onClose,
  reload,
}: {
  G: Row;
  ev?: Row;
  defaultDate?: string;
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const today = ymd(new Date());
  const [date, setDate] = useState(ev?.event_date || defaultDate || today);
  const [type, setType] = useState(ev?.event_type || "allenamento");
  const [title, setTitle] = useState(ev?.title || "");
  const [start, setStart] = useState(ev?.start_time ? ev.start_time.slice(0, 5) : "");
  const [end, setEnd] = useState(ev?.end_time ? ev.end_time.slice(0, 5) : "");
  const [location, setLocation] = useState(ev?.location || "");
  const [notes, setNotes] = useState(ev?.notes || "");
  const [err, setErr] = useState("");

  async function save() {
    if (!date) { setErr("Metti la data."); return; }
    if (!start || !end) { setErr("Metti ora inizio e fine (serve per calcolare il carico)."); return; }
    if (start >= end) { setErr("L'ora di fine deve essere dopo l'inizio."); return; }
    const payload = {
      owner_id: G.owner_id, // il coach che possiede il portiere → la vede anche lui
      goalie_id: G.id,
      source: "atleta",
      event_type: type,
      title: title.trim() || null,
      event_date: date,
      start_time: start,
      end_time: end,
      location: location.trim() || null,
      notes: notes.trim() || null,
    };
    const res = ev
      ? await sb.from("calendar_events").update(payload).eq("id", ev.id)
      : await sb.from("calendar_events").insert(payload);
    if (res.error) { setErr(res.error.message); return; }
    await reload();
    onClose();
  }

  async function del() {
    if (!ev) return;
    if (!confirm("Eliminare questa sessione?")) return;
    const { error } = await sb.from("calendar_events").delete().eq("id", ev.id);
    if (error) { setErr(error.message); return; }
    await reload();
    onClose();
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">{ev ? "Modifica la mia sessione" : "Nuova mia sessione"}</div>
        <div className="dlg-b">
          <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
            Aggiungi un tuo allenamento o impegno. Dopo potrai valutarlo col Borg nel Diario.
          </p>
          <label className="fld"><div className="lab">Data</div><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="fld">
            <div className="lab">Tipo</div>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {EV_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="fld"><div className="lab">Titolo (opz.)</div><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Palestra forza" /></label>
          <div style={{ display: "flex", gap: 10 }}>
            <label className="fld" style={{ flex: 1 }}><div className="lab">Inizio</div><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label className="fld" style={{ flex: 1 }}><div className="lab">Fine</div><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          </div>
          <label className="fld"><div className="lab">Luogo (opz.)</div><input value={location} onChange={(e) => setLocation(e.target.value)} /></label>
          <label className="fld"><div className="lab">Note (opz.)</div><input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <div className="err">{err}</div>
        </div>
        <div className="dlg-f">
          {ev && <button className="btn danger" style={{ flex: "none", padding: "12px 14px", width: "auto" }} onClick={del}>Elimina</button>}
          <button className="btn ghost" onClick={onClose}>Annulla</button>
          <button className="btn" onClick={save}>Salva</button>
        </div>
      </div>
    </div>
  );
}

function AbsenceDialog({
  G,
  abs,
  defaultDate,
  onClose,
  reload,
}: {
  G: Row;
  abs?: Row;
  defaultDate?: string;
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const today = ymd(new Date());
  const [from, setFrom] = useState(abs?.date_from || defaultDate || today);
  const [to, setTo] = useState(abs?.date_to || defaultDate || today);
  const [reason, setReason] = useState(abs?.reason || "scuola");
  const [note, setNote] = useState(abs?.note || "");
  const [err, setErr] = useState("");

  async function save() {
    if (!from || !to) {
      setErr("Metti data di inizio e fine.");
      return;
    }
    if (from > to) {
      setErr("La data 'Dal' deve essere prima di 'Al'.");
      return;
    }
    const payload = { goalie_id: G.id, date_from: from, date_to: to, reason, note: note.trim() || null };
    const res = abs
      ? await sb.from("absences").update(payload).eq("id", abs.id)
      : await sb.from("absences").insert(payload);
    if (res.error) {
      setErr(res.error.message);
      return;
    }
    await reload();
    onClose();
  }

  async function del() {
    if (!abs) return;
    if (!confirm("Eliminare questa assenza?")) return;
    const { error } = await sb.from("absences").delete().eq("id", abs.id);
    if (error) {
      setErr(error.message);
      return;
    }
    await reload();
    onClose();
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(3,8,16,.66)",
        backdropFilter: "blur(3px)",
        zIndex: 50,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--panel-solid)",
          border: "1px solid var(--line)",
          borderRadius: "var(--radius)",
          width: "94%",
          maxWidth: 460,
          boxShadow: "var(--shadow)",
        }}
      >
        <div style={{ padding: "15px 17px", borderBottom: "1px solid var(--line)", fontWeight: 800 }}>
          {abs ? "Modifica assenza" : "Nuova assenza"}
        </div>
        <div style={{ padding: "14px 17px" }}>
          <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
            Scegli le date e il motivo. Scuola e nazionale non pesano sul tasso di presenza; infortunio e
            malattia non pesano ma vengono riportati; vacanza e altro sì.
          </p>
          <label className="fld"><div className="lab">Dal</div><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="fld"><div className="lab">Al</div><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          <label className="fld">
            <div className="lab">Motivo</div>
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              {REASONS.map((r) => (
                <option key={r} value={r}>{r[0].toUpperCase() + r.slice(1)}</option>
              ))}
            </select>
          </label>
          <label className="fld"><div className="lab">Nota (opz.)</div><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="es. torneo nazionale a Zurigo" /></label>
          <div className="err">{err}</div>
        </div>
        <div style={{ padding: "12px 14px", borderTop: "1px solid var(--line)", display: "flex", gap: 8 }}>
          {abs && <button className="btn danger" style={{ flex: "none", padding: "12px 14px", width: "auto" }} onClick={del}>Elimina</button>}
          <button className="btn ghost" onClick={onClose}>Annulla</button>
          <button className="btn" onClick={save}>Salva</button>
        </div>
      </div>
    </div>
  );
}
