import { handleApi, ok, created, readJson, qp, badRequest } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { collections, toObjectIdOrNull } from "@/lib/db";
import { checkoutSchema } from "@/lib/validation";
import { getCart } from "@/lib/cart";
import { createOrder, calculateTotals } from "@/lib/orders";
import { resolveCheckoutItems } from "@/lib/checkout";
import { getSettings } from "@/lib/settings";
import { isBkashConfigured } from "@/lib/bkash-config";
import { assertRateLimit } from "@/lib/rate-limit";
import { effectivePrice, multiply, round2 } from "@/lib/money";

/**
 * GET  /api/checkout - live preview of the order totals (from the cart)
 * POST /api/checkout - create the order (idempotent, stock-safe, server priced)
 */

export const GET = handleApi(async (request) => {
  const user = await requireUser();
  const settings = await getSettings();
  let cart;
  const buyNowProductId = qp(request, "buyNowProductId");
  const rawQuantity = qp(request, "quantity");

  if (buyNowProductId || rawQuantity) {
    if (!buyNowProductId || !/^\d+$/.test(String(rawQuantity || ""))) {
      throw badRequest("Invalid Buy Now item.");
    }
    const quantity = Number(rawQuantity);
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 50) {
      throw badRequest("Quantity must be between 1 and 50.");
    }
    const productObjectId = toObjectIdOrNull(buyNowProductId);
    if (!productObjectId) throw badRequest("Invalid product.");

    const { products } = await collections();
    const product = await products.findOne({ _id: productObjectId });
    if (!product || product.isActive === false) {
      throw badRequest("This product is no longer available.");
    }
    const stock = Number(product.stock) || 0;
    if (quantity > stock) {
      throw badRequest(`Only ${stock} unit(s) are available.`);
    }

    const unitPrice = effectivePrice(product);
    const regularPrice = Math.max(round2(Number(product.oldPrice) || 0), round2(Number(product.price) || 0));
    const lineTotal = multiply(unitPrice, quantity);
    cart = {
      items: [{
        _id: String(product._id),
        productId: String(product._id),
        title: product.title,
        slug: product.slug || "",
        image: Array.isArray(product.images) ? product.images[0] || "" : product.images || "",
        sku: product.sku || "",
        unitPrice,
        regularPrice,
        quantity,
        lineTotal,
      }],
      subtotal: lineTotal,
      itemsCount: quantity,
      hasIssues: false,
    };
  } else {
    cart = await getCart(user.id);
  }

  const addressId = qp(request, "addressId");
  let division = qp(request, "division");
  let district = qp(request, "district");
  let shippingSnapshot = null;

  if (addressId) {
    const { addresses } = await collections();
    const saved = await addresses.findOne({
      _id: toObjectIdOrNull(addressId),
      userId: String(user.id),
    });
    if (saved) {
      division = saved.division;
      district = saved.district;
      shippingSnapshot = {
        fullName: saved.fullName,
        phone: saved.phone,
        email: saved.email,
        country: saved.country,
        division: saved.division,
        district: saved.district,
        city: saved.city,
        streetAddress: saved.streetAddress,
        houseInfo: saved.houseInfo,
        postalCode: saved.postalCode,
        deliveryInstructions: saved.deliveryInstructions,
        label: saved.label,
      };
    }
  }

  const lineItems = cart.items.map((i) => ({
    lineSubtotal: round2(i.regularPrice * i.quantity),
    lineTotal: i.lineTotal,
    quantity: i.quantity,
  }));

  const totals = calculateTotals(settings, lineItems, division, 0, district);

  return ok({
    cart,
    totals,
    division: division || null,
    shippingAddress: shippingSnapshot,
    settings: {
      codEnabled: settings.codEnabled,
      bkashEnabled: Boolean(settings.bkashEnabled !== false && isBkashConfigured()),
      currencySymbol: settings.currencySymbol,
      deliveryChargeInsideDhaka: settings.deliveryChargeInsideDhaka,
      deliveryChargeOutsideDhaka: settings.deliveryChargeOutsideDhaka,
      freeDeliveryOver: settings.freeDeliveryOver,
    },
  });
});

export const POST = handleApi(async (request) => {
  const user = await requireUser();
  assertRateLimit(request, "checkout", { limit: 8, windowMs: 60_000 });

  const body = checkoutSchema.parse(await readJson(request));

  /* Resolve the item list: explicit items (Buy Now) or the account cart. */
  const { items, source } = await resolveCheckoutItems(user.id, body.items);

  const { order, duplicate } = await createOrder({
    user,
    paymentMethod: body.paymentMethod,
    items,
    addressId: body.addressId,
    address: body.address,
    idempotencyKey: body.idempotencyKey,
    notes: body.notes,
    source,
  });

  /* Cash on Delivery and bKash both use the existing order creation system.
   * A bKash order is created as `pending`; the customer is then taken to the
   * dedicated merchant-number instruction page to submit a Transaction ID. */
  return created({ order: summarize(order), duplicate });
});

function summarize(order) {
  return {
    _id: String(order._id),
    orderNumber: order.orderNumber,
    orderStatus: order.orderStatus,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    total: order.total,
    subtotal: order.subtotal,
    discount: order.discount,
    deliveryCharge: order.deliveryCharge,
    currencySymbol: order.currencySymbol,
    itemsCount: order.itemsCount,
    createdAt: order.createdAt,
    duplicate: undefined,
  };
}
