"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  FiAlertCircle,
  FiCheckCircle,
  FiChevronDown,
  FiChevronUp,
  FiClock,
  FiExternalLink,
  FiRefreshCw,
  FiSearch,
  FiXCircle,
} from "react-icons/fi";
import { Button, LinkButton } from "@/components/ui/Buttons";
import { formatDate, verificationStatusLabel } from "@/lib/format";
import { formatMoney } from "@/lib/money";

const STATUS_TABS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

function StatusBadge({ status }) {
  const tone =
    status === "approved"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : status === "rejected"
        ? "border-rose-200 bg-rose-50 text-rose-700"
        : "border-amber-200 bg-amber-50 text-amber-800";
  const Icon =
    status === "approved" ? FiCheckCircle : status === "rejected" ? FiXCircle : FiClock;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${tone}`}>
      <Icon size={12} />
      {verificationStatusLabel(status)}
    </span>
  );
}

export default function AdminBkashPaymentsPage() {
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("pending");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState("");
  const [busyId, setBusyId] = useState("");
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const limit = 20;

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        status,
        ...(search ? { search } : {}),
      });
      const response = await fetch(`/api/admin/bkash-payments?${params}`, {
        credentials: "include",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.message || "Failed to load bKash payments.");
        return;
      }
      setItems(data.items || []);
      setCounts(data.counts || { all: 0, pending: 0, approved: 0, rejected: 0 });
      setTotal(data.total || 0);
    } catch {
      setError("Network error while loading bKash payments.");
    } finally {
      setLoading(false);
    }
  }, [page, status, search]);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  const handleSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const changeStatus = (value) => {
    setPage(1);
    setStatus(value);
  };

  const approve = async (item) => {
    if (busyId) return;
    const ok = window.confirm(
      `Approve bKash payment for order #${item.orderNumber}?\n\nConfirm that you have checked the merchant bKash account and received ${formatMoney(item.amount, item.currencySymbol)}.`
    );
    if (!ok) return;

    setBusyId(item._id);
    try {
      const response = await fetch(
        `/api/admin/bkash-payments/${encodeURIComponent(item._id)}/approve`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error(data.message || "Could not approve this payment.");
        return;
      }
      toast.success(data.message || "Payment approved.");
      await fetchPayments();
    } catch {
      toast.error("Network error while approving payment.");
    } finally {
      setBusyId("");
    }
  };

  const openReject = (item) => {
    setRejectTarget(item);
    setRejectReason("");
  };

  const submitReject = async (event) => {
    event.preventDefault();
    if (!rejectTarget || rejecting) return;
    const reason = rejectReason.trim();
    if (reason.length < 3) {
      toast.error("Please enter a rejection reason.");
      return;
    }
    setRejecting(true);
    try {
      const response = await fetch(
        `/api/admin/bkash-payments/${encodeURIComponent(rejectTarget._id)}/reject`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        }
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast.error(data.message || "Could not reject this payment.");
        return;
      }
      toast.success(data.message || "Payment rejected.");
      setRejectTarget(null);
      setRejectReason("");
      await fetchPayments();
    } catch {
      toast.error("Network error while rejecting payment.");
    } finally {
      setRejecting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-950">
            bKash Payment Verification
          </h1>
          <p className="mt-1 text-sm text-navy-500">
            Check the merchant bKash account, then approve or reject submitted payments.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={fetchPayments} disabled={loading}>
            <FiRefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
          <LinkButton href="/admin" variant="secondary" className="w-auto">
            Back to dashboard
          </LinkButton>
        </div>
      </div>

      {/* Search */}
      <div className="mb-5 rounded-xl border border-navy-100 bg-white p-4 shadow-sm">
        <form onSubmit={handleSearch} className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-navy-300" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Search by Order ID, Transaction ID, or sender mobile number…"
              className="w-full rounded-lg border border-navy-200 bg-white py-2.5 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-pink-300"
            />
          </div>
          <Button type="submit" variant="brand" disabled={loading}>
            Search
          </Button>
          {(search || searchInput) && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setSearchInput("");
                setSearch("");
                setPage(1);
              }}
            >
              Clear
            </Button>
          )}
        </form>
      </div>

      {/* Status tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const active = status === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => changeStatus(tab.value)}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                active
                  ? "border-pink-300 bg-pink-50 text-pink-700"
                  : "border-navy-200 bg-white text-navy-600 hover:bg-navy-50"
              }`}
            >
              {tab.label} ({counts[tab.value] ?? 0})
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <FiAlertCircle className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-navy-100 bg-white shadow-sm">
        {loading ? (
          <div className="p-12 text-center text-sm text-navy-500">
            <span className="mx-auto mb-3 block h-8 w-8 animate-spin rounded-full border-4 border-pink-400 border-t-transparent" />
            Loading bKash payments…
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <FiCheckCircle className="mx-auto mb-3 text-navy-200" size={40} />
            <p className="text-sm text-navy-500">No bKash payments found.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-navy-100 bg-navy-50">
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">Order</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">Customer</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">Amount</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">Transaction ID</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">Sender Mobile</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">Submitted</th>
                  <th className="px-4 py-3 text-xs font-semibold uppercase text-navy-500">Status</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase text-navy-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100">
                {items.map((item) => {
                  const expanded = expandedId === item._id;
                  const pending = item.verificationStatus === "pending";
                  return (
                    <FragmentRow
                      key={item._id}
                      item={item}
                      expanded={expanded}
                      pending={pending}
                      busy={busyId === item._id}
                      onToggle={() => setExpandedId(expanded ? "" : item._id)}
                      onApprove={() => approve(item)}
                      onReject={() => openReject(item)}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-between text-sm text-navy-600">
          <span>
            Page {page} of {totalPages} · {total} submission{total === 1 ? "" : "s"}
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>
              Prev
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={page === totalPages || loading}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Reject modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form
            onSubmit={submitReject}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <FiXCircle size={20} />
              </span>
              <div>
                <h2 className="text-lg font-bold text-navy-950">Reject bKash Payment</h2>
                <p className="mt-1 text-xs text-navy-500">
                  Order #{rejectTarget.orderNumber} · {formatMoney(rejectTarget.amount, rejectTarget.currencySymbol)}
                </p>
              </div>
            </div>

            <label className="mt-5 block text-xs font-semibold uppercase tracking-wide text-navy-500">
              Rejection reason <span className="text-rose-500">*</span>
            </label>
            <textarea
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              rows={4}
              maxLength={500}
              placeholder="e.g. No matching transaction was found in the merchant bKash account."
              className="mt-1 w-full rounded-lg border border-navy-200 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-rose-300"
            />
            <p className="mt-1 text-right text-[11px] text-navy-400">
              {rejectReason.length}/500
            </p>

            <div className="mt-5 flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setRejectTarget(null)} disabled={rejecting}>
                Cancel
              </Button>
              <Button type="submit" variant="danger" loading={rejecting} disabled={rejecting}>
                Reject payment
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function FragmentRow({ item, expanded, pending, busy, onToggle, onApprove, onReject }) {
  return (
    <>
      <tr className="align-top hover:bg-navy-50/60">
        <td className="px-4 py-4">
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-navy-950 hover:text-pink-600"
          >
            {expanded ? <FiChevronUp /> : <FiChevronDown />}
            #{item.orderNumber}
          </button>
          <p className="mt-1 text-[11px] text-navy-400">{item.itemsCount} item(s)</p>
        </td>
        <td className="px-4 py-4">
          <p className="font-medium text-navy-900">{item.customer?.name || "Customer"}</p>
          <p className="text-xs text-navy-500">{item.customer?.phone || "—"}</p>
          <p className="max-w-[180px] truncate text-xs text-navy-400">{item.customer?.email || ""}</p>
        </td>
        <td className="px-4 py-4 font-bold text-navy-950">
          {formatMoney(item.total, item.currencySymbol)}
        </td>
        <td className="px-4 py-4">
          <span className="break-all font-mono text-xs font-semibold text-navy-800">
            {item.transactionId}
          </span>
        </td>
        <td className="px-4 py-4 font-mono text-xs text-navy-700">{item.senderNumber || "—"}</td>
        <td className="px-4 py-4 text-xs text-navy-500">
          {item.paymentSubmittedAt ? formatDate(item.paymentSubmittedAt) : "—"}
        </td>
        <td className="px-4 py-4">
          <StatusBadge status={item.verificationStatus || "pending"} />
          {item.rejectionReason && (
            <p className="mt-1 max-w-[190px] text-[11px] leading-snug text-rose-600">
              {item.rejectionReason}
            </p>
          )}
        </td>
        <td className="px-4 py-4">
          <div className="flex flex-col items-end gap-2">
            <Link
              href={`/admin/orders/${encodeURIComponent(item.orderNumber)}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline"
            >
              View order <FiExternalLink size={12} />
            </Link>
            {pending ? (
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  size="sm"
                  onClick={onApprove}
                  loading={busy}
                  disabled={busy}
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <FiCheckCircle /> Approve
                </Button>
                <Button size="sm" variant="danger" onClick={onReject} disabled={busy}>
                  <FiXCircle /> Reject
                </Button>
              </div>
            ) : (
              <span className="text-[11px] text-navy-400">
                {item.verificationStatus === "approved"
                  ? `Approved ${item.verifiedAt ? formatDate(item.verifiedAt) : ""}`
                  : item.rejectedAt
                    ? `Rejected ${formatDate(item.rejectedAt)}`
                    : ""}
              </span>
            )}
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-navy-50/50">
          <td colSpan={8} className="px-4 py-5">
            <div className="grid gap-5 lg:grid-cols-2">
              <div className="rounded-xl border border-navy-100 bg-white p-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-navy-500">
                  Order items
                </h3>
                <div className="mt-3 divide-y divide-navy-100">
                  {(item.items || []).map((product) => (
                    <div key={product.productId} className="flex items-center gap-3 py-2.5">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.title}
                          className="h-10 w-10 rounded-lg border border-navy-100 object-cover"
                        />
                      ) : (
                        <div className="h-10 w-10 rounded-lg bg-navy-50" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-navy-900">{product.title}</p>
                        <p className="text-xs text-navy-500">
                          Qty {product.quantity} × {formatMoney(product.unitPrice, item.currencySymbol)}
                        </p>
                      </div>
                      <p className="text-sm font-semibold text-navy-900">
                        {formatMoney(product.lineTotal, item.currencySymbol)}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-3 space-y-1 border-t border-navy-100 pt-3 text-xs text-navy-600">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{formatMoney(item.subtotal, item.currencySymbol)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>−{formatMoney(item.discount, item.currencySymbol)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery</span>
                    <span>{formatMoney(item.deliveryCharge, item.currencySymbol)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-navy-950">
                    <span>Total</span>
                    <span>{formatMoney(item.total, item.currencySymbol)}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-navy-100 bg-white p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-navy-500">
                    Delivery address
                  </h3>
                  <div className="mt-2 text-sm leading-relaxed text-navy-700">
                    <p className="font-semibold text-navy-950">
                      {item.shippingAddress?.fullName || item.customer?.name || "—"}
                    </p>
                    <p>{item.shippingAddress?.streetAddress || "—"}</p>
                    {item.shippingAddress?.houseInfo && <p>{item.shippingAddress.houseInfo}</p>}
                    <p>
                      {[item.shippingAddress?.city, item.shippingAddress?.district, item.shippingAddress?.division]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </p>
                    <p>{item.shippingAddress?.phone || item.customer?.phone || ""}</p>
                  </div>
                </div>

                <div className="rounded-xl border border-navy-100 bg-white p-4">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-navy-500">
                    Payment verification
                  </h3>
                  <dl className="mt-2 space-y-1.5 text-sm">
                    <Row label="Submitted amount" value={formatMoney(item.amount, item.currencySymbol)} />
                    <Row label="Transaction ID" value={item.transactionId} mono />
                    <Row label="Sender mobile" value={item.senderNumber || "—"} />
                    <Row
                      label="Submitted at"
                      value={item.paymentSubmittedAt ? formatDate(item.paymentSubmittedAt) : "—"}
                    />
                    <Row label="Customer note" value={item.notes?.[0]?.note || "—"} />
                  </dl>
                </div>
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

function Row({ label, value, mono = false }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-navy-500">{label}</dt>
      <dd className={`text-right text-navy-900 ${mono ? "break-all font-mono text-xs" : ""}`}>
        {value}
      </dd>
    </div>
  );
}
