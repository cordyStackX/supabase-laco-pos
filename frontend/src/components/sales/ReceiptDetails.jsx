import React from "react";
import { ReceiptIcon, UserIcon, ClockIcon } from "../Icons";

export default function ReceiptDetails({ sale, formatDate }) {
  const money = (n) =>
    `₱${Number(n || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden xl:sticky xl:top-6">
      <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
            Receipt Details
          </p>
          <p className="text-base font-bold text-slate-900 mt-0.5">
            {sale ? `Receipt #${sale.receiptId}` : "Select a receipt"}
          </p>
        </div>
        <div className="h-9 w-9 rounded-xl bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-600/15 flex items-center justify-center shrink-0">
          <ReceiptIcon className="w-4 h-4" />
        </div>
      </div>

      {sale ? (
        <div className="p-5">
          <div className="flex items-center justify-between text-xs sm:text-sm pb-3 border-b border-slate-100 gap-3">
            <span className="text-slate-500 flex items-center gap-1.5">
              <ClockIcon className="w-4 h-4 text-slate-400" />
              Date &amp; Time
            </span>
            <span className="text-slate-900 font-medium text-right">
              {formatDate(sale.created_at)}
            </span>
          </div>

          {sale.customer_name?.trim() && (
            <div className="flex items-center justify-between text-xs sm:text-sm py-3 border-b border-slate-100 gap-3">
              <span className="text-slate-500 flex items-center gap-1.5">
                <UserIcon className="w-4 h-4 text-slate-400" />
                Customer
              </span>
              <span className="text-slate-900 font-medium text-right">
                {sale.customer_name.trim()}
              </span>
            </div>
          )}

          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
            Purchased Items ({sale.items.length})
          </p>

          <div className="mt-3 space-y-3 max-h-[300px] overflow-y-auto pr-1">
            {sale.items.map((item) => {
              const unit = item.quantity ? Number(item.total) / item.quantity : 0;
              return (
                <div key={item.id} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800">{item.product_name}</p>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {item.quantity} &times; {money(unit)}
                      {item.department ? ` · ${item.department}` : ""}
                      {item.buyerType ? ` · ${item.buyerType}` : ""}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 shrink-0 tabular-nums">
                    {money(item.total)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 flex justify-between items-center">
            <span className="text-sm text-slate-500 font-medium">Total Amount</span>
            <span className="text-xl font-bold text-emerald-600 tabular-nums">
              {money(sale.total)}
            </span>
          </div>
        </div>
      ) : (
        <div className="p-10 text-center text-slate-400">
          <div className="h-11 w-11 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto mb-3">
            <ReceiptIcon className="w-5 h-5 text-slate-400" />
          </div>
          <p className="text-sm font-semibold text-slate-600">No receipt selected</p>
          <p className="text-xs text-slate-400 mt-1">Click a transaction to inspect details</p>
        </div>
      )}
    </div>
  );
}
