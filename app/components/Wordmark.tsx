// Logo wordmark P35 Genesis — cerchio "P35" + "GENESIS" + nome sezione.
export function Wordmark({
  section,
  onCard = false,
}: {
  section: string;
  onCard?: boolean;
}) {
  return (
    <div className={onCard ? "logo on-card" : "logo"}>
      <div className="logo-mark">
        <span className="logo-mark-text">
          P<sup>35</sup>
        </span>
      </div>
      <div className="logo-words">
        <div className="logo-main">GENESIS</div>
        <div className="logo-sub">{section}</div>
      </div>
    </div>
  );
}
