"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { FaWhatsapp } from "react-icons/fa";
import { X } from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { useCurrentUrl } from "@/lib/use-current-url";

const MOBILE_QUERY = "(max-width: 767px)";

function subscribeToMobileViewport(onChange) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mediaQuery = window.matchMedia(MOBILE_QUERY);
  if (typeof mediaQuery.addEventListener === "function") {
    mediaQuery.addEventListener("change", onChange);
    return () => mediaQuery.removeEventListener("change", onChange);
  }
  mediaQuery.addListener(onChange);
  return () => mediaQuery.removeListener(onChange);
}

function getMobileViewportSnapshot() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(MOBILE_QUERY).matches;
}

function getMobileViewportServerSnapshot() {
  return false;
}

/**
 * Mobile-only WhatsApp bottom notification card.
 *
 * Appears automatically every time a mobile visitor opens a product details
 * page (including after refresh and when navigating between products). The
 * close button only dismisses the card for the current product; nothing is
 * persisted to sessionStorage/localStorage so a previous visit can never
 * suppress it.
 */
export default function WhatsAppMobilePopup({
  productTitle,
  price,
  symbol = "৳",
  productUrl = "",
}) {
  const isMobile = useSyncExternalStore(
    subscribeToMobileViewport,
    getMobileViewportSnapshot,
    getMobileViewportServerSnapshot
  );
  const currentUrl = useCurrentUrl(productUrl);
  const popupKey = productUrl || productTitle || "product";
  const [dismissedKey, setDismissedKey] = useState(null);

  // Closing only dismisses this product page. When the visitor navigates to
  // another product, popupKey changes and the popup appears again.
  const visible = isMobile && dismissedKey !== popupKey;

  const handleClose = useCallback(() => {
    setDismissedKey(popupKey);
  }, [popupKey]);

  // Close on Escape for keyboard accessibility.
  useEffect(() => {
    if (!visible) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") handleClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [visible, handleClose]);

  // Reserve space at the bottom of the page while the floating card is open
  // so product actions and content can always be scrolled clear of it.
  useEffect(() => {
    if (!visible) return undefined;
    document.body.classList.add("whatsapp-popup-open");
    return () => document.body.classList.remove("whatsapp-popup-open");
  }, [visible]);

  if (!visible) return null;

  const href = buildWhatsAppUrl({
    productTitle,
    price,
    symbol,
    productUrl: currentUrl,
  });

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[80]"
      style={{
        paddingBottom: "calc(0.75rem + env(safe-area-inset-bottom, 0px))",
        paddingLeft: "calc(0.75rem + env(safe-area-inset-left, 0px))",
        paddingRight: "calc(0.75rem + env(safe-area-inset-right, 0px))",
      }}
    >
      <div
        role="dialog"
        aria-modal="false"
        aria-labelledby="whatsapp-popup-message"
        className="animate-whatsapp-popup pointer-events-auto relative mx-auto w-full max-w-md rounded-xl border border-[#25D366]/25 bg-white p-3 pr-14 shadow-[0_12px_36px_rgba(11,37,69,0.24)]"
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close WhatsApp popup"
          className="absolute right-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-navy-500 transition hover:bg-navy-50 hover:text-navy-800 active:scale-95"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="flex items-start gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25D366]/12 ring-1 ring-[#25D366]/25">
            <FaWhatsapp
              className="h-7 w-7 text-[#25D366]"
              aria-hidden="true"
            />
          </span>
          <p
            id="whatsapp-popup-message"
            className="min-w-0 flex-1 pt-1.5 text-sm font-semibold leading-snug text-[#0B2545]"
          >
            সরাসরি এখনই অর্ডার করতে আমাদের WhatsApp-এ যোগাযোগ করুন।
          </p>
        </div>

        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`WhatsApp-এ যোগাযোগ করুন for ${productTitle}`}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#20BD5A] active:scale-[0.99]"
        >
          <FaWhatsapp className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>WhatsApp-এ যোগাযোগ করুন</span>
        </a>
      </div>
    </div>
  );
}
