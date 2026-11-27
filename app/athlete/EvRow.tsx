import type { Row } from "./shared";

export function EvRow({
  e,
  absented,
  onEdit,
}: {
  e: Row;
  absented?: boolean;
  onEdit?: (e: Row) => void;
}) {
  const tm =
    (e.start_time || "").slice(0, 5) +
    (e.end_time ? "–" + e.end_time.slice(0, 5) : "");
  const isSelf = e.source === "atleta";
  return (
    <div className={`ev e-${e.event_type}${absented ? " absented" : ""}`}>
      <div className="tm">{tm || "—"}</div>
      <div style={{ flex: 1 }}>
        <div className="ti">
          {e.title || e.category || "Portieri"}
          {isSelf && (
            <span
              className="pill"
              style={{ marginLeft: 6, background: "rgba(201,165,100,.18)", color: "var(--gold)" }}
            >
              mia
            </span>
          )}
        </div>
        <div className="meta">
          <span className={"pill t-" + e.event_type}>{e.event_type}</span>{" "}
          {e.location || ""}
        </div>
      </div>
      {isSelf && onEdit && (
        <button className="btn ghost sm" onClick={() => onEdit(e)} aria-label="Modifica sessione">
          ✎
        </button>
      )}
    </div>
  );
}
