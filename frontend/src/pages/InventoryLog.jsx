import React, { useEffect, useState, useMemo } from "react";
import Layout from "./Layout";
import { api } from "../lib/api";
import {
  SearchIcon,
  CalendarIcon,
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  AlertTriangleIcon,
  PrinterIcon,
  XIcon,
} from "../components/Icons";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  Pagination,
  StatCard,
  StatusBadge,
} from "../components/ui/Primitives";
import { buildPrintReportHtml, openPrintWindow } from "../utils/printReport";

const TYPE_OPTIONS = [
  { key: "all", label: "All Movements" },
  { key: "IN", label: "Stock IN (Restocks)" },
  { key: "OUT", label: "Stock OUT (Sales/Orders)" },
  { key: "DAMAGED", label: "Damaged / Unsellable" },
  { key: "RESTORED", label: "Restored Stock" },
];

export default function InventoryLog() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [typeFilter, setTypeFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  useEffect(() => {
    loadLogs();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [typeFilter, search, dateFilter]);

  const classifyCategory = (log) => {
    const r = String(log.reason || "").toLowerCase();
    if (r.includes("damaged") || r.includes("unsellable")) return "DAMAGED";
    if (r.includes("restored")) return "RESTORED";
    if (r.includes("allocation")) return "ALLOCATION";
    return log.type;
  };

  const loadLogs = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get("/inventory-logs");
      if (!data.success) throw new Error("Failed to load logs");

      const allLogs = data.logs.map((log) => ({
        id: `${log.type === "IN" ? "in" : "out"}-${log.id}`,
        productName: log.product_name,
        type: log.type,
        category: classifyCategory(log),
        quantity: Number(log.quantity || 0),
        staff: log.staff,
        timestamp: log.created_at,
        reason: log.reason,
      }));

      setLogs(allLogs);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const summary = useMemo(() => {
    let restocked = 0;
    let soldOrReserved = 0;
    let damaged = 0;
    let restored = 0;

    logs.forEach((log) => {
      if (log.category === "DAMAGED") damaged += log.quantity;
      else if (log.category === "RESTORED") restored += log.quantity;
      else if (log.type === "IN") restocked += log.quantity;
      else if (log.type === "OUT") soldOrReserved += log.quantity;
    });

    return { restocked, soldOrReserved, damaged, restored };
  }, [logs]);

  const filteredLogs = logs.filter((log) => {
    const matchType =
      typeFilter === "all"
        ? true
        : typeFilter === "DAMAGED"
          ? log.category === "DAMAGED"
          : typeFilter === "RESTORED"
            ? log.category === "RESTORED"
            : log.type === typeFilter;
    const matchSearch =
      log.productName?.toLowerCase().includes(search.toLowerCase()) ||
      log.staff?.toLowerCase().includes(search.toLowerCase()) ||
      log.reason?.toLowerCase().includes(search.toLowerCase());
    const matchDate = dateFilter
      ? new Date(log.timestamp).toISOString().slice(0, 10) === dateFilter
      : true;

    return matchType && matchSearch && matchDate;
  });

  const totalPages = Math.ceil(filteredLogs.length / itemsPerPage);
  const paginatedLogs = filteredLogs.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  const handlePrintReport = () => {
    openPrintWindow(
      buildPrintReportHtml({
        docTitle: "LCCB Bookstore Inventory Audit Report",
        heading: "Inventory Movement & Audit Report",
        subtitle: dateFilter ? `Filtered Date: ${dateFilter}` : "Complete Inventory Ledger",
        summaryCards: [
          { label: "Total Restocked (IN)", value: `+${summary.restocked}` },
          { label: "Sales & Reservations (OUT)", value: `-${summary.soldOrReserved}` },
          { label: "Damaged / Unsellable", value: summary.damaged },
          { label: "Auto-Restored Stock", value: `+${summary.restored}` },
        ],
        sections: [
          {
            columns: [
              { label: "Type" },
              { label: "Product" },
              { label: "Qty", align: "right" },
              { label: "Reason / Activity" },
              { label: "Staff" },
              { label: "Date & Time" },
            ],
            rows: filteredLogs.slice(0, 200).map((log) => [
              log.category,
              log.productName,
              { value: `${log.type === "IN" ? "+" : "-"}${log.quantity}`, align: "right" },
              log.reason || "—",
              log.staff || "System",
              new Date(log.timestamp).toLocaleString(),
            ]),
          },
        ],
      })
    );
  };

  if (loading) {
    return (
      <Layout title="Inventory Log">
        <LoadingState label="Loading inventory logs..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Inventory Log">
        <div className="p-4 sm:p-6">
          <ErrorState title="Unable to load inventory logs" message={error} onRetry={loadLogs} />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Inventory Log">
      <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
        <PageHeader
          title="Inventory Audit Log & Reports"
          subtitle="Track restocks, damaged products, online stock reservations, automatic restorations, and adjustments"
          actions={
            <button
              type="button"
              onClick={handlePrintReport}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs transition cursor-pointer"
            >
              <PrinterIcon className="w-4 h-4" />
              Print Inventory Report
            </button>
          }
        />

        {/* CLICKABLE SUMMARY KPI CARDS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Units Restocked (IN)"
            value={`+${summary.restocked.toLocaleString()}`}
            icon={ArrowDownToLineIcon}
            tone="emerald"
            active={typeFilter === "IN"}
            onClick={() => setTypeFilter(typeFilter === "IN" ? "all" : "IN")}
          />
          <StatCard
            label="Sales & Online Holds (OUT)"
            value={`−${summary.soldOrReserved.toLocaleString()}`}
            icon={ArrowUpFromLineIcon}
            tone="blue"
            active={typeFilter === "OUT"}
            onClick={() => setTypeFilter(typeFilter === "OUT" ? "all" : "OUT")}
          />
          <StatCard
            label="Damaged / Unsellable"
            value={summary.damaged.toLocaleString()}
            icon={AlertTriangleIcon}
            tone="rose"
            active={typeFilter === "DAMAGED"}
            onClick={() => setTypeFilter(typeFilter === "DAMAGED" ? "all" : "DAMAGED")}
          />
          <StatCard
            label="Restored Stock (Expired/Cancelled)"
            value={`+${summary.restored.toLocaleString()}`}
            icon={ArrowDownToLineIcon}
            tone="indigo"
            active={typeFilter === "RESTORED"}
            onClick={() => setTypeFilter(typeFilter === "RESTORED" ? "all" : "RESTORED")}
          />
        </div>

        {/* TOOLBAR */}
        <Card className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search product, reason, or staff..."
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <XIcon className="w-4 h-4" />
              </button>
            )}
          </div>

          <div role="group" aria-label="Movement type" className="flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1">
            {TYPE_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setTypeFilter(opt.key)}
                className={`px-3 h-8 rounded-lg text-xs font-semibold transition ${
                  typeFilter === opt.key
                    ? "bg-white text-blue-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 h-10 pl-3 pr-2 rounded-xl border border-slate-200 bg-slate-50/70 text-sm focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20 focus-within:border-blue-500 transition">
            <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent outline-none text-slate-700 text-sm"
            />
            {dateFilter && (
              <button
                type="button"
                onClick={() => setDateFilter("")}
                aria-label="Clear date"
                className="text-slate-400 hover:text-slate-600 p-0.5"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </Card>

        {/* TABLE */}
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    No.
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Product
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Quantity
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Activity / Reason
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Staff
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Date
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {paginatedLogs.map((log, index) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 transition">
                    <td className="px-5 py-3.5 text-sm text-slate-400 tabular-nums whitespace-nowrap">
                      {(currentPage - 1) * itemsPerPage + index + 1}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {log.category === "DAMAGED" ? (
                        <StatusBadge tone="rose">DAMAGED</StatusBadge>
                      ) : log.category === "RESTORED" ? (
                        <StatusBadge tone="indigo">RESTORED</StatusBadge>
                      ) : log.type === "IN" ? (
                        <StatusBadge tone="emerald">
                          <ArrowDownToLineIcon className="w-3.5 h-3.5" />
                          IN
                        </StatusBadge>
                      ) : (
                        <StatusBadge tone="amber">
                          <ArrowUpFromLineIcon className="w-3.5 h-3.5" />
                          OUT
                        </StatusBadge>
                      )}
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-slate-900 whitespace-nowrap">
                      {log.productName}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap tabular-nums">
                      <span
                        className={`text-sm font-bold ${
                          log.type === "IN" ? "text-emerald-600" : "text-rose-600"
                        }`}
                      >
                        {log.type === "IN" ? "+" : "−"}
                        {log.quantity}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-sm text-slate-600">
                      {log.reason || "—"}
                    </td>
                    <td className="px-5 py-3.5 text-sm text-slate-600 whitespace-nowrap">
                      {log.staff}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {paginatedLogs.length === 0 && (
            <EmptyState
              icon={ArrowDownToLineIcon}
              title="No logs found"
              description="Try clearing your search or changing the movement filter."
            />
          )}

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredLogs.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
          />
        </Card>
      </div>
    </Layout>
  );
}
