import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "./Layout";
import { api } from "../lib/api";
import {
  EyeIcon,
  SearchIcon,
  ShoppingBagIcon,
  UsersIcon,
  WalletIcon,
  XIcon,
} from "../components/Icons";
import {
  Card,
  EmptyState,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  StatCard,
  StatusBadge,
} from "../components/ui/Primitives";

const STATUS_CONFIG = {
  pending_payment: { label: "Pending Payment", tone: "amber" },
  verified: { label: "Payment Verified", tone: "blue" },
  preparing: { label: "Preparing", tone: "orange" },
  ready_for_pickup: { label: "Ready for Pickup", tone: "emerald" },
  completed: { label: "Completed", tone: "slate" },
  rejected: { label: "Rejected", tone: "rose" },
};

const formatCurrency = (value) =>
  `₱${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function Customers() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerOrders, setCustomerOrders] = useState([]);
  const [showProfile, setShowProfile] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const navigate = useNavigate();

  useEffect(() => {
    if (!localStorage.getItem("user")) navigate("/");
  }, [navigate]);

  const loadCustomers = async () => {
    try {
      const data = await api.get("/orders/customers");
      if (data.success) setCustomers(data.customers);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  const filtered = useMemo(() => {
    if (!search) return customers;
    const s = search.toLowerCase();
    return customers.filter(
      (c) =>
        c.name?.toLowerCase().includes(s) ||
        c.email?.toLowerCase().includes(s) ||
        c.contact?.includes(s)
    );
  }, [customers, search]);

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filtered.slice(start, start + itemsPerPage);
  }, [filtered, currentPage]);

  const formatDate = (d) =>
    new Date(d).toLocaleDateString("en-US", { dateStyle: "medium" });

  const displayName = (c) => {
    const raw = (c.name || c.full_name || "").trim();
    if (raw) return raw;
    const local = (c.email || "").split("@")[0] || "";
    return local
      ? local.replace(/[._-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase())
      : "—";
  };

  const initial = (c) => displayName(c).charAt(0).toUpperCase();

  const viewCustomerProfile = async (customerId) => {
    try {
      const [profileData, ordersData] = await Promise.all([
        api.get(`/orders/customers/${customerId}`),
        api.get(`/orders/customers/${customerId}/orders`),
      ]);
      if (profileData.success) setSelectedCustomer(profileData.customer);
      if (ordersData.success) setCustomerOrders(ordersData.orders);
      setShowProfile(true);
    } catch (err) {
      console.error(err);
    }
  };

  const totalOrders = customers.reduce((sum, c) => sum + (c.total_orders || 0), 0);
  const totalRevenue = customers.reduce((sum, c) => sum + Number(c.total_purchases || 0), 0);

  if (loading) {
    return (
      <Layout title="Customers">
        <LoadingState label="Loading customer directory..." />
      </Layout>
    );
  }

  return (
    <Layout title="Customers">
      <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
        <PageHeader
          title="Customers"
          subtitle="Registered storefront buyers and their order activity"
        />

        {/* SUMMARY CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            label="Total Customers"
            value={customers.length.toLocaleString()}
            icon={UsersIcon}
            tone="blue"
          />
          <StatCard
            label="Total Orders"
            value={totalOrders.toLocaleString()}
            icon={ShoppingBagIcon}
            tone="indigo"
          />
          <StatCard
            label="Total Revenue"
            value={formatCurrency(totalRevenue)}
            icon={WalletIcon}
            tone="emerald"
            valueClass="text-emerald-600"
          />
        </div>

        {/* SEARCH */}
        <Card className="p-4">
          <div className="relative">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by name, email, or contact..."
              className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCurrentPage(1);
                }}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <XIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </Card>

        {/* CUSTOMERS TABLE */}
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Customer
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Email
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Contact
                  </th>
                  <th className="text-center px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Orders
                  </th>
                  <th className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Total Purchases
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Registered
                  </th>
                  <th className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      <EmptyState
                        icon={UsersIcon}
                        title="No customers found"
                        description="Registered customers will appear here."
                      />
                    </td>
                  </tr>
                ) : (
                  paginated.map((customer) => (
                    <tr key={customer.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-50 ring-1 ring-inset ring-blue-600/15 flex items-center justify-center text-blue-700 font-bold text-xs shrink-0">
                            {initial(customer)}
                          </div>
                          <span className="font-semibold text-slate-900">
                            {displayName(customer)}
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">{customer.email || "—"}</td>
                      <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                        {customer.contact || "—"}
                      </td>
                      <td className="px-5 py-3.5 text-center">
                        <StatusBadge tone="blue" className="tabular-nums">
                          {customer.total_orders || 0}
                        </StatusBadge>
                      </td>
                      <td className="px-5 py-3.5 text-right font-bold text-emerald-600 tabular-nums">
                        {formatCurrency(customer.total_purchases)}
                      </td>
                      <td className="px-5 py-3.5 text-slate-500 text-xs whitespace-nowrap">
                        {formatDate(customer.created_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => viewCustomerProfile(customer.id)}
                          className="inline-flex items-center gap-1 h-8 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition"
                        >
                          <EyeIcon className="w-3.5 h-3.5" />
                          Profile
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filtered.length}
            itemsPerPage={itemsPerPage}
            onPageChange={setCurrentPage}
          />
        </Card>
      </div>

      {/* CUSTOMER PROFILE MODAL */}
      <Modal
        open={Boolean(showProfile && selectedCustomer)}
        onClose={() => setShowProfile(false)}
        title={selectedCustomer ? displayName(selectedCustomer) : ""}
        subtitle={selectedCustomer ? selectedCustomer.email || "No email" : ""}
        size="lg"
      >
        {selectedCustomer && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-slate-50/80 border border-slate-200/70 rounded-xl p-3 text-center">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Contact
                </p>
                <p className="font-semibold text-slate-800 text-sm mt-1 tabular-nums">
                  {selectedCustomer.contact || "—"}
                </p>
              </div>
              <div className="bg-slate-50/80 border border-slate-200/70 rounded-xl p-3 text-center">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Total Orders
                </p>
                <p className="font-bold text-blue-600 text-sm mt-1 tabular-nums">
                  {selectedCustomer.total_orders || 0}
                </p>
              </div>
              <div className="bg-slate-50/80 border border-slate-200/70 rounded-xl p-3 text-center">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Total Spent
                </p>
                <p className="font-bold text-emerald-600 text-sm mt-1 tabular-nums">
                  {formatCurrency(selectedCustomer.total_purchases)}
                </p>
              </div>
              <div className="bg-slate-50/80 border border-slate-200/70 rounded-xl p-3 text-center">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  Member Since
                </p>
                <p className="font-semibold text-slate-800 text-sm mt-1">
                  {formatDate(selectedCustomer.created_at)}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-slate-900 mb-3">Order History</h3>
              {customerOrders.length === 0 ? (
                <EmptyState title="No orders yet" className="py-6" />
              ) : (
                <div className="space-y-2.5">
                  {customerOrders.map((order) => {
                    const statusCfg = STATUS_CONFIG[order.order_status] || {
                      label: order.order_status,
                      tone: "slate",
                    };
                    return (
                      <div
                        key={order.id}
                        className="border border-slate-200/80 rounded-xl p-4 hover:bg-slate-50/60 transition flex justify-between items-start gap-3"
                      >
                        <div>
                          <p className="font-mono font-semibold text-blue-700 text-sm">
                            {order.order_number}
                          </p>
                          <p className="text-xs text-slate-400 mt-1">
                            {new Date(order.created_at).toLocaleString("en-US", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-slate-900 text-sm tabular-nums">
                            {formatCurrency(order.total_amount)}
                          </p>
                          <StatusBadge tone={statusCfg.tone} className="mt-1">
                            {statusCfg.label}
                          </StatusBadge>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </Layout>
  );
}
