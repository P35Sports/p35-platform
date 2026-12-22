"use client";

/* ============================================================
   App atleta — shell. Carica i dati, gestisce i tab.
   Port del P35 Genesis Journal su React/Next (solo letture/
   scritture sul DB esistente, nessuna modifica allo schema).
   ============================================================ */

import { useCallback, useEffect, useState } from "react";
import { Wordmark } from "@/app/components/Wordmark";
import { sb } from "./sb";
import { type Data, type Row } from "./shared";
import { OggiTab } from "./tabs/Oggi";
import { DiarioTab } from "./tabs/Diario";
import { ProgrammaTab } from "./tabs/Programma";
import { ValutazioniTab } from "./tabs/Valutazioni";
import { TestTab } from "./tabs/Test";
import { RisorseTab } from "./tabs/Risorse";
import { ProfiloTab } from "./tabs/Profilo";
import { StatisticheTab } from "./tabs/Statistiche";
import { PalestraTab } from "./tabs/Palestra";

const TABS = [
  { v: "oggi", ic: "📅", label: "Oggi" },
  { v: "prog", ic: "🗓️", label: "Programma" },
  { v: "diario", ic: "📝", label: "Diario" },
  { v: "palestra", ic: "🏋️", label: "Palestra" },
  { v: "valuta", ic: "⭐", label: "Valutaz." },
  { v: "test", ic: "💪", label: "Test" },
  { v: "stats", ic: "📊", label: "Statistiche" },
  { v: "risorse", ic: "📚", label: "Risorse" },
  { v: "profilo", ic: "👤", label: "Profilo" },
];

export function AthleteApp({
  userId,
  userEmail,
}: {
  userId: string;
  userEmail: string;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [notLinked, setNotLinked] = useState(false);
  const [tab, setTab] = useState("oggi");

  const load = useCallback(async () => {
    const { data: g } = await sb
      .from("goalies")
      .select(
        "id,owner_id,full_name,last_name,category,extra_categories,year_of_birth,catches,consent_parent,person_id,online_coaching,club_id"
      )
      .eq("user_id", userId)
      .maybeSingle();
    if (!g) {
      setNotLinked(true);
      return;
    }
    const [ev, sf, sc, ho, ex, ch, dl, aov, ab, sx, pr] = await Promise.all([
      sb.from("calendar_events").select("*").order("event_date").order("start_time"),
      sb.from("session_feedback").select("*").eq("goalie_id", g.id),
      sb.from("school_blocks").select("*").eq("goalie_id", g.id),
      sb.from("school_holidays").select("*").eq("goalie_id", g.id),
      sb.from("goalie_event_excl").select("event_id").eq("goalie_id", g.id),
      sb.from("calendar_holidays").select("date_from,date_to"),
      sb.from("daily_logs").select("log_date").eq("goalie_id", g.id).order("log_date", { ascending: false }).limit(120),
      sb.from("goalie_cat_overrides").select("mode,category,date_from,date_to").eq("goalie_id", g.id),
      sb.from("absences").select("*").eq("goalie_id", g.id).order("date_from", { ascending: false }),
      sb.from("session_exercises").select("*").eq("goalie_id", g.id).order("session_date", { ascending: false }),
      sb.from("exercise_presets").select("*").eq("goalie_id", g.id).order("sort_order"),
    ]);
    setData({
      G: g,
      EVENTS: ev.data || [],
      SESS: sf.data || [],
      SCHOOL: sc.data || [],
      HOLIDAYS: ho.data || [],
      CALHOL: ch.data || [],
      EXCL: new Set((ex.data || []).map((x: Row) => x.event_id)),
      ALOGS: dl.data || [],
      AOVER: aov.data || [],
      ABS_LIST: ab.data || [],
      SX: sx.data || [],
      PRESETS: pr.data || [],
    });
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function signOut() {
    await sb.auth.signOut();
    window.location.href = "/login";
  }

  return (
    <div className="wrap athlete-body">
      <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "16px 0 14px" }}>
        <Wordmark section="JOURNAL" />
        <div style={{ flex: 1 }} />
        <span className="muted" style={{ fontSize: 12, fontFamily: "var(--font-mono)" }}>
          {data?.G?.full_name || data?.G?.last_name || ""}
        </span>
        <button className="btn ghost sm" onClick={signOut}>
          Esci
        </button>
      </div>

      {notLinked && (
        <div className="card">
          <h2>Account non collegato</h2>
          <p className="muted">
            Il tuo account ({userEmail}) non è ancora collegato a un portiere. Contatta
            l&apos;allenatore.
          </p>
        </div>
      )}

      {!notLinked && !data && <p className="muted">Caricamento…</p>}

      {data && (
        <>
          {tab === "oggi" && <OggiTab data={data} goDiario={() => setTab("diario")} />}
          {tab === "prog" && <ProgrammaTab data={data} reload={load} />}
          {tab === "diario" && <DiarioTab data={data} reload={load} />}
          {tab === "palestra" && <PalestraTab data={data} reload={load} />}
          {tab === "valuta" && <ValutazioniTab data={data} />}
          {tab === "test" && <TestTab data={data} />}
          {tab === "risorse" && <RisorseTab data={data} />}
          {tab === "profilo" && <ProfiloTab data={data} reload={load} userId={userId} />}
          {tab === "stats" && <StatisticheTab data={data} />}
        </>
      )}

      <nav className="tabbar">
        {TABS.map((t) => (
          <button key={t.v} className={tab === t.v ? "active" : ""} onClick={() => setTab(t.v)}>
            <span className="ic">{t.ic}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
