import React, { useEffect, useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "./Layout";
import { api } from "../lib/api";
import {
  BuildingBankIcon,
  CheckIcon,
  CreditCardIcon,
  EyeIcon,
  PackageIcon,
  ReceiptIcon,
  SearchIcon,
  XIcon,
} from "../components/Icons";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  StatusBadge,
  ToastStack,
  uiBtnPrimary,
  uiBtnSecondary,
} from "../components/ui/Primitives";

const STATUS_CONFIG = {
  pending_payment: { label: "Pending Payment", tone: "amber" },
  verified: { label: "Payment Verified", tone: "blue" },
  preparing: { label: "Preparing", tone: "orange" },
  ready_for_pickup: { label: "Ready for Pickup", tone: "emerald" },
  completed: { label: "Completed", tone: "slate" },
  rejected: { label: "Rejected", tone: "rose" },
  cancelled: { label: "Cancelled", tone: "slate" },
};

const STATUS_FILTERS = [
  { key: "all", label: "All Orders" },
  { key: "pending_payment", label: "Pending Payment" },
  { key: "verified", label: "Payment Verified" },
  { key: "preparing", label: "Preparing" },
  { key: "ready_for_pickup", label: "Ready for Pickup" },
  { key: "completed", label: "Completed" },
  { key: "rejected", label: "Rejected" },
  { key: "cancelled", label: "Cancelled" },
];

const formatCurrency = (value) =>
  `₱${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [showDetail, setShowDetail] = useState(false);
  const [showReceipt, setShowReceipt] = useState(null);
  const [receiptImageUrl, setReceiptImageUrl] = useState(null);
  const [receiptImageLoading, setReceiptImageLoading] = useState(false);
  const [receiptImageError, setReceiptImageError] = useState("");
  const [confirmAction, setConfirmAction] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const navigate = useNavigate();

  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  })();

  useEffect(() => {
    if (!localStorage.getItem("user")) navigate("/");
  }, [navigate]);

  const loadOrders = async () => {
    try {
      const data = await api.get("/orders/orders");
      if (data.success) setOrders(Array.isArray(data.orders) ? data.orders : []);
      else console.error("GET /api/orders/orders failed:", data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  useEffect(() => {
    if (!showReceipt?.receipt_image) {
      setReceiptImageUrl(null);
      setReceiptImageLoading(false);
      setReceiptImageError("");
      return;
    }

    let active = true;
    let objectUrl = null;
    const rawImage = showReceipt.receipt_image;

    if (/^https?:\/\//i.test(rawImage)) {
      setReceiptImageUrl(rawImage);
      setReceiptImageLoading(false);
      setReceiptImageError("");
      return;
    }

    const filename = rawImage.split("/").pop();
    setReceiptImageUrl(null);
    setReceiptImageLoading(true);
    setReceiptImageError("");

    api
      .get(`/orders/receipts/${encodeURIComponent(filename)}`, { raw: true })
      .then((response) => response.blob())
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setReceiptImageUrl(objectUrl);
      })
      .catch((err) => {
        if (active) setReceiptImageError(err.message || "Unable to load payment receipt");
      })
      .finally(() => {
        if (active) setReceiptImageLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [showReceipt]);

  const genId = () => {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  };

  const addNotification = (message, type = "info") => {
    const id = genId();
    setNotifications((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setNotifications((prev) => prev.filter((n) => n.id !== id)), 5000);
  };

  const filtered = useMemo(() => {
    return orders.filter((o) => {
      if (statusFilter !== "all" && o.order_status !== statusFilter) return false;
      if (search) {
        const s = search.toLowerCase();
        return (
          o.order_number?.toLowerCase().includes(s) ||
          o.customer_name?.toLowerCase().includes(s)
        );
      }
      return true;
    });
  }, [orders, search, statusFilter]);

  const totalPages = Math.ceil(filtered.length / itemsPerPage);
  const paginated = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filtered.slice(start, start + itemsPerPage);
  }, [filtered, currentPage]);

  const formatDate = (d) => {
    try {
      const date = new Date(d);
      if (isNaN(date.getTime())) return "—";
      return date.toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" });
    } catch {
      return "—";
    }
  };

  const showOrdersByStatus = (status) => {
    setStatusFilter(status);
    setSearch("");
    setCurrentPage(1);
    setShowDetail(false);
    setSelectedOrder(null);
  };

  const handleStatusChange = async (orderId, newStatus, source = "pos") => {
    try {
      const data = await api.put(`/orders/orders/${orderId}/status?source=${source}`, {
        status: newStatus,
      });
      if (data.success) {
        addNotification(
          `Order status updated to ${STATUS_CONFIG[newStatus]?.label || newStatus}`,
          "success"
        );
        loadOrders();
        showOrdersByStatus(newStatus);
      } else {
        addNotification(data.message || "Failed to update status", "error");
      }
    } catch (err) {
      addNotification(err.message || "Error updating status", "error");
    }
    setConfirmAction(null);
  };

  const handleVerifyPayment = async (orderId, source = "pos") => {
    try {
      const data = await api.put(`/orders/orders/${orderId}/verify-payment?source=${source}`, {
        verified_by: user?.id || null,
      });
      if (data.success) {
        addNotification("Payment verified successfully", "success");
        loadOrders();
        showOrdersByStatus("verified");
      } else {
        addNotification(data.message || "Verification failed", "error");
      }
    } catch (err) {
      addNotification(err.message || "Error verifying payment", "error");
    }
    setConfirmAction(null);
  };

  const handleRejectPayment = async (orderId, source = "pos") => {
    try {
      const data = await api.put(`/orders/orders/${orderId}/reject-payment?source=${source}`);
      if (data.success) {
        addNotification("Payment rejected", "success");
        loadOrders();
        showOrdersByStatus("rejected");
      } else {
        addNotification(data.message || "Rejection failed", "error");
      }
    } catch (err) {
      addNotification(err.message || "Error rejecting payment", "error");
    }
    setConfirmAction(null);
  };

  const viewOrderDetail = async (order) => {
    try {
      const data = await api.get(
        `/orders/orders/${order.id}?source=${order.source || "pos"}`
      );
      if (data.success) {
        setSelectedOrder(data.order);
        setShowDetail(true);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const statusCounts = useMemo(() => {
    const counts = { all: orders.length };
    orders.forEach((o) => {
      counts[o.order_status] = (counts[o.order_status] || 0) + 1;
    });
    return counts;
  }, [orders]);

  const getNextStatuses = (current) => {
    const flow = {
      pending_payment: ["verified", "rejected"],
      verified: ["preparing", "rejected"],
      preparing: ["ready_for_pickup"],
      ready_for_pickup: ["completed"],
      completed: [],
      rejected: [],
    };
    return flow[current] || [];
  };

  if (loading) {
    return (
      <Layout title="Online Orders">
        <LoadingState label="Loading online orders..." />
      </Layout>
    );
  }

  return (
    <Layout title="Online Orders">
      <ToastStack
        items={notifications}
        onDismiss={(id) => setNotifications((prev) => prev.filter((item) => item.id !== id))}
      />

      <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
        <PageHeader
          title="Online Orders"
          subtitle="Verify payments, prepare campus pickups, and track order statuses"
        />

        {/* FILTER BAR + TABS */}
        <Card className="p-4 space-y-3.5">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((sf) => {
              const active = statusFilter === sf.key;
              return (
                <button
                  key={sf.key}
                  type="button"
                  onClick={() => {
                    setStatusFilter(sf.key);
                    setCurrentPage(1);
                  }}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold transition ${
                    active
                      ? "bg-blue-600 text-white shadow-xs"
                      : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                  }`}
                >
                  <span>{sf.label}</span>
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[11px] tabular-nums ${
                      active ? "bg-white/20 text-white" : "bg-white text-slate-500"
                    }`}
                  >
                    {statusCounts[sf.key] || 0}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder="Search by Order ID or Customer Name..."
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

        {/* ORDERS TABLE */}
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Order ID
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Customer
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Date
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Products
                  </th>
                  <th className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Total
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Payment
                  </th>
                  <th className="text-left px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Status
                  </th>
                  <th className="text-right px-5 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
                      <EmptyState
                        icon={PackageIcon}
                        title="No orders found"
                        description="Orders from the e-commerce storefront will appear here."
                      />
                    </td>
                  </tr>
                ) : (
                  paginated.map((order) => {
                    const statusCfg = STATUS_CONFIG[order.order_status] || {
                      label: order.order_status,
                      tone: "slate",
                    };
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/80 transition">
                        <td className="px-5 py-3.5 font-mono text-xs sm:text-sm font-semibold text-blue-700 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            {order.source === "ecom" && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                                ECO
                              </span>
                            )}
                            {order.order_number}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="font-semibold text-slate-900">{order.customer_name}</p>
                          <p className="text-xs text-slate-400">{order.customer_email}</p>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 text-xs whitespace-nowrap">
                          {formatDate(order.created_at)}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 text-xs max-w-[200px] truncate">
                          {order.product_names || "—"}
                        </td>
                        <td className="px-5 py-3.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(order.total_amount)}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 uppercase">
                            {order.payment_method === "gcash" ? (
                              <CreditCardIcon className="w-3.5 h-3.5 text-blue-500" />
                            ) : (
                              <BuildingBankIcon className="w-3.5 h-3.5 text-slate-400" />
                            )}
                            {order.payment_method}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <StatusBadge tone={statusCfg.tone}>{statusCfg.label}</StatusBadge>
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => viewOrderDetail(order)}
                              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition"
                            >
                              <EyeIcon className="w-3.5 h-3.5" />
                              View
                            </button>
                            {order.receipt_image && (
                              <button
                                type="button"
                                onClick={() => setShowReceipt(order)}
                                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-indigo-200 bg-indigo-50/70 text-xs font-medium text-indigo-700 hover:bg-indigo-100 transition"
                              >
                                <ReceiptIcon className="w-3.5 h-3.5" />
                                Receipt
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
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

      {/* ORDER DETAIL MODAL */}
      <Modal
        open={Boolean(showDetail && selectedOrder)}
        onClose={() => setShowDetail(false)}
        title={selectedOrder ? `Order ${selectedOrder.order_number}` : ""}
        subtitle={selectedOrder ? formatDate(selectedOrder.created_at) : ""}
        size="lg"
      >
        {selectedOrder && (
          <div className="space-y-5">
            {/* Customer Info */}
            <div className="bg-slate-50/80 border border-slate-200/70 rounded-xl p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                Customer Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                <div>
                  <span className="text-slate-500">Name:</span>{" "}
                  <span className="font-semibold text-slate-900">{selectedOrder.customer_name}</span>
                </div>
                <div>
                  <span className="text-slate-500">Email:</span>{" "}
                  <span className="font-medium text-slate-800">{selectedOrder.customer_email}</span>
                </div>
                <div>
                  <span className="text-slate-500">Contact:</span>{" "}
                  <span className="font-medium text-slate-800">
                    {selectedOrder.customer_contact || "—"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Payment:</span>{" "}
                  <span className="font-semibold uppercase text-slate-800">
                    {selectedOrder.payment_method}
                  </span>
                </div>
              </div>
            </div>

            {selectedOrder.reference_number && (
              <div className="bg-blue-50/80 border border-blue-200/70 rounded-xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-blue-600 mb-1">
                  Reference Number
                </h3>
                <p className="text-sm font-mono font-semibold text-blue-900">
                  {selectedOrder.reference_number}
                </p>
              </div>
            )}

            {/* Status & Pickup Code */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Order Status
              </h3>
              <StatusBadge
                tone={STATUS_CONFIG[selectedOrder.order_status]?.tone || "slate"}
              >
                {STATUS_CONFIG[selectedOrder.order_status]?.label || selectedOrder.order_status}
              </StatusBadge>
              {selectedOrder.pickup_code && (
                <div className="mt-3 bg-indigo-50/70 rounded-xl p-4 border border-indigo-200/70">
                  <p className="text-xs font-semibold text-indigo-700 mb-1">Pickup Code</p>
                  <p className="text-2xl font-mono font-bold tracking-[0.28em] text-indigo-800">
                    {selectedOrder.pickup_code}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Show this to the customer when they collect their order.
                  </p>
                </div>
              )}
              {selectedOrder.verified_at && (
                <p className="text-xs text-slate-500 mt-2">
                  Verified: {formatDate(selectedOrder.verified_at)}
                </p>
              )}
            </div>

            {/* Items */}
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Order Items
              </h3>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="text-left px-3.5 py-2.5 text-xs font-semibold text-slate-500 uppercase">
                        Product
                      </th>
                      <th className="text-right px-3.5 py-2.5 text-xs font-semibold text-slate-500 uppercase">
                        Qty
                      </th>
                      <th className="text-right px-3.5 py-2.5 text-xs font-semibold text-slate-500 uppercase">
                        Price
                      </th>
                      <th className="text-right px-3.5 py-2.5 text-xs font-semibold text-slate-500 uppercase">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {(selectedOrder.items || []).map((item) => (
                      <tr key={item.id}>
                        <td className="px-3.5 py-2.5">
                          <p className="font-medium text-slate-900">{item.product_name}</p>
                          {item.barcode && (
                            <p className="text-xs text-slate-400 font-mono">
                              Barcode: {item.barcode}
                            </p>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-700">
                          {item.quantity}
                        </td>
                        <td className="px-3.5 py-2.5 text-right tabular-nums text-slate-700">
                          {formatCurrency(item.price)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                          {formatCurrency(item.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-slate-200">
                      <td colSpan={3} className="px-3.5 py-3 font-semibold text-right text-slate-700">
                        Total
                      </td>
                      <td className="px-3.5 py-3 text-right font-bold text-blue-600 tabular-nums">
                        {formatCurrency(selectedOrder.total_amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {selectedOrder.notes && (
              <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-700 mb-1">
                  Notes
                </h3>
                <p className="text-sm text-amber-900">{selectedOrder.notes}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2.5 pt-3 border-t border-slate-100">
              {selectedOrder.order_status === "pending_payment" ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: "verify",
                        orderId: selectedOrder.id,
                        source: selectedOrder.source,
                      })
                    }
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition"
                  >
                    <CheckIcon className="w-4 h-4" />
                    Verify Payment
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({
                        type: "reject",
                        orderId: selectedOrder.id,
                        source: selectedOrder.source,
                      })
                    }
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition"
                  >
                    <XIcon className="w-4 h-4" />
                    Reject Payment
                  </button>
                </>
              ) : (
                getNextStatuses(selectedOrder.order_status)
                  .filter((s) => s !== "rejected")
                  .map((nextStatus) => (
                    <button
                      key={nextStatus}
                      type="button"
                      onClick={() =>
                        setConfirmAction({
                          type: "status",
                          orderId: selectedOrder.id,
                          source: selectedOrder.source,
                          status: nextStatus,
                        })
                      }
                      className={uiBtnPrimary}
                    >
                      Mark as {STATUS_CONFIG[nextStatus]?.label}
                    </button>
                  ))
              )}
              <button
                type="button"
                onClick={() => setShowDetail(false)}
                className={`${uiBtnSecondary} ml-auto`}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* RECEIPT VIEWER */}
      <Modal
        open={Boolean(showReceipt)}
        onClose={() => setShowReceipt(null)}
        title="Payment Receipt"
        subtitle={showReceipt ? `Order ${showReceipt.order_number}` : ""}
        icon={ReceiptIcon}
        size="md"
      >
        {showReceipt && (
          <div>
            {receiptImageLoading ? (
              <p className="py-10 text-center text-sm text-slate-500">Loading receipt image...</p>
            ) : receiptImageUrl ? (
              <img
                src={receiptImageUrl}
                alt="Uploaded payment receipt"
                className="w-full rounded-xl border border-slate-200"
                onError={() =>
                  setReceiptImageError("The uploaded receipt image could not be displayed")
                }
              />
            ) : (
              <div className="py-10 text-center space-y-1">
                <p className="text-sm font-semibold text-rose-600">
                  {receiptImageError || "Receipt image unavailable"}
                </p>
                <p className="text-xs text-slate-400">
                  The receipt file could not be retrieved from the server.
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.type === "verify") {
            handleVerifyPayment(confirmAction.orderId, confirmAction.source);
          } else if (confirmAction.type === "reject") {
            handleRejectPayment(confirmAction.orderId, confirmAction.source);
          } else {
            handleStatusChange(confirmAction.orderId, confirmAction.status, confirmAction.source);
          }
        }}
        title="Confirm Action"
        message={
          confirmAction?.type === "verify"
            ? "Are you sure you want to verify this payment? This will mark the order as verified."
            : confirmAction?.type === "reject"
            ? "Are you sure you want to reject this payment? This action cannot be undone."
            : `Are you sure you want to change the status to "${STATUS_CONFIG[confirmAction?.status]?.label}"?`
        }
        confirmLabel={
          confirmAction?.type === "verify"
            ? "Verify Payment"
            : confirmAction?.type === "reject"
            ? "Reject"
            : "Confirm"
        }
        tone={confirmAction?.type === "reject" ? "danger" : "blue"}
      />
    </Layout>
  );
}
