import { collections, toObjectIdOrNull } from "@/lib/db";
import { ApiError, badRequest, notFound, conflict } from "@/lib/api";
import {
  ORDER_STATUS,
  PAYMENT_METHOD,
  PAYMENT_STATUS,
  VERIFICATION_STATUS,
} from "@/lib/constants";
import { createNotification } from "@/lib/notifications";
import { scheduleJob } from "@/lib/jobs";
import { writeAudit } from "@/lib/audit";
import { round2 } from "@/lib/money";

/**
 * Manual bKash merchant-number payments.
 *
 * Security rules implemented here:
 *  - the payable amount is always read from the stored order (never the client)
 *  - a customer can only submit payment details for their own order
 *  - a transaction id can only ever be attached to one order (atomic lock)
 *  - submitting details never marks the payment as verified
 *  - only an authenticated admin can approve or reject a payment
 *  - approvals/rejections use atomic conditional updates, so double clicks
 *    cannot apply an action twice
 *  - every decision is appended to the order's paymentAudit trail and to the
 *    shared admin audit log
 *
 * The actual merchant number is NOT stored here. It lives in one environment
 * variable (BKASH_MERCHANT_NUMBER) and is read through `bkash-config.js`.
 */

const INDEXES_FLAG = Symbol.for("ideons.bkash.indexes.ready");

async function ensureIndexes() {
  const { orders } = await collections();
  if (!globalThis[INDEXES_FLAG]) {
    globalThis[INDEXES_FLAG] = (async () => {
      // Non-critical indexes - a failure must never take payments offline.
      try {
        await orders.createIndex(
          { paymentMethod: 1, verificationStatus: 1, paymentSubmittedAt: -1 },
          { name: "bkash_verification_queue" }
        );
        await orders.createIndex(
          { transactionId: 1 },
          { name: "bkash_transaction_lookup", sparse: true }
        );
        // Extra safety net on top of the atomic lock collection. If historical
        // duplicate data exists this index is skipped without breaking payment.
        await orders.createIndex(
          { transactionId: 1 },
          {
            name: "uniq_bkash_transaction",
            unique: true,
            partialFilterExpression: { transactionId: { $type: "string" } },
          }
        );
      } catch (error) {
        console.warn("[bkash] optional index setup skipped:", error.message);
      }
    })().catch((error) => {
      delete globalThis[INDEXES_FLAG];
      console.error("[bkash] index setup failed:", error.message);
    });
  }
  await globalThis[INDEXES_FLAG];
}

/* ------------------------------ normalisation ----------------------------- */

export function normalizeTransactionId(value) {
  const transactionId = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/\s+/g, "");

  if (!/^[A-Z0-9-]{5,40}$/.test(transactionId)) {
    throw badRequest(
      "Enter a valid bKash Transaction ID (letters and numbers only).",
      { transactionId: "Enter a valid bKash Transaction ID." }
    );
  }
  return transactionId;
}

export function normalizeSenderNumber(value) {
  const digits = String(value || "").replace(/[\s\-()]/g, "");
  // Accept 01XXXXXXXXX, 8801XXXXXXXXX and +8801XXXXXXXXX.
  const normalized = digits.replace(/^\+?88/, "");

  if (!/^01[3-9]\d{8}$/.test(normalized)) {
    throw badRequest(
      "Enter a valid bKash sender mobile number (e.g. 01XXXXXXXXX).",
      { senderNumber: "Enter a valid bKash sender mobile number." }
    );
  }
  return normalized;
}

/* --------------------------------- lookups -------------------------------- */

export async function findOrderByIdOrNumber(id, { userId } = {}) {
  const { orders } = await collections();
  const value = String(id || "").trim();
  if (!value) return null;

  const ownership = userId ? { userId: String(userId) } : {};
  const objectId = toObjectIdOrNull(value);

  if (objectId) {
    const byId = await orders.findOne({ _id: objectId, ...ownership });
    if (byId) return byId;
  }

  return orders.findOne({ orderNumber: value, ...ownership });
}

/* --------------------------- transaction locking -------------------------- */

async function claimTransactionId(transactionId, order) {
  const { bkashPaymentLocks } = await collections();
  const now = new Date();

  try {
    await bkashPaymentLocks.insertOne({
      _id: transactionId,
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      createdAt: now,
    });
    return true;
  } catch (error) {
    if (error?.code !== 11000) throw error;
    const existing = await bkashPaymentLocks.findOne({ _id: transactionId });
    return Boolean(existing && existing.orderId === String(order._id));
  }
}

async function releaseTransactionClaim(transactionId, orderId) {
  const { bkashPaymentLocks } = await collections();
  await bkashPaymentLocks.deleteOne({
    _id: transactionId,
    orderId: String(orderId),
  });
}

function assertBkashOrder(order, message) {
  if (order.paymentMethod !== PAYMENT_METHOD.BKASH) {
    throw badRequest(message || "This order is not a bKash payment order.");
  }
}

/* ------------------------------- submission ------------------------------- */

export async function submitBkashPayment({
  user,
  orderNumber,
  transactionId,
  senderNumber,
}) {
  await ensureIndexes();

  const { orders } = await collections();
  const order = await findOrderByIdOrNumber(orderNumber, { userId: user.id });
  if (!order) throw notFound("Order not found.");

  assertBkashOrder(order);
  if (order.orderStatus === ORDER_STATUS.CANCELLED) {
    throw badRequest("This order has been cancelled and cannot be paid.");
  }
  if (
    order.paymentStatus === PAYMENT_STATUS.SUCCESSFUL ||
    order.verificationStatus === VERIFICATION_STATUS.APPROVED
  ) {
    throw badRequest("This payment has already been verified.");
  }
  if (
    order.paymentStatus === PAYMENT_STATUS.REJECTED ||
    order.verificationStatus === VERIFICATION_STATUS.REJECTED
  ) {
    throw badRequest(
      "This payment was rejected by our team. Please contact customer support for help."
    );
  }

  const tx = normalizeTransactionId(transactionId);
  const phone = normalizeSenderNumber(senderNumber);

  /* Repeated submissions for the same order are idempotent. */
  if (order.transactionId) {
    if (String(order.transactionId).toUpperCase() === tx) {
      return { order, alreadySubmitted: true };
    }
    throw conflict("Payment details have already been submitted for this order.");
  }

  /* Friendly pre-check; the atomic lock below is what actually guarantees it. */
  const duplicate = await orders.findOne(
    {
      paymentMethod: PAYMENT_METHOD.BKASH,
      transactionId: tx,
      _id: { $ne: order._id },
    },
    { projection: { orderNumber: 1 } }
  );
  if (duplicate) {
    throw conflict(
      "This bKash Transaction ID has already been used for another order."
    );
  }

  const claimed = await claimTransactionId(tx, order);
  if (!claimed) {
    throw conflict(
      "This bKash Transaction ID has already been used for another order."
    );
  }

  const now = new Date();
  const amount = round2(Number(order.total) || 0);

  const update = {
    $set: {
      transactionId: tx,
      bkashSenderNumber: phone,
      paymentAmount: amount,
      paymentStatus: PAYMENT_STATUS.PENDING,
      verificationStatus: VERIFICATION_STATUS.PENDING,
      paymentProvider: "bkash",
      paymentSubmittedAt: now,
      orderStatus: ORDER_STATUS.PENDING,
      paymentVerification: {
        status: "pending",
        method: "bkash",
        transactionId: tx,
        senderNumber: phone,
        amount,
        submittedAt: now,
        verifiedAt: null,
        verifiedBy: null,
        rejectedAt: null,
        rejectionReason: null,
        message: "Awaiting admin verification",
      },
      updatedAt: now,
    },
    $push: {
      paymentAudit: {
        action: "submitted",
        at: now,
        by: String(user.id),
        byRole: "customer",
        byName: user.name || user.email || "",
        transactionId: tx,
        senderNumber: phone,
        amount,
      },
    },
  };

  let updated;
  try {
    updated = await orders.findOneAndUpdate(
      {
        _id: order._id,
        userId: String(user.id),
        paymentMethod: PAYMENT_METHOD.BKASH,
        orderStatus: { $ne: ORDER_STATUS.CANCELLED },
        verificationStatus: {
          $nin: [VERIFICATION_STATUS.APPROVED, VERIFICATION_STATUS.REJECTED],
        },
        $or: [{ transactionId: null }, { transactionId: { $exists: false } }],
      },
      update,
      { returnDocument: "after" }
    );
  } catch (error) {
    if (error?.code === 11000) {
      throw conflict(
        "This bKash Transaction ID has already been used for another order."
      );
    }
    throw error;
  }

  if (!updated) {
    const fresh = await orders.findOne({ _id: order._id });
    if (
      fresh?.transactionId &&
      String(fresh.transactionId).toUpperCase() === tx
    ) {
      return { order: fresh, alreadySubmitted: true };
    }
    await releaseTransactionClaim(tx, order._id);
    throw conflict(
      "Payment details could not be saved. Please refresh the page and try again."
    );
  }

  return { order: updated, alreadySubmitted: false };
}

/* -------------------------------- serialise ------------------------------- */

export function serializeBkashPayment(order) {
  if (!order) return null;
  const submittedAt =
    order.paymentSubmittedAt || order.paymentVerification?.submittedAt || null;

  return {
    _id: String(order._id),
    orderNumber: order.orderNumber,
    userId: order.userId,
    customer: {
      userId: order.userId,
      name: order.customer?.name || "",
      email: order.customer?.email || "",
      phone:
        order.customer?.phone || order.shippingAddress?.phone || "",
    },
    senderNumber:
      order.bkashSenderNumber || order.paymentVerification?.senderNumber || "",
    transactionId: order.transactionId || null,
    amount:
      order.paymentAmount != null
        ? round2(Number(order.paymentAmount) || 0)
        : round2(Number(order.total) || 0),
    total: round2(Number(order.total) || 0),
    subtotal: round2(Number(order.subtotal) || 0),
    discount: round2(Number(order.discount) || 0),
    deliveryCharge: round2(Number(order.deliveryCharge) || 0),
    currencySymbol: order.currencySymbol || "৳",
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    verificationStatus:
      order.verificationStatus ||
      (order.transactionId ? VERIFICATION_STATUS.PENDING : null),
    orderStatus: order.orderStatus,
    paymentSubmittedAt: submittedAt,
    submittedAt,
    verifiedAt: order.verifiedAt || null,
    verifiedBy: order.verifiedBy || null,
    verifiedByName: order.verifiedByName || null,
    rejectedAt: order.rejectedAt || null,
    rejectedBy: order.rejectedBy || null,
    rejectionReason: order.rejectionReason || null,
    paymentVerification: order.paymentVerification || null,
    paymentAudit: order.paymentAudit || [],
    itemsCount: order.itemsCount,
    items: (order.items || []).map((item) => ({
      productId: item.productId,
      title: item.title,
      image: item.image,
      sku: item.sku || "",
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineTotal: item.lineTotal,
      variant: item.variant || null,
    })),
    shippingAddress: order.shippingAddress || null,
    notes: order.notes || [],
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

/* -------------------------------- status ---------------------------------- */

export async function getBkashPaymentStatus({ user, orderId }) {
  const isAdmin = user?.role === "admin";
  const order = await findOrderByIdOrNumber(orderId, {
    userId: isAdmin ? undefined : user?.id,
  });
  if (!order) throw notFound("Order not found.");
  assertBkashOrder(order);
  return serializeBkashPayment(order);
}

export async function getBkashPayment(orderId) {
  const order = await findOrderByIdOrNumber(orderId);
  if (!order) throw notFound("Order not found.");
  assertBkashOrder(order);
  return order;
}

/* -------------------------------- listing --------------------------------- */

export async function listBkashPayments({
  status,
  search,
  page = 1,
  limit = 20,
} = {}) {
  await ensureIndexes();
  const { orders } = await collections();

  const base = {
    paymentMethod: PAYMENT_METHOD.BKASH,
    transactionId: { $type: "string" },
  };
  const query = { ...base };
  const and = [];

  if (status && status !== "all") {
    query.verificationStatus = status;
  }

  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = { $regex: safe, $options: "i" };
    const terms = [
      { orderNumber: regex },
      { transactionId: regex },
      { bkashSenderNumber: regex },
      { "customer.name": regex },
      { "customer.phone": regex },
      { "customer.email": regex },
      { "shippingAddress.phone": regex },
      { "shippingAddress.fullName": regex },
    ];
    if (/^[a-fA-F0-9]{24}$/.test(search.trim())) {
      terms.push({ _id: search.trim() });
    }
    and.push({ $or: terms });
  }

  if (and.length) query.$and = and;

  const [items, total, countsAgg] = await Promise.all([
    orders
      .find(query)
      .sort({ paymentSubmittedAt: -1, createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    orders.countDocuments(query),
    orders
      .aggregate([
        { $match: base },
        { $group: { _id: "$verificationStatus", count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const counts = {
    all: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  };
  for (const row of countsAgg) {
    const key = Object.prototype.hasOwnProperty.call(counts, row._id)
      ? row._id
      : "pending";
    if (key !== "all") counts[key] += row.count;
    counts.all += row.count;
  }

  return {
    items: items.map(serializeBkashPayment),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    counts,
  };
}

/* ------------------------------- notifications ---------------------------- */

async function notifyCustomer({ order, type, title, body, dedupeKey }) {
  try {
    const notification = await createNotification({
      userId: order.userId,
      type,
      order,
      title,
      body,
      dedupeKey,
    });
    if (notification?.email?.status === "pending") {
      await scheduleJob({
        key: `mail_${notification._id}`,
        type: "send_notification_email",
        payload: { notificationId: String(notification._id) },
        runAt: new Date(Date.now() + 5_000),
      });
    }
  } catch (error) {
    console.error("[bkash] customer notification failed:", error.message);
  }
}

/* -------------------------------- approval -------------------------------- */

export async function approveBkashPayment({ admin, orderId, request }) {
  await ensureIndexes();
  const { orders } = await collections();

  const order = await findOrderByIdOrNumber(orderId);
  if (!order) throw notFound("Order not found.");
  assertBkashOrder(order);
  if (!order.transactionId) {
    throw badRequest("This order has no submitted bKash payment to verify.");
  }
  if (order.orderStatus === ORDER_STATUS.CANCELLED) {
    throw badRequest("A cancelled order's payment cannot be approved.");
  }
  if (
    order.verificationStatus === VERIFICATION_STATUS.APPROVED &&
    order.paymentStatus === PAYMENT_STATUS.SUCCESSFUL
  ) {
    return { order, alreadyApproved: true };
  }
  if (order.verificationStatus === VERIFICATION_STATUS.REJECTED) {
    throw badRequest(
      "This payment was rejected and cannot be approved. Contact support if this is a mistake."
    );
  }

  const now = new Date();
  const adminId = String(admin.id);
  const adminName = admin.name || admin.email || "";
  const amount = round2(Number(order.paymentAmount ?? order.total) || 0);
  const willConfirm = order.orderStatus === ORDER_STATUS.PENDING;

  const set = {
    paymentStatus: PAYMENT_STATUS.SUCCESSFUL,
    verificationStatus: VERIFICATION_STATUS.APPROVED,
    paymentProvider: "bkash",
    verifiedBy: adminId,
    verifiedByName: adminName,
    verifiedByEmail: admin.email || "",
    verifiedAt: now,
    paidAt: order.paidAt || now,
    rejectedBy: null,
    rejectedByName: null,
    rejectedByEmail: null,
    rejectedAt: null,
    rejectionReason: null,
    paymentVerification: {
      ...(order.paymentVerification || {}),
      status: "approved",
      method: "bkash",
      transactionId: order.transactionId,
      senderNumber:
        order.bkashSenderNumber || order.paymentVerification?.senderNumber || "",
      amount,
      submittedAt:
        order.paymentSubmittedAt || order.paymentVerification?.submittedAt || null,
      verifiedAt: now,
      verifiedBy: adminId,
      verifiedByName: adminName,
      verifiedByEmail: admin.email || "",
      rejectedAt: null,
      rejectionReason: null,
      message: "Payment verified by admin",
    },
    updatedAt: now,
  };

  if (willConfirm) {
    set.orderStatus = ORDER_STATUS.CONFIRMED;
    set["timeline.confirmedAt"] = now;
  }

  const push = {
    paymentAudit: {
      action: "approved",
      at: now,
      by: adminId,
      byRole: "admin",
      byName: adminName,
      transactionId: order.transactionId,
      senderNumber:
        order.bkashSenderNumber || order.paymentVerification?.senderNumber || "",
      amount,
    },
  };

  if (willConfirm) {
    push.history = {
      status: ORDER_STATUS.CONFIRMED,
      at: now,
      by: adminId,
      byRole: "admin",
      byName: adminName,
      previous: order.orderStatus,
      note: "bKash payment verified",
      customerMessage: "Your payment has been verified successfully.",
    };
  }

  const updated = await orders.findOneAndUpdate(
    {
      _id: order._id,
      paymentMethod: PAYMENT_METHOD.BKASH,
      verificationStatus: VERIFICATION_STATUS.PENDING,
    },
    { $set: set, $push: push },
    { returnDocument: "after" }
  );

  if (!updated) {
    const fresh = await orders.findOne({ _id: order._id });
    if (
      fresh?.verificationStatus === VERIFICATION_STATUS.APPROVED &&
      fresh?.paymentStatus === PAYMENT_STATUS.SUCCESSFUL
    ) {
      return { order: fresh, alreadyApproved: true };
    }
    throw conflict(
      "This payment could not be approved because it was updated by another administrator. Refresh and try again."
    );
  }

  await notifyCustomer({
    order: updated,
    type: "payment_success",
    title: "Payment verified",
    body: `Your bKash payment for order ${updated.orderNumber} has been verified successfully.${
      updated.orderStatus === ORDER_STATUS.CONFIRMED
        ? " Your order is now confirmed."
        : ""
    }`,
    dedupeKey: `bkash_approved_${updated.orderNumber}`,
  });

  if (willConfirm) {
    await notifyCustomer({
      order: updated,
      type: "order_confirmed",
      dedupeKey: `confirmed_${updated.orderNumber}`,
    });
  }

  await writeAudit({
    adminId,
    adminEmail: admin.email || "admin",
    action: "payment.bkash.approve",
    targetType: "order",
    targetId: order.orderNumber,
    before: {
      paymentStatus: order.paymentStatus,
      verificationStatus: order.verificationStatus || null,
      orderStatus: order.orderStatus,
    },
    after: {
      paymentStatus: PAYMENT_STATUS.SUCCESSFUL,
      verificationStatus: VERIFICATION_STATUS.APPROVED,
      orderStatus: updated.orderStatus,
      transactionId: order.transactionId,
      amount,
    },
    meta: { senderNumber: updated.bkashSenderNumber || null },
    ip: request?.headers?.get?.("x-forwarded-for") || "",
  });

  return { order: updated, alreadyApproved: false };
}

/* -------------------------------- rejection ------------------------------- */

export async function rejectBkashPayment({ admin, orderId, reason, request }) {
  await ensureIndexes();
  const { orders } = await collections();

  const rejectionReason = String(reason || "").trim();
  if (!rejectionReason) {
    throw badRequest("Please provide a reason for rejecting this payment.", {
      reason: "Rejection reason is required.",
    });
  }

  const order = await findOrderByIdOrNumber(orderId);
  if (!order) throw notFound("Order not found.");
  assertBkashOrder(order);
  if (!order.transactionId) {
    throw badRequest("This order has no submitted bKash payment to reject.");
  }
  if (
    order.paymentStatus === PAYMENT_STATUS.SUCCESSFUL ||
    order.verificationStatus === VERIFICATION_STATUS.APPROVED
  ) {
    throw badRequest("This payment is already verified and cannot be rejected.");
  }
  if (
    order.verificationStatus === VERIFICATION_STATUS.REJECTED &&
    order.rejectionReason === rejectionReason
  ) {
    return { order, alreadyRejected: true };
  }

  const now = new Date();
  const adminId = String(admin.id);
  const adminName = admin.name || admin.email || "";
  const amount = round2(Number(order.paymentAmount ?? order.total) || 0);

  const set = {
    paymentStatus: PAYMENT_STATUS.REJECTED,
    verificationStatus: VERIFICATION_STATUS.REJECTED,
    rejectedBy: adminId,
    rejectedByName: adminName,
    rejectedByEmail: admin.email || "",
    rejectedAt: now,
    rejectionReason,
    paymentVerification: {
      ...(order.paymentVerification || {}),
      status: "rejected",
      method: "bkash",
      transactionId: order.transactionId,
      senderNumber:
        order.bkashSenderNumber || order.paymentVerification?.senderNumber || "",
      amount,
      submittedAt:
        order.paymentSubmittedAt || order.paymentVerification?.submittedAt || null,
      rejectedAt: now,
      rejectedBy: adminId,
      rejectedByName: adminName,
      rejectedByEmail: admin.email || "",
      rejectionReason,
      message: rejectionReason,
    },
    updatedAt: now,
  };

  const updated = await orders.findOneAndUpdate(
    {
      _id: order._id,
      paymentMethod: PAYMENT_METHOD.BKASH,
      verificationStatus: VERIFICATION_STATUS.PENDING,
    },
    {
      $set: set,
      $push: {
        paymentAudit: {
          action: "rejected",
          at: now,
          by: adminId,
          byRole: "admin",
          byName: adminName,
          transactionId: order.transactionId,
          senderNumber:
            order.bkashSenderNumber || order.paymentVerification?.senderNumber || "",
          amount,
          reason: rejectionReason,
        },
      },
    },
    { returnDocument: "after" }
  );

  if (!updated) {
    const fresh = await orders.findOne({ _id: order._id });
    if (fresh?.verificationStatus === VERIFICATION_STATUS.APPROVED) {
      throw badRequest("This payment is already verified and cannot be rejected.");
    }
    if (
      fresh?.verificationStatus === VERIFICATION_STATUS.REJECTED &&
      fresh?.rejectionReason === rejectionReason
    ) {
      return { order: fresh, alreadyRejected: true };
    }
    throw conflict(
      "This payment could not be rejected because it was updated by another administrator. Refresh and try again."
    );
  }

  await notifyCustomer({
    order: updated,
    type: "payment_failed",
    title: "Payment verification failed",
    body: `Your bKash payment for order ${updated.orderNumber} could not be verified. Reason: ${rejectionReason}. Please contact customer support.`,
    dedupeKey: `bkash_rejected_${updated.orderNumber}_${now.getTime()}`,
  });

  await writeAudit({
    adminId,
    adminEmail: admin.email || "admin",
    action: "payment.bkash.reject",
    targetType: "order",
    targetId: order.orderNumber,
    before: {
      paymentStatus: order.paymentStatus,
      verificationStatus: order.verificationStatus || null,
      orderStatus: order.orderStatus,
    },
    after: {
      paymentStatus: PAYMENT_STATUS.REJECTED,
      verificationStatus: VERIFICATION_STATUS.REJECTED,
      rejectionReason,
      transactionId: order.transactionId,
      amount,
    },
    meta: { senderNumber: updated.bkashSenderNumber || null },
    ip: request?.headers?.get?.("x-forwarded-for") || "",
  });

  return { order: updated, alreadyRejected: false };
}

/** Used by API routes to convert unexpected driver failures into safe errors. */
export function paymentServiceError(error) {
  if (error instanceof ApiError) return error;
  console.error("[bkash] unexpected error:", error);
  return new ApiError(
    "Payment processing is temporarily unavailable. Please try again.",
    503,
    "PAYMENT_SERVICE_UNAVAILABLE"
  );
}
