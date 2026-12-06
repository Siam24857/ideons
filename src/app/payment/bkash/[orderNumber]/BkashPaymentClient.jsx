"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import toast from "react-hot-toast";
import {
  FiAlertCircle,
  FiArrowLeft,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiCopy,
  FiEdit3,
  FiLock,
  FiSend,
  FiShield,
  FiSmartphone,
  FiXCircle,
} from "react-icons/fi";
import { api, errorMessage } from "@/lib/api-client";
import { useStore } from "@/components/providers/StoreProvider";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/format";
import { LinkButton } from "@/components/ui/Buttons";

const STEPS = [
  {
    icon: FiSmartphone,
    en: "Open your bKash app.",
    bn: "প্রথমে আপনার bKash অ্যাপ ওপেন করুন।",
  },
  {
    icon: FiSend,
    en: "Pay the exact payable amount through bKash to our merchant mobile number displayed below.",
    bn: "নিচে দেওয়া আমাদের মার্চেন্ট মোবাইল নম্বরে bKash-এর মাধ্যমে অর্ডারের নির্ধারিত সম্পূর্ণ টাকা পেমেন্ট করুন।",
  },
  {
    icon: FiEdit3,
    en: "After successfully completing the payment, enter your bKash Transaction ID and the mobile number used to make the payment.",
    bn: "টাকা পাঠানো সম্পন্ন হলে আপনার Transaction ID এবং যে মোবাইল নম্বর থেকে টাকা পাঠিয়েছেন সেটি লিখুন।",
  },
  {
    icon: FiCheckCircle,
    en: "Click the Next button to submit your payment information for admin verification.",
    bn: "সব তথ্য দেওয়া হলে Next বাটনে ক্লিক করে পেমেন্টের তথ্য Admin Verification-এর জন্য জমা দিন।",
  },
];

function StatusPill({ tone = "pending", children }) {
  const tones = {
    pending: "border-amber-200 bg-amber-50 text-amber-800",
    approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
    rejected: "border-rose-200 bg-rose-50 text-rose-700",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${tones[tone] || tones.pending}`}
    >
      {children}
    </span>
  );
}

function FieldError({ children }) {
  if (!children) return null;
  return <p className="mt-1 text-xs font-medium text-rose-600">{children}</p>;
}

export default function BkashPaymentClient({ mode = "pay" }) {
  const params = useParams();
  const pathname = usePathname();
  const router = useRouter();
  const { user, authLoading } = useStore();

  const orderNumber = decodeURIComponent(String(params?.orderNumber || ""));
  const [payment, setPayment] = useState(null);
  const [merchantNumber, setMerchantNumber] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [form, setForm] = useState({ transactionId: "", senderNumber: "" });
  const [fieldErrors, setFieldErrors] = useState({});

  const loadStatus = useCallback(async () => {
    if (!orderNumber) return { payment: null, error: null, permanent: false };
    const result = await api.get(
      `/api/payments/bkash/status/${encodeURIComponent(orderNumber)}`
    );
    if (!result.ok) {
      // 404 = order genuinely missing → permanent, stop polling.
      // Network/5xx = temporary → retry.
      const permanent = result.status === 404;
      setError(permanent
        ? "This order no longer exists."
        : errorMessage(result));
      return { payment: null, error: result.message, permanent };
    }
    setPayment(result.data.payment);
    setMerchantNumber(result.data.merchantNumber || "");
    setError("");
    return { payment: result.data.payment, error: null, permanent: false };
  }, [orderNumber]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || !orderNumber) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let networkFailures = 0;
    const MAX_NETWORK_FAILURES = 3;

    const fetchOnce = async () => {
      const res = await loadStatus();
      if (cancelled) return res;

      // Terminal state reached → stop polling.
      if (res.payment) {
        const {
          verificationStatus,
          paymentStatus,
        } = res.payment;
        if (
          verificationStatus === "approved" ||
          verificationStatus === "rejected" ||
          paymentStatus === "successful" ||
          paymentStatus === "rejected"
        ) {
          clearInterval(intervalRef.current);
        }
      }

      // Permanent error (e.g. 404 missing order) → stop polling, show error.
      if (res.permanent) {
        clearInterval(intervalRef.current);
        setLoading(false);
      }

      // Temporary network error → retry up to limit, then stop.
      if (res.error && !res.permanent && !res.payment) {
        networkFailures += 1;
        if (networkFailures >= MAX_NETWORK_FAILURES) {
          clearInterval(intervalRef.current);
          setLoading(false);
          setError("Unable to reach the payment server. Please try again later.");
        }
      }

      return res;
    };

    const intervalRef = { current: null };

    (async () => {
      setLoading(true);
      await fetchOnce();
      if (!cancelled) setLoading(false);
    })();

    // Poll every 5s until terminal state or permanent error.
    intervalRef.current = setInterval(async () => {
      if (cancelled) return;
      await fetchOnce();
    }, 5000);

    // Refresh when user returns to tab
    const onFocus = () => {
      void fetchOnce();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      cancelled = true;
      if (intervalRef.current) clearInterval(intervalRef.current);
      window.removeEventListener("focus", onFocus);
    };
  }, [authLoading, user, orderNumber, loadStatus]);

  const copyMerchantNumber = async () => {
    if (!merchantNumber) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(merchantNumber);
      } else {
        const input = document.createElement("textarea");
        input.value = merchantNumber;
        input.setAttribute("readonly", "");
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setCopied(true);
      toast.success("Merchant number copied.");
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      toast.error("Could not copy automatically. Please select the number manually.");
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => ({ ...prev, [name]: undefined }));
    setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting || !payment) return;

    const transactionId = form.transactionId.trim();
    const senderNumber = form.senderNumber.trim();
    const nextErrors = {};

    if (!/^[A-Za-z0-9-]{5,40}$/.test(transactionId)) {
      nextErrors.transactionId =
        "Enter a valid bKash Transaction ID (letters, numbers and dashes).";
    }
    if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(senderNumber.replace(/[\s\-()]/g, ""))) {
      nextErrors.senderNumber =
        "Enter a valid sender mobile number, e.g. 01XXXXXXXXX.";
    }
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    setFormError("");
    try {
      const result = await api.post("/api/payments/bkash/submit", {
        orderNumber,
        transactionId,
        senderNumber,
      });
      if (!result.ok) {
        if (result.details) setFieldErrors(result.details);
        setFormError(errorMessage(result));
        return;
      }
      toast.success("Payment information submitted.");
      router.push(
        `/payment/bkash/${encodeURIComponent(orderNumber)}/submitted`
      );
    } catch {
      setFormError("Could not submit your payment information. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading || (loading && user && orderNumber)) {
    return (
      <div className="flex min-h-[420px] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-pink-300 border-t-pink-600" />
          Loading your bKash payment…
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-pink-100 bg-white px-6 py-12 text-center shadow-sm">
        <FiShield className="mx-auto mb-4 text-pink-500" size={48} />
        <h1 className="text-2xl font-bold text-slate-900">
          Sign in to continue your bKash payment
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          For your security, payment details are only shown to the account that
          placed the order.
        </p>
        <LinkButton
          href={`/signin?callbackURL=${encodeURIComponent(pathname || "/account/orders")}`}
          className="mt-6 bg-pink-600 text-white hover:bg-pink-700"
        >
          Sign in
        </LinkButton>
      </div>
    );
  }

  if (!payment) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-rose-100 bg-white px-6 py-12 text-center shadow-sm">
        <FiAlertCircle className="mx-auto mb-4 text-rose-400" size={48} />
        <h1 className="text-2xl font-bold text-slate-900">Payment page unavailable</h1>
        <p className="mt-2 text-sm text-slate-500">
          {error || "We could not load this order. Please check your order history."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <LinkButton href="/account/orders" className="bg-pink-600 text-white hover:bg-pink-700">
            My orders
          </LinkButton>
          <LinkButton href="/contact" variant="secondary">
            Contact support
          </LinkButton>
        </div>
      </div>
    );
  }

  if (payment.paymentMethod !== "bkash") {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm">
        <FiAlertCircle className="mx-auto mb-4 text-slate-300" size={48} />
        <h1 className="text-2xl font-bold text-slate-900">
          This is not a bKash payment order
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          View your order history for the current payment and delivery status.
        </p>
        <LinkButton
          href={`/account/orders/${encodeURIComponent(payment.orderNumber)}`}
          className="mt-6 bg-pink-600 text-white hover:bg-pink-700"
        >
          View order
        </LinkButton>
      </div>
    );
  }

  const approved =
    payment.verificationStatus === "approved" ||
    payment.paymentStatus === "successful";
  const rejected =
    payment.verificationStatus === "rejected" ||
    payment.paymentStatus === "rejected";
  const hasTransaction = Boolean(payment.transactionId);
  const isSubmittedView = mode === "submitted";

  /* ------------------------------ confirmation ----------------------------- */
  if (isSubmittedView) {
    const tone = rejected ? "rejected" : approved ? "approved" : "pending";
    const Icon = rejected ? FiXCircle : approved ? FiCheckCircle : FiClock;

    return (
      <div className="animate-bkash-enter mx-auto max-w-3xl space-y-5">
        <section
          className={`overflow-hidden rounded-3xl border bg-white p-6 text-center shadow-sm sm:p-9 ${
            rejected
              ? "border-rose-200"
              : approved
                ? "border-emerald-200"
                : "border-pink-200"
          }`}
        >
          <div
            className={`mx-auto flex h-20 w-20 items-center justify-center rounded-full ${
              rejected
                ? "bg-rose-50 text-rose-500"
                : approved
                  ? "bg-emerald-50 text-emerald-500"
                  : "bg-pink-50 text-pink-600"
            }`}
          >
            <Icon size={42} />
          </div>

          {rejected ? (
            <>
              <h1 className="mt-5 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Payment Verification Rejected
              </h1>
              <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
                আপনার পেমেন্টটি Admin Verification-এ গ্রহণ করা হয়নি।
              </p>
              <div className="mx-auto mt-5 max-w-xl rounded-2xl border border-rose-100 bg-rose-50 p-4 text-left">
                <p className="text-xs font-semibold uppercase tracking-wide text-rose-700">
                  Rejection reason
                </p>
                <p className="mt-1 text-sm text-rose-800">
                  {payment.rejectionReason || "Please contact customer support for details."}
                </p>
              </div>
            </>
          ) : approved ? (
            <>
              <h1 className="mt-5 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Your Payment Has Been Approved!
              </h1>
              <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
                আপনার bKash পেমেন্ট Admin Verification-এ Approve হয়েছে এবং
                আপনার অর্ডার Confirmed হয়েছে।
              </p>
            </>
          ) : (
            <>
              <div className="mt-5">
                <StatusPill tone={tone}>
                  <FiClock size={13} /> Payment Pending Verification
                </StatusPill>
              </div>
              <h1 className="mx-auto mt-4 max-w-2xl text-2xl font-extrabold leading-tight text-slate-900 sm:text-3xl">
                Your bKash Payment Information Has Been Submitted Successfully!
              </h1>
              <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-600">
                Your payment is currently awaiting admin verification. Your order
                will be confirmed after our admin verifies the payment.
              </p>
              <div className="mx-auto mt-5 max-w-2xl rounded-2xl border border-pink-100 bg-pink-50/70 p-4 text-left">
                <h2 className="text-base font-bold text-pink-800">
                  আপনার bKash পেমেন্টের তথ্য সফলভাবে জমা হয়েছে!
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-pink-900/80">
                  আপনার পেমেন্ট বর্তমানে Admin Verification-এর অপেক্ষায় রয়েছে।
                  Admin পেমেন্ট যাচাই করে Approve করার পর আপনার অর্ডার Confirmed হবে।
                </p>
              </div>
            </>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <StatusPill tone={tone}>
              {rejected
                ? "Payment Rejected"
                : approved
                  ? "Payment Approved"
                  : "Payment Pending Verification"}
            </StatusPill>
            <StatusPill tone={payment.orderStatus === "cancelled" ? "rejected" : "pending"}>
              Order: {payment.orderStatus}
            </StatusPill>
          </div>
        </section>

        <PaymentDetailsCard payment={payment} />

        <div className="flex flex-col justify-center gap-3 sm:flex-row">
          <LinkButton
            href={`/account/orders/${encodeURIComponent(payment.orderNumber)}`}
            className="bg-pink-600 text-white hover:bg-pink-700"
          >
            View Order Details
          </LinkButton>
          <LinkButton href="/account/orders" variant="secondary">
            My Orders
          </LinkButton>
          <LinkButton href="/" variant="secondary">
            Continue Shopping
          </LinkButton>
        </div>
      </div>
    );
  }

  /* ------------------------- already submitted state ----------------------- */
  if (hasTransaction) {
    return (
      <div className="animate-bkash-enter mx-auto max-w-3xl space-y-5">
        <section
          className={`rounded-3xl border bg-white p-7 text-center shadow-sm ${
            rejected
              ? "border-rose-200"
              : approved
                ? "border-emerald-200"
                : "border-amber-200"
          }`}
        >
          <div
            className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
              rejected
                ? "bg-rose-50 text-rose-500"
                : approved
                  ? "bg-emerald-50 text-emerald-500"
                  : "bg-amber-50 text-amber-500"
            }`}
          >
            {rejected ? <FiXCircle size={34} /> : approved ? <FiCheckCircle size={34} /> : <FiClock size={34} />}
          </div>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">
            {rejected
              ? "Payment Rejected"
              : approved
                ? "Payment Approved"
                : "Payment Information Already Submitted"}
          </h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-slate-600">
            {rejected
              ? payment.rejectionReason || "Please contact customer support."
              : approved
                ? "Your bKash payment has been verified and your order is confirmed."
                : "Your payment is awaiting admin verification. Duplicate submissions are not allowed."}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <LinkButton
              href={`/payment/bkash/${encodeURIComponent(payment.orderNumber)}/submitted`}
              className="bg-pink-600 text-white hover:bg-pink-700"
            >
              View Submission
            </LinkButton>
            <LinkButton
              href={`/account/orders/${encodeURIComponent(payment.orderNumber)}`}
              variant="secondary"
            >
              View Order
            </LinkButton>
          </div>
        </section>
        <PaymentDetailsCard payment={payment} />
      </div>
    );
  }

  /* ------------------------------ payment form ----------------------------- */
  return (
    <div className="animate-bkash-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/account/orders/${encodeURIComponent(payment.orderNumber)}`}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-500 transition hover:text-pink-600"
        >
          <FiArrowLeft size={16} /> Back to order
        </Link>
        <StatusPill>
          <FiLock size={13} /> Secure manual payment
        </StatusPill>
      </div>

      {/* Brand + order summary */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-pink-600 via-pink-500 to-rose-500 p-6 text-white shadow-lg shadow-pink-200/60 sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-16 left-16 h-48 w-48 rounded-full bg-white/10" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center rounded-2xl bg-white px-4 py-2 text-2xl font-black tracking-tight text-pink-600 shadow-sm">
              bKash
            </span>
            <h1 className="mt-4 text-2xl font-extrabold leading-tight sm:text-3xl">
              Pay with bKash
            </h1>
            <p className="mt-1 text-sm text-pink-50/90">
              আপনার অর্ডারের পেমেন্ট সম্পন্ন করুন
            </p>
          </div>
          <div className="grid gap-2 rounded-2xl bg-white/15 p-4 text-sm backdrop-blur-sm sm:min-w-[260px]">
            <div className="flex items-center justify-between gap-6">
              <span className="text-pink-50/80">Order ID</span>
              <span className="font-mono font-bold">#{payment.orderNumber}</span>
            </div>
            <div className="flex items-center justify-between gap-6 border-t border-white/20 pt-2">
              <span className="text-pink-50/80">Total Payable</span>
              <span className="text-xl font-black">
                {formatMoney(payment.total, payment.currencySymbol)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Merchant number */}
      <section className="animate-bkash-number overflow-hidden rounded-3xl border border-pink-100 bg-white p-5 shadow-sm sm:p-7">
        <p className="text-center text-xs font-bold uppercase tracking-[0.18em] text-pink-600">
          Send Money to Our bKash Merchant Account
        </p>
        <div className="mt-4 rounded-3xl border-2 border-dashed border-pink-200 bg-gradient-to-b from-pink-50/70 to-white p-5 text-center sm:p-7">
          <p className="text-xs font-medium text-slate-500">bKash Merchant Number</p>
          <div className="mt-2 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-5">
            <span className="select-all break-all text-3xl font-black tracking-[0.08em] text-slate-900 sm:text-5xl">
              {merchantNumber || "—"}
            </span>
            <button
              type="button"
              onClick={copyMerchantNumber}
              className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
                copied
                  ? "bg-emerald-500 text-white"
                  : "bg-pink-600 text-white hover:bg-pink-700 active:scale-[0.98]"
              }`}
            >
              {copied ? <FiCheck size={17} /> : <FiCopy size={17} />}
              {copied ? "Copied!" : "Copy Number"}
            </button>
          </div>
          <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-pink-50 px-3 py-1 text-xs font-medium text-pink-700">
            <FiShield size={13} /> Send the exact amount shown above
          </p>
        </div>
        {copied && (
          <p className="mt-3 text-center text-xs font-semibold text-emerald-600">
            Merchant number copied successfully.
          </p>
        )}
      </section>

      {/* Instructions */}
      <section className="grid gap-5 lg:grid-cols-2">
        <InstructionCard
          badge="EN"
          title="How to Complete Your bKash Payment"
          steps={STEPS.map((step) => ({ icon: step.icon, text: step.en }))}
        />
        <InstructionCard
          badge="বাং"
          title="যেভাবে bKash পেমেন্ট সম্পন্ন করবেন"
          steps={STEPS.map((step) => ({ icon: step.icon, text: step.bn }))}
          bangla
        />
      </section>

      {/* Payment form */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
            <FiEdit3 size={18} />
          </span>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Payment Information</h2>
            <p className="text-xs text-slate-500">
              পেমেন্টের তথ্য দিন — Admin যাচাই করে আপনার অর্ডার Confirm করবেন।
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Order ID
              </label>
              <input
                value={payment.orderNumber}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm text-slate-700 outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Total Payable Amount
              </label>
              <input
                value={formatMoney(payment.total, payment.currencySymbol)}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none"
              />
            </div>
            <div>
              <label htmlFor="transactionId" className="mb-1 block text-xs font-semibold text-slate-600">
                bKash Transaction ID <span className="text-rose-500">*</span>
              </label>
              <input
                id="transactionId"
                name="transactionId"
                value={form.transactionId}
                onChange={handleChange}
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. 9F7A1B2C3D"
                className={`w-full rounded-xl border px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 outline-none transition focus:ring-2 focus:ring-pink-200 ${
                  fieldErrors.transactionId ? "border-rose-300 bg-rose-50/40" : "border-slate-200 bg-white"
                }`}
              />
              <FieldError>{fieldErrors.transactionId}</FieldError>
            </div>
            <div>
              <label htmlFor="senderNumber" className="mb-1 block text-xs font-semibold text-slate-600">
                Sender bKash Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                id="senderNumber"
                name="senderNumber"
                value={form.senderNumber}
                onChange={handleChange}
                inputMode="tel"
                autoComplete="tel"
                placeholder="01XXXXXXXXX"
                className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:ring-2 focus:ring-pink-200 ${
                  fieldErrors.senderNumber ? "border-rose-300 bg-rose-50/40" : "border-slate-200 bg-white"
                }`}
              />
              <FieldError>{fieldErrors.senderNumber}</FieldError>
            </div>
          </div>

          {formError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
              <FiAlertCircle className="mt-0.5 shrink-0" size={16} />
              <span>{formError}</span>
            </div>
          )}

          <div className="rounded-xl border border-amber-100 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">
            Clicking Next does not mark your payment as verified. Our admin will
            check the merchant account and approve it manually.
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-pink-600 px-5 py-3.5 text-base font-bold text-white shadow-md shadow-pink-200 transition hover:bg-pink-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/50 border-t-white" />
                Submitting…
              </>
            ) : (
              <>
                Payment Successful – Next <FiCheck size={18} />
              </>
            )}
          </button>
        </form>
      </section>
    </div>
  );
}

function InstructionCard({ badge, title, steps, bangla = false }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-4 flex items-start gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
            bangla ? "bg-pink-50 text-pink-600" : "bg-slate-100 text-slate-600"
          }`}
        >
          {badge}
        </span>
        <h2 className="text-base font-bold leading-snug text-slate-900">{title}</h2>
      </div>
      <ol className="space-y-3">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <li key={index} className="flex gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-pink-50 text-pink-600">
                <Icon size={15} />
              </span>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wide text-pink-600">
                  Step {index + 1}
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{step.text}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function PaymentDetailsCard({ payment }) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-bold text-slate-900">Payment details</h2>
      <dl className="mt-4 grid gap-x-6 text-sm sm:grid-cols-2">
        <Detail label="Order ID" value={`#${payment.orderNumber}`} mono />
        <Detail
          label="Payable amount"
          value={formatMoney(payment.total, payment.currencySymbol)}
          strong
        />
        <Detail label="Transaction ID" value={payment.transactionId || "—"} mono />
        <Detail label="Sender mobile" value={payment.senderNumber || "—"} />
        <Detail
          label="Submitted at"
          value={payment.paymentSubmittedAt ? formatDate(payment.paymentSubmittedAt) : "—"}
        />
        <Detail
          label="Verified at"
          value={payment.verifiedAt ? formatDate(payment.verifiedAt) : "—"}
        />
      </dl>
    </section>
  );
}

function Detail({ label, value, mono = false, strong = false }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-slate-100 py-3">
      <dt className="text-slate-500">{label}</dt>
      <dd
        className={`text-right ${mono ? "break-all font-mono text-xs" : ""} ${
          strong ? "font-bold text-slate-900" : "font-medium text-slate-800"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}