"use client";

import { useEffect, useState } from "react";
import { type Data, type Row } from "../shared";
import { sb } from "../sb";

const RES_K_LBL: Record<string, string> = {
  training: "🏋️ Allenamento",
  theory: "📘 Teoria",
  video: "🎥 Video",
  other: "📄 Altro",
};

export function RisorseTab({ data }: { data: Data }) {
  const { G } = data;
  const [resources, setResources] = useState<Row[]>([]);
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [diag, setDiag] = useState("in attesa…");

  useEffect(() => {
    let active = true;
    sb.from("goalie_resources")
      .select("*")
      .order("created_at", { ascending: false })
      .then(({ data: rr, error }: { data: Row[] | null; error: { message: string } | null }) => {
        if (!active) return;
        setResources(rr || []);
        setLoaded(true);
        setDiag(error ? "ERR: " + error.message : `ok ${rr ? rr.length : 0} righe`);
      });
    return () => {
      active = false;
    };
  }, [G.id]);

  let list = resources.slice();
  if (kind) list = list.filter((r) => r.kind === kind);
  if (q) {
    const ql = q.toLowerCase().trim();
    list = list.filter(
      (r) =>
        (r.title || "").toLowerCase().includes(ql) ||
        (r.description || "").toLowerCase().includes(ql)
    );
  }
  const now = Date.now();

  return (
    <section>
      <div className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8 }}>
          <h2 style={{ margin: 0 }}>📚 Risorse</h2>
          <span className="muted" style={{ fontSize: 12 }}>
            {list.length} {list.length === 1 ? "risorsa" : "risorse"}
          </span>
        </div>
        <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>
          Documenti di allenamento, teoria e video che il coach ha condiviso con te.
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <label className="fld" style={{ minWidth: 120 }}>
            <div className="lab">Tipo</div>
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">Tutti</option>
              <option value="training">🏋️ Allenamento</option>
              <option value="theory">📘 Teoria</option>
              <option value="video">🎥 Video</option>
              <option value="other">📄 Altro</option>
            </select>
          </label>
          <label className="fld" style={{ flex: 1, minWidth: 160 }}>
            <div className="lab">Cerca</div>
            <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="titolo, descrizione…" />
          </label>
        </div>

        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 11, color: diag.startsWith("ERR") ? "#e06b6b" : "var(--mut)", marginBottom: 8, fontFamily: "monospace" }}>
            diag v2 · G={String(G.id).slice(0, 8)} · {diag}
          </div>
          {loaded && list.length === 0 && (
            <div className="muted" style={{ textAlign: "center", padding: "20px 0" }}>
              Nessuna risorsa disponibile.
            </div>
          )}
          {list.map((r) => {
            const isNew = r.created_at && now - new Date(r.created_at).getTime() < 7 * 86400000;
            return (
              <div key={r.id} className="card" style={{ marginBottom: 10, padding: 14 }}>
                <div style={{ display: "flex", alignItems: "start", gap: 10, flexWrap: "wrap" }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>
                      {r.title}{" "}
                      {isNew && (
                        <span
                          style={{
                            background: "var(--gold)",
                            color: "#17171c",
                            padding: "1px 7px",
                            borderRadius: 4,
                            fontSize: 10,
                            fontWeight: 700,
                            verticalAlign: "middle",
                          }}
                        >
                          NUOVO
                        </span>
                      )}
                    </div>
                    {r.description && (
                      <div className="muted" style={{ fontSize: 13, marginTop: 4, whiteSpace: "pre-wrap" }}>
                        {r.description}
                      </div>
                    )}
                    <div style={{ marginTop: 8, fontSize: 11, color: "var(--mut)" }}>
                      {RES_K_LBL[r.kind] || r.kind}
                    </div>
                  </div>
                  {r.url && (
                    <a className="btn" href={r.url} target="_blank" rel="noopener" style={{ textDecoration: "none", width: "auto" }}>
                      Apri
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
