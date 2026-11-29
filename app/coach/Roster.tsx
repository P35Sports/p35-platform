"use client";

/* ============================================================
   Lista giocatori (roster) coach — allineata al file originale.
   Mostra TUTTI i portieri visibili. Colonne: Portiere, Anno,
   Compleanno, Categoria, Mio, Età, Consenso, Account.
   Scritture su goalies (RLS own_goalies: solo i propri).
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useMemo, useState } from "react";
import { parseYMD, isMinor } from "@/lib/dates";
import { sb } from "./sb";

type Row = any;

function etaOf(g: Row): number | null {
  if (g.birth_date) {
    const b = parseYMD(g.birth_date);
    const now = new Date();
    let age = now.getFullYear() - b.getFullYear();
    const m = now.getMonth() - b.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age--;
    return age;
  }
  if (g.year_of_birth) return new Date().getFullYear() - g.year_of_birth;
  return null;
}

export function Roster({ userId, allowedCats = null }: { userId: string; allowedCats?: string[] | null }) {
  const inScope = (g: Row) => !allowedCats || allowedCats.includes(g.category) || (g.extra_categories || []).some((c: string) => allowedCats!.includes(c));
  const [goalies, setGoalies] = useState<Row[]>([]);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [acctGoalie, setAcctGoalie] = useState<Row | null>(null);

  useEffect(() => {
    sb.from("goalies")
      .select("id,full_name,last_name,first_name,year_of_birth,birth_date,category,extra_categories,catches,plan_roster,is_own,user_id,consent_parent,online_coaching,owner_id,merged_into")
      .is("merged_into", null)
      .order("last_name")
      .then(({ data }: { data: Row[] | null }) => {
        setGoalies((data || []).filter(inScope));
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
    if (g.owner_id !== userId) {
      setMsg("Puoi modificare solo i portieri di cui sei owner.");
      setTimeout(() => setMsg(""), 2500);
      return;
    }
    const { error } = await sb.from("goalies").update(patch).eq("id", g.id);
    if (error) { setMsg("Errore: " + error.message); return; }
    setGoalies((prev) => prev.map((x) => (x.id === g.id ? { ...x, ...patch } : x)));
  }

  const shown = goalies
    .filter((g) => !cat || g.category === cat || (g.extra_categories || []).includes(cat))
    .filter((g) => {
      if (!q.trim()) return true;
      return (g.full_name || g.last_name || "").toLowerCase().includes(q.toLowerCase());
    });

  return (
    <section>
      <div className="card">
        <div className="toolbar">
          <input placeholder="Cerca per nome…" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 200 }} />
          <label className="fld">
            Categoria
            <select value={cat} onChange={(e) => setCat(e.target.value)}>
              <option value="">Tutte</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <div style={{ flex: 1 }} />
          <span className="muted" style={{ fontSize: 12 }}>{shown.length} portieri</span>
        </div>
        <p className="muted" style={{ fontSize: 12, margin: "10px 0 0" }}>
          <b>Mio</b> = i portieri che segui tu direttamente (entrano nel tuo roster di pianificazione). Per i
          <b> minorenni</b> il diario si attiva solo con il <b>consenso dei genitori</b> spuntato. Modifica abilitata
          sui portieri di cui sei owner.
        </p>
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
                <th>Portiere</th>
                <th>Anno</th>
                <th>Compleanno</th>
                <th>Categoria</th>
                <th>Guanto</th>
                <th style={{ textAlign: "center" }}>Mio</th>
                <th style={{ textAlign: "center" }}>Online</th>
                <th>Età</th>
                <th style={{ textAlign: "center" }}>Consenso</th>
                <th>Account</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((g) => {
                const owned = g.owner_id === userId;
                const eta = etaOf(g);
                const minor = eta != null && eta < 18;
                return (
                  <tr key={g.id}>
                    <td style={{ fontWeight: 600 }}>
                      {g.full_name || g.last_name}
                      {g.catches ? <span className="muted" style={{ fontSize: 11 }}> · {g.catches}</span> : null}
                    </td>
                    <td className="muted">{g.year_of_birth || "—"}</td>
                    <td className="muted">{g.birth_date ? `${parseYMD(g.birth_date).getDate()}/${parseYMD(g.birth_date).getMonth() + 1}` : "—"}</td>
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
                      <select
                        value={g.catches || ""}
                        disabled={!owned}
                        title="Mano di guanto (L = sinistra, R = destra)"
                        onChange={(e) => upd(g, { catches: e.target.value || null })}
                        style={{ width: 56, fontSize: 12 }}
                      >
                        <option value="">—</option>
                        <option value="L">L</option>
                        <option value="R">R</option>
                      </select>
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <input type="checkbox" checked={!!g.plan_roster} disabled={!owned} onChange={(e) => upd(g, { plan_roster: e.target.checked })} style={{ width: 16, height: 16 }} />
                    </td>
                    <td style={{ textAlign: "center" }}>
                      <input type="checkbox" checked={!!g.online_coaching} disabled={!owned} title="Online coaching" onChange={(e) => upd(g, { online_coaching: e.target.checked })} style={{ width: 16, height: 16 }} />
                    </td>
                    <td>
                      {eta == null ? "—" : eta}
                      {minor && <span className="tag-min" style={{ marginLeft: 6, background: "rgba(226,178,60,.18)", color: "var(--warn)", padding: "1px 7px", borderRadius: 999, fontSize: 11, fontWeight: 700 }}>min</span>}
                    </td>
                    <td style={{ textAlign: "center" }}>
                      {minor ? (
                        <input type="checkbox" checked={!!g.consent_parent} disabled={!owned} onChange={(e) => upd(g, { consent_parent: e.target.checked })} style={{ width: 16, height: 16 }} />
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                    <td>
                      {g.user_id ? (
                        <span style={{ background: "rgba(57,192,138,.16)", color: "var(--ok)", padding: "1px 7px", borderRadius: 999, fontSize: 11, fontWeight: 700 }}>collegato</span>
                      ) : owned ? (
                        <button className="btn ghost sm" onClick={() => setAcctGoalie(g)}>Crea account</button>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {acctGoalie && (
        <AccountDialog
          g={acctGoalie}
          onClose={() => setAcctGoalie(null)}
          onCreated={(uid, consent) =>
            setGoalies((prev) =>
              prev.map((x) => (x.id === acctGoalie.id ? { ...x, user_id: uid, consent_parent: consent ? true : x.consent_parent } : x))
            )
          }
        />
      )}
    </section>
  );
}

function AccountDialog({
  g,
  onClose,
  onCreated,
}: {
  g: Row;
  onClose: () => void;
  onCreated: (userId: string, consent: boolean) => void;
}) {
  const minor = isMinor(g.year_of_birth);
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(!!g.consent_parent);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ email: string; password: string } | null>(null);
  const [copyMsg, setCopyMsg] = useState("");

  async function create() {
    setErr("");
    if (!email || !/.+@.+\..+/.test(email)) { setErr("Email non valida"); return; }
    if (minor && !consent) { setErr("Serve il consenso dei genitori per un minorenne"); return; }
    setBusy(true);
    const { data, error } = await sb.functions.invoke("create-athlete", {
      body: { goalie_id: g.id, email, consent, full_name: g.full_name || g.last_name },
    });
    setBusy(false);
    const e = error?.message || (data as any)?.error;
    if (e) { setErr(e); return; }
    const d = data as any;
    if (consent) {
      await sb.from("goalies").update({ consent_parent: true, consent_date: new Date().toISOString().slice(0, 10) }).eq("id", g.id);
    }
    onCreated(d.user_id, consent);
    setResult({ email: d.email || email, password: d.password_once || "" });
  }

  async function copy() {
    if (!result) return;
    const txt = `Email: ${result.email}\nPassword: ${result.password}\nDiario: https://p35-platform-e7b1.vercel.app`;
    try {
      await navigator.clipboard.writeText(txt);
      setCopyMsg("Copiato ✓ — incollalo subito nella mail al portiere.");
    } catch {
      setCopyMsg("Copia manualmente email e password qui sotto.");
    }
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Crea account atleta — {g.full_name || g.last_name}</div>
        <div className="dlg-b">
          {!result ? (
            <>
              <label className="fld"><div className="lab">Email del portiere</div><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="portiere@esempio.com" /></label>
              {minor && (
                <>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, margin: "6px 0" }}>
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: 18, height: 18 }} />
                    Consenso dei genitori ottenuto
                  </label>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Minorenne: spunta il consenso solo se l&apos;hai davvero ottenuto dai genitori. Senza consenso l&apos;account si crea ma il diario resta bloccato.
                  </div>
                </>
              )}
              <div className="err">{err}</div>
            </>
          ) : (
            <>
              <div style={{ fontWeight: 800, color: "var(--ok)", marginBottom: 8 }}>Account creato ✓</div>
              <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
                Consegna queste credenziali al portiere. La password è mostrata <b>una volta sola</b> — copiala ora.
              </p>
              <label className="fld"><div className="lab">Email</div><input readOnly value={result.email} /></label>
              <label className="fld"><div className="lab">Password (una tantum)</div><input readOnly value={result.password} /></label>
              <button className="btn" onClick={copy}>Copia credenziali</button>
              <div className="ok" style={{ marginTop: 8 }}>{copyMsg}</div>
            </>
          )}
        </div>
        <div className="dlg-f">
          {!result ? (
            <>
              <button className="btn ghost" onClick={onClose}>Annulla</button>
              <button className="btn" onClick={create} disabled={busy}>{busy ? "Creo…" : "Crea"}</button>
            </>
          ) : (
            <button className="btn" onClick={onClose}>Fatto</button>
          )}
        </div>
      </div>
    </div>
  );
}
