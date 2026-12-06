import { getSession } from "@/lib/session";
import { collections } from "@/lib/db";
import { ORDER_STATUS_LIST } from "@/lib/constants";
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { LinkButton } from "@/components/ui/Buttons";
import { StatusBadge, PaymentBadge, MethodBadge, VerificationBadge } from "@/components/ui/Badge";
import Pagination from "@/components/ui/Pagination";
import EmptyState from "@/components/ui/EmptyState";
import { FiPackage } from "react-icons/fi";

export const dynamic = "force-dynamic";

export default async function AccountOrdersPage({ searchParams }) {
  const session = await getSession();
  if (!session?.user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-navy-50 p-4">
        <LinkButton href="/signin" variant="primary">
          Sign in to view your orders
        </LinkButton>
      </div>
    );
  }

  const user = session.user;
  const page = Number.parseInt(String(searchParams?.page ?? "1"), 10) || 1;
  const limit = 10;
  const status = searchParams?.status || "";

  const { orders, collections: db } = await import("@/lib/db");
  const { orders: ordersCol } = await collections();

  const query = { userId: String(user.id) };
  if (status && ORDER_STATUS_LIST.includes(status)) {
    query.orderStatus = status;
  }

  const [items, total, statusCounts] = await Promise.all([
    ordersCol
      .find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    ordersCol.countDocuments(query),
    ordersCol
      .aggregate([
        { $match: { userId: String(user.id) } },
        { $group: { _id: "$orderStatus", count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const counts = Object.fromEntries(ORDER_STATUS_LIST.map((s) => [s, 0]));
  for (const row of statusCounts) counts[row._id] = row.count;

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-950">
            Order History
          </h1>
          <p className="mt-1 text-sm text-navy-500">
            Track your orders and view past purchases.
          </p>
        </div>
      </div>

      {/* Status filter chips */}
      <div className="mb-6 flex flex-wrap gap-2">
        <Link
          href="/account/orders"
          className={`px-4 py-2 rounded-lg text-sm font-medium transition ${!status ? "bg-blue-50 text-blue-600 border border-blue-200" : "border border-navy-200 bg-white text-navy-700 hover:bg-navy-50"}`}
        >
          All ({total})
        </Link>
        {ORDER_STATUS_LIST.map((s) => (
          <Link
            key={s}
            href={`/account/orders?status=${s}`}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${status === s ? "bg-blue-50 text-blue-600 border border-blue-200" : "border border-navy-200 bg-white text-navy-700 hover:bg-navy-50"}`}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)} ({counts[s] || 0})
          </Link>
        ))}
      </div>

      {items.length > 0 ? (
        <>
          <div className="rounded-xl border border-navy-100 bg-white overflow-hidden shadow-sm">
            <div className="table-responsive">
              <table className="w-full text-left border-b border-navy-100 min-w-[640px]">
              <thead>
                <tr className="bg-navy-50">
                  <th className="px-6 py-3 text-xs font-semibold text-navy-500 uppercase">Order</th>
                  <th className="px-6 py-3 text-xs font-semibold text-navy-500 uppercase">Date</th>
                  <th className="px-6 py-3 text-xs font-semibold text-navy-500 uppercase">Items</th>
                  <th className="px-6 py-3 text-xs font-semibold text-navy-500 uppercase">Total</th>
                  <th className="px-6 py-3 text-xs font-semibold text-navy-500 uppercase">Status</th>
                  <th className="px-6 py-3 text-xs font-semibold text-navy-500 uppercase">Payment</th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-navy-500 uppercase">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {items.map((order) => (
                  <tr key={order._id} className="hover:bg-navy-50">
                    <td className="px-6 py-4">
                      <Link
                        href={`/account/orders/${order.orderNumber || order._id}`}
                        className="text-sm font-medium text-navy-950 hover:text-blue-600"
                      >
                        #{order.orderNumber}
                      </Link>
                    </td>
                    <td className="px-6 py-4 text-sm text-navy-500">
                      {formatDate(order.createdAt, { withTime: false })}
                    </td>
                    <td className="px-6 py-4 text-sm text-navy-500">
                      <div className="flex min-w-[180px] items-center gap-3">
                        {order.items?.[0]?.image ? (
                          <img
                            src={order.items[0].image}
                            alt={order.items[0].title}
                            className="h-12 w-12 shrink-0 rounded-lg object-cover"
                          />
                        ) : (
                          <div className="h-12 w-12 shrink-0 rounded-lg bg-navy-50" />
                        )}
                        <div className="min-w-0">
                          <p className="max-w-[200px] truncate font-medium text-navy-900">
                            {order.items?.[0]?.title || `${order.itemsCount} item(s)`}
                          </p>
                          <p className="text-xs text-navy-500">
                            {order.itemsCount} item(s)
                            {order.items?.[0]?.quantity
                              ? ` · first item qty ${order.items[0].quantity}`
                              : ""}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-navy-900">
                      {formatMoney(order.total, order.currencySymbol)}
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={order.orderStatus} />
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col items-start gap-1.5">
                        <MethodBadge method={order.paymentMethod} />
                        <PaymentBadge status={order.paymentStatus} />
                        {order.paymentMethod === "bkash" && order.verificationStatus && (
                          <VerificationBadge status={order.verificationStatus} />
                        )}
                        {["paid", "successful"].includes(order.paymentStatus) && order.paidAt && (
                          <span className="text-[10px] text-navy-500">
                            Paid {formatDate(order.paidAt)}
                          </span>
                        )}
                        {order.transactionId && (
                          <span className="max-w-[160px] truncate font-mono text-[10px] text-navy-400">
                            {order.transactionId}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <div className="flex flex-col items-end gap-1">
                        {order.paymentMethod === "bkash" &&
                          order.paymentStatus === "pending" &&
                          order.orderStatus !== "cancelled" &&
                          !order.transactionId && (
                            <LinkButton
                              href={`/payment/bkash/${encodeURIComponent(order.orderNumber)}`}
                              variant="brand"
                              size="sm"
                            >
                              Pay with bKash
                            </LinkButton>
                          )}
                        {order.paymentMethod === "jonota_pay" &&
                          order.paymentStatus !== "paid" &&
                          order.paymentStatus !== "refunded" &&
                          order.orderStatus !== "cancelled" && (
                            <LinkButton
                              href={`/payment/verify?order=${encodeURIComponent(order.orderNumber)}`}
                              variant="brand"
                              size="sm"
                            >
                              {order.transactionId ? "Verify payment" : "Pay online"}
                            </LinkButton>
                          )}
                        <LinkButton
                          href={`/account/orders/${order.orderNumber || order._id}`}
                          variant="secondary"
                          size="sm"
                        >
                          View
                        </LinkButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>

          <Pagination page={page} totalPages={totalPages} total={total} className="mt-6" />
        </>
      ) : (
        <EmptyState
          icon={<FiPackage className="h-10 w-10 text-navy-300" />}
          title="No orders found"
          description={status ? "No orders match this status." : "You haven't placed any orders yet."}
          actionLabel="Start shopping"
          actionHref="/products"
        />
      )}
    </div>
  );
}
