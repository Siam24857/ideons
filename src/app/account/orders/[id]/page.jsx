import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { getOwnOrder, getAnyOrder } from "@/lib/orders";
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/format";
import {
  StatusBadge,
  PaymentBadge,
  MethodBadge,
  VerificationBadge,
} from "@/components/ui/Badge";
import { Button, LinkButton } from "@/components/ui/Buttons";
import { ORDER_STATUS, PAYMENT_METHOD, VERIFICATION_STATUS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export default async function OrderDetailsPage({ params, searchParams }) {
  const { id } = await params;
  const query = (await searchParams) || {};

  const session = await getSession();
  const user = session?.user ?? null;
  if (!user) {
    return notFound();
  }

  const isAdmin = user.role === "admin";
  const order = isAdmin
    ? await getAnyOrder(id)
    : await getOwnOrder(id, String(user.id));

  if (!order) {
    return notFound();
  }

  const isCancellable = [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PROCESSING].includes(
    order.orderStatus
  );

  const isJonota = order.paymentMethod === "jonota_pay";
  const canCompletePayment =
    isJonota &&
    order.paymentStatus !== "paid" &&
    order.paymentStatus !== "refunded" &&
    order.orderStatus !== ORDER_STATUS.CANCELLED;

  const isBkash = order.paymentMethod === PAYMENT_METHOD.BKASH;
  const verificationStatus =
    order.verificationStatus ||
    (isBkash && order.transactionId ? VERIFICATION_STATUS.PENDING : null);
  const bKashApproved =
    verificationStatus === VERIFICATION_STATUS.APPROVED ||
    order.paymentStatus === "successful";
  const bKashRejected =
    verificationStatus === VERIFICATION_STATUS.REJECTED ||
    order.paymentStatus === "rejected";
  const bKashPendingSubmission =
    isBkash &&
    !order.transactionId &&
    order.paymentStatus === "pending" &&
    order.orderStatus !== ORDER_STATUS.CANCELLED;
  const showSubmissionConfirmation =
    isBkash &&
    query?.payment === "submitted" &&
    Boolean(order.transactionId) &&
    verificationStatus === VERIFICATION_STATUS.PENDING &&
    !bKashApproved &&
    !bKashRejected;

  return (
    <div className="min-h-screen bg-navy-50 py-4 sm:py-6">
      <div className="mx-auto max-w-5xl px-3 sm:px-6 lg:px-8">
        <nav className="mb-6 flex items-center gap-2">
          <Link
            href="/account/orders"
            className="text-sm text-navy-600 hover:text-blue-600"
          >
            Order History
          </Link>
          <span className="text-xs text-navy-400">/</span>
          <h1 className="text-sm font-medium text-navy-950">Order #{order.orderNumber}</h1>
        </nav>

        {showSubmissionConfirmation && (
          <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-6 sm:p-8">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-500 text-lg font-bold text-white">
                ✓
              </span>
              <div>
                <h2 className="text-xl font-bold text-navy-950 sm:text-2xl">
                  Your Payment Has Been Submitted Successfully!
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-navy-700">
                  Thank you for your payment submission. Your transaction is currently
                  awaiting verification by our admin team.
                </p>
                <p className="mt-2 text-sm leading-relaxed text-navy-700">
                  আপনার পেমেন্টের তথ্য সফলভাবে জমা হয়েছে। আমাদের অ্যাডমিন টিম আপনার পেমেন্ট
                  যাচাই করছে। যাচাই সম্পন্ন হলে আপনাকে জানানো হবে।
                </p>
              </div>
            </div>

            <dl className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-lg border border-amber-200 bg-white/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">
                  Order ID
                </dt>
                <dd className="mt-1 break-all font-mono text-sm font-semibold text-navy-950">
                  {order.orderNumber}
                </dd>
              </div>
              <div className="rounded-lg border border-amber-200 bg-white/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">
                  Transaction ID
                </dt>
                <dd className="mt-1 break-all font-mono text-sm font-semibold text-navy-950">
                  {order.transactionId || "-"}
                </dd>
              </div>
              <div className="rounded-lg border border-amber-200 bg-white/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">
                  Payment amount
                </dt>
                <dd className="mt-1 text-sm font-bold text-navy-950">
                  {formatMoney(order.total, order.currencySymbol)}
                </dd>
              </div>
              <div className="rounded-lg border border-amber-200 bg-white/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">
                  Payment method
                </dt>
                <dd className="mt-1 text-sm font-semibold text-navy-950">bKash</dd>
              </div>
              <div className="rounded-lg border border-amber-200 bg-white/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">
                  Sender mobile number
                </dt>
                <dd className="mt-1 text-sm font-semibold text-navy-950">
                  {order.bkashSenderNumber || "-"}
                </dd>
              </div>
              <div className="rounded-lg border border-amber-200 bg-white/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">
                  Payment status
                </dt>
                <dd className="mt-1">
                  <VerificationBadge status={verificationStatus || "pending"} />
                </dd>
              </div>
              <div className="rounded-lg border border-amber-200 bg-white/80 p-3">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-navy-500">
                  Order status
                </dt>
                <dd className="mt-1">
                  <StatusBadge status={order.orderStatus} />
                </dd>
              </div>
            </dl>
          </div>
        )}

        {isBkash && !showSubmissionConfirmation && (
          <div
            className={`mb-6 rounded-xl border p-5 ${
              bKashApproved
                ? "border-emerald-200 bg-emerald-50"
                : bKashRejected
                  ? "border-rose-200 bg-rose-50"
                  : "border-amber-200 bg-amber-50"
            }`}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-navy-950">
                  {bKashApproved
                    ? "Your payment has been verified successfully."
                    : bKashRejected
                      ? "Your payment could not be verified. Please contact customer support."
                      : order.transactionId
                        ? "Your payment is waiting for admin verification."
                        : "Your bKash payment is not complete yet."}
                </p>
                <p className="mt-1 text-xs text-navy-600">
                  {bKashApproved
                    ? "Your order is confirmed and will be prepared for delivery."
                    : bKashRejected
                      ? order.rejectionReason ||
                        "Please contact our support team with your order number and transaction ID."
                      : order.transactionId
                        ? "We will update this page as soon as our admin team verifies the transaction."
                        : "Scan the merchant QR code, send the exact amount and submit your transaction details."}
                </p>
                {bKashRejected && (
                  <p className="mt-1 text-xs text-rose-700">
                    আপনার পেমেন্ট যাচাই করা যায়নি। অনুগ্রহ করে কাস্টমার সাপোর্টের সাথে যোগাযোগ করুন।
                  </p>
                )}
              </div>
              {bKashPendingSubmission ? (
                <LinkButton
                  href={`/payment/bkash/${encodeURIComponent(order.orderNumber)}`}
                  variant="brand"
                  className="shrink-0"
                >
                  Pay with bKash
                </LinkButton>
              ) : (
                <div className="flex shrink-0 flex-wrap gap-2">
                  <PaymentBadge status={order.paymentStatus} />
                  <VerificationBadge status={verificationStatus} />
                </div>
              )}
            </div>
          </div>
        )}

        <div className="rounded-xl border border-navy-100 bg-white shadow-sm overflow-hidden">
          {/* Header */}
          <div className="px-4 sm:px-6 py-4 border-b border-navy-100 flex flex-wrap justify-between items-center gap-3 md:flex-nowrap">
            <div>
              <p className="text-xs text-navy-500 uppercase tracking-wider">Order status</p>
              <StatusBadge status={order.orderStatus} />
            </div>
            <div className="flex flex-wrap gap-4 text-right">
              <div>
                <p className="text-xs text-navy-500">Total</p>
                <p className="font-bold text-navy-950">
                  {formatMoney(order.total, order.currencySymbol)}
                </p>
              </div>
              <div>
                <p className="text-xs text-navy-500">Payment</p>
                <MethodBadge method={order.paymentMethod} />
              </div>
              <div>
                <p className="text-xs text-navy-500">Payment status</p>
                <PaymentBadge status={order.paymentStatus} />
              </div>
              {isBkash && (
                <div>
                  <p className="text-xs text-navy-500">Verification</p>
                  <VerificationBadge status={verificationStatus} />
                </div>
              )}
            </div>
          </div>

          {canCompletePayment && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 bg-amber-50 px-6 py-4">
              <div>
                <p className="text-sm font-semibold text-navy-950">
                  {order.paymentStatus === "pending"
                    ? "Your online payment is not confirmed yet"
                    : "Complete your online payment"}
                </p>
                <p className="text-xs text-navy-600">
                  Your order is saved. Payment is only marked paid after the payment service verifies it.
                </p>
              </div>
              <LinkButton
                href={`/payment/verify?order=${encodeURIComponent(order.orderNumber)}`}
                variant="brand"
              >
                {order.transactionId ? "Verify payment" : "Pay online"}
              </LinkButton>
            </div>
          )}

          <div className="grid gap-4 sm:gap-6 px-4 sm:px-6 py-6 sm:py-6 sm:grid-cols-1 lg:grid-cols-3">
            {/* Items */}
            <div className="sm:col-span-2 lg:col-span-2">
              <h2 className="mb-4 text-sm font-semibold text-navy-950 uppercase tracking-wider">
                Items ({order.itemsCount})
              </h2>
              <div className="divide-y divide-navy-100">
                {(order.items || []).map((item, index) => (
                  <div
                    key={`${item.productId}-${index}`}
                    className="py-4 flex gap-4"
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.title}
                        className="h-12 sm:h-16 w-12 sm:w-16 shrnavy-0 rounded-lg object-cover border border-navy-100"
                      />
                    ) : (
                      <div className="h-16 w-16 shrnavy-0 rounded-lg bg-navy-50 flex items-center justify-center text-navy-300 text-2xl">
                        📦
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-navy-950 truncate">{item.title}</p>
                      {item.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs text-navy-500">
                          {item.description}
                        </p>
                      )}
                      {item.sku && (
                        <p className="text-xs text-navy-400">SKU: {item.sku}</p>
                      )}
                      {item.variant && (
                        <p className="text-xs text-navy-400">
                          {item.variant.name}: {item.variant.value}
                        </p>
                      )}
                      <p className="mt-1 text-sm text-navy-600">
                        {formatMoney(item.unitPrice, order.currencySymbol)} × {item.quantity}
                      </p>
                    </div>
                    <div className="text-sm font-medium text-navy-900 text-right">
                      {formatMoney(item.lineTotal, order.currencySymbol)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Summary */}
            <div className="sm:col-span-1 lg:col-span-1">
              <div className="rounded-xl border border-navy-100 bg-white p-5">
                <h2 className="mb-4 text-sm font-semibold text-navy-950 uppercase tracking-wider">
                  Order summary
                </h2>
                <table className="w-full text-left text-sm divide-y divide-navy-100">
                  <tbody>
                    <tr>
                      <td className="py-2 text-navy-600">Subtotal</td>
                      <td className="py-2 text-navy-900 text-right">
                        {formatMoney(order.subtotal, order.currencySymbol)}
                      </td>
                    </tr>
                    {order.discount && order.discount > 0 ? (
                      <tr>
                        <td className="py-2 text-navy-600">Discount</td>
                        <td className="py-2 text-emerald-600 text-right">
                          −{formatMoney(order.discount, order.currencySymbol)}
                        </td>
                      </tr>
                    ) : null}
                    <tr>
                      <td className="py-2 text-navy-600">Delivery charge</td>
                      <td className="py-2 text-navy-900 text-right">
                        {formatMoney(order.deliveryCharge, order.currencySymbol)}
                      </td>
                    </tr>
                    <tr className="font-bold border-t border-navy-200 pt-4">
                      <td className="py-2 text-navy-950">Total</td>
                      <td className="py-2 text-navy-950 text-right">
                        {formatMoney(order.total, order.currencySymbol)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                {(order.transactionId || order.paidAt) && (
                  <div className="mt-4 space-y-1 border-t border-navy-100 pt-3 text-xs text-navy-500">
                    {order.transactionId && (
                      <p className="break-all">
                        Transaction ID:{" "}
                        <span className="font-mono text-navy-800">{order.transactionId}</span>
                      </p>
                    )}
                    {order.paidAt && <p>Paid at: {formatDate(order.paidAt)}</p>}
                  </div>
                )}
              </div>

              {/* Payment information */}
              <div className="mt-6 rounded-xl border border-navy-100 bg-white p-5">
                <h2 className="mb-3 text-sm font-semibold text-navy-950 uppercase tracking-wider">
                  Payment information
                </h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-navy-600">Method</dt>
                    <dd className="text-right">
                      <MethodBadge method={order.paymentMethod} />
                    </dd>
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-navy-600">Payment status</dt>
                    <dd className="text-right">
                      <PaymentBadge status={order.paymentStatus} />
                    </dd>
                  </div>
                  {isBkash && (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-navy-600">Verification</dt>
                        <dd className="text-right">
                          <VerificationBadge status={verificationStatus} />
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-navy-600">Transaction ID</dt>
                        <dd className="break-all text-right font-mono text-xs text-navy-900">
                          {order.transactionId || "-"}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-navy-600">Sender number</dt>
                        <dd className="text-right font-mono text-xs text-navy-900">
                          {order.bkashSenderNumber || "-"}
                        </dd>
                      </div>
                      <div className="flex items-start justify-between gap-3">
                        <dt className="text-navy-600">Submitted</dt>
                        <dd className="text-right text-xs text-navy-700">
                          {order.paymentSubmittedAt
                            ? formatDate(order.paymentSubmittedAt)
                            : "-"}
                        </dd>
                      </div>
                      {order.verifiedAt && (
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-navy-600">Verified at</dt>
                          <dd className="text-right text-xs text-navy-700">
                            {formatDate(order.verifiedAt)}
                          </dd>
                        </div>
                      )}
                      {order.rejectedAt && (
                        <div className="flex items-start justify-between gap-3">
                          <dt className="text-navy-600">Rejected at</dt>
                          <dd className="text-right text-xs text-navy-700">
                            {formatDate(order.rejectedAt)}
                          </dd>
                        </div>
                      )}
                      {order.rejectionReason && (
                        <div className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700">
                          <span className="font-semibold">Reason: </span>
                          {order.rejectionReason}
                        </div>
                      )}
                      {bKashPendingSubmission && (
                        <LinkButton
                          href={`/payment/bkash/${encodeURIComponent(order.orderNumber)}`}
                          variant="brand"
                          size="sm"
                          className="mt-2 w-full"
                        >
                          Pay with bKash
                        </LinkButton>
                      )}
                    </>
                  )}
                </dl>
              </div>

              {/* Shipping address */}
              {order.shippingAddress && (
                <div className="mt-6 rounded-xl border border-navy-100 bg-white p-5">
                  <h2 className="mb-3 text-sm font-semibold text-navy-950 uppercase tracking-wider">
                    Delivery address
                  </h2>
                  <div className="text-sm text-navy-600 space-y-1">
                    <p className="font-medium text-navy-900">
                      {order.shippingAddress.fullName}
                    </p>
                    <p>{order.shippingAddress.streetAddress}</p>
                    {order.shippingAddress.houseInfo && (
                      <p>{order.shippingAddress.houseInfo}</p>
                    )}
                    <p>
                      {order.shippingAddress.city}, {order.shippingAddress.district},
                      {order.shippingAddress.division}
                    </p>
                    <p>{order.shippingAddress.country}</p>
                    <p>{order.shippingAddress.postalCode}</p>
                    <p>{order.shippingAddress.phone}</p>
                  </div>
                </div>
              )}

              {/* Order placed date */}
              <div className="mt-6 text-xs text-navy-500">
                <p>Placed on {formatDate(order.createdAt)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Order timeline / history */}
        {(order.history || []).length > 0 && (
          <div className="mt-8 rounded-xl border border-navy-100 bg-white shadow-sm">
            <div className="px-6 py-4 border-b border-navy-100">
              <h2 className="text-sm font-semibold text-navy-950 uppercase tracking-wider">
                Order timeline
              </h2>
            </div>
            <div className="divide-y divide-navy-100">
              {(order.history || []).map((entry, idx) => (
                <div key={idx} className="px-6 py-4 relative pl-4">
                  <div className="flex items-start gap-3">
                    <div className="relative mt-1">
                      <span className="absolute -left-[10px] top-0.5 block w-2.5 h-2.5 rounded-full bg-blue-500 border-2 border-white" />
                      <span
                        className="absolute -left-[9px] top-2.5 h-[1px] w-[20px] bg-navy-100"
                      />
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-medium text-navy-900">
                        {entry.status ? entry.status.charAt(0).toUpperCase() + entry.status.slice(1) : '-'}
                      </p>
                      {entry.customerMessage && (
                        <p className="mt-1 text-xs text-emerald-600">
                          {entry.customerMessage}
                        </p>
                      )}
                      <p className="text-xs text-navy-400">
                        {formatDate(new Date(entry.at))} — {entry.byName || "System"}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 flex gap-3">
          <LinkButton href="/account/orders">Back to orders</LinkButton>
        </div>
      </div>
    </div>
  );
}

