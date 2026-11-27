"use client";

/* ============================================================
   Lista giocatori (roster) coach — fetta 1.
   Elenco portieri con ricerca, scope "miei"/tutti, categoria ed
   extra editabili, flag plan_roster ("i miei"), stato account.
   Scritture su goalies (RLS own_goalies: il coach modifica i propri).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { sb } from "./sb";

type Row = any;

export function Roster({ userId }: { userId: string }) {
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    sb.from("goalies")
      .select("id,full_name,last_name,first_name,year_of_birth,category,extra_categories,catches,plan_roster,is_own,user_id,online_coaching,owner_id,merged_into")
      .is("merged_into", null)
      .order("last_name")
      .then(({ data }: { data: Row[] | null }) => {
        setGoalies(data || []);
        setLoading(false);
      });
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    goalies.forEach((g) => {
      if (g.category) set.add(g.category);
      (g.extra_categories || []).forEach((c: string) => c && set.add(c));
    });
    return [...set].sort();
  }, [goalies]);

  async function upd(g: Row, patch: Row) {
    const canEdit = g.owner_id === userId;
    if (!canEdit) {
      setMsg("Puoi modificare solo i portieri di cui sei owner.");
      setTimeout(() => setMsg(""), 2500);
      return;
    }
    const { error } = await sb.from("goalies").update(patch).eq("id", g.id);
    if (error) {
      setMsg("Errore: " + error.message);
      return;
    }
    setGoalies((prev) => prev.map((x) => (x.id === g.id ? { ...x, ...patch } : x)));
  }

  const shown = goalies
    .filter((g) => (scope === "mine" ? g.plan_roster || g.is_own : true))
    .filter((g) => {
      if (!q.trim()) return true;
      const n = (g.full_name || g.last_name || "").toLowerCase();
      return n.includes(q.toLowerCase());
    });

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Cerca per nome…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 200 }} />
          <div className="seg">
            <button className={scope === "mine" ? "active" : ""} onClick={() => setScope("mine")}>👤 Miei</button>
            <button className={scope === "all" ? "active" : ""} onClick={() => setScope("all")}>📂 Tutti</button>
          </div>
          <div style={{ flex: 1 }} />
          <span className="muted" style={{ fontSize: 12 }}>{shown.length} portieri</span>
        </div>
        {msg && <div className="err" style={{ marginTop: 6 }}>{msg}</div>}
      </div>

      <datalist id="roster-cats">
        {categories.map((c) => <option key={c} value={c} />)}
      </datalist>

      {loading ? (
        <p className="muted">Caricamento…</p>
      ) : (
        <div className="card" style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Anno</th>
                <th>Categoria</th>
                <th>Extra</th>
                <th>Catch</th>
                <th>Account</th>
                <th>Online</th>
                <th>Miei</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => {
                const owned = g.owner_id === userId;
                return (
                  <tr key={g.id}>
                    <td style={{ fontWeight: 600 }}>{g.full_name || g.last_name}</td>
                    <td className="muted">{g.year_of_birth || "—"}</td>
                    <td>
                      <input
                        list="roster-cats"
                        defaultValue={g.category || ""}
                        disabled={!owned}
                        onBlur={(e) => e.target.value !== (g.category || "") && upd(g, { category: e.target.value || null })}
                        style={{ width: 90 }}
                      />
                    </td>
                    <td>
                      <input
                        defaultValue={(g.extra_categories || []).join(", ")}
                        disabled={!owned}
                        placeholder="es. U18E"
                        onBlur={(e) => {
                          const arr = e.target.value.split(",").map((s) => s.trim()).filter(Boolean);
                          if (arr.join(",") !== (g.extra_categories || []).join(",")) upd(g, { extra_categories: arr });
                        }}
                        style={{ width: 110 }}
                      />
                    </td>
                    <td className="muted">{g.catches || "—"}</td>
                    <td>
                      {g.user_id ? (
                        <span className="tag-adt" style={{ background: "rgba(57,192,138,.16)", color: "var(--ok)", padding: "1px 7px", borderRadius: 999, fontSize: 11, fontWeight: 700 }}>collegato</span>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={!!g.online_coaching}
                        disabled={!owned}
                        onChange={(e) => upd(g, { online_coaching: e.target.checked })}
                        style={{ width: 16, height: 16 }}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={!!g.plan_roster}
                        disabled={!owned}
                        onChange={(e) => upd(g, { plan_roster: e.target.checked })}
                        style={{ width: 16, height: 16 }}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
