import React, { useCallback, useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import Layout from "./Layout";
import { getDepartmentInfo } from "../utils/departmentUtils";
import { api, assetUrl, getToken } from "../lib/api";
import {
  BoxIcon,
  CartIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  TrashIcon,
  XIcon,
} from "../components/Icons";
import {
  Card,
  EmptyState,
  LoadingState,
  StatusBadge,
  ToastStack,
  uiBtnPrimary,
  uiSelectClass,
} from "../components/ui/Primitives";

const DEPARTMENTS = ["Students", "Teachers", "Personnel"];

const EMPTY_META_VALUES = new Set(["n/a", "na", "none", "null", "undefined", "-"]);

const cleanMetaValue = (value) => {
  const text = String(value ?? "").trim();
  return text && !EMPTY_META_VALUES.has(text.toLowerCase()) ? text : "";
};

const cleanDepartmentValue = (value) => {
  const text = cleanMetaValue(value);
  return text && text.toLowerCase() !== "general" ? text : "";
};

const formatReceiptItemLabel = (item) => {
  const rawDept = cleanDepartmentValue(item.department);
  const department = rawDept ? getDepartmentInfo(rawDept).label : null;
  const size = cleanMetaValue(item.size);
  const sizeLabel = size ? ` (${size})` : "";
  const deptLabel = department && department !== "General" ? ` (${department})` : "";
  return `${item.name}${sizeLabel}${deptLabel}`;
};

const formatCurrency = (value) =>
  `₱${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatCardPrice = (value) => {
  const num = Number(value || 0);
  const isWhole = Number.isInteger(num);
  return `₱${num.toLocaleString("en-US", {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const formatCompactCount = (n) => {
  const num = Number(n) || 0;
  if (num >= 10000) return `${Math.floor(num / 1000)}k+`;
  if (num >= 1000) {
    const k = (num / 1000).toFixed(1).replace(/\.0$/, "");
    return `${k}k`;
  }
  return String(num);
};

export default function Dashboard() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [categories, setCategories] = useState([]);
  const [checkoutItems, setCheckoutItems] = useState({});
  const [total, setTotal] = useState(0);
  const [cash, setCash] = useState("");
  const [change, setChange] = useState(0);
  const [receiptId, setReceiptId] = useState(null);
  const [receiptItems, setReceiptItems] = useState([]);
  const [receiptTotal, setReceiptTotal] = useState(0);
  const [receiptCash, setReceiptCash] = useState("");
  const [receiptChange, setReceiptChange] = useState(0);
  const [receiptCustomerName, setReceiptCustomerName] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [showReceipt, setShowReceipt] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [checkoutDepartment, setCheckoutDepartment] = useState("Students");
  const [notifications, setNotifications] = useState([]);
  const barcodeRef = useRef("");
  const scanLock = useRef(false);
  const lowStockAlertedRef = useRef(new Set());

  useEffect(() => {
    if (!getToken()) navigate("/");
  }, [navigate]);

  useEffect(() => {
    const cashNum = Number(cash);
    if (!cash || isNaN(cashNum)) {
      setChange(0);
      return;
    }
    setChange(cashNum - total);
  }, [cash, total]);

  useEffect(() => {
    const newTotal = Object.values(checkoutItems).reduce(
      (sum, item) => sum + item.price * item.qty,
      0
    );
    setTotal(newTotal);
  }, [checkoutItems]);

  const loadProducts = useCallback(async () => {
    try {
      const data = await api.get("/products");
      if (data.success) setProducts(data.products || []);
    } catch (err) {
      console.error("Failed to load products", err);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const data = await api.get("/categories");
      if (data.success && Array.isArray(data.categories)) {
        const cats = Array.from(
          new Set(
            data.categories
              .map((c) => (typeof c === "string" ? c.trim() : c?.name?.toString().trim()))
              .filter(Boolean)
          )
        );
        if (cats.length > 0) {
          setCategories(cats);
          return;
        }
      }
    } catch (err) {
      console.error("Failed to load categories", err);
    }
  }, []);

  useEffect(() => {
    loadProducts();
    loadCategories();
  }, [loadProducts, loadCategories]);

  const addNotification = useCallback((message, type = "info") => {
    const id = crypto.randomUUID();
    setNotifications((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    }, 5000);
  }, []);

  useEffect(() => {
    if (!products.length) return;
    const lowStockItems = products.filter((product) => {
      const threshold = Number(product.low_stock_threshold || 10);
      const stockVal = Number(product.stock || 0);
      return stockVal <= threshold && stockVal > 0;
    });
    lowStockItems.forEach((product) => {
      const key = `${product.id}-${product.stock}`;
      if (lowStockAlertedRef.current.has(key)) return;
      lowStockAlertedRef.current.add(key);
      addNotification(`${product.name} is low stock (${product.stock} left)`, "info");
    });
  }, [products, addNotification]);

  useEffect(() => {
    if (categories.length === 0 && products.length > 0) {
      const derived = Array.from(
        new Set(products.map((p) => p.category?.toString().trim()).filter(Boolean))
      );
      setCategories(derived);
    }
  }, [categories.length, products]);

  const handleBarcodeScan = useCallback(
    (code) => {
      if (scanLock.current) return;
      scanLock.current = true;
      setTimeout(() => {
        scanLock.current = false;
      }, 300);

      const product = products.find((p) => String(p.barcode) === String(code));
      if (!product) return addNotification("Product not found", "error");
      if (!product.stock || product.stock <= 0) return addNotification("Invalid stocks", "error");

      setCheckoutItems((prev) => {
        const existing = prev[product.id];
        const currentQty = existing ? existing.qty : 0;

        if (currentQty >= product.stock) {
          addNotification("Out of stock", "error");
          return prev;
        }

        return {
          ...prev,
          [product.id]: existing
            ? { ...existing, qty: existing.qty + 1 }
            : {
                id: product.id,
                name: product.name,
                price: Number(product.price),
                size: cleanMetaValue(product.size) || null,
                department: cleanDepartmentValue(product.department),
                barcode: product.barcode,
                qty: 1,
              },
        };
      });
    },
    [products, addNotification]
  );

  const removeFromCheckout = (id) => {
    setCheckoutItems((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const decreaseQuantity = (id) => {
    setCheckoutItems((prev) => {
      const item = prev[id];
      if (!item) return prev;
      if (item.qty <= 1) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      return { ...prev, [id]: { ...item, qty: item.qty - 1 } };
    });
  };

  const increaseQuantity = (id) => {
    setCheckoutItems((prev) => {
      const item = prev[id];
      if (!item) return prev;
      const product = products.find((p) => String(p.id) === String(id));
      const max = product ? Number(product.stock || 0) : Infinity;
      if (item.qty >= max) {
        addNotification("Out of stock", "error");
        return prev;
      }
      return { ...prev, [id]: { ...item, qty: item.qty + 1 } };
    });
  };

  const setQuantity = (id, value) => {
    setCheckoutItems((prev) => {
      const item = prev[id];
      if (!item) return prev;
      let qty = Number(value) || 0;
      if (qty < 1) qty = 1;
      const product = products.find((p) => String(p.id) === String(id));
      const max = product ? Number(product.stock || 0) : Infinity;
      if (qty > max) {
        addNotification(`Only ${max} available`, "error");
        qty = max;
      }
      return { ...prev, [id]: { ...item, qty } };
    });
  };

  const handlePay = async () => {
    if (!Object.keys(checkoutItems).length) return addNotification("Checkout empty", "error");
    const cashNum = Number(cash);
    if (cashNum < total) return addNotification("Insufficient cash", "error");

    try {
      const items = Object.values(checkoutItems).map((item) => ({
        barcode: item.barcode,
        quantity: item.qty,
      }));

      const data = await api.post("/products/checkout", {
        items,
        customerName: customerName.trim() || null,
        checkoutDepartment,
      });

      if (!data.success) return addNotification(data.message || "Payment failed", "error");

      setReceiptId(data.receiptId);
      setReceiptItems(Object.values(checkoutItems));
      setReceiptTotal(total);
      setReceiptCash(cashNum);
      setReceiptChange(cashNum - total);
      setReceiptCustomerName(customerName.trim());
      setShowReceipt(true);

      setCheckoutItems({});
      setTotal(0);
      setCash("");
      setChange(0);
      setCustomerName("");

      loadProducts();
      addNotification("Sale completed successfully!", "success");
    } catch (err) {
      console.error(err);
      addNotification(err?.message || "Error processing payment", "error");
    }
  };

  const handlePrintReceipt = useCallback(() => {
    const date = new Date().toLocaleString();
    const itemsHtml = receiptItems
      .map(
        (item) =>
          `<p>${formatReceiptItemLabel(item)} x${item.qty} - ₱${(item.price * item.qty).toFixed(2)}</p>`
      )
      .join("");

    const w = window.open("", "_blank");
    if (!w) {
      return addNotification("Failed to open print window. Check pop-up blocker settings.", "error");
    }

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Receipt #${receiptId}</title>
        <style>
          body { font-family: 'Courier New', Courier, monospace; padding: 20px; max-width: 400px; margin: 0 auto; color: #000; }
          h2 { text-align: center; margin-bottom: 10px; }
          .center { text-align: center; }
          .divider { border-top: 1px dashed #000; margin: 10px 0; }
          h3 { margin: 10px 0 5px 0; }
          p { margin: 3px 0; }
          .total { font-weight: bold; font-size: 16px; margin-top: 10px; }
          .thank-you { text-align: center; margin-top: 20px; font-size: 12px; }
        </style>
      </head>
      <body>
        <h2>LCCB Bookstore</h2>
        <p class="center">La Consolacion College Bacolod</p>
        <div class="divider"></div>
        <p class="center"><strong>Receipt #${receiptId}</strong></p>
        <p class="center">${date}</p>
        ${receiptCustomerName ? `<p class="center">Customer: <strong>${receiptCustomerName}</strong></p>` : ""}
        <div class="divider"></div>
        <h3>Items:</h3>
        ${itemsHtml}
        <div class="divider"></div>
        <div class="total">
          Total: ₱${receiptTotal.toFixed(2)}<br>
          Paid: ₱${receiptCash.toFixed(2)}<br>
          Change: ₱${receiptChange.toFixed(2)}
        </div>
        <div class="thank-you">
          <p>Thank you for your purchase!</p>
          <p>Please come again</p>
        </div>
      </body>
      </html>
    `;

    w.document.write(html);
    w.document.close();

    setTimeout(() => {
      w.focus();
      w.print();
      setTimeout(() => {
        setShowReceipt(false);
      }, 100);
    }, 250);
  }, [
    receiptItems,
    receiptTotal,
    receiptCustomerName,
    receiptCash,
    receiptChange,
    receiptId,
    addNotification,
  ]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (["INPUT", "SELECT", "TEXTAREA"].includes(e.target.tagName)) return;

      if (e.key === "Enter") {
        const code = barcodeRef.current.trim();
        if (code) handleBarcodeScan(code);
        barcodeRef.current = "";
      } else if (/\d/.test(e.key)) {
        barcodeRef.current += e.key;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleBarcodeScan]);

  useEffect(() => {
    if (showReceipt) {
      const timer = setTimeout(() => {
        handlePrintReceipt();
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [showReceipt, handlePrintReceipt]);

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (p.name && String(p.name).toLowerCase().includes(q)) ||
      (p.barcode && String(p.barcode).toLowerCase().includes(q));
    const matchCategory = categoryFilter
      ? String(p.category).trim() === String(categoryFilter).trim()
      : true;
    return matchSearch && matchCategory;
  });

  const cartEntries = Object.values(checkoutItems);
  const cartUnitCount = cartEntries.reduce((sum, item) => sum + item.qty, 0);
  const cashEntered = cash !== "" && !isNaN(Number(cash));
  const insufficientCash = cashEntered && Number(cash) < total;

  return (
    <Layout title="POS Terminal">
      <ToastStack
        items={notifications}
        onDismiss={(id) => setNotifications((prev) => prev.filter((item) => item.id !== id))}
      />

      <div className="w-full flex flex-col lg:flex-row flex-1 lg:h-full min-h-0 p-4 sm:p-5 gap-4 max-w-[1600px] mx-auto lg:overflow-hidden">
        {/* PRODUCT CATALOG */}
        <Card className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-3 shrink-0">
            <div className="relative flex-1 min-w-[200px]">
              <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                placeholder="Search products or scan barcode..."
                className="w-full h-10 pl-10 pr-9 bg-slate-50/70 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition"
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

            <select
              className={uiSelectClass}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <span className="hidden sm:inline-flex text-xs font-medium text-slate-400 tabular-nums px-1">
              {filtered.length} item{filtered.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {loadingProducts ? (
              <LoadingState label="Loading product catalog..." variant="catalog" />
            ) : filtered.length === 0 ? (
              <EmptyState
                icon={BoxIcon}
                title="No products found"
                description="Try clearing your search or selecting another category."
                className="py-16"
              />
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {filtered.map((p) => {
                  const stockNum = Number(p.stock) || 0;
                  const thresholdNum = Number(p.low_stock_threshold || 10);
                  const outOfStock = stockNum <= 0;
                  const lowStock = stockNum > 0 && stockNum <= thresholdNum;
                  const sizeLabel = cleanMetaValue(p.size);
                  const deptLabel = cleanDepartmentValue(p.department);
                  const catLabel = cleanMetaValue(p.category);
                  const inCartQty = checkoutItems[p.id]?.qty || 0;

                  return (
                    <div
                      key={p.id}
                      onClick={() => !outOfStock && handleBarcodeScan(p.barcode)}
                      role={outOfStock ? undefined : "button"}
                      tabIndex={outOfStock ? -1 : 0}
                      onKeyDown={(e) => {
                        if (!outOfStock && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          handleBarcodeScan(p.barcode);
                        }
                      }}
                      className={`group relative bg-white border rounded-2xl overflow-hidden transition-all duration-150 flex flex-col ${
                        outOfStock
                          ? "border-slate-200/70 opacity-65 cursor-not-allowed"
                          : inCartQty > 0
                          ? "border-blue-500 ring-2 ring-blue-500/15 shadow-sm cursor-pointer"
                          : "border-slate-200/80 hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5 cursor-pointer"
                      }`}
                    >
                      {/* IMAGE HEADER */}
                      <div className="relative bg-gradient-to-b from-slate-50/60 to-slate-100/70 border-b border-slate-100 flex h-32 items-center justify-center overflow-hidden p-3">
                        {p.image ? (
                          <img
                            src={assetUrl(p.image)}
                            alt={p.name}
                            className="h-full w-full object-contain drop-shadow-2xs group-hover:scale-105 transition-transform duration-200"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-2xl bg-white/90 border border-slate-200/60 shadow-2xs flex items-center justify-center text-slate-300">
                            <BoxIcon className="w-6 h-6" />
                          </div>
                        )}

                        {/* Top-left: Compact in-cart quantity pill */}
                        {inCartQty > 0 && (
                          <span
                            title={`${inCartQty} in cart`}
                            className="absolute top-2 left-2 inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-blue-600 text-white text-[11px] font-bold tabular-nums shadow-sm ring-2 ring-white"
                          >
                            &times;{inCartQty}
                          </span>
                        )}

                        {/* Top-right: Stock status badge (only when Sold Out or Low Stock, or compact count) */}
                        {outOfStock ? (
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold uppercase tracking-wide shadow-2xs">
                            Sold Out
                          </span>
                        ) : lowStock ? (
                          <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-amber-500 text-white text-[10px] font-bold uppercase tracking-wide shadow-2xs tabular-nums">
                            {stockNum} left
                          </span>
                        ) : (
                          <span
                            title={`${stockNum.toLocaleString()} in stock`}
                            className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-white/90 backdrop-blur-xs border border-slate-200/80 text-slate-500 text-[10px] font-semibold tabular-nums shadow-2xs"
                          >
                            {formatCompactCount(stockNum)} stock
                          </span>
                        )}
                      </div>

                      {/* CARD BODY */}
                      <div className="flex flex-col flex-1 p-3.5 justify-between gap-2.5">
                        <div className="space-y-1.5">
                          <h3
                            className="text-xs sm:text-[13px] font-semibold text-slate-900 leading-snug line-clamp-2 min-h-[2.25rem]"
                            title={p.name}
                          >
                            {p.name}
                          </h3>

                          <div className="flex flex-wrap items-center gap-1 min-h-[1.25rem]">
                            {sizeLabel && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                {sizeLabel}
                              </span>
                            )}
                            {deptLabel && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 text-[10px] font-semibold">
                                {deptLabel}
                              </span>
                            )}
                            {!sizeLabel && !deptLabel && catLabel && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100/80 text-slate-500 text-[10px] font-medium truncate max-w-full">
                                {catLabel}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* PRICE & ACTION FOOTER */}
                        <div className="flex items-center justify-between gap-1.5 pt-2.5 border-t border-slate-100">
                          <p
                            className="text-sm font-bold text-slate-900 tabular-nums tracking-tight truncate min-w-0"
                            title={formatCurrency(p.price)}
                          >
                            {formatCardPrice(p.price)}
                          </p>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleBarcodeScan(p.barcode);
                            }}
                            disabled={outOfStock}
                            className={`inline-flex items-center justify-center gap-1 h-7 px-2.5 rounded-lg text-xs font-semibold transition shrink-0 ${
                              outOfStock
                                ? "bg-slate-100 text-slate-400 cursor-not-allowed"
                                : "bg-blue-600 text-white hover:bg-blue-700 shadow-2xs active:scale-95"
                            }`}
                          >
                            {!outOfStock && <PlusIcon className="w-3 h-3" />}
                            {outOfStock ? "Out" : "Add"}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Card>

        {/* CHECKOUT REGISTER */}
        <Card className="w-full lg:w-[400px] shrink-0 flex flex-col lg:h-full min-h-0 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <h2 className="font-bold text-base text-slate-900">Checkout</h2>
              {cartUnitCount > 0 && (
                <StatusBadge tone="blue" className="tabular-nums">
                  {cartUnitCount} item{cartUnitCount === 1 ? "" : "s"}
                </StatusBadge>
              )}
            </div>
            {cartEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setCheckoutItems({})}
                className="text-xs font-medium text-slate-400 hover:text-rose-600 transition"
              >
                Clear cart
              </button>
            )}
          </div>

          {/* CART ITEMS */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2 bg-slate-50/60">
            {cartEntries.length === 0 ? (
              <EmptyState
                icon={CartIcon}
                title="Cart is empty"
                description="Scan a barcode or click Add on any product."
                className="py-6"
              />
            ) : (
              cartEntries.map((item) => {
                const itemSize = cleanMetaValue(item.size);
                const itemDept = cleanDepartmentValue(item.department);
                return (
                <div
                  key={item.id}
                  className="bg-white rounded-xl border border-slate-200/80 p-3 flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm leading-snug text-slate-900 line-clamp-2">
                        {item.name}
                      </p>
                      {(itemSize || itemDept) && (
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                          {itemSize ? `Size: ${itemSize}` : ""}
                          {itemSize && itemDept ? " · " : ""}
                          {itemDept}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFromCheckout(item.id)}
                      className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                      title="Remove item"
                      aria-label={`Remove ${item.name}`}
                    >
                      <TrashIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                      <button
                        type="button"
                        onClick={() => decreaseQuantity(item.id)}
                        className="w-7 h-7 flex items-center justify-center rounded-md bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold shadow-2xs transition"
                        title="Decrease"
                      >
                        &minus;
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={item.qty}
                        onChange={(e) => setQuantity(item.id, e.target.value)}
                        onKeyDown={(e) => e.stopPropagation()}
                        className="w-10 h-7 text-center bg-transparent text-xs font-bold text-slate-900 outline-none tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => increaseQuantity(item.id)}
                        className="w-7 h-7 flex items-center justify-center rounded-md bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold shadow-2xs transition"
                        title="Increase"
                      >
                        +
                      </button>
                    </div>

                    <div className="text-right font-bold text-sm text-emerald-600 tabular-nums">
                      {formatCurrency(item.price * item.qty)}
                    </div>
                  </div>
                </div>
                );
              })
            )}
          </div>

          {/* PAYMENT FOOTER */}
          <div className="border-t border-slate-100 p-3.5 pb-4 space-y-2.5 bg-white shrink-0 overflow-y-auto">
            <div className="flex justify-between items-center rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Subtotal
              </span>
              <span className="text-lg font-bold text-slate-900 tabular-nums">
                {formatCurrency(total)}
              </span>
            </div>

            <div>
              <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                Buyer Type
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                {DEPARTMENTS.map((dept) => (
                  <button
                    key={dept}
                    type="button"
                    onClick={() => setCheckoutDepartment(dept)}
                    className={`h-7 rounded-lg text-xs font-semibold transition ${
                      checkoutDepartment === dept
                        ? "bg-white text-blue-700 shadow-xs"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {dept}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Customer
                </label>
                <input
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  placeholder="Optional"
                  className="w-full h-9 px-3 bg-slate-50/80 border border-slate-200 rounded-xl text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1">
                  Cash Tendered
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                    ₱
                  </span>
                  <input
                    type="number"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="0.00"
                    className="w-full h-9 pl-7 pr-3 bg-slate-50/80 border border-slate-200 rounded-xl text-xs sm:text-sm font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                    value={cash}
                    onChange={(e) => setCash(e.target.value)}
                    onKeyDown={(e) => e.stopPropagation()}
                  />
                </div>
              </div>
            </div>

            <div
              className={`rounded-xl px-3 py-2 border flex items-center justify-between ${
                insufficientCash
                  ? "bg-rose-50 border-rose-200"
                  : cashEntered && total > 0
                  ? "bg-emerald-50 border-emerald-200"
                  : "bg-slate-50 border-slate-200/70"
              }`}
            >
              <span
                className={`text-xs font-semibold uppercase tracking-wider ${
                  insufficientCash
                    ? "text-rose-600"
                    : cashEntered && total > 0
                    ? "text-emerald-700"
                    : "text-slate-500"
                }`}
              >
                {insufficientCash ? "Balance Due" : "Change"}
              </span>
              <span
                className={`text-base font-bold tabular-nums ${
                  insufficientCash
                    ? "text-rose-700"
                    : cashEntered && total > 0
                    ? "text-emerald-700"
                    : "text-slate-800"
                }`}
              >
                {formatCurrency(change)}
              </span>
            </div>

            <button
              type="button"
              onClick={handlePay}
              className={`${uiBtnPrimary} w-full h-10 text-sm shrink-0`}
            >
              Complete Sale {total > 0 ? `· ${formatCurrency(total)}` : ""}
            </button>

            {showReceipt && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-bold text-sm text-slate-900">Receipt #{receiptId}</p>
                  <button
                    type="button"
                    onClick={() => setShowReceipt(false)}
                    className="text-slate-400 hover:text-slate-600 p-0.5"
                    aria-label="Close receipt preview"
                  >
                    <XIcon className="w-4 h-4" />
                  </button>
                </div>

                {receiptCustomerName && (
                  <p className="text-xs text-slate-600 font-medium">
                    Customer: {receiptCustomerName}
                  </p>
                )}

                <div className="space-y-1 py-2 border-y border-slate-200/80 text-xs text-slate-700">
                  {receiptItems.map((item, i) => (
                    <div key={i} className="flex justify-between gap-2">
                      <span className="truncate">
                        {formatReceiptItemLabel(item)} &times; {item.qty}
                      </span>
                      <span className="font-semibold tabular-nums shrink-0">
                        {formatCurrency(item.price * item.qty)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 text-xs font-medium text-slate-700 tabular-nums">
                  <div className="flex justify-between">
                    <span>Total</span>
                    <span>{formatCurrency(receiptTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Paid</span>
                    <span>{formatCurrency(receiptCash)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 font-bold text-sm pt-1">
                    <span>Change</span>
                    <span>{formatCurrency(receiptChange)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handlePrintReceipt}
                  className="w-full h-9 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition mt-1"
                >
                  <PrinterIcon className="w-3.5 h-3.5" />
                  Print Receipt
                </button>
              </div>
            )}
          </div>
        </Card>
      </div>
    </Layout>
  );
}
