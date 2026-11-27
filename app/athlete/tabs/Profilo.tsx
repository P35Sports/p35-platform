"use client";

import { useEffect, useState } from "react";
import { type Data, type Row } from "../shared";
import { sb } from "../sb";

const WD = [
  { n: 1, l: "Lunedì" },
  { n: 2, l: "Martedì" },
  { n: 3, l: "Mercoledì" },
  { n: 4, l: "Giovedì" },
  { n: 5, l: "Venerdì" },
  { n: 6, l: "Sabato" },
  { n: 0, l: "Domenica" },
];

function SchoolEditor({
  data,
  reload,
  userId,
}: {
  data: Data;
  reload: () => Promise<void>;
  userId: string;
}) {
  const { G, SCHOOL } = data;
  const [weekday, setWeekday] = useState(1);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [label, setLabel] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!start || !end) { setErr("Metti ora inizio e fine."); return; }
    if (start >= end) { setErr("L'ora di fine deve essere dopo l'inizio."); return; }
    setBusy(true);
    setErr("");
    const { error } = await sb.from("school_blocks").insert({
      goalie_id: G.id,
      weekday,
      start_time: start,
      end_time: end,
      label: label.trim() || null,
    });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    setStart(""); setEnd(""); setLabel("");
    await reload();
  }

  async function del(id: string) {
    const { error } = await sb.from("school_blocks").delete().eq("id", id);
    if (error) { setErr(error.message); return; }
    await reload();
  }

  const sorted = SCHOOL.slice().sort((a: Row, b: Row) => {
    const oa = (a.weekday + 6) % 7, ob = (b.weekday + 6) % 7; // lun..dom
    return oa - ob || (a.start_time || "").localeCompare(b.start_time || "");
  });

  return (
    <div className="card">
      <h3 style={{ margin: "0 0 6px" }}>Il mio orario scuola / lavoro</h3>
      <p className="muted" style={{ fontSize: 12, margin: "0 0 12px" }}>
        I tuoi impegni settimanali fissi. Compaiono nel calendario e aiutano a non sovrapporre gli
        allenamenti. Puoi modificare solo quelli che aggiungi tu.
      </p>

      {sorted.length === 0 && (
        <p className="muted" style={{ fontSize: 13 }}>Nessun blocco inserito.</p>
      )}
      {sorted.map((s: Row) => {
        const wd = WD.find((w) => w.n === s.weekday);
        const mine = s.created_by === userId; // solo i blocchi creati dall'atleta (coerente con RLS)
        return (
          <div key={s.id} className="ev e-scuola" style={{ marginBottom: 8 }}>
            <div className="tm" style={{ minWidth: 92 }}>{wd?.l}</div>
            <div style={{ flex: 1 }}>
              <div className="ti">{(s.start_time || "").slice(0, 5)}–{(s.end_time || "").slice(0, 5)}</div>
              <div className="meta">{s.label || "Scuola / lavoro"}</div>
            </div>
            {mine && (
              <button className="btn ghost sm" onClick={() => del(s.id)} aria-label="Elimina">✕</button>
            )}
          </div>
        );
      })}

      <div style={{ marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line-soft)" }}>
        <label className="fld">
          <div className="lab">Giorno</div>
          <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
            {WD.map((w) => <option key={w.n} value={w.n}>{w.l}</option>)}
          </select>
        </label>
        <div style={{ display: "flex", gap: 10 }}>
          <label className="fld" style={{ flex: 1 }}><div className="lab">Inizio</div><input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label className="fld" style={{ flex: 1 }}><div className="lab">Fine</div><input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <label className="fld"><div className="lab">Etichetta (opz.)</div><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="es. Scuola, Lavoro, Università" /></label>
        <button className="btn" disabled={busy} onClick={add}>{busy ? "Aggiungo…" : "Aggiungi blocco"}</button>
        <div className="err">{err}</div>
      </div>
    </div>
  );
}

export function ProfiloTab({
  data,
  reload,
  userId,
}: {
  data: Data;
  reload: () => Promise<void>;
  userId: string;
}) {
  const { G } = data;
  const [person, setPerson] = useState<Row | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState("");

  // campi editabili
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [emailAlt, setEmailAlt] = useState("");
  const [phoneAlt, setPhoneAlt] = useState("");
  const [hours, setHours] = useState("");

  useEffect(() => {
    if (!G.person_id) {
      setLoaded(true);
      return;
    }
    let active = true;
    sb.from("persons")
      .select("*")
      .eq("id", G.person_id)
      .maybeSingle()
      .then(({ data: p }: { data: Row }) => {
        if (!active || !p) {
          setLoaded(true);
          return;
        }
        setPerson(p);
        setEmail(p.email || "");
        setPhone(p.phone || "");
        setEmailAlt(p.email_alt || "");
        setPhoneAlt(p.phone_alt || "");
        setHours(p.available_hours || "");
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [G.person_id]);

  async function saveContacts() {
    if (!person) return;
    const patch = {
      email: email.trim() || null,
      phone: phone.trim() || null,
      email_alt: emailAlt.trim() || null,
      phone_alt: phoneAlt.trim() || null,
      available_hours: hours.trim() || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await sb.from("persons").update(patch).eq("id", person.id);
    if (error) setMsg("Errore: " + error.message);
    else {
      setMsg("Salvato ✓");
      setTimeout(() => setMsg(""), 2000);
    }
  }

  if (loaded && !G.person_id) {
    return (
      <section>
        <div className="card">
          <h2>Il mio profilo</h2>
          <p className="muted">Il tuo coach non ha ancora inserito la tua anagrafica.</p>
        </div>
        <SchoolEditor data={data} reload={reload} userId={userId} />
      </section>
    );
  }

  const p = person || {};
  const ro = { disabled: true };

  return (
    <section>
      <div className="card">
        <h2 style={{ margin: "0 0 4px" }}>Il mio profilo</h2>
        <p className="muted" style={{ fontSize: 13, margin: "0 0 14px" }}>
          Tieni aggiornati i tuoi contatti. I dati sensibili (indirizzo, assicurazione, note sanitarie) li
          gestisce il tuo allenatore.
        </p>
        <h3 style={{ margin: "10px 0 6px" }}>Dati personali</h3>
        <label className="fld"><div className="lab">Nome</div><input value={p.first_name || ""} {...ro} /></label>
        <label className="fld"><div className="lab">Cognome</div><input value={p.last_name || ""} {...ro} /></label>
        <label className="fld"><div className="lab">Data nascita</div><input type="date" value={p.birth_date || ""} {...ro} /></label>
        <label className="fld"><div className="lab">Scuola / Lavoro</div><input value={p.school || ""} {...ro} /></label>
      </div>

      <SchoolEditor data={data} reload={reload} userId={userId} />


      <div className="card">
        <h3 style={{ margin: "0 0 6px" }}>
          Contatti <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>· editabili</span>
        </h3>
        <label className="fld"><div className="lab">Email</div><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className="fld"><div className="lab">Telefono</div><input value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="fld"><div className="lab">Email alternativa</div><input type="email" value={emailAlt} onChange={(e) => setEmailAlt(e.target.value)} /></label>
        <label className="fld"><div className="lab">Telefono alternativo</div><input value={phoneAlt} onChange={(e) => setPhoneAlt(e.target.value)} /></label>
        <label className="fld"><div className="lab">Orari disponibili / vincoli</div><input value={hours} onChange={(e) => setHours(e.target.value)} placeholder="es. LUN-MER dalle 17" /></label>
        <button className="btn" onClick={saveContacts}>Salva contatti</button>
        <div className="ok" style={{ marginTop: 8 }}>{msg}</div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 6px" }}>
          Indirizzo <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>· solo lettura</span>
        </h3>
        <label className="fld"><div className="lab">Via</div><input value={p.address || ""} {...ro} /></label>
        <div style={{ display: "flex", gap: 10 }}>
          <label className="fld" style={{ flex: 2 }}><div className="lab">Città</div><input value={p.city || ""} {...ro} /></label>
          <label className="fld" style={{ flex: 1 }}><div className="lab">CAP</div><input value={p.postal_code || ""} {...ro} /></label>
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 6px" }}>
          Genitori / Tutori <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>· solo lettura</span>
        </h3>
        <div style={{ fontSize: 13, color: "var(--mut)" }}>
          {p.parent1_name && (
            <div>
              <b>{p.parent1_name}</b>
              {p.parent1_phone ? " · " + p.parent1_phone : ""}
              {p.parent1_email ? " · " + p.parent1_email : ""}
            </div>
          )}
          {p.parent2_name && (
            <div>
              <b>{p.parent2_name}</b>
              {p.parent2_phone ? " · " + p.parent2_phone : ""}
              {p.parent2_email ? " · " + p.parent2_email : ""}
            </div>
          )}
          {!p.parent1_name && !p.parent2_name && "Nessun genitore/tutore registrato."}
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 6px" }}>
          Assicurazione sanitaria <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>· solo lettura</span>
        </h3>
        <label className="fld"><div className="lab">Cassa malati</div><input value={p.insurance_company || ""} {...ro} /></label>
        <label className="fld"><div className="lab">N° assicurato</div><input value={p.insurance_number || ""} {...ro} /></label>
        <div className="muted" style={{ fontSize: 12, padding: "8px 10px", background: "var(--panel2)", borderRadius: 8 }}>
          {p.health_notes || "Nessuna nota sanitaria registrata."}
        </div>
      </div>

      <div className="card">
        <h3 style={{ margin: "0 0 6px" }}>
          Emergenze <span className="muted" style={{ fontSize: 11, fontWeight: 400 }}>· solo lettura</span>
        </h3>
        <label className="fld"><div className="lab">Persona da contattare</div><input value={p.emergency_name || ""} {...ro} /></label>
        <label className="fld"><div className="lab">Telefono</div><input value={p.emergency_phone || ""} {...ro} /></label>
      </div>
    </section>
  );
}
