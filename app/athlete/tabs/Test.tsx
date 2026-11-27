"use client";

import { useEffect, useState } from "react";
import { parseYMD } from "@/lib/dates";
import { type Data, type Row } from "../shared";
import { sb } from "../sb";
import { LineChart } from "../charts";

const TEST_LABELS: Record<string, { label: string; unit: string; better: "up" | "down"; color: string }> = {
  vertical_jump: { label: "Salto verticale", unit: "cm", better: "up", color: "#3fcf96" },
  broad_jump: { label: "Salto in lungo", unit: "cm", better: "up", color: "#8b6cf5" },
  sprint_30m: { label: "Sprint 30m", unit: "s", better: "down", color: "#e0a23c" },
  sprint_40m: { label: "Sprint 40m", unit: "s", better: "down", color: "#e0a23c" },
  plank: { label: "Plank", unit: "s", better: "up", color: "#35b0e6" },
  pull_ups: { label: "Trazioni", unit: "rep", better: "up", color: "#ef5a4d" },
  push_ups: { label: "Piegamenti", unit: "rep", better: "up", color: "#cbb27a" },
  cooper: { label: "Cooper 12min", unit: "m", better: "up", color: "#3fcf96" },
  skating_test: { label: "Skating test", unit: "s", better: "down", color: "#8a93b5" },
};
const DOW = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];

export function TestTab({ data }: { data: Data }) {
  const { G } = data;
  const [rows, setRows] = useState<Row[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    sb.from("physical_tests")
      .select("*")
      .eq("goalie_id", G.id)
      .order("test_date", { ascending: true })
      .then(({ data: d }: { data: Row[] | null }) => {
        if (!active) return;
        setRows(d || []);
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [G.id]);

  if (loaded && rows.length === 0) {
    return (
      <section>
        <div className="card">
          <h2 style={{ margin: "0 0 4px" }}>I miei test fisici</h2>
          <p className="muted" style={{ textAlign: "center", padding: "20px 0" }}>
            Nessun test ancora registrato. Parla con il tuo allenatore.
          </p>
        </div>
      </section>
    );
  }

  const byType: Record<string, Row[]> = {};
  rows.forEach((r) => (byType[r.test_type] = byType[r.test_type] || []).push(r));

  const allDates = [...new Set(rows.map((r) => r.test_date))].sort();
  const datasets = Object.keys(byType).map((k) => {
    const meta = TEST_LABELS[k] || { label: k, color: "#9a9fab" };
    const map: Record<string, number> = {};
    byType[k].forEach((r) => (map[r.test_date] = Number(r.value)));
    const first = byType[k][0].value;
    const d = allDates.map((date) => {
      const v = map[date];
      if (v == null) return null;
      return first ? Math.round((v / first) * 1000) / 10 : null;
    });
    return { label: meta.label, data: d, borderColor: meta.color, backgroundColor: meta.color + "22", tension: 0.3, pointRadius: 3, spanGaps: true };
  });

  const byDate: Record<string, Row[]> = {};
  rows
    .slice()
    .reverse()
    .forEach((r) => (byDate[r.test_date] = byDate[r.test_date] || []).push(r));

  return (
    <section>
      <div className="card">
        <h2 style={{ margin: "0 0 4px" }}>I miei test fisici</h2>
        <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>
          Progressione dei tuoi test fisici nella stagione.
        </p>
        <div className="kpis">
          {Object.keys(byType).map((k) => {
            const meta = TEST_LABELS[k] || { label: k, unit: "", better: "up" as const, color: "#9a9fab" };
            const arr = byType[k];
            const first = arr[0].value,
              last = arr[arr.length - 1].value;
            const delta = last - first;
            const improved = meta.better === "up" ? delta > 0 : delta < 0;
            const color = delta === 0 ? "var(--mut)" : improved ? "#3fcf96" : "#ef5a4d";
            const arrow = delta === 0 ? "→" : delta > 0 ? "↑" : "↓";
            const dec = meta.unit === "s" ? 2 : 1;
            return (
              <div key={k} className="kpi" style={{ minWidth: 140 }}>
                <div className="k">{meta.label}</div>
                <div className="v" style={{ color: meta.color }}>
                  {Number(last).toFixed(dec)}
                  <span style={{ fontSize: 12, color: "var(--mut)", fontWeight: 400 }}> {meta.unit}</span>
                </div>
                <div className="muted" style={{ fontSize: 11, color }}>
                  {arrow} {delta > 0 ? "+" : ""}
                  {Number(delta).toFixed(dec)} vs primo
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 8px" }}>Andamento per tipo di test</h3>
        <LineChart
          labels={allDates.map((d) => {
            const dt = parseYMD(d);
            return dt.getDate() + "/" + (dt.getMonth() + 1);
          })}
          datasets={datasets}
          yPct
        />
        <div className="muted" style={{ fontSize: 12, textAlign: "center", marginTop: 4 }}>
          Valori normalizzati a % del primo test (100 = valore iniziale). Valori assoluti nello storico sotto.
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 8px" }}>Storico test</h3>
        {Object.keys(byDate).map((d) => {
          const dt = parseYMD(d);
          return (
            <div key={d}>
              <div style={{ margin: "12px 0 4px" }}>
                <b style={{ fontSize: 12 }}>
                  {DOW[dt.getDay()]} {dt.getDate()}/{dt.getMonth() + 1}/{dt.getFullYear()}
                </b>
              </div>
              {byDate[d].map((r, i) => {
                const meta = TEST_LABELS[r.test_type] || { label: r.test_type, unit: r.unit || "", color: "#9a9fab" };
                return (
                  <div key={i} className="ev" style={{ flexDirection: "column", alignItems: "flex-start", gap: 4, borderLeftColor: meta.color }}>
                    <div style={{ display: "flex", justifyContent: "space-between", width: "100%", alignItems: "center" }}>
                      <b style={{ fontSize: 13 }}>{meta.label}</b>
                      <span style={{ fontSize: 15, fontWeight: 800, color: meta.color }}>
                        {Number(r.value).toFixed(r.unit === "s" ? 2 : 1)} {r.unit || meta.unit}
                      </span>
                    </div>
                    {r.note && <div className="muted" style={{ fontSize: 12 }}>{r.note}</div>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </section>
  );
}
