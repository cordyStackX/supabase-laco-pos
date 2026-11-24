import React, { useEffect, useMemo, useState, useRef } from "react";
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

const LOW_STOCK_THRESHOLD = 30;

const getStockQty = (item) => Number(item.stock) || 0;
const isLowStock = (item) => {
  const q = getStockQty(item);
  return q > 0 && q <= LOW_STOCK_THRESHOLD;
};
const isOutOfStock = (item) => getStockQty(item) <= 0;

const SIZE_OPTIONS = ["XS", "#20", "Small", "Medium", "Large", "XL", "2XL", "3XL", "4XL"];
const DEPARTMENT_OPTIONS = ["BSIT", "SHTM", "ARFIEN", "SSLATE"];

const EMPTY_PRODUCT = {
  name: "",
  category: "",
  price: "",
  barcode: "",
  stock: 1,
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
      subtitle="Add a new inventory item with category, pricing, and stock details."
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

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Stock</label>
            <input
              type="number"
              min="0"
              value={values.stock}
              placeholder="Quantity"
              className={`${uiInputClass} tabular-nums`}
              onChange={(e) => onChange({ ...values, stock: e.target.value })}
            />
          </div>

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
  const [stock, setStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categories, setCategories] = useState([]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newProduct, setNewProduct] = useState(EMPTY_PRODUCT);

  const [openActionMenuId, setOpenActionMenuId] = useState(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [sizeFilter, setSizeFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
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

  const loadStock = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.get("/products");
      if (!data.success) throw new Error("Failed to load stock");
      setStock(data.products || []);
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
    if (newProduct.imageFile) formData.append("image", newProduct.imageFile);
    if (newProduct.size && newProduct.size.trim() !== "") formData.append("size", newProduct.size);
    formData.append("department", newProduct.department || "");

    try {
      const data = await api.post("/products", formData);
      if (data.success) {
        pushToast("Product added successfully!", "success");
        setShowAddModal(false);
        setNewProduct(EMPTY_PRODUCT);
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
    const query = search.toLowerCase();
    const itemSize = normalizeSizeValue(item.size);
    if (departmentFilter !== "all" && item.department !== departmentFilter) return false;
    if (sizeFilter !== "all" && itemSize.toLowerCase() !== String(sizeFilter).toLowerCase()) return false;
    if (categoryFilter && item.category !== categoryFilter) return false;
    return item.name?.toLowerCase().includes(query);
  });

  const stats = useMemo(
    () => ({
      total: stock.length,
      lowStock: stock.filter(isLowStock).length,
      outOfStock: stock.filter(isOutOfStock).length,
      categories: categories.length,
    }),
    [stock, categories]
  );

  const stockBadge = (value) => {
    const q = Number(value) || 0;
    if (q <= 0) return <StatusBadge tone="rose">Out of Stock</StatusBadge>;
    if (q <= LOW_STOCK_THRESHOLD) return <StatusBadge tone="amber">Low &middot; {q}</StatusBadge>;
    return <StatusBadge tone="emerald">{q} in stock</StatusBadge>;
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
          subtitle="Manage products, pricing, categories, and stock levels"
          actions={
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className={uiBtnPrimary}
            >
              <PlusIcon className="w-4 h-4" />
              Add Product
            </button>
          }
        />

        {/* STATS */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Products"
            value={stats.total.toLocaleString()}
            icon={BoxIcon}
            tone="blue"
            active={stockFilter === "all"}
            onClick={() => setStockFilter("all")}
          />
          <StatCard
            label="Low Stock"
            value={stats.lowStock.toLocaleString()}
            icon={AlertTriangleIcon}
            tone="amber"
            active={stockFilter === "low"}
            onClick={() => setStockFilter("low")}
          />
          <StatCard
            label="Out of Stock"
            value={stats.outOfStock.toLocaleString()}
            icon={PackageIcon}
            tone="rose"
            active={stockFilter === "out"}
            onClick={() => setStockFilter("out")}
          />
          <StatCard label="Categories" value={stats.categories.toLocaleString()} icon={FolderIcon} tone="indigo" />
        </div>

        {/* TOOLBAR */}
        <Card className="p-4 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <SearchIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              placeholder="Search product..."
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
                    Category
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Department
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Barcode
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Price
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Stock
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {filteredStock.map((item) => (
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
                      <div className="font-semibold text-slate-900 text-sm">{item.name}</div>
                      {normalizeSizeValue(item.size) ? (
                        <div className="text-xs text-slate-400 mt-0.5">Size: {normalizeSizeValue(item.size)}</div>
                      ) : null}
                    </td>

                    <td className="px-4 py-3">
                      <StatusBadge tone="slate">{item.category || "—"}</StatusBadge>
                    </td>

                    <td className="px-4 py-3 text-sm text-slate-600">{item.department || "—"}</td>
                    <td className="px-4 py-3 text-xs font-mono text-slate-500">{item.barcode}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 text-sm tabular-nums whitespace-nowrap">
                      {formatCurrency(item.price)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">{stockBadge(item.stock)}</td>

                    <td className="px-4 py-3 relative text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenActionMenuId(openActionMenuId === item.id ? null : item.id);
                        }}
                        title="Actions"
                        aria-label="Product actions"
                        className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition"
                      >
                        <DotsVerticalIcon className="w-4 h-4" />
                      </button>

                      {openActionMenuId === item.id && (
                        <div className="action-menu absolute right-4 mt-1 bg-white shadow-xl rounded-xl overflow-hidden w-52 border border-slate-200 z-50 py-1 text-left">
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
                ))}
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
                    onClick={() => setStockFilter("all")}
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
        onClose={() => {
          setShowAddModal(false);
          setNewProduct(EMPTY_PRODUCT);
        }}
        onSubmit={addProduct}
      />

      {/* CATEGORY MODAL */}
      <Modal
        open={showCategoryModal}
        onClose={() => setShowCategoryModal(false)}
        title="Add Category"
        icon={FolderIcon}
        iconTone="indigo"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowCategoryModal(false)}
              className={uiBtnSecondary}
            >
              Cancel
            </button>
            <button type="button" onClick={addCategory} className={uiBtnPrimary}>
              Save Category
            </button>
          </>
        }
      >
        <input
          placeholder="Category name"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") addCategory();
          }}
          className={uiInputClass}
        />
      </Modal>

      {/* CONFIRMATION DIALOG */}
      <ConfirmDialog
        open={Boolean(confirmState)}
        onClose={() => setConfirmState(null)}
        onConfirm={() => {
          if (!confirmState) return;
          if (confirmState.type === "delete") {
            executeDeleteProduct(confirmState.id);
          } else if (confirmState.type === "removeImage") {
            executeRemoveImage(confirmState.id);
          }
        }}
        title={confirmState?.type === "delete" ? "Delete Product" : "Remove Image"}
        message={
          confirmState?.type === "delete"
            ? `Are you sure you want to delete "${confirmState.name}"? This action cannot be undone.`
            : "Remove the current image for this product?"
        }
        confirmLabel={confirmState?.type === "delete" ? "Delete" : "Remove"}
        tone="danger"
      />
    </Layout>
  );
}
