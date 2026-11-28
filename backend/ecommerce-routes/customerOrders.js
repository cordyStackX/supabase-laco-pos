const { Router } = require('express');
const { promisePool } = require('../db');
const { authenticateToken, requireCustomer } = require('../ecommerce-middleware/auth');
const { expireOverdueOrders, restoreEcomOrderStock, withTransaction } = require('../lib/operations');
const { getAppSettings } = require('../lib/schemaUpgrade');
const { sendOrderNotificationEmail } = require('../lib/emailNotifications');

const router = Router();

router.use(authenticateToken, requireCustomer);

router.post('/', async (req, res) => {
  await expireOverdueOrders(promisePool);
  const settings = await getAppSettings(promisePool);
  const connection = await promisePool.getConnection();
  try {
    await connection.beginTransaction();

    const { items, totalAmount, customerInfo, paymentMethod } = req.body;
    const normalizedPaymentMethod =
      typeof paymentMethod === 'string' && paymentMethod.trim() ? paymentMethod.trim() : 'GCash';

    if (normalizedPaymentMethod.toLowerCase() !== 'gcash') {
      await connection.rollback();
      return res.status(400).json({ message: 'GCash is the only supported online payment method' });
    }

    if (!items || items.length === 0) {
      await connection.rollback();
      return res.status(400).json({ message: 'Order must contain at least one item' });
    }

    if (!customerInfo || !customerInfo.fullName || !customerInfo.email || !customerInfo.contactNumber) {
      await connection.rollback();
      return res.status(400).json({ message: 'Customer information is required' });
    }

    const maxTotalItems = Number(settings.max_total_order_items || 20);
    const totalOrderQty = items.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
    if (totalOrderQty > maxTotalItems) {
      await connection.rollback();
      return res.status(400).json({
        message: `Bulk purchase restriction: Maximum ${maxTotalItems} total units allowed per online order.`,
      });
    }

    // Check active uncompleted orders for this customer to prevent bypassing bulk limits across multiple orders
    const [activeCustomerItems] = await connection.query(
      `SELECT oi.product_id, SUM(oi.quantity) AS reserved_qty
       FROM ecom_order_items oi
       JOIN ecom_orders o ON oi.order_id = o.id
       WHERE o.customer_id = ?
         AND o.status IN ('Pending Payment Verification', 'Payment Verified', 'Preparing', 'Ready for Pickup')
       GROUP BY oi.product_id`,
      [req.user.id]
    );
    const activeQtyByProduct = new Map(
      activeCustomerItems.map((row) => [Number(row.product_id), Number(row.reserved_qty || 0)])
    );

    const validatedItems = [];
    for (const item of items) {
      const qty = Number(item.quantity || 0);
      if (!Number.isInteger(qty) || qty <= 0) {
        await connection.rollback();
        return res.status(400).json({ message: `Invalid quantity for ${item.name || 'item'}` });
      }

      const [productRows] = await connection.query(
        'SELECT id, stock, online_stock, name, price, max_order_quantity FROM products WHERE id = ? AND deleted = 0 FOR UPDATE',
        [item.product]
      );
      if (productRows.length === 0) {
        await connection.rollback();
        return res.status(404).json({ message: `Product not found: ${item.name || item.product}` });
      }

      const prod = productRows[0];
      const availableOnline =
        prod.online_stock !== undefined && prod.online_stock !== null
          ? Number(prod.online_stock)
          : Number(prod.stock || 0);
      const maxPerProduct = Number(prod.max_order_quantity || settings.max_order_quantity || 5);
      const alreadyReservedByCustomer = activeQtyByProduct.get(Number(prod.id)) || 0;

      if (qty > maxPerProduct) {
        await connection.rollback();
        return res.status(400).json({
          message: `Bulk purchase protection: You can reserve at most ${maxPerProduct} units of "${prod.name}" per order.`,
        });
      }

      if (alreadyReservedByCustomer + qty > maxPerProduct * 2) {
        await connection.rollback();
        return res.status(400).json({
          message: `Bulk purchase protection: You already have ${alreadyReservedByCustomer} active reserved unit(s) of "${prod.name}". Complete pickup before reserving more.`,
        });
      }

      if (availableOnline < qty) {
        await connection.rollback();
        return res.status(400).json({
          message: `Insufficient online stock for ${prod.name} (requested ${qty}, available ${availableOnline})`,
        });
      }

      validatedItems.push({
        productId: prod.id,
        name: prod.name,
        quantity: qty,
        price: Number(prod.price),
        selectedSize: item.selectedSize || null,
      });
    }

    const deadlineDays = Number(settings.payment_deadline_days || 3);
    const expiresAt = new Date(Date.now() + deadlineDays * 24 * 60 * 60 * 1000);
    const computedTotal = validatedItems.reduce((sum, i) => sum + i.price * i.quantity, 0);

    const [orderResult] = await connection.query(
      `INSERT INTO ecom_orders
         (customer_id, total_amount, status, customer_full_name, customer_email, customer_contact, payment_method, stock_reserved, expires_at)
       VALUES (?, ?, 'Pending Payment Verification', ?, ?, ?, 'GCash', 1, ?)`,
      [
        req.user.id,
        computedTotal || totalAmount,
        customerInfo.fullName,
        customerInfo.email,
        customerInfo.contactNumber,
        expiresAt,
      ]
    );
    const orderId = orderResult.insertId;

    for (const item of validatedItems) {
      await connection.query(
        'INSERT INTO ecom_order_items (order_id, product_id, product_name, quantity, price, selected_size) VALUES (?, ?, ?, ?, ?, ?)',
        [orderId, item.productId, item.name, item.quantity, item.price, item.selectedSize]
      );

      // Reserve online stock immediately so another customer cannot oversell reserved items
      await connection.query(
        'UPDATE products SET online_stock = GREATEST(online_stock - ?, 0) WHERE id = ?',
        [item.quantity, item.productId]
      );

      await connection.query(
        `INSERT INTO inventory_logs (product_id, product_name, type, quantity, reason, staff, receipt_id)
         VALUES (?, ?, 'OUT', ?, ?, 'System', ?)`,
        [
          item.productId,
          item.name,
          item.quantity,
          `Online Order Reserved (#${orderId} - ${deadlineDays}-Day Payment Hold)`,
          orderId,
        ]
      );
    }

    await connection.commit();

    sendOrderNotificationEmail({
      to: customerInfo.email,
      customerName: customerInfo.fullName,
      orderId,
      status: 'Pending Payment Verification',
      totalAmount: computedTotal || totalAmount,
      expiresAt,
    }).catch(() => {});

    res.status(201).json({
      order: {
        _id: orderId,
        id: orderId,
        totalAmount: computedTotal || totalAmount,
        status: 'Pending Payment Verification',
        items,
        customerInfo,
        stockReserved: true,
        expiresAt,
        createdAt: new Date(),
      },
    });
  } catch (error) {
    await connection.rollback();
    console.error('Create order error:', error);
    res.status(500).json({ message: 'Failed to create order' });
  } finally {
    connection.release();
  }
});

router.get('/my-orders', async (req, res) => {
  try {
    await expireOverdueOrders(promisePool);
    const [orders] = await promisePool.query(
      'SELECT * FROM ecom_orders WHERE customer_id = ? ORDER BY created_at DESC',
      [req.user.id]
    );

    if (orders.length === 0) {
      return res.json({ orders: [] });
    }

    const [allItems] = await promisePool.query(
      `SELECT oi.*, p.image FROM ecom_order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id IN (?)`,
      [orders.map((o) => o.id)]
    );

    const itemsByOrderId = new Map();
    for (const item of allItems) {
      if (!itemsByOrderId.has(item.order_id)) {
        itemsByOrderId.set(item.order_id, []);
      }
      itemsByOrderId.get(item.order_id).push(item);
    }

    const formattedOrders = orders.map((order) =>
      formatOrder(order, itemsByOrderId.get(order.id) || [])
    );

    res.json({ orders: formattedOrders });
  } catch (error) {
    console.error('Get orders error:', error);
    res.status(500).json({ message: 'Failed to fetch orders' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    await expireOverdueOrders(promisePool);
    const { id } = req.params;
    const [orders] = await promisePool.query(
      'SELECT * FROM ecom_orders WHERE id = ? AND customer_id = ?',
      [id, req.user.id]
    );

    if (orders.length === 0) {
      return res.status(404).json({ message: 'Order not found' });
    }

    const [items] = await promisePool.query(
      `SELECT oi.*, p.image FROM ecom_order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = ?`,
      [id]
    );

    const [payments] = await promisePool.query(
      'SELECT * FROM ecom_payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1',
      [id]
    );

    const order = formatOrder(orders[0], items);
    if (payments.length > 0) {
      order.payment = {
        referenceNumber: payments[0].reference_number,
        paymentMethod: payments[0].payment_method,
        status: payments[0].status,
      };
    }

    res.json({ order });
  } catch (error) {
    console.error('Get order error:', error);
    res.status(500).json({ message: 'Failed to fetch order' });
  }
});

router.post('/:id/cancel', async (req, res) => {
  try {
    const { id } = req.params;
    let cancelledOrder = null;

    await withTransaction(promisePool, async (connection) => {
      const [orders] = await connection.query(
        'SELECT * FROM ecom_orders WHERE id = ? AND customer_id = ? FOR UPDATE',
        [id, req.user.id]
      );

      if (orders.length === 0) {
        const err = new Error('Order not found');
        err.status = 404;
        throw err;
      }

      if (orders[0].status !== 'Pending Payment Verification') {
        const err = new Error('Only pending orders can be cancelled');
        err.status = 400;
        throw err;
      }

      cancelledOrder = orders[0];

      await connection.query(
        "UPDATE ecom_orders SET status = 'Cancelled', cancelled_reason = 'Cancelled by customer' WHERE id = ?",
        [id]
      );

      await restoreEcomOrderStock(connection, {
        orderId: id,
        reason: `Stock Restored (Order #${id} Cancelled by Customer)`,
        staffName: 'Customer',
      });
    });

    if (cancelledOrder) {
      sendOrderNotificationEmail({
        to: cancelledOrder.customer_email,
        customerName: cancelledOrder.customer_full_name,
        orderId: cancelledOrder.id,
        status: 'Cancelled',
        totalAmount: cancelledOrder.total_amount,
        notes: 'Cancelled by customer',
      }).catch(() => {});
    }

    res.json({ message: 'Order cancelled and reserved stock restored' });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ message: error.message });
    }
    console.error('Cancel order error:', error);
    res.status(500).json({ message: 'Failed to cancel order' });
  }
});

function formatOrder(order, items = []) {
  const createdMs = new Date(order.created_at).getTime();
  const defaultExpiry = Number.isFinite(createdMs)
    ? new Date(createdMs + 3 * 24 * 60 * 60 * 1000)
    : null;

  return {
    _id: order.id,
    id: order.id,
    totalAmount: parseFloat(order.total_amount),
    status: order.status,
    paymentStatus: order.payment_status || 'pending',
    pickupCode: order.pickup_code || null,
    stockReserved: Boolean(order.stock_reserved),
    expiresAt: order.expires_at || defaultExpiry,
    cancelledReason: order.cancelled_reason || null,
    customerInfo: {
      fullName: order.customer_full_name,
      email: order.customer_email,
      contactNumber: order.customer_contact,
    },
    referenceNumber: order.reference_number,
    paymentMethod: order.payment_method,
    receiptImage: order.receipt_image,
    items: items.map((item) => ({
      product: { id: item.product_id, image: item.image },
      name: item.product_name,
      quantity: item.quantity,
      price: parseFloat(item.price),
      selectedSize: item.selected_size,
    })),
    createdAt: order.created_at,
    updatedAt: order.updated_at,
  };
}

module.exports = router;
