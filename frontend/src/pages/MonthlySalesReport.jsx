import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import Layout from "./Layout";
import { api } from "../lib/api";
import { getDepartmentInfo } from "../utils/departmentUtils";
import SalesKpiCard from "../components/sales/SalesKpiCard";
import DonutBreakdown, { DONUT_PALETTE } from "../components/sales/DonutBreakdown";
import { ErrorState, LoadingState, PageHeader } from "../components/ui/Primitives";
import {
  ShoppingBagIcon,
  WalletIcon,
  ReceiptIcon,
  CalendarIcon,
  ChartIcon,
  PrinterIcon,
  TagsIcon,
  AlertTriangleIcon,
  PackageIcon,
  XIcon,
} from "../components/Icons";

const TOOLTIP_STYLE = {
  borderRadius: 12,
  border: "1px solid #e5e7eb",
  boxShadow: "0 10px 25px rgba(15, 23, 42, 0.1)",
  fontSize: 13,
  padding: "8px 12px",
};

const TREND_PERIODS = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "year", label: "Year" },
  { key: "all", label: "All" },
];

const BUYER_COLORS = {
  Students: "#2563eb",
  Teachers: "#0ea5e9",
  Personnel: "#10b981",
};

const selectClass =
  "h-10 px-3.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition cursor-pointer";

const formatCurrency = (value) =>
  `₱${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatCompactCurrency = (value) => {
  const num = Number(value || 0);
  if (Math.abs(num) >= 1_000_000) {
    const m = num / 1_000_000;
    return `₱${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (Math.abs(num) >= 1000) {
    const compact = num / 1000;
    return `₱${Number.isInteger(compact) ? compact : compact.toFixed(1)}k`;
  }
  return `₱${num}`;
};

function SalesTrendTooltip({ active, payload, label, chartFilter }) {
  if (!active || !payload?.length) return null;
  const val = Number(payload[0]?.value || 0);
  const formattedLabel = formatTrendLabel(label, chartFilter);

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl shadow-slate-900/10 min-w-[165px]">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
        {formattedLabel}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <span className="h-2 w-2 rounded-full bg-blue-600" />
          Revenue
        </span>
        <span className="text-sm font-bold text-slate-900 tabular-nums">
          {formatCurrency(val)}
        </span>
      </div>
    </div>
  );
}

const formatTrendLabel = (key, filter) => {
  if (!key || filter === "all" || filter === "year") return key;
  if (filter === "month") {
    const [y, m] = key.split("-").map(Number);
    if (!y || !m) return key;
    return new Date(y, m - 1, 1).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  }
  const parsed = new Date(`${key}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return key;
  const formatted = parsed.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
  return filter === "week" ? `Wk ${formatted}` : formatted;
};

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const getSaleCategory = (sale) => {
  const rawCat =
    sale.category ??
    sale.category_name ??
    (sale.product_category && sale.product_category.name) ??
    sale.product?.category ??
    sale.product?.category_name ??
    sale.category_id ??
    sale.categoryId ??
    null;
  return rawCat === null || rawCat === undefined || rawCat === ""
    ? "Uncategorized"
    : String(rawCat);
};

const aggregatePrintRows = (list, resolveDept) =>
  Object.values(
    list.reduce((acc, sale) => {
      const department = resolveDept(sale) || "";
      const key = `${sale.product_name}-${sale.barcode}-${department}`;
      if (acc[key]) {
        acc[key].quantity += Number(sale.quantity) || 0;
        acc[key].total += Number(sale.total) || 0;
      } else {
        acc[key] = {
          product_name: sale.product_name,
          department,
          quantity: Number(sale.quantity) || 0,
          total: Number(sale.total) || 0,
        };
      }
      return acc;
    }, {})
  );

const buildPrintHtml = ({ docTitle, heading, subtitle, summaryCards = [], rows, totalQty, totalAmount }) => `
  <html>
    <head>
      <title>${escapeHtml(docTitle)}</title>
      <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { font-family: 'Segoe UI', Arial, sans-serif; padding: 40px; color: #1f2937; }
        .header { text-align: center; margin-bottom: 32px; padding-bottom: 16px; border-bottom: 2px solid #2563eb; }
        .header h1 { font-size: 24px; color: #1e3a8a; }
        .header p { color: #6b7280; margin-top: 4px; }
        .summary { display: flex; gap: 24px; justify-content: center; margin-bottom: 24px; }
        .summary-card { text-align: center; padding: 12px 24px; background: #f9fafb; border-radius: 8px; }
        .summary-card .label { font-size: 12px; color: #6b7280; text-transform: uppercase; }
        .summary-card .value { font-size: 20px; font-weight: 700; color: #1e3a8a; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #2563eb; color: #fff; padding: 10px 14px; text-align: left; font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; }
        td { padding: 10px 14px; border-bottom: 1px solid #e5e7eb; font-size: 14px; }
        tr:nth-child(even) td { background: #f9fafb; }
        .total-row td { font-weight: 700; font-size: 16px; border-top: 2px solid #2563eb; border-bottom: none; background: #eff6ff; }
        .text-right { text-align: right; }
        .footer { text-align: center; margin-top: 32px; padding-top: 16px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #9ca3af; }
        @media print { body { padding: 20px; } }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>${escapeHtml(heading)}</h1>
        <p>${escapeHtml(subtitle)}</p>
      </div>
      ${
        summaryCards.length > 0
          ? `<div class="summary">${summaryCards
              .map(
                (card) =>
                  `<div class="summary-card"><div class="label">${escapeHtml(card.label)}</div><div class="value">${escapeHtml(card.value)}</div></div>`
              )
              .join("")}</div>`
          : ""
      }
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>Department</th>
            <th class="text-right">Qty</th>
            <th class="text-right">Total</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) =>
                `<tr><td>${escapeHtml(r.product_name)}</td><td>${escapeHtml(r.department || "-")}</td><td class="text-right">${r.quantity}</td><td class="text-right">${escapeHtml(formatCurrency(r.total))}</td></tr>`
            )
            .join("")}
        </tbody>
        <tfoot>
          <tr class="total-row">
            <td colspan="2">Total</td>
            <td class="text-right">${totalQty}</td>
            <td class="text-right">${escapeHtml(formatCurrency(totalAmount))}</td>
          </tr>
        </tfoot>
      </table>
      <div class="footer">LCCB Bookstore — Generated ${escapeHtml(new Date().toLocaleString())}</div>
    </body>
  </html>
`;

export default function MonthlySalesReport() {
  const [user] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  });
  const [sales, setSales] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [chartFilter, setChartFilter] = useState("month");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [hoveredDept, setHoveredDept] = useState(null);
  const [printDate, setPrintDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [printMonth, setPrintMonth] = useState(() => new Date().toISOString().slice(0, 7));

  const toDateStr = (date) => date.toISOString().slice(0, 10);

  const loadSales = useCallback(async () => {
    if (user?.role !== "admin") {
      setError("Access denied");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");
    try {
      const data = await api.get("/products/sales");
      if (!data.success) throw new Error("Failed to load sales data");
      setSales(data.sales || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [user?.role]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const filteredSales = useMemo(() => sales, [sales]);

  const getSaleDepartment = (sale) => {
    const rawDepartment =
      sale.department ||
      sale.category ||
      sale.product?.department ||
      sale.product?.category ||
      sale.category_name ||
      sale.product_category?.name ||
      "";
    if (!String(rawDepartment || "").trim()) return null;
    const label = getDepartmentInfo(rawDepartment).label;
    if (label === "Students" || label === "Teachers" || label === "Personnel") return null;
    return label === "General" ? null : label;
  };

  const getStaffDepartmentLabel = (sale) => {
    const rawDepartment = sale.customer_type || sale.checkout_department || "";
    const label = getDepartmentInfo(rawDepartment).label;
    if (label === "Students" || label === "Teachers" || label === "Personnel") return label;
    return null;
  };

  const departmentOptions = useMemo(
    () =>
      Array.from(
        new Set(filteredSales.map((sale) => getSaleDepartment(sale)).filter(Boolean))
      ).sort(),
    [filteredSales]
  );

  const displayedSales = useMemo(
    () =>
      departmentFilter === "all"
        ? filteredSales
        : filteredSales.filter((sale) => getSaleDepartment(sale) === departmentFilter),
    [filteredSales, departmentFilter]
  );

  const staffDepartmentSales = useMemo(() => {
    const totals = { Students: 0, Teachers: 0, Personnel: 0 };
    filteredSales.forEach((sale) => {
      const label = getStaffDepartmentLabel(sale);
      if (!label) return;
      totals[label] += Number(sale.quantity || 0);
    });
    return Object.entries(totals).map(([name, value]) => ({
      name,
      value,
      color: BUYER_COLORS[name],
    }));
  }, [filteredSales]);

  const totalRevenue = useMemo(
    () => filteredSales.reduce((sum, sale) => sum + Number(sale.total || 0), 0),
    [filteredSales]
  );
  const totalItems = useMemo(
    () => filteredSales.reduce((sum, sale) => sum + Number(sale.quantity || 0), 0),
    [filteredSales]
  );
  const totalTransactions = useMemo(
    () => new Set(filteredSales.map((sale) => sale.receipt_id || sale.id)).size,
    [filteredSales]
  );
  const avgTransaction = totalTransactions > 0 ? totalRevenue / totalTransactions : 0;

  const monthlyReports = useMemo(() => {
    const map = {};

    filteredSales.forEach((sale) => {
      const date = new Date(sale.created_at);
      if (Number.isNaN(date.getTime())) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      if (!map[key]) {
        map[key] = { month: key, revenue: 0, items: 0, transactions: new Set(), topProduct: {} };
      }

      map[key].revenue += Number(sale.total || 0);
      map[key].items += Number(sale.quantity || 0);
      map[key].transactions.add(sale.receipt_id || sale.id);

      const product = sale.product_name || "Unknown";
      map[key].topProduct[product] = (map[key].topProduct[product] || 0) + Number(sale.quantity || 0);
    });

    return Object.values(map)
      .map((entry) => ({
        month: entry.month,
        revenue: entry.revenue,
        items: entry.items,
        transactions: entry.transactions.size,
        top_product:
          Object.entries(entry.topProduct).sort((a, b) => b[1] - a[1])[0]?.[0] || "-",
      }))
      .sort((a, b) => b.month.localeCompare(a.month));
  }, [filteredSales]);

  const chartData = useMemo(() => {
    const map = {};

    filteredSales.forEach((sale) => {
      const date = new Date(sale.created_at);
      if (Number.isNaN(date.getTime())) return;
      let key = "";

      if (chartFilter === "day") key = date.toISOString().slice(0, 10);
      if (chartFilter === "week") {
        const firstDay = new Date(date);
        firstDay.setDate(date.getDate() - date.getDay());
        key = firstDay.toISOString().slice(0, 10);
      }
      if (chartFilter === "month") key = `${date.getFullYear()}-${date.getMonth() + 1}`;
      if (chartFilter === "year") key = `${date.getFullYear()}`;
      if (chartFilter === "all") key = "All";

      map[key] = (map[key] || 0) + Number(sale.total || 0);
    });

    return Object.entries(map)
      .map(([name, total]) => ({ name, total }))
      .sort((a, b) => {
        if (chartFilter === "day" || chartFilter === "week") {
          return new Date(a.name) - new Date(b.name);
        }
        if (chartFilter === "month") {
          const [aYear, aMonth] = a.name.split("-").map(Number);
          const [bYear, bMonth] = b.name.split("-").map(Number);
          return aYear === bYear ? aMonth - bMonth : aYear - bYear;
        }
        if (chartFilter === "year") return Number(a.name) - Number(b.name);
        return 0;
      });
  }, [filteredSales, chartFilter]);

  const categoryPieData = useMemo(() => {
    const counts = filteredSales.reduce((acc, sale) => {
      const cat = getSaleCategory(sale);
      const qty = Number(sale.quantity) || 0;
      acc[cat] = (acc[cat] || 0) + qty;
      return acc;
    }, {});

    return Object.entries(counts)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredSales]);

  const categoryColorMap = useMemo(
    () =>
      categoryPieData.reduce((acc, item, idx) => {
        acc[item.name] = DONUT_PALETTE[idx % DONUT_PALETTE.length];
        return acc;
      }, {}),
    [categoryPieData]
  );

  const departmentBreakdown = useMemo(() => {
    const statsByDept = {};
    departmentOptions.forEach((dept) => {
      statsByDept[dept] = { revenue: 0, quantity: 0 };
    });

    displayedSales.forEach((sale) => {
      const department = getSaleDepartment(sale);
      if (!department) return;
      if (!statsByDept[department]) {
        statsByDept[department] = { revenue: 0, quantity: 0 };
      }
      statsByDept[department].revenue += Number(sale.total || 0);
      statsByDept[department].quantity += Number(sale.quantity || 0);
    });

    const entries = Object.entries(statsByDept)
      .filter(([, metrics]) => departmentFilter === "all" || metrics.revenue > 0 || metrics.quantity > 0)
      .map(([name, metrics]) => ({
        name,
        value: metrics.revenue,
        quantity: metrics.quantity,
      }))
      .sort((a, b) => b.value - a.value);

    const totalDeptRevenue = entries.reduce((sum, item) => sum + item.value, 0);
    return entries.map((item, idx) => ({
      ...item,
      color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
      share: totalDeptRevenue > 0 ? (item.value / totalDeptRevenue) * 100 : 0,
    }));
  }, [displayedSales, departmentOptions, departmentFilter]);

  const topProductsByCategory = useMemo(() => {
    const map = {};
    filteredSales.forEach((sale) => {
      const cat = getSaleCategory(sale);
      const name = sale.product_name || "Unknown";
      const qty = Number(sale.quantity) || 0;
      map[cat] = map[cat] || {};
      map[cat][name] = (map[cat][name] || 0) + qty;
    });

    return categoryPieData.map(({ name: cat }) => [
      cat,
      Object.entries(map[cat] || {})
        .map(([name, qty]) => ({ name, qty }))
        .sort((a, b) => b.qty - a.qty)
        .slice(0, 5),
    ]);
  }, [filteredSales, categoryPieData]);

  const monthlyTotals = useMemo(
    () =>
      monthlyReports.reduce(
        (acc, r) => ({
          transactions: acc.transactions + r.transactions,
          items: acc.items + r.items,
          revenue: acc.revenue + r.revenue,
        }),
        { transactions: 0, items: 0, revenue: 0 }
      ),
    [monthlyReports]
  );

  const openPrintWindow = (bodyHtml) => {
    const w = window.open("", "_blank");
    if (!w) {
      setNotice("Pop-up blocked. Please allow pop-ups to print reports.");
      return;
    }
    w.document.write(bodyHtml);
    w.document.close();
    w.focus();
    w.print();
  };

  const handlePrint = () => {
    if (!printDate) {
      setNotice("Please select a date before printing the daily report.");
      return;
    }

    const daily = filteredSales.filter((sale) => {
      const d = new Date(sale.created_at);
      return !Number.isNaN(d.getTime()) && toDateStr(d) === printDate;
    });

    if (daily.length === 0) {
      setNotice(`No sales recorded for ${printDate}.`);
      return;
    }

    setNotice("");
    const total = daily.reduce((sum, sale) => sum + Number(sale.total || 0), 0);
    const totalQty = daily.reduce((sum, sale) => sum + (Number(sale.quantity) || 0), 0);
    const rows = aggregatePrintRows(daily, getSaleDepartment);

    openPrintWindow(
      buildPrintHtml({
        docTitle: `Daily Sales ${printDate}`,
        heading: "Daily Sales Report",
        subtitle: printDate,
        rows,
        totalQty,
        totalAmount: total,
      })
    );
  };

  const handleMonthlyPrint = () => {
    if (!printMonth) {
      setNotice("Please select a month before printing the monthly report.");
      return;
    }

    const monthly = filteredSales.filter((sale) => {
      const d = new Date(sale.created_at);
      if (Number.isNaN(d.getTime())) return false;
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}` === printMonth;
    });

    if (monthly.length === 0) {
      setNotice(`No sales recorded for ${printMonth}.`);
      return;
    }

    setNotice("");
    const total = monthly.reduce((sum, sale) => sum + Number(sale.total || 0), 0);
    const totalQty = monthly.reduce((sum, sale) => sum + (Number(sale.quantity) || 0), 0);
    const rows = aggregatePrintRows(monthly, getSaleDepartment);
    const [year, month] = printMonth.split("-");
    const monthName = new Date(year, month - 1).toLocaleString("en-US", {
      month: "long",
      year: "numeric",
    });

    openPrintWindow(
      buildPrintHtml({
        docTitle: `Monthly Sales ${printMonth}`,
        heading: "Monthly Sales Report",
        subtitle: monthName,
        summaryCards: [
          { label: "Total Revenue", value: formatCurrency(total) },
          { label: "Items Sold", value: totalQty },
          {
            label: "Days with Sales",
            value: new Set(monthly.map((sale) => new Date(sale.created_at).toDateString())).size,
          },
        ],
        rows,
        totalQty,
        totalAmount: total,
      })
    );
  };

  if (loading) {
    return (
      <Layout title="Sales Report">
        <LoadingState label="Loading sales report..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Sales Report">
        <div className="p-4 sm:p-6">
          <ErrorState
            title="Unable to load report"
            message={error}
            onRetry={user?.role === "admin" ? loadSales : undefined}
          />
        </div>
      </Layout>
    );
  }

  const totalDepartmentRevenue = departmentBreakdown.reduce((sum, item) => sum + item.value, 0);

  return (
    <Layout title="Sales Report">
      <div className="p-4 sm:p-6 space-y-6 max-w-[1600px] mx-auto">
        <PageHeader
          title="Sales Report"
          subtitle="Revenue trends, department distribution, and monthly performance"
          actions={
            <>
              <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] h-10 p-1 pl-3">
                <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="date"
                  aria-label="Daily print date"
                  value={printDate}
                  onChange={(e) => setPrintDate(e.target.value)}
                  className="bg-transparent text-sm text-slate-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition"
                >
                  <PrinterIcon className="w-3.5 h-3.5" />
                  Print Day
                </button>
              </div>

              <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] h-10 p-1 pl-3">
                <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="month"
                  aria-label="Monthly print month"
                  value={printMonth}
                  onChange={(e) => setPrintMonth(e.target.value)}
                  className="bg-transparent text-sm text-slate-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleMonthlyPrint}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold transition"
                >
                  <PrinterIcon className="w-3.5 h-3.5" />
                  Print Month
                </button>
              </div>
            </>
          }
        />

        {/* Inline print notice */}
        {notice && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <div className="flex items-center gap-2.5">
              <AlertTriangleIcon className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{notice}</span>
            </div>
            <button
              type="button"
              onClick={() => setNotice("")}
              className="p-1 rounded-lg text-amber-600 hover:bg-amber-100 transition"
              aria-label="Dismiss notice"
            >
              <XIcon className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ================= KPI CARDS ================= */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SalesKpiCard
            icon={<WalletIcon className="w-6 h-6" />}
            tileClass="bg-emerald-50 text-emerald-600"
            label="Total Revenue"
            value={formatCurrency(totalRevenue)}
            sub="Gross revenue across all sales"
          />
          <SalesKpiCard
            icon={<ShoppingBagIcon className="w-6 h-6" />}
            tileClass="bg-blue-50 text-blue-600"
            label="Items Sold"
            value={totalItems.toLocaleString()}
            sub="Total units recorded"
          />
          <SalesKpiCard
            icon={<ReceiptIcon className="w-6 h-6" />}
            tileClass="bg-amber-50 text-amber-600"
            label="Transactions"
            value={totalTransactions.toLocaleString()}
            sub="Unique receipts issued"
          />
          <SalesKpiCard
            icon={<TagsIcon className="w-6 h-6" />}
            tileClass="bg-indigo-50 text-indigo-600"
            label="Avg. Transaction"
            value={formatCurrency(avgTransaction)}
            sub="Average spend per receipt"
          />
        </div>

        {/* ================= SALES TREND ================= */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Sales Trend</h3>
              <p className="text-sm text-gray-500">Revenue performance grouped over time</p>
            </div>
            <div
              role="group"
              aria-label="Sales trend grouping"
              className="inline-flex items-center rounded-xl bg-gray-100 p-1"
            >
              {TREND_PERIODS.map((period) => (
                <button
                  key={period.key}
                  type="button"
                  aria-pressed={chartFilter === period.key}
                  onClick={() => setChartFilter(period.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    chartFilter === period.key
                      ? "bg-white text-blue-700 shadow-sm"
                      : "text-gray-500 hover:text-gray-800"
                  }`}
                >
                  {period.label}
                </button>
              ))}
            </div>
          </div>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={290}>
              <AreaChart data={chartData} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2563eb" stopOpacity={0.32} />
                    <stop offset="55%" stopColor="#3b82f6" stopOpacity={0.12} />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 12, fill: "#64748b", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                  dy={6}
                  tickFormatter={(value) => formatTrendLabel(value, chartFilter)}
                />
                <YAxis
                  tick={{ fontSize: 12, fill: "#64748b", fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={formatCompactCurrency}
                />
                <Tooltip
                  cursor={{ stroke: "#94a3b8", strokeWidth: 1, strokeDasharray: "4 4" }}
                  content={<SalesTrendTooltip chartFilter={chartFilter} />}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  stroke="#2563eb"
                  strokeWidth={2.75}
                  fill="url(#salesTrendFill)"
                  dot={{ r: 3.5, fill: "#ffffff", stroke: "#2563eb", strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: "#1d4ed8", stroke: "#ffffff", strokeWidth: 2.5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex flex-col items-center justify-center py-16 text-gray-400">
              <div className="h-14 w-14 rounded-xl bg-gray-100 flex items-center justify-center mb-3">
                <ChartIcon className="w-7 h-7" />
              </div>
              <p className="text-sm font-medium text-gray-500">No trend data available</p>
            </div>
          )}
        </div>

        {/* ================= DEPARTMENT SALES ================= */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Department Sales</h3>
              <p className="text-sm text-gray-500">Revenue share and units sold by department</p>
            </div>
            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setHoveredDept(null);
              }}
              className={selectClass}
            >
              <option value="all">All Departments</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5">
              <DonutBreakdown
                data={departmentBreakdown}
                centerLabel="Dept Revenue"
                centerValue={formatCompactCurrency(totalDepartmentRevenue)}
                formatValue={formatCurrency}
                emptyMessage="No department sales data available."
                showLegend={false}
                height={250}
                innerRadius={64}
                outerRadius={94}
                activeName={hoveredDept}
                onActiveChange={setHoveredDept}
              />
            </div>

            <div className="lg:col-span-7 space-y-2.5 max-h-[280px] overflow-y-auto pr-1">
              {departmentBreakdown.length > 0 ? (
                departmentBreakdown.map((dept) => {
                  const isActive = hoveredDept === dept.name;
                  const isDimmed = hoveredDept !== null && !isActive;
                  return (
                    <div
                      key={dept.name}
                      onMouseEnter={() => dept.value > 0 && setHoveredDept(dept.name)}
                      onMouseLeave={() => setHoveredDept(null)}
                      className={`rounded-xl border p-3.5 transition-all cursor-default ${
                        isActive
                          ? "border-blue-300 bg-blue-50/40 shadow-sm"
                          : isDimmed
                          ? "border-gray-200 bg-gray-50/40 opacity-60"
                          : "border-gray-200 bg-gray-50/60 hover:bg-gray-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="h-3 w-3 rounded-full shrink-0"
                            style={{ backgroundColor: dept.color }}
                          />
                          <span className="font-semibold text-sm text-gray-800 truncate">
                            {dept.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[11px] font-medium text-gray-600 shrink-0">
                            {dept.quantity.toLocaleString()} item{dept.quantity === 1 ? "" : "s"}
                          </span>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <span className="text-sm font-bold text-gray-900">
                            {formatCurrency(dept.value)}
                          </span>
                          <span className="ml-2 text-xs font-semibold text-gray-500">
                            {dept.share.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <div className="h-1.5 rounded-full bg-gray-200/80 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${dept.share}%`,
                            backgroundColor: dept.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-xl border border-dashed border-gray-300 p-8 text-sm text-gray-500 text-center">
                  No department cards to display.
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ================= BREAKDOWN ================= */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 flex flex-col">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Sales by Category</h3>
                <p className="text-sm text-gray-500">Share of items sold per category</p>
              </div>
              {categoryPieData.length > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold shrink-0">
                  {categoryPieData.length}
                </span>
              )}
            </div>
            <DonutBreakdown
              data={categoryPieData}
              centerLabel="Items Sold"
              formatValue={(v) => `${Number(v).toLocaleString()} item${v === 1 ? "" : "s"}`}
              emptyMessage="No category data available."
              height={210}
              innerRadius={52}
              outerRadius={78}
            />
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 flex flex-col">
            <div className="mb-3">
              <h3 className="text-lg font-semibold text-gray-900">Buyer Breakdown</h3>
              <p className="text-sm text-gray-500">Student, Teacher &amp; Personnel share</p>
            </div>
            <DonutBreakdown
              data={staffDepartmentSales}
              centerLabel="Buyer Units"
              formatValue={(v) => `${Number(v).toLocaleString()} item${v === 1 ? "" : "s"}`}
              emptyMessage="No buyer breakdown data available."
              height={210}
              innerRadius={52}
              outerRadius={78}
            />
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 flex flex-col">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">Top Products by Category</h3>
                <p className="text-sm text-gray-500">Best sellers within each category</p>
              </div>
            </div>
            <div className="space-y-3 max-h-[365px] overflow-y-auto pr-1 flex-1">
              {topProductsByCategory.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-[210px] text-gray-400">
                  <div className="h-12 w-12 rounded-xl bg-gray-100 flex items-center justify-center mb-2.5">
                    <PackageIcon className="w-6 h-6 text-gray-400" />
                  </div>
                  <p className="text-sm font-medium text-gray-500">No category data available.</p>
                </div>
              ) : (
                topProductsByCategory.map(([cat, items], catIdx) => (
                  <div
                    key={cat}
                    className="rounded-xl border border-gray-100 bg-gray-50/70 p-3.5"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-700 flex items-center gap-2">
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            categoryColorMap[cat] || DONUT_PALETTE[catIdx % DONUT_PALETTE.length],
                        }}
                      />
                      <span className="truncate">{cat}</span>
                    </p>
                    <ul className="text-sm mt-2.5 space-y-2">
                      {items.map((it, itemIdx) => (
                        <li
                          key={it.name}
                          className="flex items-center justify-between text-gray-600 gap-2.5"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-md text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                itemIdx === 0
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-gray-200/70 text-gray-600"
                              }`}
                            >
                              {itemIdx + 1}
                            </span>
                            <span className="truncate text-gray-700">{it.name}</span>
                          </div>
                          <span className="px-2 py-0.5 rounded-md bg-white border border-gray-200 text-xs font-semibold text-gray-900 tabular-nums shrink-0">
                            {it.qty}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* ================= MONTHLY REPORT TABLE ================= */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Monthly Summary</h3>
              <p className="text-sm text-gray-500 mt-0.5">
                Transactions, items, and revenue per month
              </p>
            </div>
            {monthlyReports.length > 0 && (
              <span className="px-3 py-1 rounded-full bg-gray-100 text-gray-700 text-xs font-semibold">
                {monthlyReports.length} month{monthlyReports.length === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Month
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Transactions
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Items Sold
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Revenue
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    Top Product
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-100">
                {monthlyReports.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-sm text-gray-500">
                      No monthly reports to display.
                    </td>
                  </tr>
                )}
                {monthlyReports.map((report) => {
                  const [year, month] = report.month.split("-");
                  const monthName = new Date(year, month - 1).toLocaleString("en-US", {
                    month: "long",
                    year: "numeric",
                  });
                  return (
                    <tr key={report.month} className="hover:bg-gray-50/80 transition">
                      <td className="px-6 py-4 whitespace-nowrap font-semibold text-gray-900">
                        {monthName}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-gray-700 tabular-nums">
                        {report.transactions.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-gray-700 tabular-nums">
                        {report.items.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-emerald-600 font-semibold tabular-nums">
                        {formatCurrency(report.revenue)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-medium">
                          {report.top_product}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {monthlyReports.length > 1 && (
                <tfoot className="bg-gray-50/90 border-t border-gray-200">
                  <tr>
                    <td className="px-6 py-3.5 text-sm font-bold text-gray-900">Total</td>
                    <td className="px-6 py-3.5 text-right text-sm font-bold text-gray-900 tabular-nums">
                      {monthlyTotals.transactions.toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-right text-sm font-bold text-gray-900 tabular-nums">
                      {monthlyTotals.items.toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-right text-sm font-bold text-emerald-700 tabular-nums">
                      {formatCurrency(monthlyTotals.revenue)}
                    </td>
                    <td className="px-6 py-3.5" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>
    </Layout>
  );
}
