"use strict";

let transporterPromise = null;

function getTransporter() {
  if (transporterPromise) return transporterPromise;
  try {
    const nodemailer = require("nodemailer");
    if (process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_HOST) {
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT, 10) || 587,
        secure: false,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
      });
      transporterPromise = Promise.resolve(transporter);
    } else {
      transporterPromise = nodemailer
        .createTestAccount()
        .then((testAccount) =>
          nodemailer.createTransport({
            host: "smtp.ethereal.email",
            port: 587,
            secure: false,
            auth: { user: testAccount.user, pass: testAccount.pass },
          })
        )
        .catch(() => null);
    }
  } catch {
    transporterPromise = Promise.resolve(null);
  }
  return transporterPromise;
}

async function sendOrderNotificationEmail({
  to,
  customerName,
  orderId,
  status,
  pickupCode,
  totalAmount,
  expiresAt,
  notes,
}) {
  if (!to) return false;

  const shortOrder = String(orderId).padStart(4, "0");
  const formattedTotal = `₱${Number(totalAmount || 0).toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

  let subject = `LCCB Bookstore — Order #${shortOrder} Update (${status})`;
  let heading = `Order Status: ${status}`;
  let messageHtml = `<p style="color:#374151;font-size:15px;">Your LCCB Bookstore order <strong>#${shortOrder}</strong> status has been updated to <strong>${status}</strong>.</p>`;

  if (status === "Pending Payment Verification") {
    subject = `LCCB Bookstore — Order #${shortOrder} Reserved (3-Day Payment Deadline)`;
    heading = "Order Reserved — Awaiting Payment Verification";
    const deadlineStr = expiresAt
      ? new Date(expiresAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })
      : "within 3 days";
    messageHtml = `
      <p style="color:#374151;font-size:15px;">Thank you for pre-ordering from the <strong>LCCB Bookstore</strong>! Your items have been reserved.</p>
      <p style="color:#374151;font-size:14px;"><strong>Total Amount:</strong> ${formattedTotal}</p>
      <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:14px;margin:16px 0;">
        <p style="margin:0;color:#92400e;font-size:13px;"><strong>3-Day Payment Deadline:</strong> Please ensure your GCash payment receipt is submitted and verified by <strong>${deadlineStr}</strong>. Unpaid orders automatically expire after 3 days and reserved stock is returned to inventory.</p>
      </div>
    `;
  } else if (status === "Payment Verified") {
    subject = `LCCB Bookstore — Payment Verified for Order #${shortOrder}`;
    heading = "Payment Verified!";
    messageHtml = `
      <p style="color:#374151;font-size:15px;">Your payment of <strong>${formattedTotal}</strong> for Order <strong>#${shortOrder}</strong> has been verified by our staff.</p>
      <p style="color:#374151;font-size:14px;">Your order is now queued for preparation. Keep your pickup verification code below safe:</p>
    `;
  } else if (status === "Preparing") {
    subject = `LCCB Bookstore — Preparing Your Order #${shortOrder}`;
    heading = "We're Preparing Your Order";
    messageHtml = `
      <p style="color:#374151;font-size:15px;">Our bookstore staff is now packing your items for campus pickup (Order <strong>#${shortOrder}</strong>).</p>
    `;
  } else if (status === "Ready for Pickup") {
    subject = `LCCB Bookstore — Order #${shortOrder} is Ready for Campus Pickup!`;
    heading = "Your Order is Ready for Pickup!";
    messageHtml = `
      <p style="color:#374151;font-size:15px;">Great news! Your order <strong>#${shortOrder}</strong> is ready for collection at the <strong>LCCB Bookstore Counter</strong> (Mon–Fri, 8:00 AM – 5:00 PM).</p>
      <p style="color:#374151;font-size:14px;">Present your pickup verification code below to confirm your identity:</p>
    `;
  } else if (status === "Completed") {
    subject = `LCCB Bookstore — Order #${shortOrder} Picked Up`;
    heading = "Order Completed";
    messageHtml = `
      <p style="color:#374151;font-size:15px;">Your order <strong>#${shortOrder}</strong> has been marked as picked up. Thank you for shopping at the LCCB Bookstore!</p>
    `;
  } else if (status === "Rejected" || status === "Cancelled") {
    subject = `LCCB Bookstore — Order #${shortOrder} ${status}`;
    heading = `Order ${status}`;
    messageHtml = `
      <p style="color:#374151;font-size:15px;">Your order <strong>#${shortOrder}</strong> was marked as <strong>${status}</strong>${notes ? ` (${notes})` : ""}.</p>
      <p style="color:#6b7280;font-size:13px;">Any reserved stock for this order has been automatically returned to bookstore inventory.</p>
    `;
  }

  const pickupBlock = pickupCode
    ? `
      <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:16px;text-align:center;margin:16px 0;">
        <p style="margin:0 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:1px;color:#1d4ed8;font-weight:700;">Pickup Verification Code</p>
        <span style="font-size:28px;font-family:monospace;font-weight:800;letter-spacing:6px;color:#1e3a8a;">${pickupCode}</span>
      </div>
    `
    : "";

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:16px;">
      <p style="margin:0 0 4px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#2563eb;">LCCB Bookstore · Campus Pickup</p>
      <h2 style="color:#111827;margin:0 0 12px;font-size:20px;">${heading}</h2>
      <p style="color:#4b5563;font-size:14px;margin-bottom:12px;">Hi ${customerName || "Valued Customer"},</p>
      ${messageHtml}
      ${pickupBlock}
      <hr style="border:none;border-top:1px solid #f3f4f6;margin:20px 0;" />
      <p style="color:#9ca3af;font-size:12px;margin:0;">La Consolacion College Bacolod Bookstore · Campus Pickup Only</p>
    </div>
  `;

  try {
    const transporter = await getTransporter();
    if (!transporter) {
      console.log(`[EMAIL-LOG] To: ${to} | Subject: ${subject}`);
      return false;
    }
    await transporter.sendMail({
      from: `LCCB Bookstore <${process.env.SMTP_USER || "noreply@lccb-bookstore.edu.ph"}>`,
      to,
      subject,
      html,
    });
    console.log(`[EMAIL] Sent '${subject}' -> ${to}`);
    return true;
  } catch (err) {
    console.log(`[EMAIL-FALLBACK] To: ${to} | Subject: ${subject} (${err.message})`);
    return false;
  }
}

module.exports = {
  sendOrderNotificationEmail,
};
