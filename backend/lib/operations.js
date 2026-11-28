"use strict";

/**
 * Business logic for the core inventory & money paths:
 * - POS checkout (deducts from physical `stock`)
 * - Restock (supports physical, online, or split allocation)
 * - Damaged / unsellable stock recording
 * - E-commerce payment verification, stock reservation, 3-day expiration, and automatic stock restoration
 */

const crypto = require("crypto");
const { sendOrderNotificationEmail } = require("./emailNotifications");

class OperationError extends Error {
  constructor(message, status = 400, code = "OPERATION_FAILED") {
    super(message);
    this.name = "OperationError";
    this.status = status;
    this.code = code;
  }
}

// No ambiguous glyphs (0/O, 1/I) so codes can be read aloud over the counter.
const PICKUP_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PICKUP_CODE_LENGTH = 6;

/** First receipt number handed out. */
const RECEIPT_START = 1000;

async function allocateReceiptId(connection) {
  if (connection.dialect === "postgres") {
    const [rows] = await connection.query(
      "UPDATE receipt_counters SET value = value + 1 WHERE name = 'pos' RETURNING value AS receipt_id"
    );
    if (rows.length === 0) {
      throw new OperationError("Receipt counter is not initialised. Run the database migrations.", 500, "COUNTER_MISSING");
    }
    return Number(rows[0].receipt_id);
  }

  const [result] = await connection.query(
    "UPDATE receipt_counters SET value = LAST_INSERT_ID(value + 1) WHERE name = 'pos'"
  );
  if (result.affectedRows === 0) {
    throw new OperationError("Receipt counter is not initialised. Run the database migrations.", 500, "COUNTER_MISSING");
  }
  const [[row]] = await connection.query("SELECT LAST_INSERT_ID() AS receipt_id");
  return Number(row.receipt_id);
}

function generatePickupCode() {
  const bytes = crypto.randomBytes(PICKUP_CODE_LENGTH);
  let code = "";
  for (let i = 0; i < PICKUP_CODE_LENGTH; i += 1) {
    code += PICKUP_CODE_CHARS[bytes[i] % PICKUP_CODE_CHARS.length];
  }
  return code;
}

async function withTransaction(pool, fn) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    return result;
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error("Rollback failed:", rollbackError);
    }
    throw error;
  } finally {
    connection.release();
  }
}

const normaliseItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    throw new OperationError("Cart is empty", 400, "EMPTY_CART");
  }
  return items.map((item, index) => {
    const barcode = item?.barcode === undefined || item?.barcode === null ? "" : String(item.barcode).trim();
    const quantity = Number(item?.quantity ?? 1);
    if (!barcode) {
      throw new OperationError(`Item ${index + 1} is missing a barcode`, 400, "INVALID_ITEM");
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new OperationError(`Item ${index + 1} has an invalid quantity`, 400, "INVALID_ITEM");
    }
    return { barcode, quantity };
  });
};

/**
 * Records a physical POS sale (deducts from physical `stock`).
 */
async function runCheckout(pool, { items, customerName, checkoutDepartment, staffId }) {
  const cleanItems = normaliseItems(items);
  const name = typeof customerName === "string" && customerName.trim() ? customerName.trim() : null;
  const department =
    typeof checkoutDepartment === "string" && checkoutDepartment.trim() ? checkoutDepartment.trim() : "";

  return withTransaction(pool, async (connection) => {
    const receiptId = await allocateReceiptId(connection);

    await connection.query(
      `INSERT INTO sales (receipt_id, total, adminId, customer_name, checkout_department, customer_type)
       VALUES (?, 0, ?, ?, ?, ?)`,
      [receiptId, staffId ?? null, name, department, department]
    );

    let total = 0;
    const lines = [];

    for (const item of cleanItems) {
      const [rows] = await connection.query(
        "SELECT id, name, price, stock, barcode FROM products WHERE barcode = ? AND deleted = 0 LIMIT 1 FOR UPDATE",
        [item.barcode]
      );

      if (rows.length === 0) {
        throw new OperationError(`Product ${item.barcode} not found`, 404, "PRODUCT_NOT_FOUND");
      }

      const product = rows[0];
      const stock = Number(product.stock || 0);

      if (stock < item.quantity) {
        throw new OperationError(
          `${product.name} has insufficient physical store stock (requested ${item.quantity}, available ${stock})`,
          409,
          "INSUFFICIENT_STOCK"
        );
      }

      const lineTotal = Number(product.price) * item.quantity;
      total += lineTotal;

      await connection.query("UPDATE products SET stock = stock - ? WHERE id = ?", [
        item.quantity,
        product.id,
      ]);

      await connection.query(
        `INSERT INTO sales_items (product_id, barcode, quantity, price, total, product_name, receipt_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [product.id, product.barcode, item.quantity, product.price, lineTotal, product.name, receiptId]
      );

      await connection.query(
        `INSERT INTO inventory_logs (receipt_id, product_id, product_name, type, quantity, reason, staff)
         VALUES (?, ?, ?, 'OUT', ?, 'POS Walk-in Sale (Physical Stock)', ?)`,
        [receiptId, product.id, product.name, item.quantity, name || "System"]
      );

      lines.push({ productId: product.id, name: product.name, quantity: item.quantity, lineTotal });
    }

    await connection.query("UPDATE sales SET total = ? WHERE receipt_id = ?", [total, receiptId]);

    return { receiptId, total, lines };
  });
}

/**
 * Adds stock to a product (supports physical stock, online stock, or split allocation).
 */
async function runRestock(pool, { productId, amount, onlineAmount = 0, target = "physical", supplier, costPrice, notes, staffName }) {
  const productIdNum = Number(productId);
  const quantity = Number(amount || 0);
  const onlineQty = Number(onlineAmount || 0);
  const parsedCostPrice = costPrice === undefined || costPrice === null || costPrice === "" ? null : Number(costPrice);

  if (!Number.isInteger(productIdNum) || productIdNum <= 0) {
    throw new OperationError("Invalid product", 400, "INVALID_PRODUCT");
  }

  let addPhysical = 0;
  let addOnline = 0;

  if (target === "online") {
    addOnline = quantity > 0 ? quantity : onlineQty;
  } else if (target === "split") {
    addPhysical = quantity;
    addOnline = onlineQty;
  } else {
    addPhysical = quantity;
    addOnline = onlineQty > 0 ? onlineQty : 0;
  }

  if (!Number.isInteger(addPhysical) || addPhysical < 0 || !Number.isInteger(addOnline) || addOnline < 0 || (addPhysical + addOnline <= 0)) {
    throw new OperationError("Invalid restock quantity", 400, "INVALID_AMOUNT");
  }
  if (!supplier || !String(supplier).trim()) {
    throw new OperationError("Supplier is required", 400, "SUPPLIER_REQUIRED");
  }
  if (parsedCostPrice !== null && (!Number.isFinite(parsedCostPrice) || parsedCostPrice < 0)) {
    throw new OperationError("Invalid cost price", 400, "INVALID_COST");
  }

  return withTransaction(pool, async (connection) => {
    const [rows] = await connection.query("SELECT stock, online_stock, name FROM products WHERE id = ? FOR UPDATE", [
      productIdNum,
    ]);

    if (rows.length === 0) {
      throw new OperationError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }

    const productName = rows[0].name;
    const previousStock = Number(rows[0].stock || 0);
    const previousOnlineStock = Number(rows[0].online_stock || 0);
    const newStock = previousStock + addPhysical;
    const newOnlineStock = previousOnlineStock + addOnline;
    const totalAdded = addPhysical + addOnline;

    await connection.query("UPDATE products SET stock = ?, online_stock = ? WHERE id = ?", [
      newStock,
      newOnlineStock,
      productIdNum,
    ]);

    const poolLabel =
      addPhysical > 0 && addOnline > 0
        ? `Physical +${addPhysical}, Online +${addOnline}`
        : addOnline > 0
          ? `Online Stock +${addOnline}`
          : `Physical Stock +${addPhysical}`;

    const [restock] = await connection.query(
      `INSERT INTO restocks (product_id, quantity_added, previous_stock, new_stock, reason, supplier, cost_price, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productIdNum,
        totalAdded,
        previousStock + previousOnlineStock,
        newStock + newOnlineStock,
        `${String(supplier).trim()} (${poolLabel}) | ${notes || ""}`,
        String(supplier).trim(),
        parsedCostPrice,
        notes ? `${notes} [${poolLabel}]` : `[${poolLabel}]`,
      ]
    );

    await connection.query(
      `INSERT INTO inventory_logs (product_id, product_name, type, quantity, reason, staff)
       VALUES (?, ?, 'IN', ?, ?, ?)`,
      [productIdNum, productName, totalAdded, `Restock (${poolLabel}) - ${String(supplier).trim()}`, staffName || "System"]
    );

    return {
      restockId: restock.insertId,
      previousStock,
      newStock,
      previousOnlineStock,
      newOnlineStock,
      productName,
    };
  });
}

/**
 * Marks units of a product as damaged or unsellable, deducting from either physical or online stock.
 */
async function recordDamagedStock(pool, { productId, quantity, source = "physical", reason, notes, staffName }) {
  const productIdNum = Number(productId);
  const qty = Number(quantity);
  const cleanSource = source === "online" ? "online" : "physical";
  const cleanReason = typeof reason === "string" ? reason.trim() : "";

  if (!Number.isInteger(productIdNum) || productIdNum <= 0) {
    throw new OperationError("Invalid product", 400, "INVALID_PRODUCT");
  }
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new OperationError("Quantity must be a positive whole number", 400, "INVALID_QUANTITY");
  }
  if (!cleanReason) {
    throw new OperationError("Damage reason is required", 400, "REASON_REQUIRED");
  }

  return withTransaction(pool, async (connection) => {
    const [rows] = await connection.query(
      "SELECT id, name, barcode, stock, online_stock, damaged_stock FROM products WHERE id = ? AND deleted = 0 FOR UPDATE",
      [productIdNum]
    );
    if (rows.length === 0) {
      throw new OperationError("Product not found", 404, "PRODUCT_NOT_FOUND");
    }

    const product = rows[0];
    const currentPhysical = Number(product.stock || 0);
    const currentOnline = Number(product.online_stock || 0);
    const currentDamaged = Number(product.damaged_stock || 0);

    if (cleanSource === "online") {
      if (currentOnline < qty) {
        throw new OperationError(
          `Cannot mark ${qty} units as damaged from online stock (only ${currentOnline} available)`,
          400,
          "INSUFFICIENT_ONLINE_STOCK"
        );
      }
      await connection.query(
        "UPDATE products SET online_stock = online_stock - ?, damaged_stock = damaged_stock + ? WHERE id = ?",
        [qty, qty, productIdNum]
      );
    } else {
      if (currentPhysical < qty) {
        throw new OperationError(
          `Cannot mark ${qty} units as damaged from physical stock (only ${currentPhysical} available)`,
          400,
          "INSUFFICIENT_PHYSICAL_STOCK"
        );
      }
      await connection.query(
        "UPDATE products SET stock = stock - ?, damaged_stock = damaged_stock + ? WHERE id = ?",
        [qty, qty, productIdNum]
      );
    }

    await connection.query(
      `INSERT INTO damaged_products (product_id, product_name, barcode, quantity, source, reason, notes, staff)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        productIdNum,
        product.name,
        product.barcode || null,
        qty,
        cleanSource,
        cleanReason,
        notes || null,
        staffName || "Admin",
      ]
    );

    const logReason = `Damaged / Unsellable (${cleanSource === "online" ? "Online Stock" : "Physical Stock"}): ${cleanReason}${notes ? ` - ${notes}` : ""}`;
    await connection.query(
      `INSERT INTO inventory_logs (product_id, product_name, barcode, type, quantity, reason, staff)
       VALUES (?, ?, ?, 'OUT', ?, ?, ?)`,
      [productIdNum, product.name, product.barcode || null, qty, logReason, staffName || "Admin"]
    );

    return {
      productId: productIdNum,
      productName: product.name,
      quantityDamaged: qty,
      source: cleanSource,
      newPhysicalStock: cleanSource === "physical" ? currentPhysical - qty : currentPhysical,
      newOnlineStock: cleanSource === "online" ? currentOnline - qty : currentOnline,
      newDamagedStock: currentDamaged + qty,
    };
  });
}

/** Removes stock for an order's lines and writes the matching ledger entries. */
async function applyOrderStockOut(connection, { orderId, items, reason, receiptId, useOnlineStock = false }) {
  const col = useOnlineStock ? "online_stock" : "stock";
  for (const item of items) {
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) continue;

    await connection.query(`UPDATE products SET ${col} = GREATEST(${col} - ?, 0) WHERE id = ?`, [
      quantity,
      item.product_id,
    ]);

    await connection.query(
      `INSERT INTO inventory_logs (product_id, product_name, type, quantity, reason, staff, receipt_id)
       VALUES (?, ?, 'OUT', ?, ?, 'System', ?)`,
      [item.product_id, item.product_name, quantity, reason, receiptId ?? orderId]
    );
  }
}

/**
 * Restores reserved online_stock for an ecom_order when it is cancelled, rejected, or expires after 3 days.
 * Guarded by `stock_reserved = 1` so stock can never be restored twice for the same order.
 */
async function restoreEcomOrderStock(connection, { orderId, reason, staffName = "System" }) {
  const [orders] = await connection.query(
    "SELECT id, stock_reserved FROM ecom_orders WHERE id = ? FOR UPDATE",
    [orderId]
  );
  if (orders.length === 0) return { restored: false, itemsRestored: 0 };

  if (Number(orders[0].stock_reserved) !== 1) {
    return { restored: false, itemsRestored: 0 };
  }

  const [items] = await connection.query(
    "SELECT product_id, product_name, quantity FROM ecom_order_items WHERE order_id = ?",
    [orderId]
  );

  for (const item of items) {
    const qty = Number(item.quantity || 0);
    if (qty <= 0) continue;

    await connection.query(
      "UPDATE products SET online_stock = online_stock + ? WHERE id = ?",
      [qty, item.product_id]
    );

    await connection.query(
      `INSERT INTO inventory_logs (product_id, product_name, type, quantity, reason, staff, receipt_id)
       VALUES (?, ?, 'IN', ?, ?, ?, ?)`,
      [
        item.product_id,
        item.product_name,
        qty,
        reason || `Stock Restored (Order #${orderId})`,
        staffName,
        orderId,
      ]
    );
  }

  await connection.query("UPDATE ecom_orders SET stock_reserved = 0 WHERE id = ?", [orderId]);
  return { restored: true, itemsRestored: items.length };
}

/**
 * Automatically cancels unpaid orders older than 3 days (past their expires_at deadline)
 * and restores their reserved online_stock back to inventory.
 */
async function expireOverdueOrders(pool) {
  try {
    const [overdue] = await pool.query(
      `SELECT id, customer_full_name, customer_email, total_amount
       FROM ecom_orders
       WHERE status = 'Pending Payment Verification'
         AND payment_status != 'verified'
         AND (
           (expires_at IS NOT NULL AND expires_at < NOW())
           OR (expires_at IS NULL AND created_at < DATE_SUB(NOW(), INTERVAL 3 DAY))
         )`
    );

    if (!overdue || overdue.length === 0) return 0;

    let expiredCount = 0;
    for (const order of overdue) {
      await withTransaction(pool, async (connection) => {
        const [locked] = await connection.query(
          "SELECT id, status, payment_status FROM ecom_orders WHERE id = ? FOR UPDATE",
          [order.id]
        );
        if (
          locked.length === 0 ||
          locked[0].status !== "Pending Payment Verification" ||
          locked[0].payment_status === "verified"
        ) {
          return;
        }

        await connection.query(
          `UPDATE ecom_orders
           SET status = 'Cancelled',
               payment_status = 'rejected',
               cancelled_reason = 'Automatically cancelled after 3-day payment deadline'
           WHERE id = ?`,
          [order.id]
        );

        await restoreEcomOrderStock(connection, {
          orderId: order.id,
          reason: `Auto-Restored Stock (Order #${order.id} Expired After 3-Day Deadline)`,
          staffName: "System (3-Day Expiry)",
        });
        expiredCount += 1;
      });

      sendOrderNotificationEmail({
        to: order.customer_email,
        customerName: order.customer_full_name,
        orderId: order.id,
        status: "Cancelled",
        totalAmount: order.total_amount,
        notes: "3-day payment deadline expired — reserved stock returned to inventory",
      }).catch(() => {});
    }

    if (expiredCount > 0) {
      console.log(`[EXPIRY] Auto-cancelled ${expiredCount} overdue unpaid order(s) and restored online stock.`);
    }
    return expiredCount;
  } catch (err) {
    console.error("[EXPIRY] Failed checking overdue orders:", err.message);
    return 0;
  }
}

/**
 * Confirms an e-commerce payment: marks the order verified, allocates a unique
 * pickup code, and finalizes stock reservation (or deducts online_stock if not yet reserved).
 */
async function verifyEcomPayment(pool, { orderId, verifiedBy }) {
  const id = Number(orderId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new OperationError("Invalid order", 400, "INVALID_ORDER");
  }

  const result = await withTransaction(pool, async (connection) => {
    const [orders] = await connection.query(
      "SELECT id, status, payment_status, stock_reserved, customer_full_name, customer_email, total_amount FROM ecom_orders WHERE id = ? FOR UPDATE",
      [id]
    );

    if (orders.length === 0) {
      throw new OperationError("Order not found", 404, "ORDER_NOT_FOUND");
    }

    if (orders[0].payment_status === "verified") {
      throw new OperationError("Payment is already verified", 409, "ALREADY_VERIFIED");
    }

    let pickupCode = null;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const candidate = generatePickupCode();
      const [clash] = await connection.query("SELECT id FROM ecom_orders WHERE pickup_code = ?", [candidate]);
      if (clash.length === 0) {
        pickupCode = candidate;
        break;
      }
    }
    if (!pickupCode) {
      throw new OperationError("Could not allocate a pickup code", 500, "PICKUP_CODE_EXHAUSTED");
    }

    const [items] = await connection.query(
      "SELECT product_id, quantity, product_name FROM ecom_order_items WHERE order_id = ?",
      [id]
    );

    // If stock was not already reserved at order creation, deduct from online_stock now
    if (Number(orders[0].stock_reserved) !== 1) {
      await applyOrderStockOut(connection, {
        orderId: id,
        items,
        reason: `Ecommerce Order #${id} (Verified)`,
        receiptId: id,
        useOnlineStock: true,
      });
    }

    await connection.query(
      `UPDATE ecom_orders
       SET payment_status = 'verified', status = 'Payment Verified', pickup_code = ?, verified_at = NOW(), stock_reserved = 1
       WHERE id = ?`,
      [pickupCode, id]
    );

    await connection.query(
      "UPDATE ecom_payments SET status = 'verified', verified_by = ?, verified_at = NOW() WHERE order_id = ?",
      [verifiedBy ?? null, id]
    );

    return {
      orderId: id,
      pickupCode,
      itemsReleased: items.length,
      customerEmail: orders[0].customer_email,
      customerName: orders[0].customer_full_name,
      totalAmount: orders[0].total_amount,
    };
  });

  sendOrderNotificationEmail({
    to: result.customerEmail,
    customerName: result.customerName,
    orderId: result.orderId,
    status: "Payment Verified",
    pickupCode: result.pickupCode,
    totalAmount: result.totalAmount,
  }).catch(() => {});

  return result;
}

module.exports = {
  OperationError,
  RECEIPT_START,
  generatePickupCode,
  allocateReceiptId,
  withTransaction,
  runCheckout,
  runRestock,
  recordDamagedStock,
  applyOrderStockOut,
  restoreEcomOrderStock,
  expireOverdueOrders,
  verifyEcomPayment,
};
