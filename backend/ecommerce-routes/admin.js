const { Router } = require('express');
const { promisePool } = require('../db');
const { authenticateEcomAdmin } = require('../ecommerce-middleware/auth');
const {
  expireOverdueOrders,
  restoreEcomOrderStock,
  verifyEcomPayment,
  withTransaction,
} = require('../lib/operations');
const { sendOrderNotificationEmail } = require('../lib/emailNotifications');

const router = Router();

router.use(authenticateEcomAdmin);

router.get('/payments', async (req, res) => {
  try {
    await expireOverdueOrders(promisePool);
    const { status } = req.query;
    let query = `
      SELECT p.*, o.customer_full_name, o.customer_email, o.customer_contact, o.total_amount
      FROM ecom_payments p
      JOIN ecom_orders o ON p.order_id = o.id
    `;
    const params = [];

    if (status) {
      query += ' WHERE p.status = ?';
      params.push(status);
    }

    query += ' ORDER BY p.created_at DESC';

    const [payments] = await promisePool.query(query, params);
    res.json({ payments });
  } catch (error) {
    console.error('Get payments error:', error);
    res.status(500).json({ message: 'Failed to fetch payments' });
  }
});

router.post('/payments/:paymentId/verify', async (req, res) => {
  try {
    const { paymentId } = req.params;
    const [payments] = await promisePool.query('SELECT * FROM ecom_payments WHERE id = ?', [paymentId]);
    if (payments.length === 0) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    const result = await verifyEcomPayment(promisePool, {
      orderId: payments[0].order_id,
      verifiedBy: req.user?.id,
    });

    res.json({ message: 'Payment verified successfully', pickupCode: result.pickupCode });
  } catch (error) {
    console.error('Verify payment error:', error);
    res.status(error.status || 500).json({ message: error.message || 'Failed to verify payment' });
  }
});

router.post('/payments/:paymentId/reject', async (req, res) => {
  try {
    const { paymentId } = req.params;
    const { notes } = req.body;

    const [payments] = await promisePool.query('SELECT * FROM ecom_payments WHERE id = ?', [paymentId]);
    if (payments.length === 0) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    const orderId = payments[0].order_id;
    let rejectedOrder = null;

    await withTransaction(promisePool, async (connection) => {
      const [orders] = await connection.query('SELECT * FROM ecom_orders WHERE id = ? FOR UPDATE', [orderId]);
      rejectedOrder = orders[0] || null;

      await connection.query(
        "UPDATE ecom_payments SET status = 'rejected', notes = ? WHERE id = ?",
        [notes || null, paymentId]
      );

      await connection.query(
        "UPDATE ecom_orders SET payment_status = 'rejected', status = 'Rejected', cancelled_reason = ? WHERE id = ?",
        [notes || 'Payment rejected by administrator', orderId]
      );

      await restoreEcomOrderStock(connection, {
        orderId,
        reason: `Stock Restored (Order #${orderId} Payment Rejected)`,
        staffName: 'Admin',
      });
    });

    if (rejectedOrder) {
      sendOrderNotificationEmail({
        to: rejectedOrder.customer_email,
        customerName: rejectedOrder.customer_full_name,
        orderId,
        status: 'Rejected',
        totalAmount: rejectedOrder.total_amount,
        notes,
      }).catch(() => {});
    }

    res.json({ message: 'Payment rejected and reserved stock restored' });
  } catch (error) {
    console.error('Reject payment error:', error);
    res.status(500).json({ message: 'Failed to reject payment' });
  }
});

router.put('/orders/:orderId/status', async (req, res) => {
  try {
    const { orderId } = req.params;
    const { status } = req.body;

    const validStatuses = [
      'Pending Payment Verification',
      'Payment Verified',
      'Preparing',
      'Ready for Pickup',
      'Completed',
      'Rejected',
      'Cancelled',
    ];

    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    let targetOrder = null;
    await withTransaction(promisePool, async (connection) => {
      const [orders] = await connection.query('SELECT * FROM ecom_orders WHERE id = ? FOR UPDATE', [orderId]);
      if (orders.length === 0) {
        const err = new Error('Order not found');
        err.status = 404;
        throw err;
      }
      targetOrder = orders[0];

      await connection.query('UPDATE ecom_orders SET status = ? WHERE id = ?', [status, orderId]);

      if (status === 'Rejected' || status === 'Cancelled') {
        await restoreEcomOrderStock(connection, {
          orderId,
          reason: `Stock Restored (Order #${orderId} Marked ${status})`,
          staffName: 'Admin',
        });
      }
    });

    if (targetOrder) {
      sendOrderNotificationEmail({
        to: targetOrder.customer_email,
        customerName: targetOrder.customer_full_name,
        orderId: targetOrder.id,
        status,
        pickupCode: targetOrder.pickup_code,
        totalAmount: targetOrder.total_amount,
      }).catch(() => {});
    }

    res.json({ message: 'Order status updated' });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('Update order status error:', error);
    res.status(500).json({ message: 'Failed to update order status' });
  }
});

router.post('/orders/verify-pickup', async (req, res) => {
  try {
    const { pickupCode } = req.body;

    if (!pickupCode) {
      return res.status(400).json({ message: 'Pickup code is required' });
    }

    const [orders] = await promisePool.query(
      'SELECT id, customer_full_name, customer_contact, total_amount, status, pickup_code FROM ecom_orders WHERE pickup_code = ?',
      [pickupCode.trim().toUpperCase()]
    );

    if (orders.length === 0) {
      return res.status(404).json({ message: 'Invalid pickup code' });
    }

    const order = orders[0];

    if (order.status === 'Completed') {
      return res.status(400).json({ message: 'This order has already been picked up', order });
    }

    if (order.status !== 'Ready for Pickup') {
      return res.status(400).json({ message: `Order is not ready for pickup. Current status: ${order.status}`, order });
    }

    res.json({
      message: 'Customer verified',
      order: {
        id: order.id,
        customerName: order.customer_full_name,
        contact: order.customer_contact,
        totalAmount: parseFloat(order.total_amount),
        status: order.status,
      },
    });
  } catch (error) {
    console.error('Verify pickup error:', error);
    res.status(500).json({ message: 'Failed to verify pickup code' });
  }
});

router.post('/orders/complete-pickup', async (req, res) => {
  try {
    const { pickupCode } = req.body;

    if (!pickupCode) {
      return res.status(400).json({ message: 'Pickup code is required' });
    }

    const [orders] = await promisePool.query(
      'SELECT id, status, customer_email, customer_full_name, total_amount, pickup_code FROM ecom_orders WHERE pickup_code = ?',
      [pickupCode.trim().toUpperCase()]
    );

    if (orders.length === 0) {
      return res.status(404).json({ message: 'Invalid pickup code' });
    }

    const order = orders[0];

    if (order.status === 'Completed') {
      return res.status(400).json({ message: 'This order has already been picked up' });
    }

    if (order.status !== 'Ready for Pickup') {
      return res.status(400).json({ message: `Order is not ready for pickup. Current status: ${order.status}` });
    }

    await promisePool.query("UPDATE ecom_orders SET status = 'Completed' WHERE id = ?", [order.id]);

    sendOrderNotificationEmail({
      to: order.customer_email,
      customerName: order.customer_full_name,
      orderId: order.id,
      status: 'Completed',
      pickupCode: order.pickup_code,
      totalAmount: order.total_amount,
    }).catch(() => {});

    res.json({ message: 'Order marked as completed' });
  } catch (error) {
    console.error('Complete pickup error:', error);
    res.status(500).json({ message: 'Failed to complete pickup' });
  }
});

router.get('/orders', async (req, res) => {
  try {
    await expireOverdueOrders(promisePool);
    const { status } = req.query;
    let query = 'SELECT * FROM ecom_orders';
    const params = [];

    if (status) {
      query += ' WHERE status = ?';
      params.push(status);
    }

    query += ' ORDER BY created_at DESC';

    const [orders] = await promisePool.query(query, params);

    if (orders.length === 0) {
      return res.json({ orders: [] });
    }

    const [allItems] = await promisePool.query(
      'SELECT * FROM ecom_order_items WHERE order_id IN (?)',
      [orders.map((order) => order.id)]
    );

    const itemsByOrderId = new Map();
    for (const item of allItems) {
      if (!itemsByOrderId.has(item.order_id)) {
        itemsByOrderId.set(item.order_id, []);
      }
      itemsByOrderId.get(item.order_id).push(item);
    }

    const formattedOrders = orders.map((order) => {
      const items = itemsByOrderId.get(order.id) || [];
      return {
        _id: order.id,
        totalAmount: parseFloat(order.total_amount),
        status: order.status,
        pickupCode: order.pickup_code || null,
        expiresAt: order.expires_at || null,
        stockReserved: Boolean(order.stock_reserved),
        customerInfo: {
          fullName: order.customer_full_name,
          email: order.customer_email,
          contactNumber: order.customer_contact,
        },
        referenceNumber: order.reference_number,
        paymentMethod: order.payment_method,
        receiptImage: order.receipt_image,
        items: items.map((i) => ({
          name: i.product_name,
          quantity: i.quantity,
          price: parseFloat(i.price),
        })),
        createdAt: order.created_at,
      };
    });

    res.json({ orders: formattedOrders });
  } catch (error) {
    console.error('Get admin orders error:', error);
    res.status(500).json({ message: 'Failed to fetch orders' });
  }
});

module.exports = router;
