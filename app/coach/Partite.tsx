"use client";

/* ============================================================
   Partite / convocazioni (coach).
   Per ogni partita della settimana, seleziona i convocati
   (goalie_event_incl). Un convocato viene auto-escluso dagli
   allenamenti dello stesso giorno (goalie_event_excl).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useCallback, useEffect, useState } from "react";
import { DOW, MONTHS, ymd, addDays, startOfWeek } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;

export function Partite({ userId, allowedCats = null }: { userId: string; allowedCats?: string[] | null }) {
  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));
  const catOk = (c?: string | null) => !allowedCats || (!!c && allowedCats.includes(c));
  const [weekStart, setWeekStart] = useState<Date>(startOfWeek(new Date()));
  const [events, setEvents] = useState<Row[]>([]);
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [incl, setIncl] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [gameDlg, setGameDlg] = useState<{ game: Row; conv: Row[] } | null>(null);
  const [cdr, setCdr] = useState<Row[]>([]);
  const weekEnd = addDays(weekStart, 6);

  const load = useCallback(async () => {
    setLoading(true);
    const [ev, g] = await Promise.all([
      sb.from("calendar_events").select("id,event_date,event_type,category,goalie_id,title,opponent,start_time,location").gte("event_date", ymd(weekStart)).lte("event_date", ymd(weekEnd)).order("start_time"),
      sb.from("goalies").select("id,full_name,last_name,category,extra_categories,is_own,club_id").is("merged_into", null).order("full_name"),
    ]);
    const { data: cdrData } = await sb.from("category_default_roster").select("category,goalie_id,for_match");
    setCdr(cdrData || []);
    setEvents((ev.data || []).filter((e: Row) => !allowedCats || catOk(e.category)));
    setGoalies((g.data || []).filter(inScope));
    const gameIds = (ev.data || []).filter((e: Row) => e.event_type === "partita").map((e: Row) => e.id);
    if (gameIds.length) {
      const { data: inc } = await sb.from("goalie_event_incl").select("goalie_id,event_id").in("event_id", gameIds);
      setIncl(new Set((inc || []).map((x: Row) => x.goalie_id + "|" + x.event_id)));
    } else setIncl(new Set());
    setLoading(false);
  }, [weekStart]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const games = events.filter((e) => e.event_type === "partita");
  // Convocabili del gruppo: category_default_roster.for_match della
  // categoria della partita (fallback: i miei, o il portiere assegnato).
  const matchPool = (e: Row): Row[] => {
    if (e.goalie_id) return goalies.filter((g) => g.id === e.goalie_id);
    if (!e.category) return goalies.filter((g) => g.is_own);
    const ids = new Set(cdr.filter((r) => r.category === e.category && r.for_match).map((r) => r.goalie_id));
    return goalies.filter((g) => ids.has(g.id));
  };
  // Convocati già selezionati: sempre dalla lista completa, così un
  // convocato che non è "mio" resta visibile anche fuori dal pool.
  const convOf = (game: Row): Row[] => goalies.filter((g) => incl.has(g.id + "|" + game.id));
  const sameDayTrainings = (game: Row): Row[] =>
    events.filter((e) => e.event_date === game.event_date && ["allenamento", "palestra"].includes(e.event_type));

  async function toggle(g: Row, game: Row) {
    const key = g.id + "|" + game.id;
    const isConv = incl.has(key);
    if (isConv) {
      await sb.from("goalie_event_incl").delete().eq("goalie_id", g.id).eq("event_id", game.id);
      // togli le esclusioni auto dagli allenamenti dello stesso giorno
      const tr = sameDayTrainings(game).map((e) => e.id);
      if (tr.length) await sb.from("goalie_event_excl").delete().eq("goalie_id", g.id).in("event_id", tr);
      setIncl((p) => { const s = new Set(p); s.delete(key); return s; });
    } else {
      const { error } = await sb.from("goalie_event_incl").insert({ owner_id: userId, goalie_id: g.id, event_id: game.id });
      if (error) { alert(error.message); return; }
      // auto-escludi dagli allenamenti dello stesso giorno (delete+insert idempotente)
      const tr = sameDayTrainings(game);
      for (const e of tr) {
        await sb.from("goalie_event_excl").delete().eq("goalie_id", g.id).eq("event_id", e.id);
        await sb.from("goalie_event_excl").insert({ owner_id: userId, goalie_id: g.id, event_id: e.id });
      }
      setIncl((p) => new Set(p).add(key));
    }
  }

  const todayS = ymd(new Date());

  return (
    <section>
      <div className="card">
        <div className="weeknav">
          <button className="btn ghost sm" onClick={() => setWeekStart(addDays(weekStart, -7))}>←</button>
          <button className="btn ghost sm" onClick={() => setWeekStart(startOfWeek(new Date()))}>Oggi</button>
          <button className="btn ghost sm" onClick={() => setWeekStart(addDays(weekStart, 7))}>→</button>
          <span className="wk">{weekStart.getDate()} {MONTHS[weekStart.getMonth()]} – {weekEnd.getDate()} {MONTHS[weekEnd.getMonth()]}</span>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
          Scegli i <b>convocati</b> per ogni partita. Un convocato viene automaticamente escluso dagli allenamenti
          dello stesso giorno.
        </p>
      </div>

      {loading && <p className="muted">Caricamento…</p>}
      {!loading && games.length === 0 && <div className="card muted">Nessuna partita in questa settimana.</div>}

      {games.map((game) => {
        const conv = convOf(game);
        const convCount = conv.length;
        const groupIds = new Set(matchPool(game).map((g) => g.id));
        const groupAdd = goalies.filter((g) => groupIds.has(g.id) && !incl.has(g.id + "|" + game.id));
        const otherAdd = goalies.filter((g) => !groupIds.has(g.id) && !incl.has(g.id + "|" + game.id));
        return (
          <div key={game.id} className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0 }}>
                {DOW[new Date(game.event_date + "T00:00:00").getDay()]} {parseInt(game.event_date.slice(8))} · {game.title || (game.opponent ? "vs " + game.opponent : "Partita")}
                {game.event_date === todayS && <span className="pill t-partita" style={{ marginLeft: 6 }}>oggi</span>}
              </h3>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="muted" style={{ fontSize: 12 }}>
                  {(game.start_time || "").slice(0, 5)}{game.category ? " · " + game.category : ""}{game.location ? " · " + game.location : ""} — {convCount} convocati
                </span>
                <button className="btn ghost sm" onClick={() => setGameDlg({ game, conv })}>📂 Apri / materiali</button>
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
              {conv.map((g) => (
                <button
                  key={g.id}
                  onClick={() => toggle(g, game)}
                  title="Clicca per togliere dai convocati"
                  style={{
                    width: "auto",
                    border: "1px solid var(--gold)",
                    background: "rgba(201,165,100,.16)",
                    color: "var(--gold)",
                    borderRadius: 999,
                    padding: "6px 13px",
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  {g.full_name || g.last_name} ✕
                </button>
              ))}
              {convCount === 0 && <span className="muted" style={{ fontSize: 12 }}>Nessun convocato.</span>}
              <select
                value=""
                onChange={(e) => { const g = [...groupAdd, ...otherAdd].find((x) => x.id === e.target.value); if (g) toggle(g, game); }}
                style={{ width: "auto" }}
              >
                <option value="">+ Aggiungi convocato…</option>
                {groupAdd.length > 0 && (
                  <optgroup label="Convocabili del gruppo">
                    {groupAdd.map((g) => (
                      <option key={g.id} value={g.id}>{g.full_name || g.last_name}</option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Altri portieri">
                  {otherAdd.map((g) => (
                    <option key={g.id} value={g.id}>{g.full_name || g.last_name}{g.is_own ? " (mio)" : ""}</option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>
        );
      })}

      {gameDlg && (
        <GameMaterialsDialog
          userId={userId}
          game={gameDlg.game}
          conv={gameDlg.conv}
          onClose={() => setGameDlg(null)}
        />
      )}
    </section>
  );
}

const ROLES = ["Titolare", "Backup", "Reliever"];

function GameMaterialsDialog({
  userId,
  game,
  conv,
  onClose,
}: {
  userId: string;
  game: Row;
  conv: Row[];
  onClose: () => void;
}) {
  const [mats, setMats] = useState<Record<string, Row>>({});
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let active = true;
    sb.from("goalie_game_materials").select("*").eq("event_id", game.id)
      .then(({ data }: { data: Row[] | null }) => {
        if (!active) return;
        const m: Record<string, Row> = {};
        (data || []).forEach((r) => (m[r.goalie_id] = r));
        setMats(m);
        setLoading(false);
      });
    return () => { active = false; };
  }, [game.id]);

  async function saveField(goalieId: string, field: string, value: string | number | null) {
    const existing = mats[goalieId];
    if (existing) {
      const { error } = await sb.from("goalie_game_materials").update({ [field]: value, updated_at: new Date().toISOString() }).eq("id", existing.id);
      if (error) { setMsg(error.message); return; }
      setMats((p) => ({ ...p, [goalieId]: { ...p[goalieId], [field]: value } }));
    } else {
      const { data, error } = await sb.from("goalie_game_materials")
        .insert({ owner_id: userId, event_id: game.id, goalie_id: goalieId, [field]: value })
        .select().single();
      if (error) { setMsg(error.message); return; }
      setMats((p) => ({ ...p, [goalieId]: data }));
    }
    setMsg("Salvato ✓");
    setTimeout(() => setMsg(""), 1500);
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Materiali partita — {game.title || (game.opponent ? "vs " + game.opponent : "Partita")} · {game.event_date}</div>
        <div className="dlg-b">
          {loading ? <p className="muted">Carico…</p> : conv.length === 0 ? (
            <p className="muted">Nessun convocato. Convoca prima i portieri, poi aggiungi i materiali.</p>
          ) : (
            conv.map((g) => {
              const m = mats[g.id] || {};
              return (
                <div key={g.id} style={{ borderBottom: "1px solid var(--line-soft)", paddingBottom: 12, marginBottom: 12 }}>
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>{g.full_name || g.last_name}</div>
                  <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                    <label className="fld" style={{ minWidth: 130 }}><div className="lab">Ruolo</div>
                      <select defaultValue={m.role || ""} onChange={(e) => saveField(g.id, "role", e.target.value || null)}>
                        <option value="">—</option>
                        {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </label>
                    <label className="fld" style={{ width: 90 }}><div className="lab">Minuti</div>
                      <input type="number" defaultValue={m.minutes_played ?? ""} onBlur={(e) => saveField(g.id, "minutes_played", e.target.value ? Number(e.target.value) : null)} />
                    </label>
                  </div>
                  <label className="fld"><div className="lab">🎥 Video</div><input type="url" defaultValue={m.video_url || ""} placeholder="https://…" onBlur={(e) => saveField(g.id, "video_url", e.target.value.trim() || null)} /></label>
                  <label className="fld"><div className="lab">🥅 Shotmap</div><input type="url" defaultValue={m.shotmap_url || ""} placeholder="https://…" onBlur={(e) => saveField(g.id, "shotmap_url", e.target.value.trim() || null)} /></label>
                  <label className="fld"><div className="lab">📋 Scheda valutazione</div><input type="url" defaultValue={m.evaluation_url || ""} placeholder="https://…" onBlur={(e) => saveField(g.id, "evaluation_url", e.target.value.trim() || null)} /></label>
                </div>
              );
            })
          )}
          <div className="ok">{msg}</div>
        </div>
        <div className="dlg-f">
          <div style={{ flex: 1 }} />
          <button className="btn" onClick={onClose}>Fatto</button>
        </div>
      </div>
    </div>
  );
}
