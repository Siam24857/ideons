"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiRefreshCw,
  FiSearch,
  FiXCircle,
} from "react-icons/fi";
import { Button, LinkButton } from "@/components/ui/Buttons";
import { PaymentBadge, VerificationBadge } from "@/components/ui/Badge";
import { formatDate } from "@/lib/format";
import { formatMoney } from "@/lib/money";

const FILTERS = [
  { value: "all", label: "All Payments" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

export default function AdminQrPaymentsPage() {
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState(null);
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const initialSearch = new URLSearchParams(window.location.search).get("search");
    if (initialSearch) setSearch(initialSearch);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        status,
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
      });
      const response = await fetch(`/api/admin/bkash-payments?${params}`, {
        credentials: "include",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || "Failed to load QR payments.");
      }
      setItems(data.items || []);
      setTotal(data.total || 0);
      setCounts(data.counts || { all: 0, pending: 0, approved: 0, rejected: 0 });
    } catch (err) {
      setError(err.message || "Failed to load QR payments.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [page, limit, status, debouncedSearch]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments, refreshKey]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(total / limit)),
    [total, limit]
  );

  const approve = async (payment) => {
    const confirmed = window.confirm(
      `Approve this bKash payment?\n\nOrder: ${payment.orderNumber}\nTransaction ID: ${payment.transactionId}\nAmount: ${formatMoney(
        payment.amount,
        payment.currencySymbol
      )}\n\nOnly approve after you have confirmed this exact transaction in the merchant bKash account.`
    );
    if (!confirmed) return;

    setBusyId(payment.orderNumber);
    try {
      const response = await fetch(
        `/api/admin/bkash-payments/${encodeURIComponent(payment.orderNumber)}/approve`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || "Failed to approve payment.");
      }
      toast.success(data?.message || "Payment approved.");
      setRefreshKey((key) => key + 1);
    } catch (err) {
      toast.error(err.message || "Failed to approve payment.");
    } finally {
      setBusyId(null);
    }
  };

  const openReject = (payment) => {
    setRejectTarget(payment);
    setRejectReason("");
    setRejectError(null);
  };

  const closeReject = () => {
    if (rejecting) return;
    setRejectTarget(null);
    setRejectReason("");
    setRejectError(null);
  };

  const submitReject = async (event) => {
    event.preventDefault();
    if (!rejectTarget || rejecting) return;

    const reason = rejectReason.trim();
    if (reason.length < 3) {
      setRejectError("Please enter a clear rejection reason (at least 3 characters).");
      return;
    }

    setRejecting(true);
    setRejectError(null);
    try {
      const response = await fetch(
        `/api/admin/bkash-payments/${encodeURIComponent(rejectTarget.orderNumber)}/reject`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.success === false) {
        throw new Error(data?.message || "Failed to reject payment.");
      }
      toast.success(data?.message || "Payment rejected.");
      setRejectTarget(null);
      setRejectReason("");
      setRefreshKey((key) => key + 1);
    } catch (err) {
      setRejectError(err.message || "Failed to reject payment.");
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-950">
            QR Payment Verification
          </h1>
          <p className="mt-1 text-sm text-navy-500">
            Every submitted bKash QR payment. Check the merchant bKash account manually
            before approving.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => setRefreshKey((key) => key + 1)}
            disabled={loading}
          >
            <FiRefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
          <LinkButton href="/admin/orders" variant="secondary">
            All orders
          </LinkButton>
        </div>
      </div>

      <div className="mb-5 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <FiAlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <p className="text-xs leading-relaxed text-amber-800">
          Approve a payment only after you have personally verified the{" "}
          <strong>Transaction ID, sender number, exact amount and merchant account</strong>{" "}
          in bKash. Approving confirms the order and releases it for fulfillment.
        </p>
      </div>

      {/* Filters + search */}
      <div className="mb-5 rounded-xl border border-navy-100 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((filter) => {
              const active = status === filter.value;
              return (
                <button
                  key={filter.value}
                  type="button"
                  onClick={() => {
                    setStatus(filter.value);
                    setPage(1);
                  }}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    active
                      ? "border-blue-200 bg-blue-50 text-blue-700"
                      : "border-navy-200 bg-white text-navy-700 hover:bg-navy-50"
                  }`}
                >
                  {filter.label}
                  <span className="ml-2 rounded-full bg-white px-1.5 py-0.5 text-[10px] font-semibold text-navy-600">
                    {counts[filter.value] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="relative w-full lg:max-w-sm">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search order ID, transaction ID, phone…"
              className="w-full rounded-lg border border-navy-200 bg-white py-2.5 pl-9 pr-3 text-sm text-navy-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-navy-100 bg-white shadow-sm">
        {loading ? (
          <div className="p-12 text-center">
            <div className="mb-3 inline-flex h-10 w-10 animate-spin items-center justify-center rounded-full border-4 border-blue-500 border-t-transparent" />
            <p className="text-sm text-navy-500">Loading QR payments…</p>
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-navy-500">
              No {status === "all" ? "" : status} bKash QR payments found.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] divide-y divide-navy-100 text-left">
              <thead>
                <tr className="bg-navy-50">
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">
                    Order ID
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">
                    Customer
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">
                    Sender bKash
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">
                    Transaction ID
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-navy-500">
                    Amount
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">
                    Submitted
                  </th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-navy-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {items.map((payment) => {
                  const pending = payment.verificationStatus === "pending";
                  const approved = payment.verificationStatus === "approved";
                  const rejected = payment.verificationStatus === "rejected";
                  const busy = busyId === payment.orderNumber;

                  return (
                    <tr key={payment._id} className="align-top hover:bg-navy-50">
                      <td className="px-4 py-4">
                        <Link
                          href={`/admin/orders/${encodeURIComponent(payment.orderNumber)}`}
                          className="text-sm font-semibold text-navy-950 hover:text-blue-600"
                        >
                          #{payment.orderNumber}
                        </Link>
                        <p className="mt-1 text-[11px] text-navy-400">
                          Order: {payment.orderStatus}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-sm">
                        <p className="font-medium text-navy-900">
                          {payment.customer?.name || "Customer"}
                        </p>
                        <p className="text-xs text-navy-500">
                          {payment.customer?.phone || "-"}
                        </p>
                        {payment.customer?.email && (
                          <p className="max-w-[180px] truncate text-[11px] text-navy-400">
                            {payment.customer.email}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4 font-mono text-xs text-navy-800">
                        {payment.senderNumber || "-"}
                      </td>
                      <td className="px-4 py-4">
                        <span className="break-all font-mono text-xs font-semibold text-navy-900">
                          {payment.transactionId || "-"}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right text-sm font-bold text-navy-950">
                        {formatMoney(payment.amount, payment.currencySymbol)}
                      </td>
                      <td className="px-4 py-4 text-xs text-navy-600">
                        {payment.paymentSubmittedAt
                          ? formatDate(payment.paymentSubmittedAt)
                          : "-"}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-1.5">
                          <PaymentBadge status={payment.paymentStatus} />
                          <VerificationBadge status={payment.verificationStatus} />
                        </div>
                        {approved && payment.verifiedAt && (
                          <p className="mt-1 text-[10px] text-emerald-700">
                            Verified {formatDate(payment.verifiedAt)}
                          </p>
                        )}
                        {rejected && payment.rejectedAt && (
                          <p className="mt-1 text-[10px] text-rose-700">
                            Rejected {formatDate(payment.rejectedAt)}
                          </p>
                        )}
                        {rejected && payment.rejectionReason && (
                          <p className="mt-1 max-w-[180px] text-[11px] text-rose-700">
                            {payment.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col items-end gap-2">
                          {pending && (
                            <>
                              <Button
                                variant="brand"
                                size="sm"
                                onClick={() => approve(payment)}
                                loading={busy}
                                disabled={busy}
                                className="bg-emerald-600 text-white hover:bg-emerald-700"
                              >
                                <FiCheckCircle /> Approve Payment
                              </Button>
                              <Button
                                variant="danger"
                                size="sm"
                                onClick={() => openReject(payment)}
                                disabled={busy}
                              >
                                <FiXCircle /> Reject Payment
                              </Button>
                            </>
                          )}

                          {approved && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <FiCheckCircle /> Verified
                            </span>
                          )}

                          <Link
                            href={`/admin/orders/${encodeURIComponent(payment.orderNumber)}`}
                            className="text-xs text-blue-600 hover:underline"
                          >
                            View order
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-navy-600">
          Showing {items.length} of {total} submitted payment{total === 1 ? "" : "s"}
        </p>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={page === 1 || loading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Prev
            </Button>
            <span className="text-sm text-navy-600">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="ghost"
              size="sm"
              disabled={page === totalPages || loading}
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            >
              Next
            </Button>
          </div>
        )}
      </div>

      {/* Reject modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-navy-100 bg-white p-6 shadow-xl">
            <h2 id="reject-title" className="text-lg font-bold text-navy-950">
              Reject bKash payment
            </h2>
            <p className="mt-1 text-sm text-navy-500">
              Order <span className="font-mono font-semibold">{rejectTarget.orderNumber}</span>{" "}
              · Transaction{" "}
              <span className="font-mono font-semibold">{rejectTarget.transactionId}</span>
            </p>

            <form onSubmit={submitReject} className="mt-4">
              <label
                htmlFor="rejectReason"
                className="mb-1 block text-sm font-medium text-navy-700"
              >
                Rejection reason <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="rejectReason"
                value={rejectReason}
                onChange={(event) => {
                  setRejectReason(event.target.value);
                  setRejectError(null);
                }}
                rows={4}
                maxLength={500}
                disabled={rejecting}
                placeholder="e.g. No matching transaction was found in the merchant bKash account."
                className="w-full rounded-lg border border-navy-200 bg-white px-3 py-2 text-sm text-navy-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-navy-50"
              />
              <div className="mt-1 flex items-center justify-between text-xs text-navy-400">
                <span>The customer will see this reason.</span>
                <span>{rejectReason.length}/500</span>
              </div>

              {rejectError && (
                <p className="mt-2 rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700">
                  {rejectError}
                </p>
              )}

              <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={closeReject}
                  disabled={rejecting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="danger"
                  loading={rejecting}
                  disabled={rejecting}
                  className="bg-rose-600 text-white hover:bg-rose-700"
                >
                  Reject payment
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
