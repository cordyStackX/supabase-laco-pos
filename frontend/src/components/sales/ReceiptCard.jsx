import React from "react";
import { ReceiptIcon, UserIcon, ClockIcon } from "../Icons";

export default function ReceiptCard({ sale, selected, onSelect, formatDate }) {
  const money = (n) =>
    `₱${Number(n || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left bg-white rounded-2xl border p-5 transition-all duration-150 group cursor-pointer ${
        selected
          ? "border-blue-500 ring-2 ring-blue-500/20 shadow-sm"
          : "border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:border-slate-300 hover:shadow-sm"
      }`}
    >
      <div className="flex justify-between items-start gap-4 flex-wrap">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <span
              className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 transition ${
                selected
                  ? "bg-blue-600 text-white"
                  : "bg-blue-50 text-blue-600 group-hover:bg-blue-100"
              }`}
            >
              <ReceiptIcon className="w-4 h-4" />
            </span>
            <div>
              <p className="font-semibold text-slate-900 text-sm">Receipt #{sale.receiptId}</p>
              <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                <ClockIcon className="w-3.5 h-3.5" />
                {formatDate(sale.created_at)}
              </p>
            </div>
          </div>

          {sale.customer_name?.trim() && (
            <p className="mt-2.5 text-xs font-medium text-slate-600 flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{sale.customer_name.trim()}</span>
            </p>
          )}

          <div className="mt-3 space-y-1.5">
            {sale.items.slice(0, 4).map((item) => (
              <div key={item.id} className="flex justify-between text-xs sm:text-sm gap-3">
                <span className="text-slate-700 truncate">
                  {item.product_name}{" "}
                  <span className="text-slate-400">&times; {item.quantity}</span>
                </span>
                <span className="text-slate-500 shrink-0 tabular-nums">{money(item.total)}</span>
              </div>
            ))}
            {sale.items.length > 4 && (
              <p className="text-xs text-slate-400">+{sale.items.length - 4} more item(s)</p>
            )}
          </div>
        </div>

        <div className="text-right shrink-0">
          <p className="text-[11px] text-slate-400 font-medium uppercase tracking-wider">Total</p>
          <p className="text-lg sm:text-xl font-bold text-emerald-600 tabular-nums mt-0.5">
            {money(sale.total)}
          </p>
        </div>
      </div>
    </button>
  );
}
