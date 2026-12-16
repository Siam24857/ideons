"use client";

import { useEffect, useState, useCallback, useMemo, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FiAlertCircle, FiCheckCircle, FiUser } from "react-icons/fi";
import { api, errorMessage, getIdempotencyKey, clearIdempotencyKey } from "@/lib/api-client";
import toast from "react-hot-toast";
import { Button, LinkButton, Spinner } from "@/components/ui/Buttons";
import { Badge } from "@/components/ui/Badge";
import { formatMoney } from "@/lib/money";
import { useStore } from "@/components/providers/StoreProvider";
import { BANGLADESH_DIVISIONS } from "@/lib/constants";

/* Customer-facing payment logos. Only Cash on Delivery and manual bKash
 * Payment are offered at checkout. */
const PAYMENT_LOGOS = {
  cod: "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcTJkDmQLvxRjFP5OWo4I3G9DX-bVO68uRaGutTlMWkD4Q&s=10",
  bkash:
    "https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSn1CM8Wb8bQ0y7fAMdfMHRSWV3yRpnH5V89pHEw4PC3g&s=10",
};

const REQUIRED_ADDRESS_FIELDS = [
  "fullName",
  "phone",
  "division",
  "district",
  "city",
  "streetAddress",
  "houseInfo",
];

const ADDRESS_FIELD_ORDER = [
  "fullName",
  "phone",
  "email",
  "division",
  "district",
  "city",
  "streetAddress",
  "houseInfo",
  "postalCode",
  "deliveryInstructions",
  "label",
];

const MESSAGES = {
  required: {
    en: "This field is required.",
    bn: "এই ঘরটি পূরণ করা বাধ্যতামূলক।",
  },
  tooShort: {
    en: "Please enter at least 2 characters.",
    bn: "অনুগ্রহ করে কমপক্ষে ২টি অক্ষর লিখুন।",
  },
  phoneInvalid: {
    en: "Enter a valid phone number (e.g. 01XXXXXXXXX).",
    bn: "সঠিক মোবাইল নম্বর দিন (উদাহরণ: 01XXXXXXXXX)।",
  },
  streetTooShort: {
    en: "Please enter your full street address (at least 5 characters).",
    bn: "অনুগ্রহ করে আপনার সম্পূর্ণ স্ট্রিট অ্যাড্রেস লিখুন (কমপক্ষে ৫টি অক্ষর)।",
  },
  emailInvalid: {
    en: "Enter a valid email address.",
    bn: "সঠিক ইমেইল ঠিকানা দিন।",
  },
  postalInvalid: {
    en: "Enter a valid 4-digit postal code.",
    bn: "সঠিক ৪ ডিজিটের পোস্টাল কোড দিন।",
  },
  noAddress: {
    en: "Please save your delivery address before placing your order. Fill in all required address details, click Save Address, and then click Checkout again to complete your order.",
    bn: "অর্ডার সম্পন্ন করার আগে অনুগ্রহ করে আপনার ডেলিভারি অ্যাড্রেস সেভ করুন। প্রয়োজনীয় তথ্যগুলো পূরণ করে 'Save Address' বাটনে ক্লিক করুন। এরপর আবার Checkout বাটনে ক্লিক করে আপনার অর্ডার সম্পন্ন করুন।",
  },
  incompleteSavedAddress: {
    en: "Your saved delivery address is incomplete. Please add a complete delivery address before placing your order.",
    bn: "আপনার সেভ করা ডেলিভারি অ্যাড্রেসটি সম্পূর্ণ নয়। অর্ডার করার আগে অনুগ্রহ করে একটি সম্পূর্ণ ডেলিভারি অ্যাড্রেস যোগ করুন।",
  },
  noAddressOnLoad: {
    en: "You do not have a saved delivery address yet. Please add one below to continue checkout.",
    bn: "আপনার এখনও কোনো সেভ করা ডেলিভারি অ্যাড্রেস নেই। চেকআউট চালিয়ে যেতে অনুগ্রহ করে নিচে একটি অ্যাড্রেস যোগ করুন।",
  },
  addressSaved: {
    en: "Your delivery address has been saved successfully!",
    bn: "আপনার ডেলিভারি অ্যাড্রেস সফলভাবে সেভ হয়েছে!",
  },
  addressIncomplete: {
    en: "Please complete all required address fields and fix the highlighted errors.",
    bn: "অনুগ্রহ করে সব প্রয়োজনীয় অ্যাড্রেস ঘর পূরণ করুন এবং চিহ্নিত ত্রুটিগুলো ঠিক করুন।",
  },
  addressSaveFailed: {
    en: "Failed to save address. Please try again.",
    bn: "অ্যাড্রেস সেভ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।",
  },
  addressFixFields: {
    en: "Please correct the highlighted address fields and try again.",
    bn: "অনুগ্রহ করে চিহ্নিত অ্যাড্রেস ঘরগুলো ঠিক করে আবার চেষ্টা করুন।",
  },
  loginRequired: {
    en: "Please sign in to save your address.",
    bn: "অ্যাড্রেস সেভ করতে অনুগ্রহ করে সাইন ইন করুন।",
  },
  paymentRequired: {
    en: "Please select a payment method before placing your order.",
    bn: "অর্ডার করার আগে অনুগ্রহ করে একটি পেমেন্ট পদ্ধতি নির্বাচন করুন।",
  },
  cartEmpty: {
    en: "Your cart is empty. Please add products before checking out.",
    bn: "আপনার কার্ট খালি। চেকআউট করার আগে অনুগ্রহ করে পণ্য যোগ করুন।",
  },
  cartIssue: {
    en: "Your cart contains an unavailable item or insufficient stock. Please review your cart before placing the order.",
    bn: "আপনার কার্টে কিছু পণ্য পাওয়া যাচ্ছে না বা স্টক পর্যাপ্ত নয়। অর্ডার করার আগে কার্ট পর্যালোচনা করুন।",
  },
  orderFailed: {
    en: "Failed to place order. Please try again.",
    bn: "অর্ডার সম্পন্ন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।",
  },
  processingError: {
    en: "Unable to process order. Please try again.",
    bn: "অর্ডার প্রক্রিয়া করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।",
  },
};

function createEmptyAddressForm() {
  return {
    fullName: "",
    phone: "",
    email: "",
    division: "",
    district: "",
    city: "",
    streetAddress: "",
    houseInfo: "",
    postalCode: "",
    deliveryInstructions: "",
    label: "",
  };
}

function normalizePhone(value) {
  return String(value || "").replace(/[\s\-()]/g, "");
}

function bilingualText(message) {
  if (!message) return "";
  return message.bn ? `${message.en} ${message.bn}` : message.en || "";
}

function validateAddressField(name, value) {
  const trimmed = String(value ?? "").trim();

  if (REQUIRED_ADDRESS_FIELDS.includes(name) && !trimmed) {
    return MESSAGES.required;
  }

  switch (name) {
    case "fullName":
    case "district":
      if (trimmed.length < 2) return MESSAGES.tooShort;
      return null;
    case "division":
      if (trimmed.length < 2) return MESSAGES.required;
      return null;
    case "phone":
      if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(normalizePhone(trimmed))) {
        return MESSAGES.phoneInvalid;
      }
      return null;
    case "city":
    case "houseInfo":
      return null;
    case "streetAddress":
      if (trimmed.length < 5) return MESSAGES.streetTooShort;
      return null;
    case "email":
      if (trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        return MESSAGES.emailInvalid;
      }
      return null;
    case "postalCode":
      if (trimmed && !/^\d{4}$/.test(trimmed)) {
        return MESSAGES.postalInvalid;
      }
      return null;
    default:
      return null;
  }
}

function validateAddressForm(data) {
  const errors = {};
  for (const field of ADDRESS_FIELD_ORDER) {
    const error = validateAddressField(field, data[field]);
    if (error) errors[field] = error;
  }
  return errors;
}

function isSavedAddressComplete(address) {
  if (!address) return false;
  return REQUIRED_ADDRESS_FIELDS.every((field) =>
    Boolean(String(address[field] || "").trim())
  );
}

function mapServerFieldErrors(details) {
  const mapped = {};
  for (const [field, message] of Object.entries(details || {})) {
    if (!ADDRESS_FIELD_ORDER.includes(field)) continue;
    const text = typeof message === "string" ? message : MESSAGES.required.en;
    let bn = MESSAGES.required.bn;
    if (/phone/i.test(field) && !/required/i.test(text)) {
      bn = MESSAGES.phoneInvalid.bn;
    } else if (/email/i.test(field) && !/required/i.test(text)) {
      bn = MESSAGES.emailInvalid.bn;
    } else if (/postalCode/i.test(field) && !/required/i.test(text)) {
      bn = MESSAGES.postalInvalid.bn;
    }
    mapped[field] = { en: text, bn };
  }
  return mapped;
}

function BilingualNotice({ message, tone = "error", className = "" }) {
  if (!message) return null;
  const tones = {
    error: "border-rose-200 bg-rose-50 text-rose-800",
    success: "border-emerald-200 bg-emerald-50 text-emerald-800",
    info: "border-blue-200 bg-blue-50 text-blue-800",
  };
  const Icon = tone === "success" ? FiCheckCircle : FiAlertCircle;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-lg border p-3 sm:p-4 ${tones[tone] || tones.error} ${className}`}
    >
      <div className="flex items-start gap-2">
        <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="min-w-0 text-sm leading-relaxed">
          <p className="font-semibold">{message.en}</p>
          <p className="mt-1" lang="bn">
            {message.bn}
          </p>
        </div>
      </div>
    </div>
  );
}

function FieldError({ error }) {
  if (!error) return null;
  return (
    <p className="mt-1.5 text-xs font-medium leading-relaxed text-red-600" role="alert">
      <span className="block">{error.en}</span>
      <span className="block" lang="bn">
        {error.bn}
      </span>
    </p>
  );
}

function subscribeToLocation(callback) {
  window.addEventListener("popstate", callback);
  return () => window.removeEventListener("popstate", callback);
}

function getLocationSearch() {
  return window.location.search;
}

export default function CheckoutPage() {
  const { user, authLoading } = useStore();
  const router = useRouter();
  const locationSearch = useSyncExternalStore(subscribeToLocation, getLocationSearch, () => "");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutData, setCheckoutData] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [showNewAddressForm, setShowNewAddressForm] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [formError, setFormError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [addressNotice, setAddressNotice] = useState(null);
  const [addressHighlighted, setAddressHighlighted] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [cartError, setCartError] = useState(null);
  const [formData, setFormData] = useState(createEmptyAddressForm);

  const submittingRef = useRef(false);
  const addressSectionRef = useRef(null);
  const addressFormRef = useRef(null);
  const paymentSectionRef = useRef(null);
  const itemsSectionRef = useRef(null);
  const highlightTimerRef = useRef(null);

  useEffect(
    () => () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    },
    []
  );

  const flashAddressHighlight = useCallback(() => {
    setAddressHighlighted(true);
    if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = setTimeout(() => setAddressHighlighted(false), 4500);
  }, []);

  const scrollToSection = useCallback((ref) => {
    setTimeout(() => {
      ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }, []);

  const focusAddressField = useCallback((field) => {
    setTimeout(() => {
      const input = addressFormRef.current?.querySelector(`[name="${field}"]`);
      if (input) {
        input.scrollIntoView({ behavior: "smooth", block: "center" });
        input.focus({ preventScroll: true });
      } else {
        addressSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 60);
  }, []);

  const idempotencyKey = getIdempotencyKey();
  const { buyNowItems, buyNowError } = useMemo(() => {
    const params = new URLSearchParams(locationSearch);
    const productId = params.get("buyNowProductId");
    const rawQuantity = params.get("quantity");

    if (!productId && !rawQuantity) return { buyNowItems: null, buyNowError: "" };
    if (!productId || !rawQuantity || !/^\d+$/.test(rawQuantity)) {
      return {
        buyNowItems: null,
        buyNowError: "The Buy Now product or quantity is invalid. Return to the product page and try again.",
      };
    }

    const quantity = Number(rawQuantity);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 50) {
      return {
        buyNowItems: null,
        buyNowError: "Quantity must be between 1 and 50. Return to the product page and try again.",
      };
    }
    return { buyNowItems: [{ productId, quantity }], buyNowError: "" };
  }, [locationSearch]);

  const loadCheckout = useCallback(async () => {
    if (!user) return null;
    try {
      const query = buyNowItems
        ? `?buyNowProductId=${encodeURIComponent(buyNowItems[0].productId)}&quantity=${buyNowItems[0].quantity}`
        : "";
      const result = await api.get(`/api/checkout${query}`);
      return result;
    } catch {
      return null;
    }
  }, [buyNowItems, user]);

  const loadAddresses = useCallback(async () => {
    if (!user) return null;
    try {
      const result = await api.get("/api/addresses");
      return result;
    } catch {
      return null;
    }
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    if (authLoading) return;
    if (buyNowError) return;

    async function load() {
      if (!user) {
        setLoading(false);
        return;
      }

      const [checkoutRes, addressesRes] = await Promise.all([
        loadCheckout(),
        loadAddresses(),
      ]);

      if (cancelled) return;

      if (checkoutRes?.ok) {
        const data = checkoutRes.data;
        setCheckoutData(data);
        const codOk = data.settings?.codEnabled !== false;
        const bkashOk = data.settings?.bkashEnabled === true;
        setPaymentMethod((prev) => {
          if (prev === "cod" && codOk) return prev;
          if (prev === "bkash" && bkashOk) return prev;
          if (codOk) return "cod";
          if (bkashOk) return "bkash";
          return "";
        });
      } else {
        const message = errorMessage(checkoutRes);
        setFormError(message);
        toast.error(message);
      }

      if (addressesRes?.ok) {
        const items = addressesRes.data.items || [];
        setAddresses(items);
        const defaultAddr = items.find((a) => a.isDefault);
        if (items.length === 0) {
          setSelectedAddressId("");
          setShowNewAddressForm(true);
          setAddressNotice({ tone: "info", ...MESSAGES.noAddressOnLoad });
        } else {
          setSelectedAddressId(defaultAddr ? defaultAddr._id : items[0]._id);
        }
      } else {
        // If addresses could not be loaded, still let the customer add one.
        setShowNewAddressForm(true);
      }

      setLoading(false);
    }

    load();
    return () => { cancelled = true; };
  }, [user, authLoading, buyNowError, loadCheckout, loadAddresses, router]);

  if (authLoading || (loading && !buyNowError && !formError)) {
    return (
      <div className="flex min-h-[600px] items-center justify-center">
        <Spinner label="Loading checkout" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-[600px] flex-col items-center justify-center rounded-2xl border border-dashed border-navy-200 bg-white px-6 py-14 text-center">
        <FiUser size={55} className="text-navy-300 mb-4" />
        <h2 className="text-2xl font-bold text-navy-900">Please sign in</h2>
        <p className="mt-2 text-sm text-navy-500">
          Sign in to complete your order.
        </p>
        <LinkButton
          href="/signin"
          variant="primary"
          className="mt-5"
        >
          Sign in
        </LinkButton>
      </div>
    );
  }

  if (!checkoutData) {
    return (
      <div className="flex min-h-[600px] flex-col items-center justify-center rounded-2xl border border-dashed border-navy-200 bg-white px-6 py-14 text-center">
        <FiAlertCircle size={55} className="text-navy-300 mb-4" />
        <h2 className="text-2xl font-bold text-navy-900">
          {buyNowError || formError ? "Unable to load checkout" : "Your cart is empty"}
        </h2>
        <p className="mt-2 text-sm text-navy-500">
          {buyNowError || formError || "Add some products before checking out."}
        </p>
        <LinkButton
          href="/cart"
          variant="primary"
          className="mt-5"
        >
          Return to Cart
        </LinkButton>
      </div>
    );
  }

  const { cart, totals, settings, division } = checkoutData;
  const codEnabled = settings?.codEnabled !== false;
  const bkashEnabled = settings?.bkashEnabled === true;
  const currencySymbol = settings?.currencySymbol || "৳";

  const selectedAddress = addresses.find((a) => a._id === selectedAddressId);
  const usingNewAddress = showNewAddressForm && !selectedAddressId;

  // Live delivery charge based on the active division/district so the summary
  // reflects Dhaka (70 BDT) vs outside (130 BDT) as the user changes inputs.
  const activeDivision = usingNewAddress
    ? formData.division
    : (selectedAddress?.division || division || "");
  const activeDistrict = usingNewAddress
    ? formData.district
    : (selectedAddress?.district || "");
  const freeOver = Number(settings?.freeDeliveryOver) || 0;
  const itemsTotalNum = Number(totals?.itemsTotal) || 0;
  const freeApplied = freeOver > 0 && itemsTotalNum * 100 >= freeOver * 100;
  const isDhaka =
    String(activeDivision || "").trim().toLowerCase() === "dhaka" ||
    String(activeDistrict || "").trim().toLowerCase() === "dhaka";
  const displayDelivery = freeApplied
    ? 0
    : isDhaka
      ? Number(settings?.deliveryChargeInsideDhaka) || 70
      : Number(settings?.deliveryChargeOutsideDhaka) || 130;
  const displayTotal = itemsTotalNum + displayDelivery;

  /* Exactly two customer-facing payment methods: Cash on Delivery and the
   * manual bKash merchant-number payment. */
  const paymentMethods = [
    {
      value: "cod",
      label: "Cash on Delivery (COD)",
      description: "Pay when you receive your order.",
      logo: PAYMENT_LOGOS.cod,
      logoAlt: "Cash on Delivery",
      enabled: codEnabled,
    },
    {
      value: "bkash",
      label: "bKash Payment",
      description:
        "Send the exact amount to our bKash Merchant Number, then submit your Transaction ID for admin verification.",
      logo: PAYMENT_LOGOS.bkash,
      logoAlt: "bKash Payment",
      enabled: bkashEnabled,
    },
  ];

  const openAddressFormForCheckout = (notice, { validateForm = false } = {}) => {
    setShowNewAddressForm(true);
    setSelectedAddressId("");
    setAddressNotice(notice);
    flashAddressHighlight();

    let firstInvalidField = null;
    if (validateForm) {
      const errors = validateAddressForm(formData);
      setFieldErrors(errors);
      firstInvalidField = ADDRESS_FIELD_ORDER.find((field) => errors[field]) || null;
    } else {
      setFieldErrors({});
    }

    setTimeout(() => {
      if (firstInvalidField) {
        const input = addressFormRef.current?.querySelector(
          `[name="${firstInvalidField}"]`
        );
        if (input) {
          input.scrollIntoView({ behavior: "smooth", block: "center" });
          input.focus({ preventScroll: true });
          return;
        }
      }
      addressSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 100);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault?.();
    if (submittingRef.current || submitting) return;
    setFormError(null);
    setPaymentError(null);
    setCartError(null);

    const savedAddress = addresses.find((a) => a._id === selectedAddressId);
    if (!savedAddress) {
      openAddressFormForCheckout(
        { tone: "error", ...MESSAGES.noAddress },
        { validateForm: true }
      );
      return;
    }
    if (!isSavedAddressComplete(savedAddress)) {
      openAddressFormForCheckout(
        { tone: "error", ...MESSAGES.incompleteSavedAddress },
        { validateForm: false }
      );
      return;
    }

    const cartItems = Array.isArray(cart?.items) ? cart.items : [];
    const hasCartIssue =
      cart?.hasIssues === true ||
      cartItems.some(
        (item) =>
          (item.availability && item.availability !== "ok") ||
          (Number.isFinite(Number(item.stock)) &&
            Number(item.quantity) > Number(item.stock))
      );
    if (!cartItems.length) {
      const message = { tone: "error", ...MESSAGES.cartEmpty };
      setCartError(message);
      toast.error(bilingualText(message));
      scrollToSection(itemsSectionRef);
      return;
    }
    if (hasCartIssue) {
      const message = { tone: "error", ...MESSAGES.cartIssue };
      setCartError(message);
      toast.error(bilingualText(message));
      scrollToSection(itemsSectionRef);
      return;
    }

    const method = paymentMethods.find((m) => m.value === paymentMethod);
    if (!paymentMethod || !method || !method.enabled) {
      const message = { tone: "error", ...MESSAGES.paymentRequired };
      setPaymentError(message);
      toast.error(bilingualText(message));
      scrollToSection(paymentSectionRef);
      return;
    }

    if (!idempotencyKey) {
      toast.error(bilingualText(MESSAGES.processingError));
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const result = await api.post("/api/checkout", {
        idempotencyKey,
        items: buyNowItems || undefined,
        addressId: savedAddress._id,
        paymentMethod,
        notes: formData.deliveryInstructions || undefined,
      });

      if (!result.ok) {
        if (
          result.code === "BAD_REQUEST" &&
          /address/i.test(result.message || "")
        ) {
          openAddressFormForCheckout(
            { tone: "error", ...MESSAGES.incompleteSavedAddress },
            { validateForm: false }
          );
        }
        const message = errorMessage(result);
        setFormError(message);
        toast.error(message);
        return;
      }

      clearIdempotencyKey();

      const { order, duplicate } = result.data;

      /* Manual bKash: the order exists, now collect the transaction details
       * on the dedicated payment page. Repeated clicks cannot create a second
       * order because the checkout API is idempotent. */
      if (paymentMethod === "bkash") {
        if (duplicate) {
          toast.info("This order was already placed. Continue your bKash payment.");
        } else {
          toast.success("Order placed. Complete your bKash payment.");
        }
        router.push(`/payment/bkash/${encodeURIComponent(order.orderNumber)}`);
        return;
      }

      if (duplicate) {
        toast.info("This order was already placed.");
        router.push(`/account/orders/${order.orderNumber}`);
        return;
      }

      toast.success("Order placed successfully!");
      router.push(`/account/orders/${order.orderNumber}`);
    } catch {
      setFormError(MESSAGES.orderFailed.en);
      toast.error(bilingualText(MESSAGES.orderFailed));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleNewAddressChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const nextError = validateAddressField(name, value);
      if (!nextError) {
        const next = { ...prev };
        delete next[name];
        return next;
      }
      return { ...prev, [name]: nextError };
    });
  };

  const handleSaveAddress = async () => {
    if (savingAddress) return;
    if (!user) {
      const message = { tone: "error", ...MESSAGES.loginRequired };
      setAddressNotice(message);
      toast.error(bilingualText(message));
      return;
    }

    const errors = validateAddressForm(formData);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setAddressNotice({ tone: "error", ...MESSAGES.addressIncomplete });
      flashAddressHighlight();
      const firstInvalidField =
        ADDRESS_FIELD_ORDER.find((field) => errors[field]) || null;
      if (firstInvalidField) focusAddressField(firstInvalidField);
      else scrollToSection(addressSectionRef);
      return;
    }

    setFieldErrors({});
    setAddressNotice(null);
    setSavingAddress(true);
    try {
      const payload = {
        fullName: formData.fullName,
        phone: formData.phone,
        email: formData.email,
        division: formData.division,
        district: formData.district,
        city: formData.city,
        streetAddress: formData.streetAddress,
        houseInfo: formData.houseInfo,
        postalCode: formData.postalCode,
        deliveryInstructions: formData.deliveryInstructions,
        label: formData.label,
        country: "Bangladesh",
        isDefault: addresses.length === 0,
      };
      const result = await api.post("/api/addresses", payload);
      if (!result || !result.ok) {
        if (result?.details) {
          const serverErrors = mapServerFieldErrors(result.details);
          setFieldErrors(serverErrors);
          setAddressNotice({
            tone: "error",
            en: result.message || MESSAGES.addressFixFields.en,
            bn: MESSAGES.addressFixFields.bn,
          });
          flashAddressHighlight();
          const firstInvalidField =
            ADDRESS_FIELD_ORDER.find((field) => serverErrors[field]) || null;
          if (firstInvalidField) focusAddressField(firstInvalidField);
          else scrollToSection(addressSectionRef);
          return;
        }
        const message = {
          tone: "error",
          en: result?.message || MESSAGES.addressSaveFailed.en,
          bn: MESSAGES.addressSaveFailed.bn,
        };
        setAddressNotice(message);
        toast.error(bilingualText(message));
        return;
      }

      const saved = result.data?.address || result.data;
      if (!saved || !saved._id) {
        const message = { tone: "error", ...MESSAGES.addressSaveFailed };
        setAddressNotice(message);
        toast.error(bilingualText(message));
        return;
      }

      const serialized = { ...saved, _id: String(saved._id) };
      setAddresses((prev) => [
        serialized,
        ...prev.filter((a) => String(a._id) !== serialized._id),
      ]);
      setSelectedAddressId(serialized._id);
      setShowNewAddressForm(false);
      setFieldErrors({});
      setFormData(createEmptyAddressForm());
      setAddressNotice({
        tone: "success",
        ...MESSAGES.addressSaved,
      });
      flashAddressHighlight();
      toast.success(bilingualText(MESSAGES.addressSaved));
    } catch {
      const message = { tone: "error", ...MESSAGES.addressSaveFailed };
      setAddressNotice(message);
      toast.error(bilingualText(message));
    } finally {
      setSavingAddress(false);
    }
  };

  const handleSelectSavedAddress = (addr) => {
    setSelectedAddressId(addr._id);
    setShowNewAddressForm(false);
    setFieldErrors({});
    setAddressNotice(null);
    setAddressHighlighted(false);
  };

  const handleToggleNewAddress = () => {
    if (showNewAddressForm && addresses.length > 0) {
      const fallback = addresses.find((a) => a.isDefault) || addresses[0];
      setShowNewAddressForm(false);
      setSelectedAddressId(fallback ? fallback._id : "");
      setFieldErrors({});
      setAddressNotice(null);
      setAddressHighlighted(false);
    } else {
      setShowNewAddressForm(true);
      setSelectedAddressId("");
      setFieldErrors({});
      setAddressNotice(null);
    }
  };

  const inputClass = (name) =>
    `w-full rounded-lg border bg-white px-3 py-2 text-sm text-navy-900 outline-none transition ${
      fieldErrors[name]
        ? "border-2 border-red-500 bg-red-50/30 focus:border-red-500 focus:ring-2 focus:ring-red-200"
        : "border-navy-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
    }`;

  return (
    <div className="min-h-screen bg-white">
      <section className="border-b border-navy-100 bg-white">
        <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 py-4 sm:py-5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-navy-950">Checkout</h1>
          <p className="mt-1 text-sm text-navy-500">
            Review your order and delivery details before placing it.
          </p>
        </div>
      </section>

      {formError && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-4">
          <div className="rounded-lg border border-rose-100 bg-rose-50 p-4">
            <FiAlertCircle className="h-4 w-4 text-rose-600 mr-2" />
            <span className="text-sm text-rose-700">{formError}</span>
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid gap-4 sm:gap-8 lg:grid-cols-[1fr_360px]">
          {/* Left: Items + Address + Payment */}
          <div className="space-y-6">
            {/* Order Items */}
            <div
              ref={itemsSectionRef}
              className="scroll-mt-24 rounded-xl border border-navy-100 bg-white p-4 sm:p-6 shadow-sm"
            >
              <h2 className="mb-4 text-lg font-bold text-navy-950">Order Items</h2>
              <BilingualNotice
                message={cartError}
                tone={cartError?.tone}
                className="mb-4"
              />
              <div className="space-y-4">
                {cart.items.map((item) => (
                  <div key={item._id} className="flex gap-3">
                    <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-navy-50">
                      {item.image ? (
                        <img src={item.image} alt={item.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-xs text-navy-400">No Image</div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/products/${item.slug || item.productId}`}
                        className="text-sm font-semibold text-navy-950 hover:text-blue-600 line-clamp-1"
                      >
                        {item.title}
                      </Link>
                      <div className="mt-1 flex items-center gap-1 text-xs text-navy-500">
                        <span>{item.quantity}x</span>
                        <span>•</span>
                        <span>{formatMoney(item.unitPrice)}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-medium text-navy-900">{formatMoney(item.lineTotal)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Delivery Address */}
            <div
              ref={addressSectionRef}
              className={`scroll-mt-24 rounded-xl border bg-white p-4 sm:p-6 shadow-sm transition-all duration-300 ${
                addressHighlighted
                  ? addressNotice?.tone === "success"
                    ? "border-emerald-400 ring-4 ring-emerald-100"
                    : "border-blue-400 ring-4 ring-blue-100"
                  : "border-navy-100"
              }`}
            >
              <h2 className="mb-4 text-lg font-bold text-navy-950">Delivery Address</h2>

              <BilingualNotice
                message={addressNotice}
                tone={addressNotice?.tone || "info"}
                className="mb-4"
              />

              <div className="space-y-3">
                {addresses.length > 0 && (
                  <>
                    <p className="text-xs font-semibold uppercase tracking-wide text-navy-400 mb-3">Saved addresses</p>
                    {addresses.map((addr) => (
                      <button
                        key={addr._id}
                        type="button"
                        onClick={() => handleSelectSavedAddress(addr)}
                        className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                          selectedAddressId === addr._id
                            ? "border-blue-500 bg-blue-50 text-blue-600"
                            : "border-navy-200 text-navy-700 hover:bg-navy-50"
                        }`}
                      >
                        <input
                          type="radio"
                          checked={selectedAddressId === addr._id}
                          readOnly
                          className="mt-1 h-4 w-4 shrink-0 text-blue-500"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-navy-900">{addr.fullName}</div>
                          <div className="text-xs text-navy-500">
                            {addr.houseInfo ? `${addr.houseInfo}, ` : ""}
                            {addr.streetAddress}
                          </div>
                          <div className="text-xs text-navy-500">
                            {addr.city}, {addr.district}, {addr.division}
                          </div>
                          <div className="text-xs text-navy-400">{addr.phone}</div>
                        </div>
                        {addr.isDefault && (
                          <Badge tone="brand" size="sm">Default</Badge>
                        )}
                      </button>
                    ))}
                  </>
                )}

                {addresses.length > 0 && (
                  <div className="pt-3 border-t border-navy-100">
                    <button
                      type="button"
                      onClick={handleToggleNewAddress}
                      className="flex w-full items-center gap-2 rounded-lg border border-dashed border-navy-200 bg-navy-50 px-3 py-2 text-sm text-blue-600 hover:bg-blue-50"
                    >
                      {showNewAddressForm ? "Use saved address" : "+ Enter a new address"}
                    </button>
                  </div>
                )}

                {showNewAddressForm && (
                  <div
                    ref={addressFormRef}
                    className={`mt-4 space-y-4 rounded-lg transition-all ${
                      addressHighlighted ? "p-1 sm:p-2" : ""
                    }`}
                  >
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="address-fullName" className="mb-1 block text-xs font-medium text-navy-600">
                          Customer / Receiver Name *
                        </label>
                        <input
                          id="address-fullName"
                          name="fullName"
                          value={formData.fullName}
                          onChange={handleNewAddressChange}
                          autoComplete="name"
                          aria-invalid={Boolean(fieldErrors.fullName)}
                          className={inputClass("fullName")}
                        />
                        <FieldError error={fieldErrors.fullName} />
                      </div>
                      <div>
                        <label htmlFor="address-phone" className="mb-1 block text-xs font-medium text-navy-600">
                          Phone Number *
                        </label>
                        <input
                          id="address-phone"
                          name="phone"
                          type="tel"
                          inputMode="tel"
                          value={formData.phone}
                          onChange={handleNewAddressChange}
                          autoComplete="tel"
                          placeholder="01XXXXXXXXX"
                          aria-invalid={Boolean(fieldErrors.phone)}
                          className={inputClass("phone")}
                        />
                        <FieldError error={fieldErrors.phone} />
                      </div>
                      <div>
                        <label htmlFor="address-email" className="mb-1 block text-xs font-medium text-navy-600">
                          Email (optional)
                        </label>
                        <input
                          id="address-email"
                          name="email"
                          type="email"
                          value={formData.email}
                          onChange={handleNewAddressChange}
                          autoComplete="email"
                          aria-invalid={Boolean(fieldErrors.email)}
                          className={inputClass("email")}
                        />
                        <FieldError error={fieldErrors.email} />
                      </div>
                      <div>
                        <label htmlFor="address-division" className="mb-1 block text-xs font-medium text-navy-600">
                          Division *
                        </label>
                        <select
                          id="address-division"
                          name="division"
                          value={formData.division}
                          onChange={handleNewAddressChange}
                          aria-invalid={Boolean(fieldErrors.division)}
                          className={inputClass("division")}
                        >
                          <option value="">Select division</option>
                          {BANGLADESH_DIVISIONS.map((d) => (
                            <option key={d} value={d}>{d}</option>
                          ))}
                        </select>
                        <FieldError error={fieldErrors.division} />
                      </div>
                      <div>
                        <label htmlFor="address-district" className="mb-1 block text-xs font-medium text-navy-600">
                          District *
                        </label>
                        <input
                          id="address-district"
                          name="district"
                          value={formData.district}
                          onChange={handleNewAddressChange}
                          aria-invalid={Boolean(fieldErrors.district)}
                          className={inputClass("district")}
                        />
                        <FieldError error={fieldErrors.district} />
                      </div>
                      <div>
                        <label htmlFor="address-city" className="mb-1 block text-xs font-medium text-navy-600">
                          City / Area *
                        </label>
                        <input
                          id="address-city"
                          name="city"
                          value={formData.city}
                          onChange={handleNewAddressChange}
                          aria-invalid={Boolean(fieldErrors.city)}
                          className={inputClass("city")}
                        />
                        <FieldError error={fieldErrors.city} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="address-streetAddress" className="mb-1 block text-xs font-medium text-navy-600">
                          Full Address / Street Address *
                        </label>
                        <input
                          id="address-streetAddress"
                          name="streetAddress"
                          value={formData.streetAddress}
                          onChange={handleNewAddressChange}
                          placeholder="Area, Block, Landmark"
                          aria-invalid={Boolean(fieldErrors.streetAddress)}
                          className={inputClass("streetAddress")}
                        />
                        <FieldError error={fieldErrors.streetAddress} />
                      </div>
                      <div>
                        <label htmlFor="address-houseInfo" className="mb-1 block text-xs font-medium text-navy-600">
                          House / Road / Street Number *
                        </label>
                        <input
                          id="address-houseInfo"
                          name="houseInfo"
                          value={formData.houseInfo}
                          onChange={handleNewAddressChange}
                          placeholder="e.g. House 12, Road 4"
                          aria-invalid={Boolean(fieldErrors.houseInfo)}
                          className={inputClass("houseInfo")}
                        />
                        <FieldError error={fieldErrors.houseInfo} />
                      </div>
                      <div>
                        <label htmlFor="address-postalCode" className="mb-1 block text-xs font-medium text-navy-600">
                          Postal Code (optional)
                        </label>
                        <input
                          id="address-postalCode"
                          name="postalCode"
                          inputMode="numeric"
                          value={formData.postalCode}
                          onChange={handleNewAddressChange}
                          placeholder="e.g. 1200"
                          aria-invalid={Boolean(fieldErrors.postalCode)}
                          className={inputClass("postalCode")}
                        />
                        <FieldError error={fieldErrors.postalCode} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="address-deliveryInstructions" className="mb-1 block text-xs font-medium text-navy-600">
                          Delivery Instructions (optional)
                        </label>
                        <textarea
                          id="address-deliveryInstructions"
                          name="deliveryInstructions"
                          value={formData.deliveryInstructions}
                          onChange={handleNewAddressChange}
                          rows={2}
                          className={inputClass("deliveryInstructions")}
                        />
                        <FieldError error={fieldErrors.deliveryInstructions} />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="address-label" className="mb-1 block text-xs font-medium text-navy-600">
                          Label (optional)
                        </label>
                        <input
                          id="address-label"
                          name="label"
                          value={formData.label}
                          onChange={handleNewAddressChange}
                          placeholder="Home / Office"
                          className={inputClass("label")}
                        />
                        <FieldError error={fieldErrors.label} />
                      </div>
                      <div className="sm:col-span-2 flex flex-col-reverse gap-3 sm:flex-row">
                        <button
                          type="button"
                          onClick={handleSaveAddress}
                          disabled={savingAddress}
                          className="w-full flex-1 rounded-lg bg-[#FFC928] px-4 py-2.5 text-sm font-bold text-[#123B69] transition hover:bg-[#FFD84D] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {savingAddress ? "Saving… / সেভ হচ্ছে…" : "Save Address"}
                        </button>
                        {addresses.length > 0 && (
                          <button
                            type="button"
                            onClick={handleToggleNewAddress}
                            disabled={savingAddress}
                            className="w-full rounded-lg border border-[#EAEDED] bg-white px-4 py-2.5 text-sm font-medium text-[#172337] hover:bg-[#F5F7FA] disabled:opacity-60 sm:w-auto"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Payment Method */}
            <div
              ref={paymentSectionRef}
              className="scroll-mt-24 rounded-xl border border-navy-100 bg-white p-4 sm:p-6 shadow-sm"
            >
              <h2 className="mb-4 text-lg font-bold text-navy-950">Payment Method</h2>
              <BilingualNotice
                message={paymentError}
                tone={paymentError?.tone}
                className="mb-4"
              />
              <div className="space-y-3" role="radiogroup" aria-label="Payment method">
                {paymentMethods.map((method) => {
                  const selected = paymentMethod === method.value;
                  const disabled = !method.enabled;
                  return (
                    <button
                      key={method.value}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-disabled={disabled}
                      disabled={disabled}
                      onClick={() => {
                        setPaymentMethod(method.value);
                        setPaymentError(null);
                      }}
                      className={`flex w-full items-center gap-4 rounded-xl border-2 p-4 text-left transition ${
                        selected
                          ? "border-[#FFC928] bg-[#FFFBEA] shadow-sm ring-1 ring-[#FFC928]/40"
                          : "border-navy-100 bg-white hover:border-navy-200 hover:bg-navy-50"
                      } ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                    >
                      <span className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-navy-100 bg-white sm:h-14 sm:w-24">
                        <img
                          src={method.logo}
                          alt={method.logoAlt}
                          className="h-full w-full object-contain"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-navy-950">
                          {method.label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-navy-500">
                          {method.description}
                        </span>
                        {disabled && (
                          <span className="mt-1 block text-[11px] font-medium text-amber-700">
                            বর্তমানে অনুপলব্ধ
                          </span>
                        )}
                      </span>
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                          selected
                            ? "border-[#123B69] bg-[#123B69]"
                            : "border-navy-300 bg-white"
                        }`}
                        aria-hidden="true"
                      >
                        {selected && <span className="h-2 w-2 rounded-full bg-white" />}
                      </span>
                    </button>
                  );
                })}
                {paymentMethods.every((method) => !method.enabled) && (
                  <div className="text-xs text-navy-400">No payment methods available.</div>
                )}
              </div>
            </div>
          </div>

          {/* Right: Order Summary */}
          <div className="h-fit rounded-2xl border border-navy-100 bg-white p-4 sm:p-6 shadow-sm lg:sticky lg:top-6">
            <h2 className="mb-6 text-lg font-bold text-navy-950">Order Summary</h2>

            <div className="space-y-4 mb-8">
              <div className="flex justify-between text-sm">
                <span className="text-navy-500">Subtotal</span>
                <span className="font-medium text-navy-900">{formatMoney(totals.subtotal, currencySymbol)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-navy-500">Discount</span>
                <span className="font-medium text-navy-900">-{formatMoney(totals.discount || 0, currencySymbol)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-navy-500">Delivery Charge</span>
                <span className="font-medium text-navy-900">{formatMoney(displayDelivery, currencySymbol)}</span>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-between text-xl font-bold">
              <span className="text-navy-950">Total</span>
              <span className="text-blue-600">{formatMoney(displayTotal, currencySymbol)}</span>
            </div>

            <div className="mt-6 p-4 rounded-lg bg-navy-50 text-xs text-navy-500">
              <span className="font-medium">Secure checkout.</span>{" "}
              Prices and stock are verified before your order is confirmed.
            </div>

            <Button
              variant="primary"
              size="lg"
              loading={submitting}
              disabled={submitting || savingAddress}
              onClick={handleSubmit}
              className="w-full"
            >
              {submitting
              ? "Placing order…"
              : paymentMethod === "bkash"
                ? "Place Order & Pay with bKash"
                : "Place Order"}
            </Button>

            <p className="mt-3 text-xs text-navy-400 text-center">
              {paymentMethod === "bkash"
                ? "bKash orders are confirmed after our admin verifies your payment."
                : "Your order will be confirmed once processed."}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

export const dynamic = "force-dynamic";
