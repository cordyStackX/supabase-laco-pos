import React, { useMemo, useState } from "react";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { ChartIcon } from "../Icons";

export const DONUT_PALETTE = [
  "#2563eb", // blue-600
  "#0ea5e9", // sky-500
  "#10b981", // emerald-500
  "#f59e0b", // amber-500
  "#6366f1", // indigo-500
  "#14b8a6", // teal-500
  "#ec4899", // pink-500
  "#64748b", // slate-500
];

function CustomDonutTooltip({ active, payload, total, formatValue }) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  const val = Number(item?.value || 0);
  const pct = item?.payload?.percent ?? (total > 0 ? (val / total) * 100 : 0);
  const color = item?.payload?.color || "#2563eb";

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl shadow-slate-900/10 min-w-[155px]">
      <div className="flex items-center gap-2 mb-1">
        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-xs font-semibold text-slate-800 truncate max-w-[160px]">
          {item?.name}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-xs font-bold text-slate-900 tabular-nums">
          {formatValue(val)}
        </span>
        <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 tabular-nums">
          {pct.toFixed(1)}%
        </span>
      </div>
    </div>
  );
}

/**
 * Reusable donut chart with centered summary metric, synchronized hover state,
 * and non-overlapping legend rows.
 */
export default function DonutBreakdown({
  data = [],
  colors = DONUT_PALETTE,
  centerLabel = "Total",
  centerValue,
  formatValue = (v) => String(v),
  emptyMessage = "No data available.",
  showLegend = true,
  height = 220,
  innerRadius = 56,
  outerRadius = 82,
  activeName: controlledActiveName,
  onActiveChange,
}) {
  const [internalActiveName, setInternalActiveName] = useState(null);
  const activeName =
    controlledActiveName !== undefined ? controlledActiveName : internalActiveName;

  const setActiveName = (name) => {
    if (onActiveChange) onActiveChange(name);
    if (controlledActiveName === undefined) setInternalActiveName(name);
  };

  const { total, entries, chartSlices } = useMemo(() => {
    const normalized = data.map((item, idx) => ({
      name: item.name,
      value: Number(item.value || 0),
      color: item.color || colors[idx % colors.length],
    }));
    const sum = normalized.reduce((acc, item) => acc + item.value, 0);
    const enriched = normalized.map((item) => ({
      ...item,
      percent: sum > 0 ? (item.value / sum) * 100 : 0,
    }));
    return {
      total: sum,
      entries: enriched,
      chartSlices: enriched.filter((item) => item.value > 0),
    };
  }, [data, colors]);

  const hoveredEntry = useMemo(
    () => (activeName ? entries.find((item) => item.name === activeName) || null : null),
    [activeName, entries]
  );

  if (chartSlices.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center text-gray-400"
        style={{ height }}
      >
        <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center mb-2.5">
          <ChartIcon className="w-6 h-6 text-gray-400" />
        </div>
        <p className="text-sm font-medium text-gray-500">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      {/* Donut ring + centered summary */}
      <div className="relative w-full" style={{ height }}>
        <div
          className="pointer-events-none absolute inset-0 z-0 flex flex-col items-center justify-center px-6 text-center"
          aria-hidden="true"
        >
          <span className="text-[11px] font-medium uppercase tracking-wider text-gray-400 truncate max-w-[110px]">
            {hoveredEntry ? hoveredEntry.name : centerLabel}
          </span>
          <span className="text-lg font-bold text-gray-900 tabular-nums mt-0.5 truncate max-w-[120px]">
            {hoveredEntry
              ? `${hoveredEntry.percent.toFixed(1)}%`
              : centerValue ?? formatValue(total)}
          </span>
          {hoveredEntry && (
            <span className="text-[11px] font-medium text-gray-500 tabular-nums truncate max-w-[115px]">
              {formatValue(hoveredEntry.value)}
            </span>
          )}
        </div>

        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartSlices}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={innerRadius}
              outerRadius={outerRadius}
              paddingAngle={chartSlices.length > 1 ? 3 : 0}
              cornerRadius={5}
              stroke="none"
              onMouseEnter={(entry) =>
                setActiveName(entry?.name ?? entry?.payload?.name ?? null)
              }
              onMouseLeave={() => setActiveName(null)}
            >
              {chartSlices.map((entry) => {
                const isDimmed = activeName !== null && activeName !== entry.name;
                return (
                  <Cell
                    key={entry.name}
                    fill={entry.color}
                    fillOpacity={isDimmed ? 0.32 : 1}
                    style={{ transition: "fill-opacity 180ms ease", outline: "none", cursor: "pointer" }}
                  />
                );
              })}
            </Pie>
            <Tooltip
              wrapperStyle={{ zIndex: 20 }}
              content={<CustomDonutTooltip total={total} formatValue={formatValue} />}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Structured legend rows */}
      {showLegend && (
        <div className="mt-3 space-y-2 max-h-[156px] overflow-y-auto pr-1">
          {entries.map((entry) => {
            const isHighlighted = activeName === entry.name;
            const isDimmed = activeName !== null && !isHighlighted;
            return (
              <div
                key={entry.name}
                onMouseEnter={() => entry.value > 0 && setActiveName(entry.name)}
                onMouseLeave={() => setActiveName(null)}
                className={`rounded-lg px-2.5 py-1.5 transition-all cursor-default ${
                  isHighlighted
                    ? "bg-slate-100/90"
                    : isDimmed
                    ? "opacity-55"
                    : "hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: entry.value > 0 ? entry.color : "#cbd5e1" }}
                    />
                    <span className="font-medium text-gray-700 truncate">{entry.name}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="text-gray-500">{formatValue(entry.value)}</span>
                    <span className="font-semibold text-gray-900 w-11 text-right">
                      {entry.percent.toFixed(1)}%
                    </span>
                  </div>
                </div>
                <div className="mt-1.5 h-1 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${entry.percent}%`,
                      backgroundColor: entry.value > 0 ? entry.color : "transparent",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
