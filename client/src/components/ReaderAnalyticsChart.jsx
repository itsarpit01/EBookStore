import { useState } from "react";

export default function ReaderAnalyticsChart({ data = [], timeframe = "week", onTimeframeChange }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const maxVal = Math.max(...data.map((d) => d.readers || 0), 10);
  const chartHeight = 160;

  return (
    <div
      style={{
        background: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: 16,
        padding: "20px 24px",
        boxShadow: "var(--shadow-sm)",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "var(--text)" }}>
            📈 Reader Engagement Analytics
          </h3>
          <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "var(--muted)" }}>
            Real-time reading activity & readers tracking
          </p>
        </div>

        {/* Timeframe Selector Pills */}
        <div style={{ display: "flex", gap: 6, background: "var(--soft-2)", padding: 4, borderRadius: 10, border: "1px solid var(--border)" }}>
          {["day", "week", "month"].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => onTimeframeChange?.(t)}
              style={{
                border: "none",
                padding: "6px 14px",
                borderRadius: 8,
                fontSize: "0.78rem",
                fontWeight: 700,
                textTransform: "capitalize",
                cursor: "pointer",
                background: timeframe === t ? "#2D1B69" : "transparent",
                color: timeframe === t ? "#C8FF3D" : "var(--muted)",
                transition: "all 0.15s ease",
              }}
            >
              {t === "day" ? "Today" : t === "week" ? "This Week" : "This Month"}
            </button>
          ))}
        </div>
      </div>

      {/* SVG Bar Chart */}
      <div style={{ position: "relative", height: chartHeight + 40, width: "100%", display: "flex", alignItems: "flex-end", gap: 14 }}>
        {data.map((item, idx) => {
          const barHeight = Math.max(12, Math.round((item.readers / maxVal) * chartHeight));
          const isHovered = hoveredIdx === idx;

          return (
            <div
              key={idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                height: "100%",
                justifyContent: "flex-end",
                position: "relative",
                cursor: "pointer",
              }}
            >
              {/* Tooltip */}
              {isHovered && (
                <div
                  style={{
                    position: "absolute",
                    bottom: barHeight + 36,
                    background: "#120b29",
                    color: "#ffffff",
                    padding: "6px 10px",
                    borderRadius: 8,
                    fontSize: "0.72rem",
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    zIndex: 20,
                    boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
                    border: "1px solid #C8FF3D",
                  }}
                >
                  <div style={{ color: "#C8FF3D" }}>{item.readers} Active Readers</div>
                  <div style={{ color: "#a5b4fc", fontSize: "0.68rem" }}>{item.pagesRead} pages read</div>
                </div>
              )}

              {/* Bar */}
              <div
                style={{
                  width: "100%",
                  maxWidth: "42px",
                  height: `${barHeight}px`,
                  borderRadius: "8px 8px 3px 3px",
                  background: isHovered
                    ? "#C8FF3D"
                    : "linear-gradient(180deg, #6366f1 0%, #2D1B69 100%)",
                  transition: "all 0.2s cubic-bezier(0.4, 0, 0.2, 1)",
                  boxShadow: isHovered ? "0 4px 14px rgba(200, 255, 61, 0.5)" : "none",
                }}
              />

              {/* Label */}
              <span
                style={{
                  fontSize: "0.72rem",
                  color: isHovered ? "var(--text)" : "var(--muted)",
                  fontWeight: isHovered ? 800 : 600,
                  marginTop: 8,
                }}
              >
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}