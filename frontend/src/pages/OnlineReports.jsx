import React, { useCallback, useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Layout from "./Layout";
import { api } from "../lib/api";
import {
  AlertTriangleIcon,
  CalendarIcon,
  ChartIcon,
  CheckIcon,
  ClockIcon,
  PackageIcon,
  PrinterIcon,
  ResetIcon,
  ShoppingBagIcon,
  UsersIcon,
  WalletIcon,
  XIcon,
} from "../components/Icons";
import DonutBreakdown, { DONUT_PALETTE } from "../components/sales/DonutBreakdown";
import { Card, EmptyState, LoadingState, PageHeader, StatCard, StatusBadge } from "../components/ui/Primitives";
import {
  buildPrintReportHtml,
  openPrintWindow,
  toLocalDateStr,
  toLocalMonthStr,
} from "../utils/printReport";

const TOOLTIP_STYLE = {
  borderRadius: 12,
  border: "1px solid #e2e8f0",
  boxShadow: "0 10px 25px rgba(15, 23, 42, 0.08)",
  fontSize: 13,
  padding: "8px 12px",
};

const GROUPING_OPTIONS = [
  { key: "daily", label: "Daily" },
  { key: "weekly", label: "Weekly" },
  { key: "monthly", label: "Monthly" },
];

const STATUS_LABELS = {
  pending_payment: "Pending Payment",
  verified: "Payment Verified",
  preparing: "Preparing",
  ready_for_pickup: "Ready for Pickup",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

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

function OnlineTrendTooltip({ active, payload, label, chartGrouping }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const revenue = Number(payload[0]?.value || 0);
  const ordersCount = Number(row?.orders || 0);
  const formattedDate = label
    ? new Date(label).toLocaleDateString(
        "en-US",
        chartGrouping === "monthly" ? { month: "long", year: "numeric" } : { dateStyle: "medium" }
      )
    : "";

  return (
    <div className="rounded-xl border border-slate-200/90 bg-white/95 backdrop-blur-md px-3.5 py-2.5 shadow-xl shadow-slate-900/10 min-w-[165px]">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
        {formattedDate}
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
      {ordersCount > 0 && (
        <div className="flex items-center justify-between gap-4 mt-1 pt-1 border-t border-slate-100">
          <span className="text-[11px] text-slate-400">Orders</span>
          <span className="text-xs font-semibold text-slate-700 tabular-nums">
            {ordersCount.toLocaleString()}
          </span>
        </div>
      )}
    </div>
  );
}

const isVoidOrder = (order) =>
  order.order_status === "rejected" || order.order_status === "cancelled";

const summarizeOrders = (list) => {
  let completedCount = 0;
  let activeCount = 0;
  let activeRevenue = 0;
  let completedRevenue = 0;

  list.forEach((order) => {
    const amount = Number(order.total_amount) || 0;
    if (!isVoidOrder(order)) {
      activeCount += 1;
      activeRevenue += amount;
    }
    if (order.order_status === "completed") {
      completedCount += 1;
      completedRevenue += amount;
    }
  });

  return {
    totalOrders: list.length,
    activeCount,
    completedCount,
    activeRevenue,
    completedRevenue,
  };
};

const orderPrintColumns = (dateLabel) => [
  { label: "Order #" },
  { label: dateLabel },
  { label: "Customer" },
  { label: "Products" },
  { label: "Payment" },
  { label: "Status" },
  { label: "Amount", align: "right" },
];

const buildOrderPrintRow = (order, dateFormatter) => {
  const voided = isVoidOrder(order);
  const statusLabel = STATUS_LABELS[order.order_status] || order.order_status || "—";
  return [
    { value: order.order_number || "—", mono: true },
    dateFormatter(order.created_at),
    order.customer_name || "—",
    order.product_names || "—",
    (order.payment_method || "—").toUpperCase(),
    { value: statusLabel, muted: voided },
    { value: formatCurrency(order.total_amount), align: "right", strike: voided },
  ];
};

export default function OnlineReports() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [chartGrouping, setChartGrouping] = useState("daily");
  const [hoveredSeller, setHoveredSeller] = useState(null);
  const [printDate, setPrintDate] = useState(() => toLocalDateStr(new Date()));
  const [printMonth, setPrintMonth] = useState(() => toLocalMonthStr(new Date()));
  const [notice, setNotice] = useState("");
  const [summary, setSummary] = useState(null);
  const [dailySales, setDailySales] = useState([]);
  const [bestSellers, setBestSellers] = useState([]);
  const [customerSummary, setCustomerSummary] = useState([]);
  const [orders, setOrders] = useState([]);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (!localStorage.getItem("user")) navigate("/");
  }, [navigate]);

  const dateParams = useCallback(() => {
    const params = new URLSearchParams();
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);
    return params.toString();
  }, [startDate, endDate]);

  const fetchData = useCallback(async () => {
    const dp = dateParams();
    try {
      const [summaryData, dailyData, bestData, customerData, ordersData] = await Promise.all([
        api.get(`/orders/reports/summary?${dp}`),
        api.get(`/orders/reports/daily-sales?${dp}`),
        api.get(`/orders/reports/best-sellers?${dp}`),
        api.get(`/orders/reports/customer-summary`),
        api.get(`/orders/orders`),
      ]);

      if (summaryData.success) setSummary(summaryData.summary);
      if (dailyData.success) setDailySales(dailyData.data || []);
      if (bestData.success) setBestSellers(bestData.data || []);
      if (customerData.success) setCustomerSummary(customerData.data || []);
      if (ordersData.success) setOrders(ordersData.orders || []);
    } catch (err) {
      console.error(err);
    } finally {
      setOrdersLoaded(true);
    }
  }, [dateParams]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const recentCompleted = useMemo(
    () => orders.filter((o) => o.order_status === "completed").slice(0, 20),
    [orders]
  );

  const formatDate = (d) =>
    new Date(d).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });

  const formatTimeOnly = (d) =>
    new Date(d).toLocaleTimeString("en-US", { timeStyle: "short" });

  const handleDailyPrint = () => {
    if (!printDate) {
      setNotice("Please select a date before printing the daily report.");
      return;
    }
    if (!ordersLoaded) {
      setNotice("Online orders are still loading. Please try again in a moment.");
      return;
    }

    const daily = orders
      .filter((order) => toLocalDateStr(order.created_at) === printDate)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    if (daily.length === 0) {
      setNotice(`No online orders recorded for ${printDate}.`);
      return;
    }

    setNotice("");
    const stats = summarizeOrders(daily);
    const formattedDay = new Date(`${printDate}T00:00:00`).toLocaleDateString("en-US", {
      dateStyle: "long",
    });

    openPrintWindow(
      buildPrintReportHtml({
        docTitle: `Daily Online Report ${printDate}`,
        heading: "Daily Online Sales Report",
        subtitle: formattedDay,
        summaryCards: [
          { label: "Total Orders", value: stats.totalOrders },
          { label: "Completed", value: stats.completedCount },
          { label: "Active Revenue", value: formatCurrency(stats.activeRevenue) },
          { label: "Completed Revenue", value: formatCurrency(stats.completedRevenue) },
        ],
        sections: [
          {
            columns: orderPrintColumns("Time"),
            rows: daily.map((order) => buildOrderPrintRow(order, formatTimeOnly)),
            footerCells: [
              {
                value: `Total (${stats.activeCount} active order${stats.activeCount === 1 ? "" : "s"})`,
                colspan: 6,
              },
              { value: formatCurrency(stats.activeRevenue), align: "right" },
            ],
          },
        ],
      }),
      () => setNotice("Pop-up blocked. Please allow pop-ups to print reports.")
    );
  };

  const handleMonthlyPrint = () => {
    if (!printMonth) {
      setNotice("Please select a month before printing the monthly report.");
      return;
    }
    if (!ordersLoaded) {
      setNotice("Online orders are still loading. Please try again in a moment.");
      return;
    }

    const monthly = orders
      .filter((order) => toLocalMonthStr(order.created_at) === printMonth)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    if (monthly.length === 0) {
      setNotice(`No online orders recorded for ${printMonth}.`);
      return;
    }

    setNotice("");
    const stats = summarizeOrders(monthly);
    const dayGroups = new Map();
    monthly.forEach((order) => {
      const dayKey = toLocalDateStr(order.created_at);
      if (!dayGroups.has(dayKey)) dayGroups.set(dayKey, []);
      dayGroups.get(dayKey).push(order);
    });

    const dailyRows = Array.from(dayGroups.entries()).map(([dayKey, dayOrders]) => {
      const dayStats = summarizeOrders(dayOrders);
      return [
        new Date(`${dayKey}T00:00:00`).toLocaleDateString("en-US", { dateStyle: "medium" }),
        { value: dayStats.totalOrders, align: "center" },
        { value: dayStats.completedCount, align: "center" },
        { value: formatCurrency(dayStats.activeRevenue), align: "right" },
        { value: formatCurrency(dayStats.completedRevenue), align: "right" },
      ];
    });

    const [yearStr, monthStr] = printMonth.split("-");
    const monthTitle = new Date(Number(yearStr), Number(monthStr) - 1, 1).toLocaleString("en-US", {
      month: "long",
      year: "numeric",
    });

    openPrintWindow(
      buildPrintReportHtml({
        docTitle: `Monthly Online Report ${printMonth}`,
        heading: "Monthly Online Sales Report",
        subtitle: monthTitle,
        summaryCards: [
          { label: "Total Orders", value: stats.totalOrders },
          { label: "Completed", value: stats.completedCount },
          { label: "Active Revenue", value: formatCurrency(stats.activeRevenue) },
          { label: "Completed Revenue", value: formatCurrency(stats.completedRevenue) },
          { label: "Active Days", value: dayGroups.size },
        ],
        sections: [
          {
            title: "Daily Breakdown",
            columns: [
              { label: "Date" },
              { label: "Orders", align: "center" },
              { label: "Completed", align: "center" },
              { label: "Active Revenue", align: "right" },
              { label: "Completed Revenue", align: "right" },
            ],
            rows: dailyRows,
            footerCells: [
              { value: "Total" },
              { value: stats.totalOrders, align: "center" },
              { value: stats.completedCount, align: "center" },
              { value: formatCurrency(stats.activeRevenue), align: "right" },
              { value: formatCurrency(stats.completedRevenue), align: "right" },
            ],
          },
          {
            title: "Order Records",
            columns: orderPrintColumns("Date & Time"),
            rows: monthly.map((order) => buildOrderPrintRow(order, formatDate)),
            footerCells: [
              {
                value: `Total (${stats.activeCount} active order${stats.activeCount === 1 ? "" : "s"})`,
                colspan: 6,
              },
              { value: formatCurrency(stats.activeRevenue), align: "right" },
            ],
          },
        ],
      }),
      () => setNotice("Pop-up blocked. Please allow pop-ups to print reports.")
    );
  };

  const dailyChartData = useMemo(() => {
    const grouped = {};

    dailySales.forEach((row) => {
      const date = new Date(row.date);
      if (Number.isNaN(date.getTime())) return;

      let key = row.date;
      if (chartGrouping === "weekly") {
        const weekStart = new Date(date);
        weekStart.setDate(date.getDate() - date.getDay());
        key = weekStart.toISOString().slice(0, 10);
      }
      if (chartGrouping === "monthly") key = row.date.slice(0, 7);

      if (!grouped[key]) grouped[key] = { date: key, revenue: 0, orders: 0 };
      grouped[key].revenue += Number(row.revenue) || 0;
      grouped[key].orders += Number(row.orders) || 0;
    });

    return Object.values(grouped).sort((a, b) => new Date(a.date) - new Date(b.date));
  }, [dailySales, chartGrouping]);

  const bestSellerDonutData = useMemo(() => {
    const items = bestSellers
      .map((row, idx) => ({
        name: row.product_name || "Unknown",
        value: Number(row.total_sold) || 0,
        revenue: Number(row.total_revenue) || 0,
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
      }))
      .filter((item) => item.value > 0);
    const totalUnits = items.reduce((sum, item) => sum + item.value, 0);
    return items.map((item) => ({
      ...item,
      share: totalUnits > 0 ? (item.value / totalUnits) * 100 : 0,
    }));
  }, [bestSellers]);

  const statusBreakdown = useMemo(() => {
    if (!summary) return [];
    return [
      { name: "Completed", value: Number(summary.completed_orders) || 0, color: "#10b981" },
      { name: "Ready for Pickup", value: Number(summary.ready_for_pickup_orders) || 0, color: "#2563eb" },
      { name: "Preparing", value: Number(summary.preparing_orders) || 0, color: "#f59e0b" },
      { name: "Rejected", value: Number(summary.rejected_orders) || 0, color: "#f43f5e" },
    ];
  }, [summary]);

  const renderTrendChart = (height = 240, gradientId = "onlineRevFill") =>
    dailyChartData.length === 0 ? (
      <EmptyState icon={ChartIcon} title="No trend data available" className="py-10" />
    ) : (
      <ResponsiveContainer width="100%" height={height}>
        <AreaChart data={dailyChartData} margin={{ top: 10, right: 14, left: 4, bottom: 4 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity={0.32} />
              <stop offset="55%" stopColor="#3b82f6" stopOpacity={0.12} />
              <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: "#64748b", fontWeight: 500 }}
            axisLine={false}
            tickLine={false}
            dy={6}
            tickFormatter={(date) =>
              new Date(date).toLocaleDateString(
                "en-US",
                chartGrouping === "monthly"
                  ? { month: "short", year: "numeric" }
                  : { month: "short", day: "numeric" }
              )
            }
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#64748b", fontWeight: 500 }}
            axisLine={false}
            tickLine={false}
            width={62}
            tickFormatter={formatAxisCurrency}
          />
          <Tooltip
            cursor={{ stroke: "#94a3b8", strokeWidth: 1, strokeDasharray: "4 4" }}
            content={<OnlineTrendTooltip chartGrouping={chartGrouping} />}
          />
          <Area
            type="monotone"
            dataKey="revenue"
            stroke="#2563eb"
            strokeWidth={2.75}
            fill={`url(#${gradientId})`}
            dot={{ r: 3.5, fill: "#ffffff", stroke: "#2563eb", strokeWidth: 2 }}
            activeDot={{ r: 6, fill: "#1d4ed8", stroke: "#ffffff", strokeWidth: 2.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    );

  const groupingToggle = (
    <div role="group" aria-label="Chart grouping" className="inline-flex rounded-xl bg-slate-100 p-1">
      {GROUPING_OPTIONS.map((opt) => (
        <button
          key={opt.key}
          type="button"
          onClick={() => setChartGrouping(opt.key)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
            chartGrouping === opt.key
              ? "bg-white text-blue-700 shadow-xs"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );

  if (!ordersLoaded && !summary) {
    return (
      <Layout title="Online Reports">
        <LoadingState label="Loading online reports..." />
      </Layout>
    );
  }

  return (
    <Layout title="Online Reports">
      <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
        <PageHeader
          title="Online Reports"
          subtitle="E-commerce order fulfillment, top sellers, and customer activity"
          actions={
            <>
              <div className="flex items-center gap-2 bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.04)] h-10 p-1 pl-3">
                <CalendarIcon className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="date"
                  aria-label="Daily print date"
                  value={printDate}
                  onChange={(e) => {
                    setPrintDate(e.target.value);
                    setNotice("");
                  }}
                  className="bg-transparent text-sm text-slate-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleDailyPrint}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition cursor-pointer"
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
                  onChange={(e) => {
                    setPrintMonth(e.target.value);
                    setNotice("");
                  }}
                  className="bg-transparent text-sm text-slate-700 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleMonthlyPrint}
                  className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold transition cursor-pointer"
                >
                  <PrinterIcon className="w-3.5 h-3.5" />
                  Print Month
                </button>
              </div>
            </>
          }
        />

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

        {/* KPI SUMMARY CARDS */}
        {summary && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard label="Total Orders" value={summary.total_orders} icon={ShoppingBagIcon} tone="blue" />
              <StatCard label="Completed Orders" value={summary.completed_orders} icon={CheckIcon} tone="emerald" />
              <StatCard label="Preparing" value={summary.preparing_orders} icon={ClockIcon} tone="amber" />
              <StatCard label="Ready for Pickup" value={summary.ready_for_pickup_orders} icon={PackageIcon} tone="indigo" />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <StatCard label="Total Revenue" value={formatCurrency(summary.total_revenue)} icon={WalletIcon} tone="slate" />
              <StatCard
                label="Completed Revenue"
                value={formatCurrency(summary.completed_revenue)}
                icon={WalletIcon}
                tone="emerald"
                valueClass="text-emerald-600"
              />
              <StatCard
                label="Rejected Orders"
                value={summary.rejected_orders}
                icon={AlertTriangleIcon}
                tone="rose"
                valueClass="text-rose-600"
              />
            </div>
          </div>
        )}

        {/* ONLINE REVENUE TREND CHART */}
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h3 className="text-base sm:text-lg font-semibold text-slate-900">Online Revenue Trend</h3>
              <p className="text-xs sm:text-sm text-slate-500">
                E-commerce order revenue grouped over time
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex flex-wrap items-center gap-2 bg-slate-50 rounded-xl border border-slate-200/80 p-1 pl-2.5">
                <CalendarIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="text-xs font-medium text-slate-500">From</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-transparent text-xs text-slate-700 focus:outline-none"
                />
                <span className="text-xs font-medium text-slate-500">To</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-transparent text-xs text-slate-700 focus:outline-none"
                />
                {(startDate || endDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStartDate("");
                      setEndDate("");
                    }}
                    className="inline-flex items-center gap-1 h-6 px-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-600 transition"
                  >
                    <ResetIcon className="w-3 h-3" />
                    Clear
                  </button>
                )}
              </div>

              {groupingToggle}
            </div>
          </div>

          {renderTrendChart(280, "onlineOverviewFill")}
        </Card>

        {/* BEST SELLING PRODUCTS + ORDER STATUS BREAKDOWN */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-8 p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 mb-5">
              <div>
                <h3 className="text-base sm:text-lg font-semibold text-slate-900">Best Selling Products</h3>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Top storefront products by units sold and revenue
                </p>
              </div>
              {bestSellerDonutData.length > 0 && (
                <StatusBadge tone="blue" className="tabular-nums">
                  {bestSellerDonutData.length} product{bestSellerDonutData.length === 1 ? "" : "s"}
                </StatusBadge>
              )}
            </div>

            {bestSellerDonutData.length === 0 ? (
              <EmptyState icon={PackageIcon} title="No best sellers data yet" className="py-10" />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                <div className="sm:col-span-5">
                  <DonutBreakdown
                    data={bestSellerDonutData}
                    centerLabel="Units Sold"
                    formatValue={(v) => `${Number(v).toLocaleString()} sold`}
                    emptyMessage="No product data"
                    showLegend={false}
                    height={240}
                    innerRadius={58}
                    outerRadius={86}
                    activeName={hoveredSeller}
                    onActiveChange={setHoveredSeller}
                  />
                </div>

                <div className="sm:col-span-7 space-y-2.5 max-h-[265px] overflow-y-auto pr-1">
                  {bestSellerDonutData.map((item, idx) => {
                    const isActive = hoveredSeller === item.name;
                    const isDimmed = hoveredSeller !== null && !isActive;
                    return (
                      <div
                        key={item.name}
                        onMouseEnter={() => setHoveredSeller(item.name)}
                        onMouseLeave={() => setHoveredSeller(null)}
                        className={`rounded-xl border p-3 transition-all cursor-default ${
                          isActive
                            ? "border-blue-300 bg-blue-50/40 shadow-xs"
                            : isDimmed
                            ? "border-slate-100 bg-slate-50/40 opacity-55"
                            : "border-slate-200/70 bg-slate-50/60 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="text-[11px] font-bold text-slate-400 shrink-0 tabular-nums">
                              #{idx + 1}
                            </span>
                            <span className="font-semibold text-slate-800 truncate" title={item.name}>
                              {item.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[11px] font-medium text-slate-600 shrink-0 tabular-nums">
                              {item.value.toLocaleString()} sold
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span className="font-bold text-emerald-600">
                              {formatCurrency(item.revenue)}
                            </span>
                            <span className="text-slate-500 font-semibold w-11 text-right">
                              {item.share.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{ width: `${item.share}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </Card>

          <Card className="lg:col-span-4 p-5 sm:p-6 flex flex-col">
            <div className="mb-3">
              <h3 className="text-base sm:text-lg font-semibold text-slate-900">Order Fulfillment</h3>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                Distribution of online order statuses
              </p>
            </div>
            <DonutBreakdown
              data={statusBreakdown}
              centerLabel="Orders"
              formatValue={(v) => `${Number(v).toLocaleString()} order${v === 1 ? "" : "s"}`}
              emptyMessage="No order status data yet."
              height={200}
              innerRadius={50}
              outerRadius={76}
            />
          </Card>
        </div>

        {/* CUSTOMER SUMMARY & RECENT COMPLETED ORDERS */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* CUSTOMER SUMMARY */}
          <Card className="overflow-hidden flex flex-col">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Customer Summary</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Top storefront buyers ranked by total spend
                </p>
              </div>
              {customerSummary.length > 0 && (
                <StatusBadge tone="slate" className="tabular-nums">
                  {customerSummary.length} customer{customerSummary.length === 1 ? "" : "s"}
                </StatusBadge>
              )}
            </div>
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">Customer</th>
                    <th className="text-center px-4 py-3 font-semibold">Orders</th>
                    <th className="text-right px-5 py-3 font-semibold">Total Spent</th>
                    <th className="text-left px-5 py-3 font-semibold">Last Order</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customerSummary.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <EmptyState icon={UsersIcon} title="No customer activity yet" />
                      </td>
                    </tr>
                  ) : (
                    customerSummary.map((row, i) => (
                      <tr key={i} className="hover:bg-slate-50/80 transition">
                        <td className="px-5 py-3">
                          <p className="font-semibold text-slate-900">{row.name}</p>
                          <p className="text-xs text-slate-400">{row.email || row.contact || "—"}</p>
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums text-slate-700 font-semibold">
                          {row.total_orders}
                        </td>
                        <td className="px-5 py-3 text-right font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                          {formatCurrency(row.total_spent)}
                        </td>
                        <td className="px-5 py-3 text-slate-500 text-xs whitespace-nowrap">
                          {row.last_order ? formatDate(row.last_order) : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          {/* COMPLETED ORDERS */}
          <Card className="overflow-hidden flex flex-col">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Completed Orders</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Most recent fulfilled online orders
                </p>
              </div>
              {recentCompleted.length > 0 && (
                <StatusBadge tone="emerald" className="tabular-nums">
                  {recentCompleted.length} recent
                </StatusBadge>
              )}
            </div>
            <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-xs border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="text-left px-5 py-3 font-semibold">Order #</th>
                    <th className="text-left px-5 py-3 font-semibold">Customer</th>
                    <th className="text-right px-5 py-3 font-semibold">Amount</th>
                    <th className="text-left px-4 py-3 font-semibold">Payment</th>
                    <th className="text-left px-5 py-3 font-semibold">Completed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentCompleted.length === 0 ? (
                    <tr>
                      <td colSpan={5}>
                        <EmptyState icon={CheckIcon} title="No completed orders" />
                      </td>
                    </tr>
                  ) : (
                    recentCompleted.map((order) => (
                      <tr key={order.id} className="hover:bg-slate-50/80 transition">
                        <td className="px-5 py-3.5 font-mono font-semibold text-blue-700 whitespace-nowrap">
                          {order.order_number}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-slate-900">
                          {order.customer_name}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-emerald-600 tabular-nums whitespace-nowrap">
                          {formatCurrency(order.total_amount)}
                        </td>
                        <td className="px-4 py-3.5 uppercase text-xs font-medium text-slate-600">
                          {order.payment_method}
                        </td>
                        <td className="px-5 py-3.5 text-slate-500 text-xs whitespace-nowrap">
                          {formatDate(order.updated_at || order.created_at)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </Layout>
  );
}
