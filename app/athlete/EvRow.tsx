import type { Row } from "./shared";

export function EvRow({ e, absented }: { e: Row; absented?: boolean }) {
  const tm =
    (e.start_time || "").slice(0, 5) +
    (e.end_time ? "–" + e.end_time.slice(0, 5) : "");
  return (
    <div className={`ev e-${e.event_type}${absented ? " absented" : ""}`}>
      <div className="tm">{tm || "—"}</div>
      <div style={{ flex: 1 }}>
        <div className="ti">{e.title || e.category || "Portieri"}</div>
        <div className="meta">
          <span className={"pill t-" + e.event_type}>{e.event_type}</span>{" "}
          {e.location || ""}
        </div>
      </div>
    </div>
  );
}
