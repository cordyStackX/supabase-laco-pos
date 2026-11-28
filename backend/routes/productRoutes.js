"use strict";

const express = require("express");
const router = express.Router();
const multer = require("multer");

const { promisePool } = require("../db");
const { authenticateStaff, requireAdmin } = require("../middleware/staffAuth");
const { uploadLimiter } = require("../middleware/rateLimiters");
const { handle } = require("../lib/asyncHandler");
const { runCheckout, runRestock, recordDamagedStock, withTransaction } = require("../lib/operations");
const { getAppSettings } = require("../lib/schemaUpgrade");

const { UPLOADS_DIR } = require("../lib/paths");
const { createImageUpload, discardTemporaryUpload, removeUpload, saveUpload } = require("../lib/objectStorage");

const upload = createImageUpload({ multer, destination: UPLOADS_DIR });

const EMPTY_SIZE_VALUES = new Set(["n/a", "na", "none", "null", "undefined", "-"]);
const cleanSize = (val) => {
  const s = typeof val === "string" ? val.trim() : val == null ? "" : String(val).trim();
  return s && !EMPTY_SIZE_VALUES.has(s.toLowerCase()) ? s : null;
};

// Every route below requires a valid staff token. Public access ends here.
router.use(authenticateStaff);

// -------------------------
// GET all products + inventory settings
// -------------------------
router.get("/", handle(async (req, res) => {
  const [results] = await promisePool.query("SELECT * FROM products WHERE deleted = 0 ORDER BY name ASC");
  const settings = await getAppSettings(promisePool);

  const products = results.map((p) => ({
    ...p,
    stock: Number(p.stock ?? 0),
    online_stock: Number(p.online_stock ?? 0),
    damaged_stock: Number(p.damaged_stock ?? 0),
    low_stock_threshold: Number(p.low_stock_threshold ?? settings.low_stock_threshold ?? 10),
    max_order_quantity: Number(p.max_order_quantity ?? settings.max_order_quantity ?? 5),
    is_featured: Number(p.is_featured ?? 0),
    barcode: String(p.barcode),
    size: cleanSize(p.size),
  }));

  res.json({ success: true, products, settings });
}));

// -------------------------
// GET & UPDATE global inventory/order settings
// -------------------------
router.get("/settings", handle(async (req, res) => {
  const settings = await getAppSettings(promisePool);
  res.json({ success: true, settings });
}));

router.put("/settings", requireAdmin, handle(async (req, res) => {
  const {
    low_stock_threshold,
    max_order_quantity,
    max_total_order_items,
    payment_deadline_days,
    apply_to_all_products,
  } = req.body || {};

  const updates = [];
  if (low_stock_threshold !== undefined) {
    const val = Number.parseInt(low_stock_threshold, 10);
    if (!Number.isInteger(val) || val < 1) {
      return res.status(400).json({ success: false, message: "Low stock threshold must be at least 1" });
    }
    updates.push(["low_stock_threshold", String(val)]);
  }
  if (max_order_quantity !== undefined) {
    const val = Number.parseInt(max_order_quantity, 10);
    if (!Number.isInteger(val) || val < 1) {
      return res.status(400).json({ success: false, message: "Max order quantity per item must be at least 1" });
    }
    updates.push(["max_order_quantity", String(val)]);
  }
  if (max_total_order_items !== undefined) {
    const val = Number.parseInt(max_total_order_items, 10);
    if (!Number.isInteger(val) || val < 1) {
      return res.status(400).json({ success: false, message: "Max total order items must be at least 1" });
    }
    updates.push(["max_total_order_items", String(val)]);
  }
  if (payment_deadline_days !== undefined) {
    const val = Number.parseInt(payment_deadline_days, 10);
    if (!Number.isInteger(val) || val < 1) {
      return res.status(400).json({ success: false, message: "Payment deadline days must be at least 1" });
    }
    updates.push(["payment_deadline_days", String(val)]);
  }

  for (const [key, value] of updates) {
    await promisePool.query(
      "INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = CURRENT_TIMESTAMP",
      [key, value]
    );
  }

  if (apply_to_all_products) {
    if (low_stock_threshold !== undefined) {
      await promisePool.query("UPDATE products SET low_stock_threshold = ? WHERE deleted = 0", [
        Number.parseInt(low_stock_threshold, 10),
      ]);
    }
    if (max_order_quantity !== undefined) {
      await promisePool.query("UPDATE products SET max_order_quantity = ? WHERE deleted = 0", [
        Number.parseInt(max_order_quantity, 10),
      ]);
    }
  }

  const settings = await getAppSettings(promisePool);
  res.json({ success: true, message: "Inventory settings updated", settings });
}));

// -------------------------
// GET damaged product logs (admin only)
// -------------------------
router.get("/damaged", requireAdmin, handle(async (req, res) => {
  const [rows] = await promisePool.query(
    "SELECT * FROM damaged_products ORDER BY created_at DESC"
  );
  res.json({ success: true, damaged: rows });
}));

// -------------------------
// POST mark product as damaged / unsellable (admin only)
// -------------------------
router.post("/:id/damage", requireAdmin, handle(async (req, res) => {
  const { quantity, source = "physical", reason, notes } = req.body || {};

  const result = await recordDamagedStock(promisePool, {
    productId: Number(req.params.id),
    quantity,
    source,
    reason,
    notes,
    staffName: req.staff?.username || "Admin",
  });

  res.json({
    success: true,
    message: `Marked ${result.quantityDamaged} unit(s) of ${result.productName} as damaged`,
    result,
  });
}));

// -------------------------
// PUT allocate / adjust physical & online stock, threshold, bulk limit (admin only)
// -------------------------
router.put("/:id/allocate-stock", requireAdmin, handle(async (req, res) => {
  const productId = Number(req.params.id);
  const {
    stock,
    online_stock,
    low_stock_threshold,
    max_order_quantity,
    is_featured,
    reason,
  } = req.body || {};

  const physicalStock = Number.parseInt(stock, 10);
  const onlineStock = Number.parseInt(online_stock, 10);
  const threshold = low_stock_threshold !== undefined ? Number.parseInt(low_stock_threshold, 10) : undefined;
  const maxQty = max_order_quantity !== undefined ? Number.parseInt(max_order_quantity, 10) : undefined;
  const featured = is_featured !== undefined ? (is_featured ? 1 : 0) : undefined;

  if (!Number.isInteger(physicalStock) || physicalStock < 0) {
    return res.status(400).json({ success: false, message: "Physical stock must be 0 or greater" });
  }
  if (!Number.isInteger(onlineStock) || onlineStock < 0) {
    return res.status(400).json({ success: false, message: "Online stock must be 0 or greater" });
  }

  await withTransaction(promisePool, async (connection) => {
    const [rows] = await connection.query(
      "SELECT id, name, barcode, stock, online_stock, low_stock_threshold, max_order_quantity, is_featured FROM products WHERE id = ? AND deleted = 0 FOR UPDATE",
      [productId]
    );
    if (rows.length === 0) {
      const err = new Error("Product not found");
      err.status = 404;
      throw err;
    }

    const current = rows[0];
    const prevPhysical = Number(current.stock || 0);
    const prevOnline = Number(current.online_stock || 0);

    const nextThreshold =
      threshold !== undefined && Number.isInteger(threshold) && threshold >= 1
        ? threshold
        : Number(current.low_stock_threshold || 10);
    const nextMaxQty =
      maxQty !== undefined && Number.isInteger(maxQty) && maxQty >= 1
        ? maxQty
        : Number(current.max_order_quantity || 5);
    const nextFeatured = featured !== undefined ? featured : Number(current.is_featured || 0);

    await connection.query(
      `UPDATE products
       SET stock = ?, online_stock = ?, low_stock_threshold = ?, max_order_quantity = ?, is_featured = ?
       WHERE id = ?`,
      [physicalStock, onlineStock, nextThreshold, nextMaxQty, nextFeatured, productId]
    );

    const deltaPhysical = physicalStock - prevPhysical;
    const deltaOnline = onlineStock - prevOnline;
    const netDelta = deltaPhysical + deltaOnline;

    if (deltaPhysical !== 0 || deltaOnline !== 0) {
      const logType = netDelta >= 0 ? "IN" : "OUT";
      const logQty = Math.abs(netDelta) || Math.abs(deltaPhysical) || Math.abs(deltaOnline);
      const detail = `Stock Allocation (Physical: ${prevPhysical}→${physicalStock}, Online: ${prevOnline}→${onlineStock})${reason ? ` - ${reason}` : ""}`;
      await connection.query(
        `INSERT INTO inventory_logs (product_id, product_name, barcode, type, quantity, reason, staff)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          productId,
          current.name,
          current.barcode || null,
          logType,
          logQty,
          detail,
          req.staff?.username || "Admin",
        ]
      );
    }
  });

  res.json({ success: true, message: "Stock allocation and settings updated" });
}));

// -------------------------
// GET product by barcode
// -------------------------
router.get("/barcode/:barcode", handle(async (req, res) => {
  const [results] = await promisePool.query("SELECT * FROM products WHERE barcode = ? AND deleted = 0 LIMIT 1", [
    req.params.barcode,
  ]);

  if (results.length === 0) {
    return res.json({ success: false, message: "Product not found" });
  }

  const product = results[0];
  res.json({
    success: true,
    product: {
      ...product,
      stock: Number(product.stock ?? 0),
      online_stock: Number(product.online_stock ?? 0),
      damaged_stock: Number(product.damaged_stock ?? 0),
      barcode: String(product.barcode),
      size: cleanSize(product.size),
    },
  });
}));

// -------------------------
// CHECKOUT  (staff and admin)
// -------------------------
router.post("/checkout", handle(async (req, res) => {
  const { items, customerName, checkoutDepartment } = req.body || {};

  const result = await runCheckout(promisePool, {
    items,
    customerName,
    checkoutDepartment,
    staffId: req.staff.id,
  });

  res.json({ success: true, message: "Payment successful", receiptId: result.receiptId, total: result.total });
}));

// -------------------------
// RESTOCK  (admin only)
// -------------------------
router.post("/restock", requireAdmin, handle(async (req, res) => {
  const { productId, amount, onlineAmount, target, supplier, costPrice, notes } = req.body || {};

  const result = await runRestock(promisePool, {
    productId,
    amount,
    onlineAmount,
    target,
    supplier,
    costPrice,
    notes,
    staffName: req.staff.username,
  });

  res.json({
    success: true,
    message: "Restock successful",
    newStock: result.newStock,
    previousStock: result.previousStock,
    newOnlineStock: result.newOnlineStock,
    previousOnlineStock: result.previousOnlineStock,
    restockId: result.restockId,
  });
}));

// -------------------------
// ADD new product
// -------------------------
router.post("/", upload.single("image"), uploadLimiter, handle(async (req, res) => {
  const settings = await getAppSettings(promisePool);
  const name = req.body?.name?.trim();
  const category = req.body?.category?.trim();
  const barcode = req.body?.barcode?.toString().trim();
  const size = cleanSize(req.body?.size);
  const department = req.body?.department || "";
  const price = Number(req.body?.price);
  const stock = Number(req.body?.stock ?? 0);
  const onlineStock = Number(req.body?.online_stock ?? req.body?.onlineStock ?? stock);
  const lowStockThreshold = Number(req.body?.low_stock_threshold ?? settings.low_stock_threshold ?? 10);
  const maxOrderQuantity = Number(req.body?.max_order_quantity ?? settings.max_order_quantity ?? 5);
  const isFeatured = req.body?.is_featured === "1" || req.body?.is_featured === true || req.body?.is_featured === 1 ? 1 : 0;

  if (!name || !price || !category || !barcode) {
    await discardTemporaryUpload(req.file);
    return res.status(400).json({ success: false, message: "Missing required fields" });
  }
  if (!Number.isFinite(price) || price < 0) {
    await discardTemporaryUpload(req.file);
    return res.status(400).json({ success: false, message: "Price must be a positive number" });
  }
  if (!Number.isInteger(stock) || stock < 0 || !Number.isInteger(onlineStock) || onlineStock < 0) {
    await discardTemporaryUpload(req.file);
    return res.status(400).json({ success: false, message: "Stock must be zero or a positive whole number" });
  }

  const stored = req.file ? await saveUpload(req.file, { kind: "product" }) : null;
  const image = stored?.relativePath || "";

  try {
    const [result] = await promisePool.query(
      `INSERT INTO products (name, price, category, barcode, stock, online_stock, low_stock_threshold, max_order_quantity, is_featured, image, size, department)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, price, category, barcode, stock, onlineStock, lowStockThreshold, maxOrderQuantity, isFeatured, image, size, department]
    );

    if (stock + onlineStock > 0) {
      await promisePool.query(
        `INSERT INTO inventory_logs (product_id, product_name, barcode, type, quantity, reason, staff)
         VALUES (?, ?, ?, 'IN', ?, ?, ?)`,
        [
          result.insertId,
          name,
          barcode,
          stock + onlineStock,
          `Initial Stock (Physical: ${stock}, Online: ${onlineStock})`,
          req.staff?.username || "Admin",
        ]
      );
    }

    res.json({ success: true, id: result.insertId, message: "Product added successfully" });
  } catch (error) {
    if (image) await removeUpload(image, "product");
    else await discardTemporaryUpload(req.file);
    throw error;
  }
}));

// -------------------------
// UPDATE product
// -------------------------
router.put("/:id", upload.single("image"), uploadLimiter, handle(async (req, res) => {
  const id = Number(req.params.id);
  const name = req.body?.name?.trim();
  const category = req.body?.category?.trim();
  const barcode = req.body?.barcode?.toString().trim();
  const size = cleanSize(req.body?.size);
  const department = req.body?.department || "";
  const price = Number(req.body?.price);
  const stock = Number(req.body?.stock ?? 0);
  const onlineStock = req.body?.online_stock !== undefined ? Number(req.body.online_stock) : undefined;

  if (!name || !price || !category || !barcode) {
    await discardTemporaryUpload(req.file);
    return res.status(400).json({ success: false, message: "Missing required fields" });
  }
  if (!Number.isFinite(price) || price < 0) {
    await discardTemporaryUpload(req.file);
    return res.status(400).json({ success: false, message: "Price must be a positive number" });
  }
  if (!Number.isInteger(stock) || stock < 0) {
    await discardTemporaryUpload(req.file);
    return res.status(400).json({ success: false, message: "Stock must be zero or a positive whole number" });
  }

  const [rows] = await promisePool.query("SELECT image, online_stock FROM products WHERE id = ?", [id]);
  if (rows.length === 0) {
    await discardTemporaryUpload(req.file);
    return res.status(404).json({ success: false, message: "Product not found" });
  }

  const stored = req.file ? await saveUpload(req.file, { kind: "product" }) : null;
  const newImage = stored?.relativePath || null;
  const oldImage = rows[0].image;
  const effectiveOnlineStock =
    onlineStock !== undefined && Number.isInteger(onlineStock) && onlineStock >= 0
      ? onlineStock
      : Number(rows[0].online_stock || 0);

  const sql = `UPDATE products SET name = ?, price = ?, category = ?, barcode = ?, stock = ?, online_stock = ?, size = ?, department = ?
               ${newImage ? ", image = ?" : ""} WHERE id = ?`;
  const params = [name, price, category, barcode, stock, effectiveOnlineStock, size, department];
  if (newImage) params.push(newImage);
  params.push(id);

  try {
    await promisePool.query(sql, params);
  } catch (error) {
    if (newImage) await removeUpload(newImage, "product");
    throw error;
  }

  if (newImage && oldImage && oldImage !== newImage) await removeUpload(oldImage, "product");

  res.json({ success: true, message: "Product updated successfully" });
}));

router.put("/:id/update-category", handle(async (req, res) => {
  const { category } = req.body || {};
  if (!category) return res.status(400).json({ success: false, message: "Category is required" });

  const [result] = await promisePool.query("UPDATE products SET category = ? WHERE id = ?", [
    category,
    Number(req.params.id),
  ]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ success: false, message: "Product not found" });
  }
  res.json({ success: true, message: "Category updated" });
}));

// -------------------------
// ADD stock (admin only)
// -------------------------
router.put("/:id/add-stock", requireAdmin, handle(async (req, res) => {
  const stockAmount = Number.parseInt(req.body?.amount, 10);
  const target = req.body?.target === "online" ? "online_stock" : "stock";
  if (!Number.isInteger(stockAmount) || stockAmount <= 0) {
    return res.status(400).json({ success: false, message: "Invalid stock amount" });
  }

  const [result] = await promisePool.query(`UPDATE products SET ${target} = ${target} + ? WHERE id = ? AND deleted = 0`, [
    stockAmount,
    Number(req.params.id),
  ]);
  if (result.affectedRows === 0) {
    return res.status(404).json({ success: false, message: "Product not found" });
  }

  res.json({ success: true, message: "Stock added" });
}));

router.put("/:id/update-image", upload.single("image"), uploadLimiter, handle(async (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: "No image uploaded" });

  const [rows] = await promisePool.query("SELECT image FROM products WHERE id = ?", [Number(req.params.id)]);
  if (rows.length === 0) {
    await discardTemporaryUpload(req.file);
    return res.status(404).json({ success: false, message: "Product not found" });
  }

  const stored = await saveUpload(req.file, { kind: "product" });
  const newPath = stored.relativePath;
  try {
    await promisePool.query("UPDATE products SET image = ? WHERE id = ?", [newPath, Number(req.params.id)]);
  } catch (error) {
    await removeUpload(newPath, "product");
    throw error;
  }
  if (rows[0].image && rows[0].image !== newPath) await removeUpload(rows[0].image, "product");

  res.json({ success: true, message: "Image updated", newImage: newPath });
}));

router.put("/:id/remove-image", handle(async (req, res) => {
  const [rows] = await promisePool.query("SELECT image FROM products WHERE id = ?", [Number(req.params.id)]);
  if (rows.length === 0) {
    return res.status(404).json({ success: false, message: "Product not found" });
  }

  await promisePool.query("UPDATE products SET image = '' WHERE id = ?", [Number(req.params.id)]);
  await removeUpload(rows[0].image, "product");

  res.json({ success: true, message: "Image removed" });
}));

// -------------------------
// DELETE product (admin only)
// -------------------------
router.delete("/:id", requireAdmin, handle(async (req, res) => {
  const [rows] = await promisePool.query("SELECT image FROM products WHERE id = ?", [Number(req.params.id)]);
  if (rows.length === 0) {
    return res.status(404).json({ success: false, message: "Product not found" });
  }

  await promisePool.query("UPDATE products SET deleted = 1 WHERE id = ?", [Number(req.params.id)]);
  await removeUpload(rows[0].image, "product");

  res.json({ success: true, message: "Product deleted successfully" });
}));

// -------------------------
// GET sales (admin only)
// -------------------------
router.get("/sales", requireAdmin, handle(async (req, res) => {
  const [results] = await promisePool.query(`
    SELECT
      si.id, si.receipt_id, si.product_id, si.product_name, si.barcode,
      si.quantity, si.price, si.total, si.created_at,
      s.total as receipt_total,
      s.customer_name,
      s.customer_type as customer_type,
      s.checkout_department as checkout_department,
      p.category as category,
      p.department as department,
      p.deleted as product_deleted
    FROM sales_items si
    LEFT JOIN sales s ON si.receipt_id = s.receipt_id
    LEFT JOIN products p ON si.product_id = p.id
    ORDER BY si.created_at DESC
  `);

  res.json({ success: true, sales: results });
}));

// -------------------------
// GET restock logs (admin only)
// -------------------------
router.get("/restocks", requireAdmin, handle(async (req, res) => {
  const [results] = await promisePool.query(`
    SELECT r.*, p.name as product_name
    FROM restocks r
    LEFT JOIN products p ON r.product_id = p.id
    ORDER BY r.created_at DESC
  `);

  res.json({ success: true, restocks: results });
}));

// -------------------------
// GET distinct suppliers used in past restocks (admin only)
// -------------------------
router.get("/suppliers", requireAdmin, handle(async (req, res) => {
  const [results] = await promisePool.query(`
    SELECT TRIM(supplier) AS supplier,
           COUNT(*) AS times_used,
           MAX(created_at) AS last_used
    FROM restocks
    WHERE supplier IS NOT NULL AND TRIM(supplier) <> ''
    GROUP BY TRIM(supplier)
    ORDER BY last_used DESC, times_used DESC
  `);

  res.json({ success: true, suppliers: results });
}));

module.exports = router;
