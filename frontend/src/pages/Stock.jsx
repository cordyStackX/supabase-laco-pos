import React, { useEffect, useMemo, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import Layout from "./Layout";
import { api, assetUrl } from "../lib/api";
import {
  SearchIcon,
  ChevronDownIcon,
  PlusIcon,
  DotsVerticalIcon,
  ImageIcon,
  TrashIcon,
  BoxIcon,
  PackageIcon,
  FolderIcon,
  AlertTriangleIcon,
  XIcon,
} from "../components/Icons";
import {
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
  StatCard,
  StatusBadge,
  ToastStack,
  uiBtnPrimary,
  uiBtnSecondary,
  uiInputClass,
  uiSelectClass,
} from "../components/ui/Primitives";

const SIZE_OPTIONS = ["XS", "#20", "Small", "Medium", "Large", "XL", "2XL", "3XL", "4XL"];
const DEPARTMENT_OPTIONS = ["BSIT", "SHTM", "ARFIEN", "SSLATE"];
const DAMAGE_REASONS = [
  "Torn or Damaged Pages / Cover",
  "Stained or Defective Uniform",
  "Manufacturing Defect",
  "Water / Storage Damage",
  "Broken / Unsellable Item",
  "Other",
];

const EMPTY_PRODUCT = {
  name: "",
  category: "",
  price: "",
  barcode: "",
  stock: 10,
  online_stock: 10,
  low_stock_threshold: 10,
  max_order_quantity: 5,
  is_featured: false,
  size: "",
  department: "",
  imageFile: null,
  imagePreview: "",
};

const formatCurrency = (value) =>
  `₱${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function AddProductModal({
  open,
  values,
  categories,
  onChange,
  onOpenCategoryModal,
  onClose,
  onSubmit,
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add Product"
      subtitle="Add a new item with separate physical and online stock allocations."
      icon={PlusIcon}
      iconTone="blue"
      size="lg"
      footer={
        <>
          <button type="button" onClick={onClose} className={uiBtnSecondary}>
            Cancel
          </button>
          <button type="button" onClick={onSubmit} className={uiBtnPrimary}>
            Add Product
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">Product Name</label>
          <input
            value={values.name}
            placeholder="Enter product name"
            className={uiInputClass}
            onChange={(e) => onChange({ ...values, name: e.target.value })}
          />
        </div>

        <div className="grid gap-2.5 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Category</label>
            <select
              className={`${uiSelectClass} w-full`}
              value={values.category}
              onChange={(e) => onChange({ ...values, category: e.target.value })}
            >
              <option value="">Select Category</option>
              {categories.map((cat, idx) => {
                const label = typeof cat === "string" ? cat : cat?.name || "";
                return (
                  <option key={`${label}-${idx}`} value={label}>
                    {label}
                  </option>
                );
              })}
            </select>
          </div>
          <button
            type="button"
            onClick={onOpenCategoryModal}
            className={uiBtnSecondary}
          >
            <PlusIcon className="w-4 h-4" />
            Category
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Price</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={values.price}
              placeholder="0.00"
              className={`${uiInputClass} tabular-nums`}
              onChange={(e) => onChange({ ...values, price: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Barcode</label>
            <input
              value={values.barcode}
              placeholder="Enter barcode"
              className={`${uiInputClass} font-mono`}
              onChange={(e) => onChange({ ...values, barcode: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Physical Stock (POS)
            </label>
            <input
              type="number"
              min="0"
              value={values.stock}
              className={`${uiInputClass} tabular-nums`}
              onChange={(e) => onChange({ ...values, stock: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Online Stock
            </label>
            <input
              type="number"
              min="0"
              value={values.online_stock}
              className={`${uiInputClass} tabular-nums`}
              onChange={(e) => onChange({ ...values, online_stock: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Low-Stock Alert
            </label>
            <input
              type="number"
              min="1"
              value={values.low_stock_threshold}
              className={`${uiInputClass} tabular-nums`}
              onChange={(e) => onChange({ ...values, low_stock_threshold: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Max Qty / Order
            </label>
            <input
              type="number"
              min="1"
              value={values.max_order_quantity}
              className={`${uiInputClass} tabular-nums`}
              onChange={(e) => onChange({ ...values, max_order_quantity: e.target.value })}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Size</label>
            <select
              className={`${uiSelectClass} w-full`}
              value={values.size}
              onChange={(e) => onChange({ ...values, size: e.target.value })}
            >
              <option value="">Select Size (Optional)</option>
              {SIZE_OPTIONS.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Department</label>
            <select
              className={`${uiSelectClass} w-full`}
              value={values.department}
              onChange={(e) => onChange({ ...values, department: e.target.value })}
            >
              <option value="">Select Department</option>
              {DEPARTMENT_OPTIONS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(values.is_featured)}
            onChange={(e) => onChange({ ...values, is_featured: e.target.checked })}
            className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
          />
          Feature this product on the LCCB Bookstore landing page
        </label>

        <div>
          <span className="block text-sm font-medium text-slate-700 mb-2">
            Image (optional)
          </span>
          <div className="flex items-center gap-4">
            {values.imagePreview ? (
              <img
                src={values.imagePreview}
                alt="product preview"
                className="h-20 w-20 rounded-xl object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="h-20 w-20 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 border border-dashed border-slate-300 shrink-0">
                <ImageIcon className="w-6 h-6" />
              </div>
            )}

            <div className="flex flex-col gap-2">
              <label className={`${uiBtnSecondary} cursor-pointer w-max h-9 px-3.5 text-xs`}>
                <ImageIcon className="w-4 h-4 text-slate-400" />
                Choose image
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const url = URL.createObjectURL(file);
                    onChange({ ...values, imageFile: file, imagePreview: url });
                  }}
                />
              </label>

              {values.imagePreview && (
                <button
                  type="button"
                  onClick={() => {
                    URL.revokeObjectURL(values.imagePreview);
                    onChange({ ...values, imageFile: null, imagePreview: "" });
                  }}
                  className="text-xs font-medium text-rose-600 hover:underline w-max"
                >
                  Remove selected image
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export default function Stock() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [stock, setStock] = useState([]);
  const [globalSettings, setGlobalSettings] = useState({
    low_stock_threshold: 10,
    max_order_quantity: 5,
    max_total_order_items: 20,
    payment_deadline_days: 3,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState([]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    low_stock_threshold: 10,
    max_order_quantity: 5,
    max_total_order_items: 20,
    payment_deadline_days: 3,
    apply_to_all_products: true,
  });

  const [allocateModalProduct, setAllocateModalProduct] = useState(null);
  const [allocateForm, setAllocateForm] = useState({
    stock: 0,
    online_stock: 0,
    low_stock_threshold: 10,
    max_order_quantity: 5,
    is_featured: false,
    reason: "",
  });

  const [damageModalProduct, setDamageModalProduct] = useState(null);
  const [damageForm, setDamageForm] = useState({
    quantity: 1,
    source: "physical",
    reason: DAMAGE_REASONS[0],
    notes: "",
  });

  const [newCategory, setNewCategory] = useState("");
  const [newProduct, setNewProduct] = useState(EMPTY_PRODUCT);

  const [openActionMenuId, setOpenActionMenuId] = useState(null);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [sizeFilter, setSizeFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState(searchParams.get("filter") || "all");
  const [toasts, setToasts] = useState([]);
  const [confirmState, setConfirmState] = useState(null);
  const [categoryDropdownOpen, setCategoryDropdownOpen] = useState(false);
  const categoryDropdownRef = useRef(null);

  const pushToast = (message, type = "success") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

  useEffect(() => {
    const urlFilter = searchParams.get("filter");
    const urlSearch = searchParams.get("search");
    if (urlFilter && ["all", "low", "out", "damaged"].includes(urlFilter)) {
      setStockFilter(urlFilter);
    }
    if (urlSearch !== null) {
      setSearch(urlSearch);
    }
  }, [searchParams]);

  useEffect(() => {
    loadStock();
    loadCategories();
  }, []);

  useEffect(() => {
    if (!openActionMenuId) return;
    const handler = (e) => {
      if (!e.target.closest(".action-menu")) setOpenActionMenuId(null);
    };
    document.addEventListener("click", handler);
    return () => document.removeEventListener("click", handler);
  }, [openActionMenuId]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (categoryDropdownRef.current && !categoryDropdownRef.current.contains(event.target)) {
        setCategoryDropdownOpen(false);
      }
    };
    window.addEventListener("mousedown", handleClickOutside);
    return () => window.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const getThreshold = (item) =>
    Number(item.low_stock_threshold || globalSettings.low_stock_threshold || 10);
  const getPhysicalQty = (item) => Number(item.stock) || 0;
  const getOnlineQty = (item) => Number(item.online_stock) || 0;
  const getDamagedQty = (item) => Number(item.damaged_stock) || 0;

  const isLowStock = (item) => {
    const threshold = getThreshold(item);
    const phys = getPhysicalQty(item);
    const onl = getOnlineQty(item);
    return (phys > 0 && phys <= threshold) || (onl > 0 && onl <= threshold);
  };
  const isOutOfStock = (item) => getPhysicalQty(item) <= 0 || getOnlineQty(item) <= 0;
  const isDamaged = (item) => getDamagedQty(item) > 0;

  const loadStock = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get("/products");
      if (!data.success) throw new Error("Failed to load stock");
      setStock(data.products || []);
      if (data.settings) {
        setGlobalSettings(data.settings);
        setSettingsForm((prev) => ({ ...prev, ...data.settings }));
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadCategories = async () => {
    try {
      const data = await api.get("/categories");
      if (data.success) setCategories(data.categories || []);
    } catch (err) {
      console.error(err);
    }
  };

  const addProduct = async () => {
    const { name, category, price, barcode } = newProduct;
    if (!name || !category || !price || !barcode) {
      pushToast("Please fill in name, category, price, and barcode.", "error");
      return;
    }

    const formData = new FormData();
    formData.append("name", name);
    formData.append("category", category);
    formData.append("price", price);
    formData.append("barcode", barcode);
    formData.append("stock", newProduct.stock);
    formData.append("online_stock", newProduct.online_stock);
    formData.append("low_stock_threshold", newProduct.low_stock_threshold);
    formData.append("max_order_quantity", newProduct.max_order_quantity);
    formData.append("is_featured", newProduct.is_featured ? "1" : "0");
    if (newProduct.imageFile) formData.append("image", newProduct.imageFile);
    if (newProduct.size && newProduct.size.trim() !== "") formData.append("size", newProduct.size);
    formData.append("department", newProduct.department || "");

    try {
      const data = await api.post("/products", formData);
      if (data.success) {
        pushToast("Product added successfully!", "success");
        setShowAddModal(false);
        setNewProduct({
          ...EMPTY_PRODUCT,
          low_stock_threshold: globalSettings.low_stock_threshold || 10,
          max_order_quantity: globalSettings.max_order_quantity || 5,
        });
        await loadStock();
        await loadCategories();
      } else {
        pushToast(data.message || "Failed to add product", "error");
      }
    } catch (err) {
      pushToast(err.message || "Server error", "error");
    }
  };

  const addCategory = async () => {
    if (!newCategory.trim()) {
      pushToast("Enter a category name.", "error");
      return;
    }

    try {
      const data = await api.post("/categories", { name: newCategory });
      if (!data.success) {
        pushToast(data.message || "Failed to add category", "error");
        return;
      }

      setNewCategory("");
      setShowCategoryModal(false);
      loadCategories();
      pushToast("Category created.", "success");

      setNewProduct((prev) => ({ ...prev, category: data.category.name }));
    } catch (err) {
      console.error(err);
      pushToast("Failed to add category. Please try again.", "error");
    }
  };

  const handleSaveGlobalSettings = async () => {
    try {
      const data = await api.put("/products/settings", settingsForm);
      if (data.success) {
        pushToast("Inventory thresholds & order limits saved!", "success");
        setShowSettingsModal(false);
        await loadStock();
      } else {
        pushToast(data.message || "Failed to save settings", "error");
      }
    } catch (err) {
      pushToast(err.message || "Failed to update settings", "error");
    }
  };

  const openAllocateModal = (item) => {
    setOpenActionMenuId(null);
    setAllocateModalProduct(item);
    setAllocateForm({
      stock: Number(item.stock ?? 0),
      online_stock: Number(item.online_stock ?? 0),
      low_stock_threshold: Number(item.low_stock_threshold ?? globalSettings.low_stock_threshold ?? 10),
      max_order_quantity: Number(item.max_order_quantity ?? globalSettings.max_order_quantity ?? 5),
      is_featured: Boolean(item.is_featured),
      reason: "",
    });
  };

  const handleSaveAllocation = async () => {
    if (!allocateModalProduct) return;
    try {
      const data = await api.put(`/products/${allocateModalProduct.id}/allocate-stock`, allocateForm);
      if (data.success) {
        pushToast("Physical/online stock allocation updated!", "success");
        setAllocateModalProduct(null);
        await loadStock();
      } else {
        pushToast(data.message || "Failed to update stock allocation", "error");
      }
    } catch (err) {
      pushToast(err.message || "Failed to update stock allocation", "error");
    }
  };

  const openDamageModal = (item) => {
    setOpenActionMenuId(null);
    setDamageModalProduct(item);
    setDamageForm({
      quantity: 1,
      source: Number(item.stock || 0) > 0 ? "physical" : "online",
      reason: DAMAGE_REASONS[0],
      notes: "",
    });
  };

  const handleRecordDamage = async () => {
    if (!damageModalProduct) return;
    try {
      const data = await api.post(`/products/${damageModalProduct.id}/damage`, damageForm);
      if (data.success) {
        pushToast(data.message || "Damaged product recorded", "success");
        setDamageModalProduct(null);
        await loadStock();
      } else {
        pushToast(data.message || "Failed to record damaged product", "error");
      }
    } catch (err) {
      pushToast(err.message || "Failed to record damaged product", "error");
    }
  };

  const executeDeleteProduct = async (id) => {
    try {
      await api.del(`/products/${id}`);
      setOpenActionMenuId(null);
      pushToast("Product deleted.", "success");
      loadStock();
    } catch (err) {
      pushToast(err.message || "Could not delete this product", "error");
    }
    setConfirmState(null);
  };

  const executeRemoveImage = async (productId) => {
    try {
      await api.put(`/products/${productId}/remove-image`);
      setOpenActionMenuId(null);
      pushToast("Product image removed.", "success");
      loadStock();
    } catch (err) {
      pushToast(err.message || "Failed to remove image", "error");
    }
    setConfirmState(null);
  };

  const departmentOptions = useMemo(
    () => Array.from(new Set(stock.map((item) => item.department).filter(Boolean))).sort(),
    [stock]
  );

  const normalizeSizeValue = (value) => {
    const s = String(value ?? "").trim();
    return s && !["n/a", "na", "none", "null", "undefined", "-"].includes(s.toLowerCase()) ? s : "";
  };

  const sizeOptions = useMemo(
    () =>
      Array.from(
        new Set(
          stock
            .map((item) => normalizeSizeValue(item.size))
            .filter(Boolean)
        )
      ).sort(),
    [stock]
  );

  const filteredStock = stock.filter((item) => {
    if (stockFilter === "low" && !isLowStock(item)) return false;
    if (stockFilter === "out" && !isOutOfStock(item)) return false;
    if (stockFilter === "damaged" && !isDamaged(item)) return false;
    const query = search.toLowerCase();
    const itemSize = normalizeSizeValue(item.size);
    if (departmentFilter !== "all" && item.department !== departmentFilter) return false;
    if (sizeFilter !== "all" && itemSize.toLowerCase() !== String(sizeFilter).toLowerCase()) return false;
    if (categoryFilter && item.category !== categoryFilter) return false;
    return (
      item.name?.toLowerCase().includes(query) ||
      String(item.barcode || "").toLowerCase().includes(query)
    );
  });

  const stats = useMemo(
    () => ({
      total: stock.length,
      lowStock: stock.filter(isLowStock).length,
      outOfStock: stock.filter(isOutOfStock).length,
      damagedUnits: stock.reduce((sum, item) => sum + getDamagedQty(item), 0),
      damagedItems: stock.filter(isDamaged).length,
      categories: categories.length,
    }),
    [stock, categories, globalSettings]
  );

  const stockBadge = (value, threshold = 10) => {
    const q = Number(value) || 0;
    if (q <= 0) return <StatusBadge tone="rose">0 · Out</StatusBadge>;
    if (q <= threshold) return <StatusBadge tone="amber">Low &middot; {q}</StatusBadge>;
    return <StatusBadge tone="emerald">{q} units</StatusBadge>;
  };

  const handleFilterCardClick = (nextFilter) => {
    setStockFilter(nextFilter);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("filter", nextFilter);
    setSearchParams(nextParams, { replace: true });
  };

  if (loading) {
    return (
      <Layout title="Inventory Management">
        <LoadingState label="Loading inventory..." />
      </Layout>
    );
  }

  if (error) {
    return (
      <Layout title="Inventory Management">
        <div className="p-4 sm:p-6">
          <ErrorState title="Unable to load inventory" message={error} onRetry={loadStock} />
        </div>
      </Layout>
    );
  }

  return (
    <Layout title="Inventory Management">
      <ToastStack
        items={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />

      <div className="p-4 sm:p-6 space-y-5 max-w-[1600px] mx-auto">
        <PageHeader
          title="Inventory"
          subtitle={`Separate Physical & Online stock pools · Low-stock alert at ≤${globalSettings.low_stock_threshold} units · Max ${globalSettings.max_order_quantity} units/item online`}
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className={uiBtnSecondary}
              >
                Stock Rules &amp; Thresholds
              </button>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className={uiBtnPrimary}
              >
                <PlusIcon className="w-4 h-4" />
                Add Product
              </button>
            </div>
          }
        />

        {/* CLICKABLE STATS */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          <StatCard
            label="All Products"
            value={stats.total.toLocaleString()}
            icon={BoxIcon}
            tone="blue"
            active={stockFilter === "all"}
            onClick={() => handleFilterCardClick("all")}
          />
          <StatCard
            label={`Low Stock (≤${globalSettings.low_stock_threshold})`}
            value={stats.lowStock.toLocaleString()}
            icon={AlertTriangleIcon}
            tone="amber"
            active={stockFilter === "low"}
            onClick={() => handleFilterCardClick("low")}
          />
          <StatCard
            label="Out of Stock"
            value={stats.outOfStock.toLocaleString()}
            icon={PackageIcon}
            tone="rose"
            active={stockFilter === "out"}
            onClick={() => handleFilterCardClick("out")}
          />
          <StatCard
            label="Damaged / Unsellable"
            value={`${stats.damagedUnits.toLocaleString()} units`}
            hint={`${stats.damagedItems} product(s)`}
            icon={AlertTriangleIcon}
            tone="rose"
            active={stockFilter === "damaged"}
            onClick={() => handleFilterCardClick("damaged")}
          />
          <StatCard
            label="Categories"
            value={stats.categories.toLocaleString()}
            icon={FolderIcon}
            tone="indigo"
            onClick={() => setShowCategoryModal(true)}
          />
        </div>

        {/* TOOLBAR */}
        <Card className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search product or barcode..."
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

          <div className="flex flex-wrap items-center gap-2">
            <div ref={categoryDropdownRef} className="relative">
              <button
                type="button"
                onClick={() => setCategoryDropdownOpen((prev) => !prev)}
                className="h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition flex items-center justify-between gap-2 min-w-[160px] text-sm font-medium"
              >
                <span className="truncate">{categoryFilter || "All Categories"}</span>
                <ChevronDownIcon className="w-4 h-4 text-slate-400 shrink-0" />
              </button>

              {categoryDropdownOpen && (
                <div className="absolute left-0 z-20 mt-2 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCategoryFilter("");
                      setCategoryDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${
                      categoryFilter === ""
                        ? "bg-blue-50 text-blue-700 font-semibold"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    All Categories
                  </button>
                  {categories.map((cat, idx) => {
                    const label = typeof cat === "string" ? cat : cat?.name || "";
                    return (
                      <button
                        key={`${label}-${idx}`}
                        type="button"
                        onClick={() => {
                          setCategoryFilter(label);
                          setCategoryDropdownOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg text-sm transition ${
                          categoryFilter === label
                            ? "bg-blue-50 text-blue-700 font-semibold"
                            : "text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className={uiSelectClass}
            >
              <option value="all">All Departments</option>
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>

            <select
              value={sizeFilter}
              onChange={(e) => setSizeFilter(e.target.value)}
              className={uiSelectClass}
            >
              <option value="all">All Sizes</option>
              {sizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        </Card>

        {/* TABLE */}
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Image
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Product
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Category / Dept
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Barcode
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Price
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Physical Stock (POS)
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Online Stock (E-Com)
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Damaged
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Rules
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredStock.map((item) => {
                  const itemThreshold = getThreshold(item);
                  const damagedQty = getDamagedQty(item);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/80 transition">
                      <td className="px-4 py-3">
                        {item.image ? (
                          <img
                            src={assetUrl(item.image)}
                            alt={item.name}
                            className="h-11 w-11 rounded-xl object-cover border border-slate-200/80"
                          />
                        ) : (
                          <div className="h-11 w-11 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 border border-slate-200/60">
                            <BoxIcon className="w-5 h-5" />
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-slate-900 text-sm">{item.name}</span>
                          {Boolean(item.is_featured) && (
                            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-50 text-amber-700 ring-1 ring-amber-200">
                              Featured
                            </span>
                          )}
                        </div>
                        {normalizeSizeValue(item.size) ? (
                          <div className="text-xs text-slate-400 mt-0.5">
                            Size: {normalizeSizeValue(item.size)}
                          </div>
                        ) : null}
                      </td>

                      <td className="px-4 py-3">
                        <StatusBadge tone="slate">{item.category || "—"}</StatusBadge>
                        {item.department && (
                          <span className="ml-1.5 text-xs text-slate-500">{item.department}</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-xs font-mono text-slate-500">{item.barcode}</td>
                      <td className="px-4 py-3 text-right font-bold text-slate-900 text-sm tabular-nums whitespace-nowrap">
                        {formatCurrency(item.price)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {stockBadge(item.stock, itemThreshold)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {stockBadge(item.online_stock, itemThreshold)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {damagedQty > 0 ? (
                          <StatusBadge tone="rose">{damagedQty} damaged</StatusBadge>
                        ) : (
                          <span className="text-xs text-slate-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500 tabular-nums">
                        <div>Alert ≤ {itemThreshold}</div>
                        <div>Max {item.max_order_quantity || 5}/order</div>
                      </td>

                      <td className="px-4 py-3 relative text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openAllocateModal(item)}
                            className="h-8 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition"
                          >
                            Allocate
                          </button>
                          <button
                            type="button"
                            onClick={() => openDamageModal(item)}
                            className="h-8 px-2.5 rounded-lg border border-rose-200 bg-rose-50/60 text-xs font-medium text-rose-700 hover:bg-rose-100 transition"
                          >
                            Damaged
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenActionMenuId(openActionMenuId === item.id ? null : item.id);
                            }}
                            title="More actions"
                            aria-label="Product actions"
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                          >
                            <DotsVerticalIcon className="w-4 h-4" />
                          </button>
                        </div>

                        {openActionMenuId === item.id && (
                          <div className="action-menu absolute right-4 mt-1 bg-white shadow-xl rounded-xl overflow-hidden w-52 border border-slate-200 z-50 py-1 text-left">
                            <button
                              type="button"
                              onClick={() => openAllocateModal(item)}
                              className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                            >
                              <BoxIcon className="w-4 h-4 text-slate-400" />
                              Allocate Stock &amp; Limits
                            </button>

                            <button
                              type="button"
                              onClick={() => openDamageModal(item)}
                              className="w-full flex items-center gap-2 px-4 py-2 text-sm text-amber-700 hover:bg-amber-50"
                            >
                              <AlertTriangleIcon className="w-4 h-4 text-amber-500" />
                              Mark as Damaged
                            </button>

                            <label className="flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 cursor-pointer">
                              <ImageIcon className="w-4 h-4 text-slate-400" />
                              Upload Image
                              <input
                                type="file"
                                className="hidden"
                                onChange={async (e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  const fd = new FormData();
                                  fd.append("image", file);
                                  await api.put(`/products/${item.id}/update-image`, fd);
                                  setOpenActionMenuId(null);
                                  pushToast("Image updated.", "success");
                                  loadStock();
                                }}
                              />
                            </label>

                            {item.image && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmState({ type: "removeImage", id: item.id })
                                }
                                className="w-full flex items-center gap-2 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                              >
                                <TrashIcon className="w-4 h-4 text-slate-400" />
                                Remove Image
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                setConfirmState({ type: "delete", id: item.id, name: item.name })
                              }
                              className="w-full flex items-center gap-2 px-4 py-2 text-sm text-rose-600 hover:bg-rose-50 border-t border-slate-100 mt-1"
                            >
                              <TrashIcon className="w-4 h-4" />
                              Delete Product
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredStock.length === 0 && (
            <EmptyState
              icon={BoxIcon}
              title={
                stockFilter === "low"
                  ? "No low stock items"
                  : stockFilter === "out"
                    ? "No out of stock items"
                    : stockFilter === "damaged"
                      ? "No damaged products recorded"
                      : "No products match your filters"
              }
              description={
                stockFilter === "all"
                  ? "Try adjusting your search query or category filter."
                  : "Try clearing other filters or view all products."
              }
              action={
                stockFilter !== "all" ? (
                  <button
                    type="button"
                    onClick={() => handleFilterCardClick("all")}
                    className={uiBtnSecondary}
                  >
                    Show all products
                  </button>
                ) : null
              }
            />
          )}
        </Card>
      </div>

      {/* ADD PRODUCT MODAL */}
      <AddProductModal
        open={showAddModal}
        values={newProduct}
        categories={categories}
        onChange={setNewProduct}
        onOpenCategoryModal={() => setShowCategoryModal(true)}
        onClose={() => setShowAddModal(false)}
        onSubmit={addProduct}
      />

      {/* ALLOCATE / EDIT STOCK & LIMITS MODAL */}
      <Modal
        open={Boolean(allocateModalProduct)}
        onClose={() => setAllocateModalProduct(null)}
        title={allocateModalProduct ? `Allocate Stock · ${allocateModalProduct.name}` : "Allocate Stock"}
        subtitle="Manage separate Physical Bookstore Stock, Online Storefront Stock, Low-Stock Threshold, and Bulk Purchase Limit."
        icon={BoxIcon}
        iconTone="blue"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setAllocateModalProduct(null)} className={uiBtnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleSaveAllocation} className={uiBtnPrimary}>
              Save Allocation
            </button>
          </>
        }
      >
        {allocateModalProduct && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Physical Bookstore Stock (POS)
                </label>
                <input
                  type="number"
                  min="0"
                  value={allocateForm.stock}
                  onChange={(e) => setAllocateForm({ ...allocateForm, stock: e.target.value })}
                  className={`${uiInputClass} tabular-nums`}
                />
                <p className="text-xs text-slate-400 mt-1">Used for walk-in POS sales</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Online Storefront Stock (E-Commerce)
                </label>
                <input
                  type="number"
                  min="0"
                  value={allocateForm.online_stock}
                  onChange={(e) => setAllocateForm({ ...allocateForm, online_stock: e.target.value })}
                  className={`${uiInputClass} tabular-nums`}
                />
                <p className="text-xs text-slate-400 mt-1">Reserved during online pre-orders</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Low-Stock Alert Threshold
                </label>
                <input
                  type="number"
                  min="1"
                  value={allocateForm.low_stock_threshold}
                  onChange={(e) =>
                    setAllocateForm({ ...allocateForm, low_stock_threshold: e.target.value })
                  }
                  className={`${uiInputClass} tabular-nums`}
                />
                <p className="text-xs text-slate-400 mt-1">Alerts when stock reaches this number</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Max Units per Online Order (Bulk Protection)
                </label>
                <input
                  type="number"
                  min="1"
                  value={allocateForm.max_order_quantity}
                  onChange={(e) =>
                    setAllocateForm({ ...allocateForm, max_order_quantity: e.target.value })
                  }
                  className={`${uiInputClass} tabular-nums`}
                />
                <p className="text-xs text-slate-400 mt-1">Prevents customers from monopolizing stock</p>
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(allocateForm.is_featured)}
                onChange={(e) =>
                  setAllocateForm({ ...allocateForm, is_featured: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Feature this item on the LCCB Bookstore Homepage
            </label>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Adjustment Reason / Notes (logged in Inventory Audit Trail)
              </label>
              <input
                type="text"
                value={allocateForm.reason}
                onChange={(e) => setAllocateForm({ ...allocateForm, reason: e.target.value })}
                placeholder="e.g. Reallocated 5 units from Physical to Online"
                className={uiInputClass}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* MARK DAMAGED / UNSELLABLE MODAL */}
      <Modal
        open={Boolean(damageModalProduct)}
        onClose={() => setDamageModalProduct(null)}
        title={damageModalProduct ? `Mark Damaged · ${damageModalProduct.name}` : "Mark Damaged"}
        subtitle="Deduct damaged or unsellable units from active inventory and record in the audit log."
        icon={AlertTriangleIcon}
        iconTone="rose"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setDamageModalProduct(null)} className={uiBtnSecondary}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleRecordDamage}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition"
            >
              Confirm Damaged Stock
            </button>
          </>
        }
      >
        {damageModalProduct && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <p className="text-slate-500">Physical Stock</p>
                <p className="text-base font-bold text-slate-900 mt-0.5 tabular-nums">
                  {damageModalProduct.stock}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Online Stock</p>
                <p className="text-base font-bold text-indigo-600 mt-0.5 tabular-nums">
                  {damageModalProduct.online_stock}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Already Damaged</p>
                <p className="text-base font-bold text-rose-600 mt-0.5 tabular-nums">
                  {damageModalProduct.damaged_stock || 0}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Deduct From Inventory Pool
                </label>
                <select
                  value={damageForm.source}
                  onChange={(e) => setDamageForm({ ...damageForm, source: e.target.value })}
                  className={`${uiSelectClass} w-full`}
                >
                  <option value="physical">
                    Physical Bookstore Stock ({damageModalProduct.stock} avail)
                  </option>
                  <option value="online">
                    Online Storefront Stock ({damageModalProduct.online_stock} avail)
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  Damaged Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  max={
                    damageForm.source === "online"
                      ? damageModalProduct.online_stock
                      : damageModalProduct.stock
                  }
                  value={damageForm.quantity}
                  onChange={(e) => setDamageForm({ ...damageForm, quantity: e.target.value })}
                  className={`${uiInputClass} tabular-nums`}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Reason
              </label>
              <select
                value={damageForm.reason}
                onChange={(e) => setDamageForm({ ...damageForm, reason: e.target.value })}
                className={`${uiSelectClass} w-full`}
              >
                {DAMAGE_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Additional Notes (optional)
              </label>
              <input
                type="text"
                value={damageForm.notes}
                onChange={(e) => setDamageForm({ ...damageForm, notes: e.target.value })}
                placeholder="Describe the defect or batch details..."
                className={uiInputClass}
              />
            </div>
          </div>
        )}
      </Modal>

      {/* GLOBAL STOCK THRESHOLD & BULK PROTECTION SETTINGS MODAL */}
      <Modal
        open={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        title="Inventory Rules, Alerts & Bulk Protection"
        subtitle="Configure low-stock notification thresholds, bulk order caps, and the 3-day payment deadline."
        icon={AlertTriangleIcon}
        iconTone="amber"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setShowSettingsModal(false)} className={uiBtnSecondary}>
              Cancel
            </button>
            <button type="button" onClick={handleSaveGlobalSettings} className={uiBtnPrimary}>
              Save Rules
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Low-Stock Alert Threshold (Units)
              </label>
              <input
                type="number"
                min="1"
                value={settingsForm.low_stock_threshold}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, low_stock_threshold: e.target.value })
                }
                className={`${uiInputClass} tabular-nums`}
              />
              <p className="text-xs text-slate-400 mt-1">Default: 10 units</p>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Max Quantity per Product (Bulk Protection)
              </label>
              <input
                type="number"
                min="1"
                value={settingsForm.max_order_quantity}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, max_order_quantity: e.target.value })
                }
                className={`${uiInputClass} tabular-nums`}
              />
              <p className="text-xs text-slate-400 mt-1">Max units of one item per online order</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Max Total Units per Online Order
              </label>
              <input
                type="number"
                min="1"
                value={settingsForm.max_total_order_items}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, max_total_order_items: e.target.value })
                }
                className={`${uiInputClass} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Unpaid Order Expiration (Days)
              </label>
              <input
                type="number"
                min="1"
                value={settingsForm.payment_deadline_days}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, payment_deadline_days: e.target.value })
                }
                className={`${uiInputClass} tabular-nums`}
              />
              <p className="text-xs text-slate-400 mt-1">Auto-cancels &amp; restores stock (3 days)</p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={Boolean(settingsForm.apply_to_all_products)}
              onChange={(e) =>
                setSettingsForm({ ...settingsForm, apply_to_all_products: e.target.checked })
              }
              className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            Apply this low-stock threshold &amp; max order quantity to all existing products
          </label>
        </div>
      </Modal>

      {/* ADD CATEGORY MODAL */}
      <Modal
        open={showCategoryModal}
        onClose={() => {
          setShowCategoryModal(false);
          setNewCategory("");
        }}
        title="Add New Category"
        subtitle="Create a category to group products in inventory and POS."
        icon={FolderIcon}
        iconTone="blue"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setShowCategoryModal(false);
                setNewCategory("");
              }}
              className={uiBtnSecondary}
            >
              Cancel
            </button>
            <button type="button" onClick={addCategory} className={uiBtnPrimary}>
              Create Category
            </button>
          </>
        }
      >
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1.5">
            Category Name
          </label>
          <input
            value={newCategory}
            placeholder="e.g. Uniforms, Textbooks"
            className={uiInputClass}
            onChange={(e) => setNewCategory(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") addCategory();
            }}
          />
        </div>
      </Modal>

      {/* CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={() => {
          if (!confirmState) return;
          if (confirmState.type === "delete") executeDeleteProduct(confirmState.id);
          if (confirmState.type === "removeImage") executeRemoveImage(confirmState.id);
        }}
        title={
          confirmState?.type === "delete" ? "Delete product?" : "Remove product image?"
        }
        message={
          confirmState?.type === "delete"
            ? `Are you sure you want to delete "${confirmState?.name || "this product"}"? This action cannot be undone.`
            : "The current product image will be detached from this item."
        }
        confirmLabel={confirmState?.type === "delete" ? "Delete" : "Remove Image"}
        tone="danger"
      />
    </Layout>
  );
}
