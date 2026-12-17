"use client";

import { FaWhatsapp } from "react-icons/fa";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import { useCurrentUrl } from "@/lib/use-current-url";

/**
 * Green WhatsApp ordering button. Uses the official WhatsApp icon from
 * react-icons/fa and links directly to wa.me with the product details
 * pre-filled in Bengali.
 */
export default function WhatsAppOrderButton({
  productTitle,
  price,
  symbol = "৳",
  productUrl = "",
  label = "Order via WhatsApp",
  size = "lg",
  className = "",
}) {
  const currentUrl = useCurrentUrl(productUrl);

  const href = buildWhatsAppUrl({
    productTitle,
    price,
    symbol,
    productUrl: currentUrl,
  });

  const sizeClasses =
    size === "md" ? "px-4 py-3 text-sm" : "px-6 py-3.5 text-sm";

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} for ${productTitle} on WhatsApp`}
      className={`inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-transparent bg-gradient-to-r from-[#25D366] to-[#128C7E] ${sizeClasses} font-semibold text-white shadow-sm transition hover:from-[#20BD5A] hover:to-[#0F766A] active:scale-[0.99] ${className}`}
    >
      <FaWhatsapp className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}
