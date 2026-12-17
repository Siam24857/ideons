/**
 * Shared WhatsApp helpers for product ordering and support.
 * The storefront WhatsApp number is 01804998164 (international: 8801804998164).
 */

export const WHATSAPP_NUMBER = "8801804998164";

/**
 * Formats a numeric price with the given currency symbol using the same
 * conventions as the rest of the storefront (e.g. ৳1,250).
 */
export function formatWhatsAppPrice(value, symbol = "৳") {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `${symbol}${value ?? ""}`;
  const formatted = amount.toLocaleString("en-US", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${symbol}${formatted}`;
}

/**
 * Builds the pre-filled Bengali order message for a product.
 */
export function buildWhatsAppMessage({
  productTitle = "",
  price,
  symbol = "৳",
  productUrl = "",
} = {}) {
  return `আসসালামু আলাইকুম, আমি আপনাদের ওয়েবসাইটে এই প্রোডাক্টটি দেখেছি।

প্রোডাক্ট: ${productTitle}
দাম: ${formatWhatsAppPrice(price, symbol)}
প্রোডাক্ট লিংক: ${productUrl}

আমি এই প্রোডাক্টটি অর্ডার করতে চাই। বিস্তারিত জানাবেন।`;
}

/**
 * Builds a wa.me link with the URL-encoded pre-filled message.
 */
export function buildWhatsAppUrl(options = {}) {
  const message = buildWhatsAppMessage(options);
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}
