"use client";

/* ============================================================
   Import PDF "Programma Squadra" (HC Lugano) — port del Planner.
   pdf.js caricato da CDN a runtime (come nell'originale).
   Crea calendar_events con source='pdf'.
   ============================================================ */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState } from "react";
import { sb } from "./sb";

const IMONTHS: Record<string, number> = {
  gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6,
  luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12,
};
const CATMAP: Record<string, string> = {
  "U21-Elit": "U21E", "U20-Elit": "U20E", "U18-Elit": "U18E", "U16-Elit": "U16E",
  "U16-Top": "U16T", "U14-Elit": "U14E", "U14-Top": "U14T", LNA: "NL",
};
const TYPEMAP: Record<string, string> = {
  AG: "allenamento", Pe: "palestra", SK: "allenamento", CCG: "palestra", Qu: "partita",
};
const KEEP = new Set(["LNA", "U21-Elit", "U20-Elit", "U18-Elit", "U16-Elit", "U16-Top", "U16 GA", "U21+U18"]);

const PDFJS_VER = "3.11.174";
let pdfjsPromise: Promise<any> | null = null;
function loadPdfjs(): Promise<any> {
  if ((window as any).pdfjsLib) return Promise.resolve((window as any).pdfjsLib);
  if (pdfjsPromise) return pdfjsPromise;
  pdfjsPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VER}/pdf.min.js`;
    s.onload = () => {
      const lib = (window as any).pdfjsLib;
      if (lib) {
        lib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${PDFJS_VER}/pdf.worker.min.js`;
        resolve(lib);
      } else reject(new Error("pdf.js non caricato"));
    };
    s.onerror = () => reject(new Error("impossibile caricare pdf.js (serve connessione)"));
    document.head.appendChild(s);
  });
  return pdfjsPromise;
}

type Parsed = {
  squadra: string;
  isPort: boolean;
  category: string;
  type: string;
  date: string;
  start: string;
  end: string;
  location: string;
  note: string;
};

async function parsePdf(file: File): Promise<Parsed[]> {
  const pdfjsLib = await loadPdfjs();
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  const out: Parsed[] = [];
  let curDate: string | null = null, lastL = "", lastS = "";
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const tc = await page.getTextContent();
    const raw: { x: number; y: number; s: string }[] = [];
    tc.items.forEach((it: any) => {
      if (!it.str.trim()) return;
      raw.push({ x: it.transform[4], y: it.transform[5], s: it.str });
    });
    raw.sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: { y: number; items: typeof raw }[] = [];
    let cur: { y: number; items: typeof raw } | null = null;
    for (const it of raw) {
      if (!cur || cur.y - it.y > 6) {
        cur = { y: it.y, items: [it] };
        rows.push(cur);
      } else cur.items.push(it);
    }
    rows.forEach((r) => {
      const items = r.items.sort((a, b) => a.x - b.x);
      const text = items.map((w) => w.s).join(" ").replace(/\s+/g, " ").trim();
      const low = text.toLowerCase();
      const dm = low.match(/(\d{1,2})\s+([a-zàèéìòù]+)\s+(20\d{2})/);
      if (dm && IMONTHS[dm[2]]) {
        const mo = IMONTHS[dm[2]];
        curDate = `${dm[3]}-${String(mo).padStart(2, "0")}-${String(+dm[1]).padStart(2, "0")}`;
        return;
      }
      if (/^(woche|luogo|lugano hc|programma|legenda|cordiano)/.test(low) || low.includes("internet:") || low.includes("eisobjekte")) return;
      let L = "", S = "", T = "", O = "", N = "";
      items.forEach((w) => {
        const x = w.x, t = w.s;
        if (x < 120) L = (L + " " + t).trim();
        else if (x < 195) S = (S + " " + t).trim();
        else if (x < 223) T = (T + " " + t).trim();
        else if (x < 279) O = (O + " " + t).trim();
        else if (x < 419) N = (N + " " + t).trim();
      });
      if (L) lastL = L;
      if (S) lastS = S;
      const m = O.match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/);
      const typ = T.trim().split(" ")[0] || "";
      if (!(m && TYPEMAP[typ]) || !curDate) return;
      const squadra = (S || lastS).trim(), luogo = (L || lastL).trim();
      const isPort = squadra.toLowerCase().startsWith("portieri");
      out.push({
        squadra, isPort, category: CATMAP[squadra] || squadra, type: TYPEMAP[typ],
        date: curDate, start: m[1], end: m[2], location: luogo, note: N.trim(),
      });
    });
  }
  const seen = new Set<string>();
  return out.filter((e) => {
    const cat = e.isPort ? null : e.category;
    const k = `${e.date}|${cat || ""}|${e.type}|${e.start}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function ImportPdf({
  userId,
  onClose,
  reload,
}: {
  userId: string;
  onClose: () => void;
  reload: () => Promise<void>;
}) {
  const [parsed, setParsed] = useState<Parsed[]>([]);
  const [status, setStatus] = useState("");
  const [err, setErr] = useState("");
  const [keep, setKeep] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  async function onFiles(files: FileList | null) {
    if (!files || !files.length) return;
    setStatus("Leggo il PDF…");
    setErr("");
    try {
      let all: Parsed[] = [];
      for (const f of Array.from(files)) all = all.concat(await parsePdf(f));
      setParsed(all);
      // default keep
      const groups = new Set(all.map((e) => e.squadra));
      const def = new Set<string>();
      groups.forEach((n) => {
        if (KEEP.has(n) || n.toLowerCase().startsWith("portieri")) def.add(n);
      });
      setKeep(def);
      if (!all.length) setStatus("Nessun evento riconosciuto nel PDF.");
      else {
        const dmin = all.reduce((a, e) => (e.date < a ? e.date : a), all[0].date);
        const dmax = all.reduce((a, e) => (e.date > a ? e.date : a), all[0].date);
        setStatus(`${all.length} eventi dal ${dmin} al ${dmax}. Spunta le categorie da importare:`);
      }
    } catch (e: any) {
      setErr("Errore lettura PDF: " + e.message);
    }
  }

  // raggruppa per squadra con conteggio
  const groups: Record<string, number> = {};
  parsed.forEach((e) => (groups[e.squadra] = (groups[e.squadra] || 0) + 1));
  const groupNames = Object.keys(groups).sort();

  function toggle(n: string) {
    setKeep((prev) => {
      const s = new Set(prev);
      if (s.has(n)) s.delete(n);
      else s.add(n);
      return s;
    });
  }

  async function doImport() {
    setErr("");
    if (!keep.size) { setErr("Seleziona almeno una categoria."); return; }
    const toImport = parsed.filter((e) => keep.has(e.squadra));
    if (!toImport.length) { setErr("Niente da importare."); return; }
    // dedup contro gli eventi esistenti nel range
    const dmin = toImport.reduce((a, e) => (e.date < a ? e.date : a), toImport[0].date);
    const dmax = toImport.reduce((a, e) => (e.date > a ? e.date : a), toImport[0].date);
    const { data: existing } = await sb
      .from("calendar_events")
      .select("event_date,category,event_type,start_time")
      .gte("event_date", dmin)
      .lte("event_date", dmax);
    const ex = new Set((existing || []).map((e: any) => `${e.event_date}|${e.category || ""}|${e.event_type}|${(e.start_time || "").slice(0, 5)}`));
    const rows: any[] = [];
    toImport.forEach((e) => {
      const cat = e.isPort ? null : e.category;
      const key = `${e.date}|${cat || ""}|${e.type}|${e.start}`;
      if (ex.has(key)) return;
      ex.add(key);
      rows.push({
        owner_id: userId,
        category: cat,
        title: e.isPort ? "Portieri" : e.squadra,
        event_type: e.type,
        event_date: e.date,
        start_time: e.start,
        end_time: e.end,
        location: e.location || null,
        notes: e.note || null,
        source: "pdf",
      });
    });
    if (!rows.length) { setErr("Niente di nuovo da importare (tutto già presente)."); return; }
    setBusy(true);
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from("calendar_events").insert(rows.slice(i, i + 200));
      if (error) { setErr(error.message); setBusy(false); return; }
    }
    setBusy(false);
    await reload();
    onClose();
    alert("Importati " + rows.length + " eventi.");
  }

  async function reset() {
    if (!confirm("Cancellare TUTTI gli eventi importati da PDF? Gli eventi aggiunti a mano restano.")) return;
    setBusy(true);
    const { error } = await sb.from("calendar_events").delete().eq("source", "pdf");
    setBusy(false);
    if (error) { setErr(error.message); return; }
    await reload();
    setStatus("Eventi PDF svuotati.");
    setParsed([]);
  }

  return (
    <div className="dlg-overlay" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dlg-h">Importa programma PDF</div>
        <div className="dlg-b">
          <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>
            Carica il PDF &quot;Programma Squadra&quot; (dal gestionale HC Lugano). Riconosce date, orari, tipo e
            categoria e crea gli eventi (source=pdf). I duplicati vengono saltati.
          </p>
          <input type="file" accept="application/pdf" multiple onChange={(e) => onFiles(e.target.files)} />
          <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>{status}</div>
          <div style={{ marginTop: 10, maxHeight: "40vh", overflow: "auto" }}>
            {groupNames.map((n) => (
              <label key={n} className="row" style={{ gap: 8, padding: "4px 0", fontSize: 13 }}>
                <input type="checkbox" checked={keep.has(n)} onChange={() => toggle(n)} style={{ width: 18, height: 18 }} />
                <b style={{ minWidth: 120 }}>{n || "(senza nome)"}</b>
                <span className="muted">{groups[n]} eventi</span>
              </label>
            ))}
          </div>
          <div className="err">{err}</div>
        </div>
        <div className="dlg-f">
          <button className="btn danger" style={{ width: "auto" }} onClick={reset} disabled={busy}>Svuota PDF</button>
          <div style={{ flex: 1 }} />
          <button className="btn ghost" onClick={onClose}>Chiudi</button>
          <button className="btn" onClick={doImport} disabled={busy || !parsed.length}>
            {busy ? "Importo…" : "Importa"}
          </button>
        </div>
      </div>
    </div>
  );
}
