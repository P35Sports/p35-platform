"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { DOW, MONTHS, ymd, addDays, startOfWeek } from "@/lib/dates";
import { sb } from "./sb";
import { ImportPdf } from "./ImportPdf";
import { coachCovers, type Coach, type FacByCat } from "@/lib/coverage";

type Row = any;

const EV_TYPES = [
  ["allenamento", "Allenamento"],
  ["palestra", "Palestra"],
  ["partita", "Partita"],
  ["video", "Video"],
  ["off", "Off"],
  ["altro", "Altro"],
];

export function Calendario({ userId, allowedCats = null }: { userId: string; allowedCats?: string[] | null }) {
  const catOk = (c?: string | null) => !allowedCats || (!!c && allowedCats.includes(c));
  const [weekStart, setWeekStart] = useState<Date>(startOfWeek(new Date()));
  const [events, setEvents] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [fGoalie, setFGoalie] = useState("");
  const [fCat, setFCat] = useState("");
  const [fType, setFType] = useState("");
  const [dlg, setDlg] = useState<{ ev?: Row; date?: string } | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [facByCat, setFacByCat] = useState<FacByCat>({});
  const [covCoach, setCovCoach] = useState("");

  const weekEnd = addDays(weekStart, 6);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    const { data } = await sb
      .from("calendar_events")
      .select("*")
      .gte("event_date", ymd(weekStart))
      .lte("event_date", ymd(weekEnd))
      .order("start_time");
    setEvents(data || []);
    setLoading(false);
  }, [weekStart]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    sb.from("goalies")
      .select("id,full_name,last_name,category")
      .order("full_name")
      .then(({ data }: { data: Row[] | null }) => setGoalies(data || []));
  }, []);

  useEffect(() => {
    sb.from("profiles").select("prefs").eq("id", userId).maybeSingle()
      .then(({ data }: { data: Row | null }) => {
        const p = data?.prefs || {};
        setCoaches(p.coaches || []);
        setFacByCat(p.facByCat || {});
      });
  }, [userId]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    goalies.forEach((g) => g.category && set.add(g.category));
    events.forEach((e) => e.category && set.add(e.category));
    return [...set].filter((c) => catOk(c)).sort();
  }, [goalies, events]); // eslint-disable-line react-hooks/exhaustive-deps

  const selGoalie = goalies.find((g) => g.id === fGoalie);

  const shown = events.filter((e) => {
    if (allowedCats && !catOk(e.category)) return false;
    if (fType && e.event_type !== fType) return false;
    if (fCat && e.category !== fCat) return false;
    if (fGoalie) {
      const match = e.goalie_id === fGoalie || (selGoalie && e.category && e.category === selGoalie.category);
      if (!match) return false;
    }
    return true;
  });

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(weekStart, i);
    const ds = ymd(d);
    return {
      d,
      ds,
      events: shown
        .filter((e) => e.event_date === ds)
        .sort((a, b) => (a.start_time || "").localeCompare(b.start_time || "")),
    };
  });

  const todayS = ymd(new Date());
  const wkLabel = `${weekStart.getDate()} ${MONTHS[weekStart.getMonth()]} – ${weekEnd.getDate()} ${MONTHS[weekEnd.getMonth()]} ${weekEnd.getFullYear()}`;

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <div className="weeknav">
            <button className="btn ghost sm" onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
            <button className="btn ghost sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>Oggi</button>
            <button className="btn ghost sm" onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
            <span className="wk">{wkLabel}</span>
          </div>
          <div style={{ flex: 1 }} />
          <label className="fld">
            Portiere
            <select value={fGoalie} onChange={(e) => setFGoalie(e.target.value)}>
              <option value="">— tutti —</option>
              {goalies.filter((g) => !allowedCats || catOk(g.category) || (g.extra_categories || []).some((c: string) => catOk(c))).map((g) => (
                <option key={g.id} value={g.id}>{g.full_name || g.last_name}</option>
              ))}
            </select>
          </label>
          <label className="fld">
            Categoria
            <select value={fCat} onChange={(e) => setFCat(e.target.value)}>
              <option value="">— tutte —</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="fld">
            Tipo
            <select value={fType} onChange={(e) => setFType(e.target.value)}>
              <option value="">— tutti —</option>
              {EV_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          {coaches.length > 0 && (
            <label className="fld">
              Copertura coach
              <select value={covCoach} onChange={(e) => setCovCoach(e.target.value)}>
                <option value="">— copertura coach —</option>
                {coaches.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          )}
          <button className="btn ghost sm" onClick={() => setImportOpen(true)}>⤓ PDF</button>
          <button className="btn sm" onClick={() => setDlg({})}>+ Evento</button>
        </div>
        <div className="legend">
          <span className="pill t-allenamento">allenamento</span>
          <span className="pill t-palestra">palestra</span>
          <span className="pill t-partita">partita</span>
          <span className="pill t-video">video</span>
          <span className="pill t-off">off</span>
        </div>
        {coaches.length > 0 && (
          <div className="legend" style={{ marginTop: 2 }}>
            <span className="muted" style={{ fontSize: 11 }}>Copertura:</span>
            {coaches.map((c) => (
              <span key={c.id} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11 }}>
                <span style={{ width: 10, height: 10, borderRadius: "50%", background: c.color || "#888", display: "inline-block" }} />{c.name}
              </span>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <p className="muted">Caricamento…</p>
      ) : (
        <div className="calgrid">
          {days.map((day) => (
            <div key={day.ds} className={"daycol" + (day.ds === todayS ? " today" : "")}>
              <div className="dayhdr">
                {DOW[day.d.getDay()]}
                <span className="d2">{day.d.getDate()} {MONTHS[day.d.getMonth()]}</span>
              </div>
              {day.events.length === 0 && (
                <div className="muted" style={{ fontSize: 11, padding: "4px 2px" }}>—</div>
              )}
              {day.events.map((e) => {
                const covs = coaches.length ? coaches.filter((c) => coachCovers(c, e, day.d, facByCat)) : [];
                const selCov = covCoach ? coaches.find((c) => c.id === covCoach) : null;
                const selCovers = selCov ? coachCovers(selCov, e, day.d, facByCat) : false;
                const covStyle: CSSProperties = selCov
                  ? (selCovers ? { boxShadow: `inset 0 0 0 2px ${selCov.color || "#888"}` } : { opacity: 0.4 })
                  : {};
                return (
                  <button key={e.id} className={"cal-ev e-" + e.event_type} style={covStyle} onClick={() => setDlg({ ev: e })}>
                    <div className="tm">
                      {(e.start_time || "").slice(0, 5)}
                      {e.end_time ? "–" + e.end_time.slice(0, 5) : ""}
                    </div>
                    <div className="ti">{e.title || e.category || e.event_type}</div>
                    <div className="meta">
                      <span className={"pill t-" + e.event_type}>{e.event_type}</span>
                      {e.category ? " · " + e.category : ""}
                      {e.location ? " · " + e.location : ""}
                      {e.source === "atleta" ? " · (atleta)" : ""}
                    </div>
                    {covs.length > 0 && (
                      <div style={{ marginTop: 3 }}>
                        <span className="muted" style={{ fontSize: 9 }}>cop.</span>
                        {covs.map((c) => (
                          <span key={c.id} title={c.name} style={{ display: "inline-block", width: 9, height: 9, borderRadius: "50%", background: c.color || "#888", marginLeft: 3, verticalAlign: "middle" }} />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
              <button
                className="btn ghost sm"
                style={{ width: "100%", marginTop: 4 }}
                onClick={() => setDlg({ date: day.ds })}
              >
                +
              </button>
            </div>
          ))}
        </div>
      )}

      {dlg && (
        <EventDialog
          userId={userId}
          ev={dlg.ev}
          defaultDate={dlg.date}
          goalies={goalies}
          categories={categories}
          onClose={() => setDlg(null)}
          reload={loadEvents}
        />
      )}
      {importOpen && (
        <ImportPdf userId={userId} onClose={() => setImportOpen(false)} reload={loadEvents} />
      )}
    </section>
  );
}

function EventDialog({
  userId,
  ev,
  defaultDate,
  goalies,
  categories,
  onClose,
  reload,
}: {
  userId: string;
  ev?: Row;
  defaultDate?: string;
  goalies: Row[];
  categories: string[];
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const today = ymd(new Date());
  const [date, setDate] = useState(ev?.event_date || defaultDate || today);
  const [type, setType] = useState(ev?.event_type || "allenamento");
  const [title, setTitle] = useState(ev?.title || "");
  const [category, setCategory] = useState(ev?.category || "");
  const [goalieId, setGoalieId] = useState(ev?.goalie_id || "");
  const [start, setStart] = useState(ev?.start_time ? ev.start_time.slice(0, 5) : "");
  const [end, setEnd] = useState(ev?.end_time ? ev.end_time.slice(0, 5) : "");
  const [location, setLocation] = useState(ev?.location || "");
  const [notes, setNotes] = useState(ev?.notes || "");
  const [err, setErr] = useState("");

  const isAthleteEvent = ev?.source === "atleta";

  async function save() {
    if (!date) { setErr("Metti la data."); return; }
    const payload: Row = {
      owner_id: userId,
      source: "manuale",
      event_type: type,
      title: title.trim() || null,
      category: category || null,
      goalie_id: goalieId || null,
      event_date: date,
      start_time: start || null,
      end_time: end || null,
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
    if (!confirm("Eliminare questo evento?")) return;
    const { error } = await sb.from("calendar_events").delete().eq("id", ev.id);
    if (error) { setErr(error.message); return; }
    await reload();
    onClose();
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">{ev ? "Modifica evento" : "Nuovo evento"}</div>
        <div className="dlg-b">
          {isAthleteEvent && (
            <p className="muted" style={{ marginTop: 0, fontSize: 12 }}>
              Questo evento è stato inserito dall&apos;atleta (source=atleta). Puoi vederlo ma meglio non modificarlo da qui.
            </p>
          )}
          <label className="fld"><div className="lab">Data</div><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="fld">
            <div className="lab">Tipo</div>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {EV_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </label>
          <label className="fld"><div className="lab">Titolo (opz.)</div><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Ghiaccio portieri" /></label>
          <label className="fld">
            <div className="lab">Categoria (opz.)</div>
            <input list="cat-list" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="es. U17" />
            <datalist id="cat-list">
              {categories.map((c) => <option key={c} value={c} />)}
            </datalist>
          </label>
          <label className="fld">
            <div className="lab">Portiere specifico (opz.)</div>
            <select value={goalieId} onChange={(e) => setGoalieId(e.target.value)}>
              <option value="">— nessuno (per categoria) —</option>
              {goalies.map((g) => <option key={g.id} value={g.id}>{g.full_name || g.last_name}</option>)}
            </select>
          </label>
          <div style={{ display: "flex", gap: 10 }}>
            <label className="fld" style={{ flex: 1 }}><div className="lab">Inizio</div><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
            <label className="fld" style={{ flex: 1 }}><div className="lab">Fine</div><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          </div>
          <label className="fld"><div className="lab">Luogo (opz.)</div><input value={location} onChange={(e) => setLocation(e.target.value)} /></label>
          <label className="fld"><div className="lab">Note (opz.)</div><input value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <div className="err">{err}</div>
        </div>
        <div className="dlg-f">
          {ev && <button className="btn danger" style={{ width: "auto" }} onClick={del}>Elimina</button>}
          <button className="btn ghost" onClick={onClose}>Annulla</button>
          <button className="btn" onClick={save}>Salva</button>
        </div>
      </div>
    </div>
  );
}
