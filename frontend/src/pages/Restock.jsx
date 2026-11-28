import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Layout from "./Layout";
import { api, assetUrl } from "../lib/api";
import { BarcodeIcon, BoxIcon } from "../components/Icons";
import { Card, PageHeader, StatusBadge, uiBtnPrimary, uiBtnSecondary } from "../components/ui/Primitives";

const peso = (value) =>
  `₱${Number(value || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const stockTone = (stock, threshold = 10) => {
  if (!stock || stock <= 0) return { label: "Out of stock", tone: "rose" };
  if (stock <= threshold) return { label: "Low stock", tone: "amber" };
  return { label: "In stock", tone: "emerald" };
};

const formatWhen = (value) => {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

function SectionCard({ title, subtitle, action, children, className = "" }) {
  return (
    <Card className={className}>
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs sm:text-sm text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </Card>
  );
}

function Field({ label, htmlFor, required, error, hint, children }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="ml-1 text-rose-600">*</span>}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-rose-600">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-slate-500">{hint}</p>
      ) : null}
    </div>
  );
}

const controlClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50 disabled:text-slate-500";

export default function Restock() {
  const barcodeRef = useRef(null);
  const quantityRef = useRef(null);

  const [barcode, setBarcode] = useState("");
  const [loadingProduct, setLoadingProduct] = useState(false);
  const [product, setProduct] = useState(null);
  const [lookupError, setLookupError] = useState("");

  const [target, setTarget] = useState("physical"); // 'physical' | 'online' | 'split'
  const [quantity, setQuantity] = useState("1");
  const [onlineQuantity, setOnlineQuantity] = useState("1");
  const [supplier, setSupplier] = useState("");
  const [costPrice, setCostPrice] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [success, setSuccess] = useState(null);

  const [restocks, setRestocks] = useState([]);
  const [loadingRestocks, setLoadingRestocks] = useState(true);
  const [restocksError, setRestocksError] = useState("");
  const [suppliers, setSuppliers] = useState([]);

  const loadRestocks = useCallback(async () => {
    try {
      const data = await api.get("/products/restocks");
      setRestocks(Array.isArray(data.restocks) ? data.restocks : []);
      setRestocksError("");
    } catch (error) {
      setRestocksError(error.message || "Could not load restock history");
    } finally {
      setLoadingRestocks(false);
    }
  }, []);

  const loadSuppliers = useCallback(async () => {
    try {
      const data = await api.get("/products/suppliers");
      setSuppliers(Array.isArray(data.suppliers) ? data.suppliers : []);
    } catch {
      setSuppliers([]);
    }
  }, []);

  useEffect(() => {
    barcodeRef.current?.focus();
    loadRestocks();
    loadSuppliers();
  }, [loadRestocks, loadSuppliers]);

  const parsedQuantity = Number(quantity);
  const parsedOnlineQty = Number(onlineQuantity);
  const addPhysical = target === "online" ? 0 : Number.isInteger(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : 0;
  const addOnline =
    target === "physical"
      ? 0
      : target === "online"
        ? Number.isInteger(parsedQuantity) && parsedQuantity > 0
          ? parsedQuantity
          : 0
        : Number.isInteger(parsedOnlineQty) && parsedOnlineQty > 0
          ? parsedOnlineQty
          : 0;

  const quantityValid = addPhysical + addOnline > 0;
  const supplierValid = supplier.trim().length > 0;
  const projectedPhysical = product ? Number(product.stock || 0) + addPhysical : 0;
  const projectedOnline = product ? Number(product.online_stock || 0) + addOnline : 0;

  const handleBarcodeSearch = useCallback(async () => {
    const code = barcode.trim();
    if (!code) return;

    setLoadingProduct(true);
    setLookupError("");
    setProduct(null);
    setSuccess(null);
    setFormError("");

    try {
      const data = await api.get(`/products/barcode/${encodeURIComponent(code)}`);
      if (!data.success) {
        setLookupError(data.message || "Product not found");
        return;
      }
      setProduct(data.product);
    } catch (error) {
      setLookupError(error.message || "Failed to load product");
    } finally {
      setLoadingProduct(false);
    }
  }, [barcode]);

  const adjustQuantity = (delta) => {
    setQuantity((prev) => {
      const next = (Number(prev) || 0) + delta;
      return String(Math.max(1, next));
    });
  };

  const resetForm = () => {
    setBarcode("");
    setQuantity("1");
    setOnlineQuantity("1");
    setSupplier("");
    setCostPrice("");
    setNotes("");
    setProduct(null);
  };

  const printReceipt = (receiptData, receiptWindow) => {
    if (!receiptWindow) return false;

    const { product: item, addPhysical: physAdded, addOnline: onlAdded, supplier: vendor, costPrice: cost, notes: memo } = receiptData;
    const today = new Date().toLocaleString();
    const escapeHtml = (value) =>
      String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    const content = `
      <html>
        <head>
          <title>Restock Receipt</title>
          <style>
            body { font-family: "Segoe UI", Arial, sans-serif; margin: 0; padding: 24px 20px; color: #111827; background: #fff; }
            .receipt { width: 100%; max-width: 360px; margin: 0 auto; border: 1px solid #d1d5db; border-radius: 10px; padding: 18px 16px; }
            .title { text-align: center; font-size: 20px; font-weight: 700; margin: 0 0 6px; letter-spacing: 0.03em; }
            .subtitle { text-align: center; font-size: 12px; color: #6b7280; margin-bottom: 12px; }
            .divider { border-top: 1px dashed #9ca3af; margin: 10px 0; }
            .row { display: flex; justify-content: space-between; gap: 12px; margin: 6px 0; font-size: 13px; }
            .label { color: #4b5563; }
            .value { font-weight: 600; text-align: right; }
            .notes { margin-top: 8px; padding: 8px; background: #f9fafb; border-radius: 6px; font-size: 12px; color: #374151; white-space: pre-wrap; }
            .footer { margin-top: 12px; text-align: center; font-size: 11px; color: #6b7280; }
            @media print { body { padding: 0; } .receipt { border: none; padding: 0; } }
          </style>
        </head>
        <body>
          <div class="receipt">
            <h2 class="title">Restock Receipt</h2>
            <p class="subtitle">LCCB Bookstore Inventory Record</p>
            <div class="row"><span class="label">Product</span><span class="value">${escapeHtml(item.name)}</span></div>
            <div class="row"><span class="label">Barcode</span><span class="value">${escapeHtml(item.barcode)}</span></div>
            <div class="row"><span class="label">Physical Added</span><span class="value">+${escapeHtml(physAdded)}</span></div>
            <div class="row"><span class="label">Online Added</span><span class="value">+${escapeHtml(onlAdded)}</span></div>
            <div class="row"><span class="label">Supplier</span><span class="value">${escapeHtml(vendor || "N/A")}</span></div>
            <div class="row"><span class="label">Cost Price</span><span class="value">${cost ? peso(cost) : "N/A"}</span></div>
            <div class="row"><span class="label">Physical After</span><span class="value">${escapeHtml(Number(item.stock || 0) + Number(physAdded))}</span></div>
            <div class="row"><span class="label">Online After</span><span class="value">${escapeHtml(Number(item.online_stock || 0) + Number(onlAdded))}</span></div>
            <div class="divider"></div>
            ${memo ? `<div class="notes">${escapeHtml(memo)}</div>` : ""}
            <div class="footer">${escapeHtml(today)}</div>
          </div>
        </body>
      </html>
    `;

    receiptWindow.document.write(content);
    receiptWindow.document.close();
    receiptWindow.focus();
    receiptWindow.print();
    return true;
  };

  const handleRestock = async () => {
    if (submitting) return;
    if (!product) {
      setFormError("Scan a product before confirming a restock.");
      barcodeRef.current?.focus();
      return;
    }
    if (!quantityValid) {
      setFormError("Enter a whole number greater than zero for the quantity.");
      quantityRef.current?.focus();
      return;
    }
    if (!supplierValid) {
      setFormError("Supplier is required.");
      return;
    }

    setSubmitting(true);
    setFormError("");
    setSuccess(null);

    const receiptData = {
      product,
      addPhysical,
      addOnline,
      supplier: supplier.trim(),
      costPrice,
      notes,
    };

    const receiptWindow = window.open("", "_blank");
    if (receiptWindow) {
      receiptWindow.document.write("<title>Preparing restock receipt...</title>");
      receiptWindow.document.close();
    }

    try {
      const data = await api.post("/products/restock", {
        productId: product.id,
        amount: target === "online" ? addOnline : addPhysical,
        onlineAmount: addOnline,
        target,
        supplier: supplier.trim(),
        costPrice,
        notes,
      });

      if (!data.success) {
        throw new Error(data.message || "Failed to update stock");
      }

      const printed = printReceipt(receiptData, receiptWindow);
      resetForm();
      setSuccess({
        productName: receiptData.product.name,
        addedPhysical: addPhysical,
        addedOnline: addOnline,
        previousStock: Number(data.previousStock ?? receiptData.product.stock ?? 0),
        newStock: Number(data.newStock ?? 0),
        previousOnlineStock: Number(data.previousOnlineStock ?? receiptData.product.online_stock ?? 0),
        newOnlineStock: Number(data.newOnlineStock ?? 0),
        printed,
      });

      await loadRestocks();
      await loadSuppliers();
      barcodeRef.current?.focus();
    } catch (error) {
      receiptWindow?.close();
      setFormError(error.message || "Failed to restock");
    } finally {
      setSubmitting(false);
    }
  };

  const stats = useMemo(() => {
    const units = restocks.reduce((sum, row) => sum + Number(row.quantity_added || 0), 0);
    const supplierNames = new Set(
      restocks.map((row) => String(row.supplier || "").trim()).filter(Boolean)
    );
    return { units, suppliers: supplierNames.size, count: restocks.length };
  }, [restocks]);

  const tone = product ? stockTone(Number(product.stock || 0), Number(product.low_stock_threshold || 10)) : null;

  return (
    <Layout title="Restock">
      <div className="p-4 sm:p-6 space-y-5 max-w-[1400px] mx-auto">
        <PageHeader
          title="Restock"
          subtitle="Scan a barcode, allocate units to Physical Bookstore or Online Storefront stock, and record the delivery"
          actions={
            stats.count > 0 && (
              <div className="flex gap-2.5">
                <Card className="px-4 py-2 text-center">
                  <p className="text-lg font-bold leading-none text-slate-900 tabular-nums">
                    {stats.units.toLocaleString()}
                  </p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Units logged
                  </p>
                </Card>
                <Card className="px-4 py-2 text-center">
                  <p className="text-lg font-bold leading-none text-slate-900 tabular-nums">
                    {stats.suppliers}
                  </p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Suppliers
                  </p>
                </Card>
              </div>
            )
          }
        />

        {formError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <span className="font-bold">!</span>
            <p className="font-medium">{formError}</p>
          </div>
        )}
        {success && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <p className="font-medium">
              Restocked <span className="font-semibold">{success.productName}</span>
              {success.addedPhysical > 0 && (
                <span className="text-emerald-800 tabular-nums">
                  {" "}
                  &middot; Physical: {success.previousStock} &rarr; {success.newStock} (+{success.addedPhysical})
                </span>
              )}
              {success.addedOnline > 0 && (
                <span className="text-indigo-800 tabular-nums">
                  {" "}
                  &middot; Online: {success.previousOnlineStock} &rarr; {success.newOnlineStock} (+{success.addedOnline})
                </span>
              )}
            </p>
            {!success.printed && (
              <p className="text-xs font-medium text-amber-700">
                Allow pop-ups for this site to print receipts automatically.
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Main column */}
          <div className="space-y-5 lg:col-span-2">
            <SectionCard
              title="Scan barcode"
              subtitle="Use a scanner or type the code, then press Enter"
            >
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <div className="relative flex-1">
                  <input
                    ref={barcodeRef}
                    id="restock-barcode"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleBarcodeSearch();
                      }
                    }}
                    placeholder="Scan or enter barcode"
                    aria-label="Barcode"
                    autoComplete="off"
                    className={`${controlClass} pl-10 font-mono tracking-wide`}
                  />
                  <BarcodeIcon className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                </div>
                <button
                  type="button"
                  onClick={handleBarcodeSearch}
                  disabled={loadingProduct || !barcode.trim()}
                  className={`${uiBtnPrimary} px-5`}
                >
                  {loadingProduct ? "Searching..." : "Look up"}
                </button>
              </div>

              {lookupError && (
                <p className="mt-3 text-sm font-medium text-rose-600" role="alert">
                  {lookupError}
                </p>
              )}
            </SectionCard>

            <SectionCard title="Product" subtitle="Confirm you picked the right item">
              {loadingProduct ? (
                <div className="flex items-center justify-center gap-3 py-10 text-sm text-slate-500">
                  <div className="h-4 w-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
                  Loading product
                </div>
              ) : !product ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 ring-1 ring-slate-200">
                    <BoxIcon className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-slate-700">No product selected</p>
                  <p className="mt-1 text-xs text-slate-500">Scan a barcode to load product details.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-5 sm:flex-row">
                  {product.image ? (
                    <img
                      src={assetUrl(product.image)}
                      alt={product.name}
                      className="h-32 w-32 shrink-0 rounded-xl object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-400 ring-1 ring-slate-200">
                      <BoxIcon className="w-8 h-8" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="truncate text-lg font-semibold text-slate-900">{product.name}</h3>
                      <StatusBadge tone={tone.tone}>{tone.label}</StatusBadge>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2.5 text-sm">
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                          Category
                        </dt>
                        <dd className="mt-0.5 font-medium text-slate-800">
                          {product.category || "—"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                          Barcode
                        </dt>
                        <dd className="mt-0.5 font-mono text-sm text-slate-800">{product.barcode}</dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                          Selling price
                        </dt>
                        <dd className="mt-0.5 text-lg font-bold leading-none text-slate-900 tabular-nums">
                          {peso(product.price)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                          Physical Stock (POS)
                        </dt>
                        <dd className="mt-0.5 text-lg font-bold leading-none text-slate-900 tabular-nums">
                          {product.stock}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                          Online Stock (E-Com)
                        </dt>
                        <dd className="mt-0.5 text-lg font-bold leading-none text-indigo-600 tabular-nums">
                          {product.online_stock ?? 0}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs font-medium uppercase tracking-wider text-slate-400">
                          Damaged Units
                        </dt>
                        <dd className="mt-0.5 text-lg font-bold leading-none text-rose-600 tabular-nums">
                          {product.damaged_stock ?? 0}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              )}
            </SectionCard>

            <SectionCard
              title="Delivery & Stock Allocation"
              subtitle="Choose whether to allocate incoming units to Physical Bookstore Stock, Online Stock, or both"
            >
              <div className="mb-4">
                <span className="block text-sm font-medium text-slate-700 mb-2">
                  Inventory Pool Destination
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { key: "physical", label: "Physical Store Stock", desc: "Walk-in POS sales" },
                    { key: "online", label: "Online Storefront Stock", desc: "E-commerce pre-orders" },
                    { key: "split", label: "Split Allocation", desc: "Add to both pools" },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setTarget(opt.key)}
                      className={`p-3 rounded-xl border text-left transition ${
                        target === opt.key
                          ? "border-blue-600 bg-blue-50/60 ring-1 ring-blue-600"
                          : "border-slate-200 bg-white hover:bg-slate-50"
                      }`}
                    >
                      <p className="text-sm font-semibold text-slate-900">{opt.label}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field
                  label={
                    target === "online"
                      ? "Online Quantity to Add"
                      : "Physical Quantity to Add"
                  }
                  htmlFor="restock-quantity"
                  required
                >
                  <div className="flex items-stretch gap-2">
                    <button
                      type="button"
                      onClick={() => adjustQuantity(-1)}
                      disabled={!product || submitting}
                      aria-label="Decrease quantity"
                      className="flex w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-base font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      &minus;
                    </button>
                    <input
                      ref={quantityRef}
                      id="restock-quantity"
                      type="number"
                      min="1"
                      step="1"
                      disabled={!product}
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      className={`${controlClass} text-center text-base font-semibold tabular-nums`}
                    />
                    <button
                      type="button"
                      onClick={() => adjustQuantity(1)}
                      disabled={!product || submitting}
                      aria-label="Increase quantity"
                      className="flex w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-base font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </Field>

                {target === "split" && (
                  <Field
                    label="Online Quantity to Add"
                    htmlFor="restock-online-quantity"
                    required
                  >
                    <input
                      id="restock-online-quantity"
                      type="number"
                      min="1"
                      step="1"
                      disabled={!product}
                      value={onlineQuantity}
                      onChange={(e) => setOnlineQuantity(e.target.value)}
                      className={`${controlClass} text-center text-base font-semibold tabular-nums`}
                    />
                  </Field>
                )}

                <Field
                  label="Supplier"
                  htmlFor="restock-supplier"
                  required
                  hint="Used on the printed receipt and in the audit trail"
                >
                  <input
                    id="restock-supplier"
                    type="text"
                    list="restock-supplier-options"
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    placeholder="e.g. National Book Store"
                    autoComplete="off"
                    className={controlClass}
                  />
                  <datalist id="restock-supplier-options">
                    {suppliers.map((entry) => (
                      <option key={entry.supplier} value={entry.supplier} />
                    ))}
                  </datalist>

                  {suppliers.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-slate-400">Recent:</span>
                      {suppliers.slice(0, 6).map((entry) => {
                        const name = String(entry.supplier || "").trim();
                        if (!name) return null;
                        const active = supplier.trim().toLowerCase() === name.toLowerCase();

                        return (
                          <button
                            key={name}
                            type="button"
                            onClick={() => setSupplier(name)}
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition ${
                              active
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                            }`}
                          >
                            {name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </Field>

                <Field label="Cost price" htmlFor="restock-cost" hint="Optional. Used for margin reporting.">
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">
                      &#8369;
                    </span>
                    <input
                      id="restock-cost"
                      type="number"
                      min="0"
                      step="0.01"
                      value={costPrice}
                      onChange={(e) => setCostPrice(e.target.value)}
                      placeholder="0.00"
                      className={`${controlClass} pl-8 tabular-nums`}
                    />
                  </div>
                </Field>

                <Field label="Notes" htmlFor="restock-notes" hint="Optional">
                  <textarea
                    id="restock-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Invoice number, condition, or batch details"
                    className={`${controlClass} resize-y`}
                  />
                </Field>
              </div>

              {product && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 border border-slate-200/80 text-sm">
                  <span className="text-slate-600">Projected Stock After Restock</span>
                  <div className="flex flex-wrap items-center gap-4 font-semibold tabular-nums">
                    <span>
                      Physical: {product.stock} &rarr;{" "}
                      <span className="text-blue-600">{projectedPhysical}</span>
                    </span>
                    <span>
                      Online: {product.online_stock ?? 0} &rarr;{" "}
                      <span className="text-indigo-600">{projectedOnline}</span>
                    </span>
                  </div>
                </div>
              )}

              <div className="mt-5 flex flex-col gap-2 sm:flex-row-reverse">
                <button
                  type="button"
                  onClick={handleRestock}
                  disabled={submitting || !product}
                  className={`${uiBtnPrimary} w-full sm:w-auto sm:min-w-44`}
                >
                  {submitting ? "Saving..." : "Confirm restock"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setFormError("");
                    setSuccess(null);
                    setLookupError("");
                    barcodeRef.current?.focus();
                  }}
                  disabled={submitting}
                  className={`${uiBtnSecondary} w-full sm:w-auto`}
                >
                  Clear
                </button>
              </div>
            </SectionCard>
          </div>

          {/* History column */}
          <SectionCard
            title="Recent restocks"
            subtitle={restocks.length > 0 ? `${restocks.length} most recent` : undefined}
            className="h-fit lg:sticky lg:top-6"
          >
            {loadingRestocks ? (
              <div className="flex items-center justify-center gap-3 py-8 text-sm text-slate-500">
                <div className="h-4 w-4 rounded-full border-2 border-blue-600 border-t-transparent animate-spin" />
                Loading history
              </div>
            ) : restocksError ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {restocksError}
              </div>
            ) : restocks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center">
                <p className="text-sm font-semibold text-slate-700">No restocks yet</p>
                <p className="mt-1 text-xs text-slate-500">Completed deliveries will appear here.</p>
              </div>
            ) : (
              <div className="max-h-[24rem] space-y-2.5 overflow-y-auto pr-1 lg:max-h-[calc(100vh-19rem)]">
                <ol className="space-y-2.5">
                  {restocks.map((row) => (
                    <li
                      key={row.id}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition hover:bg-white hover:border-slate-300"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <p className="text-sm font-semibold leading-snug text-slate-900">
                          {row.product_name || `Product #${row.product_id}`}
                        </p>
                        <StatusBadge tone="emerald" className="tabular-nums">
                          +{row.quantity_added}
                        </StatusBadge>
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        {row.supplier && (
                          <span className="font-medium text-slate-700">{row.supplier}</span>
                        )}
                        {Number(row.cost_price) > 0 && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span className="tabular-nums">{peso(row.cost_price)}</span>
                          </>
                        )}
                        {formatWhen(row.created_at) && (
                          <>
                            <span aria-hidden="true">&middot;</span>
                            <span>{formatWhen(row.created_at)}</span>
                          </>
                        )}
                      </div>

                      {row.notes && (
                        <p className="mt-1.5 text-xs text-slate-500">{row.notes}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </Layout>
  );
}
