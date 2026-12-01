import { useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";

function CustomTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    const item = payload[0].payload;
    return (
      <div
        style={{
          background: "#0f172a",
          color: "#f8fafc",
          padding: "8px 14px",
          borderRadius: 10,
          fontSize: "0.78rem",
          fontWeight: 600,
          boxShadow: "0 8px 24px rgba(15, 23, 42, 0.3)",
          border: "1px solid #34d399",
          pointerEvents: "none",
        }}
      >
        <div style={{ color: "#bae6fd", fontSize: "0.72rem", marginBottom: 2 }}>{label}</div>
        <div style={{ color: "#34d399", fontSize: "0.88rem", fontWeight: 700 }}>
          {item.readers} Active Reader{item.readers === 1 ? "" : "s"}
        </div>
        <div style={{ color: "#cbd5e1", fontSize: "0.72rem", marginTop: 2 }}>
          {item.pagesRead || 0} pages read
        </div>
      </div>
    );
  }
  return null;
}

export default function ReaderAnalyticsChart({
  data = [],
  timeframe = "week",
  onTimeframeChange,
}) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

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
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 16,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800, color: "var(--text)" }}>
            Reader Engagement Analytics
          </h3>
          <p style={{ margin: "2px 0 0", fontSize: "0.8rem", color: "var(--muted)" }}>
            Real-time reading activity & readers tracking
          </p>
        </div>

        <div
          style={{
            display: "flex",
            gap: 6,
            background: "var(--soft-2)",
            padding: 4,
            borderRadius: 10,
            border: "1px solid var(--border)",
          }}
        >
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
                cursor: "pointer",
                background: timeframe === t ? "#0284c7" : "transparent",
                color: timeframe === t ? "#ffffff" : "var(--muted)",
                transition: "all 0.15s ease",
              }}
            >
              {t === "day" ? "Today" : t === "week" ? "This Week" : "This Month"}
            </button>
          ))}
        </div>
      </div>

      <div style={{ width: "100%", height: 230 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 10, left: -22, bottom: 0 }}>
            <defs>
              {/* Soft Ocean Blue Default Gradient */}
              <linearGradient id="rechartsBarGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.95} />
                <stop offset="100%" stopColor="#0284c7" stopOpacity={1} />
              </linearGradient>

              {/* Soft Mint Hover Gradient */}
              <linearGradient id="rechartsActiveGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#34d399" stopOpacity={1} />
                <stop offset="100%" stopColor="#10b981" stopOpacity={0.95} />
              </linearGradient>
            </defs>

            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="var(--border)"
              opacity={0.6}
            />

            <XAxis
              dataKey="label"
              stroke="var(--muted)"
              fontSize={12}
              fontWeight={600}
              tickLine={false}
              axisLine={{ stroke: "var(--border)", opacity: 0.6 }}
            />

            <YAxis
              stroke="var(--muted)"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              domain={[0, "auto"]}
            />

            <Tooltip
              content={<CustomTooltip />}
              cursor={{ fill: "rgba(2, 132, 199, 0.06)", radius: 8 }}
            />

            <Bar dataKey="readers" radius={[8, 8, 2, 2]} maxBarSize={40} animationDuration={800}>
              {data.map((_, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={
                    hoveredIdx === index
                      ? "url(#rechartsActiveGradient)"
                      : "url(#rechartsBarGradient)"
                  }
                  onMouseEnter={() => setHoveredIdx(index)}
                  onMouseLeave={() => setHoveredIdx(null)}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}