import React, { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts";
import { ChartIcon } from "../Icons";

const formatCurrency = (value) =>
  `₱${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatAxisCurrency = (value) => {
  const num = Number(value || 0);
  if (Math.abs(num) >= 1_000_000) {
    const m = num / 1_000_000;
    return `₱${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (Math.abs(num) >= 1_000) {
    const k = num / 1_000;
    return `₱${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₱${num}`;
};

function CustomSalesTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const revenue = Number(payload[0]?.value || 0);
  const count = Number(row?.sales || 0);

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl shadow-slate-900/10 min-w-[165px]">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
        {label}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <span className="h-2 w-2 rounded-full bg-blue-600" />
          Revenue
        </span>
        <span className="text-sm font-bold text-slate-900 tabular-nums">
          {formatCurrency(revenue)}
        </span>
      </div>
      {count > 0 && (
        <div className="flex items-center justify-between gap-4 mt-1 pt-1 border-t border-slate-100">
          <span className="text-[11px] text-slate-400">Items Sold</span>
          <span className="text-xs font-semibold text-slate-700 tabular-nums">
            {count.toLocaleString()}
          </span>
        </div>
      )}
    </div>
  );
}

export default function SalesChart({ data = [] }) {
  const hasData = data.length > 0;

  const { avgRevenue, peakRevenue } = useMemo(() => {
    if (!hasData) return { avgRevenue: 0, peakRevenue: 0 };
    const total = data.reduce((sum, d) => sum + (Number(d.revenue) || 0), 0);
    const peak = Math.max(...data.map((d) => Number(d.revenue) || 0));
    return {
      avgRevenue: total / data.length,
      peakRevenue: peak,
    };
  }, [data, hasData]);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6">
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <div>
          <h3 className="text-base sm:text-lg font-semibold text-slate-900">Sales Analytics</h3>
          <p className="text-sm text-slate-500">Daily revenue from filtered transactions</p>
        </div>
        {hasData && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 tabular-nums">
              Avg: <strong className="text-slate-900">{formatAxisCurrency(Math.round(avgRevenue))}</strong>/day
            </span>
            <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15 tabular-nums">
              Peak: <strong>{formatAxisCurrency(Math.round(peakRevenue))}</strong>
            </span>
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/15 tabular-nums">
              {data.length} active day{data.length === 1 ? "" : "s"}
            </span>
          </div>
        )}
      </div>

      {hasData ? (
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="posSalesBarGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#2563eb" stopOpacity={1} />
                <stop offset="100%" stopColor="#60a5fa" stopOpacity={0.82} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 12, fill: "#64748b", fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
              dy={6}
            />
            <YAxis
              tick={{ fontSize: 12, fill: "#64748b", fontWeight: 500 }}
              axisLine={false}
              tickLine={false}
              width={64}
              tickFormatter={formatAxisCurrency}
            />
            <Tooltip
              cursor={{ fill: "#f1f5f9", radius: 8 }}
              content={<CustomSalesTooltip />}
            />
            {data.length > 1 && avgRevenue > 0 && (
              <ReferenceLine
                y={avgRevenue}
                stroke="#94a3b8"
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
            )}
            <Bar
              dataKey="revenue"
              fill="url(#posSalesBarGrad)"
              radius={[8, 8, 2, 2]}
              maxBarSize={38}
            />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <div className="flex flex-col items-center justify-center py-14 text-slate-400">
          <div className="h-12 w-12 rounded-2xl bg-slate-100 flex items-center justify-center mb-3">
            <ChartIcon className="w-6 h-6" />
          </div>
          <p className="text-sm font-semibold text-slate-600">No sales data to chart</p>
          <p className="text-xs text-slate-400 mt-1">Adjust the filters to view analytics</p>
        </div>
      )}
    </div>
  );
}
