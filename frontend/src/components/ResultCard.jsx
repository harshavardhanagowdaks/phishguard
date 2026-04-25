const RISK_CONFIG = {
  High:   { color: "#c0392b", bg: "#fff0f0", border: "#f5c6c6", label: "HIGH RISK",   track: "#fde8e8" },
  Medium: { color: "#b7770d", bg: "#fffbf0", border: "#f5e6b0", label: "MEDIUM RISK", track: "#fef3d0" },
  Low:    { color: "#1e7e44", bg: "#f0fff5", border: "#b0e8c6", label: "LOW RISK",    track: "#d4f5e2" },
};

function ScoreBar({ score, color, track }) {
  return (
    <div style={{ marginTop: "0.6rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "0.35rem" }}>
        <span style={{ fontSize: "0.75rem", fontFamily: "'Courier New', monospace", letterSpacing: "0.08em", color: "#999", textTransform: "uppercase" }}>Risk Score</span>
        <span style={{ fontSize: "1.4rem", fontWeight: 700, color, fontFamily: "'Courier New', monospace" }}>{score}<span style={{ fontSize: "0.8rem", fontWeight: 400, color: "#aaa" }}>/100</span></span>
      </div>
      <div style={{ background: track, borderRadius: 99, height: 7, overflow: "hidden" }}>
        <div style={{ width: `${score}%`, height: "100%", background: color, borderRadius: 99, transition: "width 0.4s ease" }} />
      </div>
    </div>
  );
}

export default function ResultCard({ result }) {
  if (!result) return null;
  const { risk, riskScore = 0, explanation, reasons = [], urls = [], recommendation } = result;
  const cfg = RISK_CONFIG[risk] ?? RISK_CONFIG.Low;

  return (
    <div className="result-card">

      {/* Risk Badge + Score */}
      <div className="risk-badge" style={{ background: cfg.bg, border: `1.5px solid ${cfg.border}`, flexDirection: "column", alignItems: "stretch", gap: "0.5rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <span className="risk-dot" style={{ background: cfg.color }} />
          <span className="risk-label" style={{ color: cfg.color }}>{cfg.label}</span>
        </div>
        <ScoreBar score={riskScore} color={cfg.color} track={cfg.track} />
      </div>

      {/* Explanation */}
      {explanation && (
        <section className="section" style={{ borderBottom: "1px solid #eeebe3" }}>
          <h2 className="section-title">Summary</h2>
          <p style={{ fontSize: "0.92rem", lineHeight: 1.7, color: "#444", fontStyle: "italic" }}>{explanation}</p>
        </section>
      )}

      {/* Reasons */}
      <section className="section">
        <h2 className="section-title">Signals Detected</h2>
        {reasons.length === 0 ? (
          <p className="empty">No suspicious signals found.</p>
        ) : (
          <ul className="list">
            {reasons.map((r, i) => (
              <li key={i} className="list-item reason-item">
                <span className="bullet" style={{ color: cfg.color }}>▸</span> {r}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* URLs */}
      <section className="section">
        <h2 className="section-title">URLs Found <span className="count">{urls.length}</span></h2>
        {urls.length === 0 ? (
          <p className="empty">No URLs detected.</p>
        ) : (
          <ul className="list">
            {urls.map((url, i) => (
              <li key={i} className="list-item url-item">
                <span className="url-text">{url}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Recommendation */}
      <section className="section recommendation" style={{ background: cfg.bg, borderLeft: `4px solid ${cfg.color}` }}>
        <h2 className="section-title">Recommendation</h2>
        <p className="rec-text">{recommendation}</p>
      </section>

    </div>
  );
}
