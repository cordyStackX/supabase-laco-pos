import React, { useEffect, useState, useMemo } from "react";
import { useNavigate, Link } from "react-router-dom";
import Layout from "./Layout";
import { api, getToken } from "../lib/api";
import {
  ShoppingBagIcon,
  WalletIcon,
  PackageIcon,
  TagsIcon,
  AlertTriangleIcon,
  UsersIcon,
  ReceiptIcon,
  ClockIcon,
  ChartIcon,
  ArrowRightIcon,
} from "../components/Icons";
import DonutBreakdown, { DONUT_PALETTE } from "../components/sales/DonutBreakdown";
import { Card, EmptyState, LoadingState, PageHeader, StatCard, StatusBadge } from "../components/ui/Primitives";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const STATUS_MAP = {
  pending_payment: { label: "Pending Payment", tone: "amber" },
  verified: { label: "Verified", tone: "blue" },
  preparing: { label: "Preparing", tone: "orange" },
  ready_for_pickup: { label: "Ready for Pickup", tone: "emerald" },
  completed: { label: "Completed", tone: "slate" },
  rejected: { label: "Rejected", tone: "rose" },
  cancelled: { label: "Cancelled", tone: "slate" },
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

function DailySalesTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  const revenue = Number(payload[0]?.value || 0);
  const orders = Number(row?.orders || 0);
  const formattedDate = label
    ? new Date(label).toLocaleDateString("en-US", { dateStyle: "medium" })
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
      {orders > 0 && (
        <div className="flex items-center justify-between gap-4 mt-1 pt-1 border-t border-slate-100">
          <span className="text-[11px] text-slate-400">Receipts</span>
          <span className="text-xs font-semibold text-slate-700 tabular-nums">
            {orders.toLocaleString()}
          </span>
        </div>
      )}
    </div>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [dailySales, setDailySales] = useState([]);
  const [bestSellers, setBestSellers] = useState([]);
  const [hoveredBestSeller, setHoveredBestSeller] = useState(null);
  const [sales, setSales] = useState([]);
  const [orderSummary, setOrderSummary] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    if (!getToken()) navigate("/");
  }, [navigate]);

  const loadDashboardData = async () => {
    setLoading(true);
    setError("");

    const [
      statsRes,
      notificationsRes,
      dailySalesRes,
      bestSellersRes,
      salesRes,
      summaryRes,
      recentOrdersRes,
    ] = await Promise.allSettled([
      api.get("/orders/dashboard-stats"),
      api.get("/orders/notifications"),
      (async () => {
        const today = new Date();
        const thirtyDaysAgo = new Date(today);
        thirtyDaysAgo.setDate(today.getDate() - 30);
        const start = thirtyDaysAgo.toISOString().slice(0, 10);
        const end = today.toISOString().slice(0, 10);
        return api.get(`/orders/reports/pos-daily-sales?start_date=${start}&end_date=${end}`);
      })(),
      api.get("/orders/reports/best-sellers"),
      api.get("/products/sales"),
      api.get("/orders/reports/summary"),
      api.get("/orders/orders"),
    ]);

    const failed = [
      statsRes,
      notificationsRes,
      dailySalesRes,
      bestSellersRes,
      salesRes,
      summaryRes,
      recentOrdersRes,
    ].filter((res) => res.status === "rejected");
    if (failed.length > 0) {
      setError("Some dashboard data could not be loaded. Please refresh the page.");
    }

    if (statsRes.status === "fulfilled" && statsRes.value?.success) setStats(statsRes.value.stats);
    if (notificationsRes.status === "fulfilled" && notificationsRes.value?.success)
      setNotifications(notificationsRes.value.notifications || []);
    if (dailySalesRes.status === "fulfilled" && dailySalesRes.value?.success)
      setDailySales(dailySalesRes.value.data || []);
    if (bestSellersRes.status === "fulfilled" && bestSellersRes.value?.success)
      setBestSellers(bestSellersRes.value.data || []);
    if (salesRes.status === "fulfilled" && salesRes.value?.success)
      setSales(salesRes.value.sales || []);
    if (summaryRes.status === "fulfilled" && summaryRes.value?.success)
      setOrderSummary(summaryRes.value.summary);
    if (recentOrdersRes.status === "fulfilled" && recentOrdersRes.value?.success)
      setRecentOrders((recentOrdersRes.value.orders || []).slice(0, 5));

    setLoading(false);
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  const monthlyBuyingPatterns = useMemo(() => {
    const months = {};

    sales
      .filter((sale) => sale.product_id != null && Number(sale.product_deleted) === 0)
      .forEach((sale) => {
        const date = new Date(sale.created_at);
        if (Number.isNaN(date.getTime())) return;

        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
        const productName = sale.product_name || "Unknown item";
        const quantity = Number(sale.quantity) || 0;

        if (!months[monthKey]) months[monthKey] = { monthKey, items: {} };
        months[monthKey].items[productName] = (months[monthKey].items[productName] || 0) + quantity;
      });

    return Object.values(months)
      .map((month) => ({
        ...month,
        topItems: Object.entries(month.items)
          .map(([name, quantity]) => ({ name, quantity }))
          .sort((a, b) => b.quantity - a.quantity)
          .slice(0, 5),
      }))
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  }, [sales]);

  const bestSellerBreakdown = useMemo(() => {
    const totals = {};
    bestSellers.forEach((b) => {
      const name = b.product_name || "Unknown";
      const sold = Number(b.total_sold) || 0;
      if (sold > 0) totals[name] = (totals[name] || 0) + sold;
    });
    const sorted = Object.entries(totals)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    const totalSold = sorted.reduce((sum, item) => sum + item.value, 0);
    return sorted.map((item, idx) => ({
      ...item,
      color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
      share: totalSold > 0 ? (item.value / totalSold) * 100 : 0,
    }));
  }, [bestSellers]);

  const formatPatternMonth = (monthKey) => {
    const [year, month] = monthKey.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  };

  const activeNotifications = notifications.filter((n) => n.count > 0);

  const handleAlertClick = (type) => {
    if (type === "low_stock") navigate("/stock?filter=low");
    else if (type === "out_of_stock") navigate("/stock?filter=out");
    else if (type === "damaged_stock") navigate("/stock?filter=damaged");
    else if (type === "pending_payment" || type === "new_orders") navigate("/orders?status=pending_payment");
    else if (type === "pending_preparation") navigate("/orders?status=verified");
    else if (type === "ready_for_pickup") navigate("/orders?status=ready_for_pickup");
    else navigate("/orders");
  };

  if (loading) {
    return (
      <Layout title="Dashboard">
        <LoadingState label="Loading dashboard overview..." />
      </Layout>
    );
  }

  return (
    <Layout title="Dashboard">
      <div className="p-4 sm:p-6 space-y-6 max-w-[1600px] mx-auto">
        <PageHeader
          title="Overview"
          subtitle="Click any statistic card or alert below to inspect filtered inventory and orders"
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/stock"
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
              >
                Manage Inventory
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/15 transition"
              >
                Open POS Terminal
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
            </div>
          }
        />

        {error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 flex items-center gap-2.5">
            <AlertTriangleIcon className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* CLICKABLE SUMMARY CARDS */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <StatCard
            label="Total Products"
            value={loading ? "—" : stats?.total_products ?? "—"}
            hint="Click to view all items"
            icon={PackageIcon}
            tone="blue"
            onClick={() => navigate("/stock?filter=all")}
          />
          <StatCard
            label="Categories"
            value={loading ? "—" : stats?.total_categories ?? "—"}
            hint="Click to browse catalog"
            icon={TagsIcon}
            tone="indigo"
            onClick={() => navigate("/stock?filter=all")}
          />
          <StatCard
            label={`Low Stock (≤${stats?.low_stock_threshold ?? 10})`}
            value={loading ? "—" : stats?.low_stock ?? "—"}
            hint="Click to restock items"
            icon={AlertTriangleIcon}
            tone="amber"
            onClick={() => navigate("/stock?filter=low")}
          />
          <StatCard
            label="Damaged Units"
            value={loading ? "—" : stats?.damaged_units ?? 0}
            hint={`${stats?.damaged_products ?? 0} affected item(s)`}
            icon={AlertTriangleIcon}
            tone="rose"
            onClick={() => navigate("/stock?filter=damaged")}
          />
          <StatCard
            label="Pending Orders"
            value={loading ? "—" : stats?.pending_orders ?? "—"}
            hint="Click to verify & prepare"
            icon={ShoppingBagIcon}
            tone="orange"
            onClick={() => navigate("/orders?status=pending_payment")}
          />
          <StatCard
            label="Customers"
            value={loading ? "—" : stats?.total_customers ?? "—"}
            hint="Click to view accounts"
            icon={UsersIcon}
            tone="emerald"
            onClick={() => navigate("/customers")}
          />
        </div>

        {/* INVENTORY VISIBILITY & ORDER SUMMARY CARDS (ALL CLICKABLE) */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          <Card
            onClick={() => navigate("/stock?filter=all")}
            className="p-4 sm:p-5 cursor-pointer hover:border-blue-300 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 group-hover:text-blue-600">
                Physical Store Stock
              </p>
              <ArrowRightIcon className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 transition" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {(stats?.physical_units ?? 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Walk-in POS inventory</p>
          </Card>

          <Card
            onClick={() => navigate("/stock?filter=all")}
            className="p-4 sm:p-5 cursor-pointer hover:border-indigo-300 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 group-hover:text-indigo-600">
                Online Store Stock
              </p>
              <ArrowRightIcon className="w-3.5 h-3.5 text-slate-300 group-hover:text-indigo-600 transition" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-indigo-600 tabular-nums">
              {(stats?.online_units ?? 0).toLocaleString()}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Allocated for e-commerce</p>
          </Card>

          <Card
            onClick={() => navigate("/orders?status=all")}
            className="p-4 sm:p-5 cursor-pointer hover:border-blue-300 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 group-hover:text-blue-600">
                Total Online Orders
              </p>
              <ArrowRightIcon className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 transition" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {loading ? "—" : orderSummary?.total_orders ?? 0}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">View all orders</p>
          </Card>

          <Card
            onClick={() => navigate("/orders?status=completed")}
            className="p-4 sm:p-5 cursor-pointer hover:border-emerald-300 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 group-hover:text-emerald-600">
                Completed Orders
              </p>
              <ArrowRightIcon className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-emerald-600 tabular-nums">
              {loading ? "—" : orderSummary?.completed_orders ?? 0}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Picked up at bookstore</p>
          </Card>

          <Card
            onClick={() => navigate("/orders?status=ready_for_pickup")}
            className="p-4 sm:p-5 cursor-pointer hover:border-blue-300 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 group-hover:text-blue-600">
                Ready for Pickup
              </p>
              <ArrowRightIcon className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-600 transition" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-blue-600 tabular-nums">
              {loading ? "—" : orderSummary?.ready_for_pickup_orders ?? 0}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Awaiting customer claim</p>
          </Card>

          <Card
            onClick={() => navigate("/online-reports")}
            className="p-4 sm:p-5 cursor-pointer hover:border-emerald-300 hover:shadow-md transition group"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 group-hover:text-emerald-600">
                Online Revenue
              </p>
              <ArrowRightIcon className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-600 transition" />
            </div>
            <p className="mt-1.5 text-2xl font-bold text-emerald-600 tabular-nums">
              {loading ? "—" : formatCurrency(orderSummary?.completed_revenue ?? 0)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Open online reports</p>
          </Card>
        </div>

        {/* CHARTS ROW */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* DAILY SALES CHART */}
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Daily Sales (Last 30 Days)</h3>
                <p className="text-xs text-slate-500 mt-0.5">POS daily revenue performance</p>
              </div>
              {dailySales.length > 0 && (
                <StatusBadge tone="blue" className="tabular-nums">
                  {dailySales.length} day{dailySales.length === 1 ? "" : "s"}
                </StatusBadge>
              )}
            </div>
            {dailySales.length > 0 ? (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart
                  data={[...dailySales]
                    .reverse()
                    .map((d) => ({ ...d, revenue: Number(d.revenue) || 0 }))}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="adminDailyBarGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2563eb" stopOpacity={1} />
                      <stop offset="100%" stopColor="#60a5fa" stopOpacity={0.82} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11, fill: "#64748b", fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={20}
                    dy={5}
                    tickFormatter={(d) =>
                      new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" })
                    }
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#64748b", fontWeight: 500 }}
                    axisLine={false}
                    tickLine={false}
                    width={58}
                    tickFormatter={formatAxisCurrency}
                  />
                  <Tooltip
                    cursor={{ fill: "#f1f5f9", radius: 8 }}
                    content={<DailySalesTooltip />}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="url(#adminDailyBarGrad)"
                    radius={[8, 8, 2, 2]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState icon={ChartIcon} title="No sales data" className="h-[240px] py-0" />
            )}
          </Card>

          {/* BEST SELLING PRODUCTS (CLICKABLE ITEMS) */}
          <Card className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Best Selling Products</h3>
                <p className="text-xs text-slate-500 mt-0.5">Click any product to view in inventory</p>
              </div>
              {bestSellerBreakdown.length > 0 && (
                <StatusBadge tone="blue">
                  {bestSellerBreakdown.length} item{bestSellerBreakdown.length === 1 ? "" : "s"}
                </StatusBadge>
              )}
            </div>

            {bestSellerBreakdown.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                <div className="sm:col-span-5">
                  <DonutBreakdown
                    data={bestSellerBreakdown}
                    centerLabel="Units Sold"
                    formatValue={(v) => `${Number(v).toLocaleString()} sold`}
                    emptyMessage="No product data"
                    showLegend={false}
                    height={240}
                    innerRadius={56}
                    outerRadius={84}
                    activeName={hoveredBestSeller}
                    onActiveChange={setHoveredBestSeller}
                  />
                </div>

                <div className="sm:col-span-7 space-y-2 max-h-[240px] overflow-y-auto pr-1">
                  {bestSellerBreakdown.map((item, idx) => {
                    const isActive = hoveredBestSeller === item.name;
                    const isDimmed = hoveredBestSeller !== null && !isActive;
                    return (
                      <div
                        key={item.name}
                        onClick={() => navigate(`/stock?search=${encodeURIComponent(item.name)}`)}
                        onMouseEnter={() => setHoveredBestSeller(item.name)}
                        onMouseLeave={() => setHoveredBestSeller(null)}
                        className={`rounded-xl border p-2.5 transition-all cursor-pointer ${
                          isActive
                            ? "border-blue-300 bg-blue-50/40 shadow-xs"
                            : isDimmed
                            ? "border-slate-100 bg-slate-50/40 opacity-55"
                            : "border-slate-100 bg-slate-50/70 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            <span className="text-[11px] font-semibold text-slate-400 shrink-0 tabular-nums">
                              #{idx + 1}
                            </span>
                            <span className="font-semibold text-slate-800 truncate" title={item.name}>
                              {item.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 tabular-nums">
                            <span className="text-slate-500">{item.value.toLocaleString()} sold</span>
                            <span className="font-bold text-slate-900 w-11 text-right">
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
            ) : (
              <EmptyState icon={ChartIcon} title="No product data" className="h-[240px] py-0" />
            )}
          </Card>
        </div>

        {/* TRENDS AND PATTERNS */}
        <Card className="overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-100">
            <h3 className="text-base font-semibold text-slate-900">Trends &amp; Patterns</h3>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              Items bought most often by month (click any product tag to inspect stock)
            </p>
          </div>

          {monthlyBuyingPatterns.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/80 border-b border-slate-200">
                  <tr>
                    <th className="text-left py-3 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Month
                    </th>
                    <th className="text-left py-3 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Most Bought Items
                    </th>
                    <th className="text-right py-3 px-6 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Total Units
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthlyBuyingPatterns.map((month) => (
                    <tr key={month.monthKey} className="hover:bg-slate-50/70 transition">
                      <td className="py-4 px-6 font-semibold text-slate-900 whitespace-nowrap">
                        {formatPatternMonth(month.monthKey)}
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex flex-wrap gap-2">
                          {month.topItems.map((item, index) => (
                            <button
                              type="button"
                              key={item.name}
                              onClick={() => navigate(`/stock?search=${encodeURIComponent(item.name)}`)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs transition cursor-pointer ${
                                index === 0
                                  ? "bg-blue-50 text-blue-700 font-semibold ring-1 ring-inset ring-blue-600/15 hover:bg-blue-100"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                            >
                              <span className="tabular-nums">{index + 1}.</span>
                              <span>{item.name}</span>
                              <strong className="tabular-nums">{item.quantity}</strong>
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="py-4 px-6 text-right font-bold text-blue-600 tabular-nums">
                        {month.topItems
                          .reduce((sum, item) => sum + item.quantity, 0)
                          .toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={ChartIcon} title="No item sales available yet" />
          )}
        </Card>

        {/* BOTTOM ROW: CLICKABLE ALERTS + RECENT ORDERS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* NOTIFICATION ALERTS */}
          <Card className="p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Alerts &amp; Low-Stock Warnings</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any alert to open the corresponding inventory or orders view
                </p>
              </div>
              {activeNotifications.length > 0 && (
                <StatusBadge tone="rose">{activeNotifications.length} active</StatusBadge>
              )}
            </div>
            <div className="space-y-2.5">
              {activeNotifications.length === 0 ? (
                <EmptyState title="All caught up" description="No active alerts right now." className="py-8" />
              ) : (
                activeNotifications.map((n, i) => {
                  const AlertIcon =
                    n.type === "low_stock" || n.type === "out_of_stock" || n.type === "damaged_stock"
                      ? AlertTriangleIcon
                      : n.type === "pending_payment"
                      ? WalletIcon
                      : n.type === "pending_preparation"
                      ? ReceiptIcon
                      : n.type === "ready_for_pickup"
                      ? PackageIcon
                      : n.type === "new_orders"
                      ? ShoppingBagIcon
                      : ClockIcon;
                  return (
                    <button
                      type="button"
                      key={i}
                      onClick={() => handleAlertClick(n.type)}
                      className="w-full flex items-center justify-between p-3 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-blue-50/50 hover:border-blue-200 transition text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 ring-1 ring-inset ring-blue-600/15 flex items-center justify-center shrink-0">
                          <AlertIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-800 truncate">
                            {n.type === "low_stock" && `Low Stock Products (≤${stats?.low_stock_threshold ?? 10} units)`}
                            {n.type === "out_of_stock" && "Out of Stock Products (Physical or Online)"}
                            {n.type === "damaged_stock" && "Damaged / Unsellable Units Recorded"}
                            {n.type === "pending_payment" && "Pending Payment Verification"}
                            {n.type === "pending_preparation" && "Orders Ready to Prepare"}
                            {n.type === "new_orders" && "New Online Orders"}
                            {n.type === "ready_for_pickup" && "Orders Ready for Campus Pickup"}
                          </p>
                          <p className="text-xs text-slate-400">Click to inspect &rarr;</p>
                        </div>
                      </div>
                      <StatusBadge tone="rose" className="tabular-nums">
                        {n.count}
                      </StatusBadge>
                    </button>
                  );
                })
              )}
            </div>
          </Card>

          {/* RECENT ORDERS */}
          <Card className="p-5 sm:p-6">
            <div className="flex justify-between items-center mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Recent Online Orders</h3>
                <p className="text-xs text-slate-500 mt-0.5">Latest storefront orders</p>
              </div>
              <Link
                to="/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 transition"
              >
                View All
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
            {recentOrders.length === 0 ? (
              <EmptyState title="No orders yet" description="New online orders will appear here." className="py-8" />
            ) : (
              <div className="space-y-2.5">
                {recentOrders.map((order) => {
                  const sc = STATUS_MAP[order.order_status] || {
                    label: order.order_status,
                    tone: "slate",
                  };
                  return (
                    <div
                      key={`${order.source}-${order.id}`}
                      onClick={() => navigate(`/orders?status=${order.order_status}`)}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-100/80 hover:border-slate-200 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-mono text-sm font-semibold text-blue-700 truncate">
                          {order.order_number}
                        </p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {order.customer_name} &middot;{" "}
                          {new Date(order.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrency(order.total_amount)}
                        </p>
                        <StatusBadge tone={sc.tone} className="mt-1">
                          {sc.label}
                        </StatusBadge>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* QUICK ACTIONS */}
        <Card className="p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Quick Actions</h3>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/orders"
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-xs transition"
            >
              Manage Orders &amp; Pickup Codes
            </Link>
            <Link
              to="/stock"
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              Inventory &amp; Stock Allocation
            </Link>
            <Link
              to="/inventory-log"
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              Inventory Audit Logs
            </Link>
            <Link
              to="/customers"
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              View Customers
            </Link>
            <Link
              to="/online-reports"
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              Online Reports
            </Link>
            <Link
              to="/sales-report"
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
            >
              Sales Report
            </Link>
          </div>
        </Card>
      </div>
    </Layout>
  );
}
