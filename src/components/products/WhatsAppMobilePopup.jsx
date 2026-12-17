"use client";

import { useCallback, useEffect, useState } from "react";
import { FaWhatsapp } from "react-icons/fa";
import { X } from "lucide-react";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { useCurrentUrl } from "@/lib/use-current-url";

const SESSION_KEY = "ideons_whatsapp_popup_shown";
const MOBILE_QUERY = "(max-width: 767px)";

// Fallback for browsers where sessionStorage is unavailable (e.g. strict
// privacy modes) so the popup still only appears once per tab session.
let popupShownInMemory = false;

/**
 * Mobile-only bottom sheet style WhatsApp promo card. Appears once per
 * browser session, animates up from the bottom, and never blocks the page
 * with a full-screen backdrop.
 */
export default function WhatsAppMobilePopup({
  productTitle,
  price,
  symbol = "৳",
  productUrl = "",
}) {
  const [open, setOpen] = useState(false);
  const currentUrl = useCurrentUrl(productUrl);

  const handleClose = useCallback(() => {
    popupShownInMemory = true;
    try {
      if (typeof window !== "undefined") {
        window.sessionStorage.setItem(SESSION_KEY, "1");
      }
    } catch {
      // Ignore storage errors.
    }
    setOpen(false);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (typeof window.matchMedia !== "function") return;

    const mediaQuery = window.matchMedia(MOBILE_QUERY);
    if (!mediaQuery.matches) return;

    let alreadyShown = popupShownInMemory;
    try {
      if (window.sessionStorage.getItem(SESSION_KEY)) {
        alreadyShown = true;
      } else {
        window.sessionStorage.setItem(SESSION_KEY, "1");
      }
    } catch {
      // Ignore storage errors and rely on the in-memory flag.
    }

    if (alreadyShown) return;

    popupShownInMemory = true;
    // Defer to the next frame so the card mounts after the page paints and
    // its slide-up entrance animation is visible.
    const frameId = window.requestAnimationFrame(() => setOpen(true));
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  // Close on Escape for keyboard accessibility.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") handleClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, handleClose]);

  if (!open) return null;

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
        aria-labelledby="whatsapp-popup-title"
        aria-describedby="whatsapp-popup-description"
        className="animate-whatsapp-popup pointer-events-auto relative mx-auto w-full max-w-md overflow-hidden rounded-2xl border border-[#25D366]/25 bg-white shadow-[0_18px_50px_rgba(11,37,69,0.28)]"
      >
        <div
          className="h-1.5 w-full bg-gradient-to-r from-[#25D366] via-[#128C7E] to-[#25D366]"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close WhatsApp popup"
          className="absolute right-2.5 top-3.5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full border border-navy-100 bg-white text-navy-700 shadow-sm transition hover:bg-navy-50 active:scale-95"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <div className="px-4 pb-4 pt-3">
          <div className="flex items-start gap-3 pr-10">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#25D366]/12 ring-1 ring-[#25D366]/25">
              <FaWhatsapp
                className="h-9 w-9 text-[#25D366]"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#128C7E]">
                IDeons Support
              </p>
              <h2
                id="whatsapp-popup-title"
                className="mt-0.5 text-base font-bold leading-snug text-[#0B2545]"
              >
                সরাসরি WhatsApp-এ অর্ডার করুন!
              </h2>
            </div>
          </div>

          <p
            id="whatsapp-popup-description"
            className="mt-3 text-[13px] leading-relaxed text-[#123B69]/80"
          >
            আপনি যদি এই প্রোডাক্টটি অর্ডার করতে চান অথবা কোনো কিছু জানতে চান,
            তাহলে নিচের WhatsApp বাটনে ক্লিক করে সরাসরি আমাদের সাথে যোগাযোগ
            করুন। আমরা আপনাকে সাহায্য করতে প্রস্তুত!
          </p>

          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`WhatsApp-এ যোগাযোগ করুন for ${productTitle}`}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#25D366] to-[#128C7E] px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#25D366]/25 transition hover:from-[#20BD5A] hover:to-[#0F766A] active:scale-[0.99]"
          >
            <FaWhatsapp className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>WhatsApp-এ যোগাযোগ করুন</span>
          </a>
        </div>
      </div>
    </div>
  );
}
