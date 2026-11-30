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

// Custom Sleek Tooltip matching ReadHub Dark/Neon Theme
function CustomTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    const item = payload[0].payload;
    return (
      <div
        style={{
          background: "#120b29",
          color: "#ffffff",
          padding: "8px 14px",
          borderRadius: 10,
          fontSize: "0.78rem",
          fontWeight: 700,
          boxShadow: "0 8px 24px rgba(0, 0, 0, 0.4)",
          border: "1px solid #C8FF3D",
          pointerEvents: "none",
        }}
      >
        <div style={{ color: "#a5b4fc", fontSize: "0.72rem", marginBottom: 2 }}>{label}</div>
        <div style={{ color: "#C8FF3D", fontSize: "0.88rem" }}>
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
      {/* ── Chart Header with Timeframe Pills ── */}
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

        {/* Timeframe Selector Pills */}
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

      {/* ── Recharts Bar Chart Container ── */}
      <div style={{ width: "100%", height: 230 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 20, right: 10, left: -22, bottom: 0 }}
          >
            <defs>
              {/* Default Violet / Indigo Gradient */}
              <linearGradient id="rechartsBarGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6366f1" stopOpacity={0.9} />
                <stop offset="100%" stopColor="#2D1B69" stopOpacity={1} />
              </linearGradient>

              {/* Active Hover Neon Lime Gradient */}
              <linearGradient id="rechartsActiveGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#C8FF3D" stopOpacity={1} />
                <stop offset="100%" stopColor="#a3e635" stopOpacity={0.95} />
              </linearGradient>
            </defs>

            {/* Subtle horizontal grid lines */}
            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
              stroke="var(--border)"
              opacity={0.5}
            />

            {/* X-Axis (Days / Time labels) */}
            <XAxis
              dataKey="label"
              stroke="var(--muted)"
              fontSize={12}
              fontWeight={600}
              tickLine={false}
              axisLine={{ stroke: "var(--border)", opacity: 0.6 }}
            />

            {/* Y-Axis (Reader counts) */}
            <YAxis
              stroke="var(--muted)"
              fontSize={11}
              tickLine={false}
              axisLine={false}
              allowDecimals={false}
              domain={[0, "auto"]}
            />

            {/* Custom Tooltip */}
            <Tooltip
              content={<CustomTooltip />}
              cursor={{ fill: "rgba(99, 102, 241, 0.08)", radius: 8 }}
            />

            {/* Bar with Rounded Top Pills */}
            <Bar
              dataKey="readers"
              radius={[8, 8, 2, 2]}
              maxBarSize={40}
              animationDuration={800}
            >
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