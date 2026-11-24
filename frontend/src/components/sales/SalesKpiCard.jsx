import React from "react";

export default function SalesKpiCard({ icon, label, value, sub, tileClass, chart }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-5 flex items-center justify-between gap-4 transition hover:border-slate-300/80 hover:shadow-sm">
      <div className="flex items-center gap-4 min-w-0">
        <div
          className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${tileClass}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 truncate mt-0.5 tabular-nums">
            {value}
          </p>
          {sub && <p className="text-xs text-slate-400 mt-0.5 truncate">{sub}</p>}
        </div>
      </div>
      {chart && <div className="shrink-0">{chart}</div>}
    </div>
  );
}
