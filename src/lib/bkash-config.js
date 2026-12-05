import { ApiError } from "@/lib/api";

/**
 * Centralized bKash manual-payment configuration.
 *
 * The merchant number is intentionally read ONLY from the environment so it
 * can be changed in one place without touching any page or component.
 *
 * Set this in `.env` (server side):
 *   BKASH_MERCHANT_NUMBER=01XXXXXXXXX
 *
 * It is never stored in MongoDB and never duplicated in the codebase.
 */
export const BKASH_MERCHANT_NUMBER_ENV = "BKASH_MERCHANT_NUMBER";

/** Strip spaces / dashes so "0171 612 1808" and "01716121808" both work. */
function normalizeMerchantNumber(value) {
  return String(value || "").replace(/[\s\-()]/g, "");
}

/** True when a valid Bangladesh mobile-style merchant number is configured. */
export function isBkashConfigured() {
  const number = normalizeMerchantNumber(process.env[BKASH_MERCHANT_NUMBER_ENV]);
  return /^(?:\+?88)?01[3-9]\d{8}$/.test(number);
}

/**
 * Returns the configured merchant number, or throws a safe configuration error.
 * No fallback/dummy number is ever returned.
 */
export function getBkashMerchantNumber() {
  const raw = normalizeMerchantNumber(process.env[BKASH_MERCHANT_NUMBER_ENV]);
  const number = raw.replace(/^\+?88/, "");

  if (!/^01[3-9]\d{8}$/.test(number)) {
    throw new ApiError(
      "bKash payment is temporarily unavailable because the merchant number is not configured.",
      503,
      "BKASH_NOT_CONFIGURED"
    );
  }
  return number;
}
