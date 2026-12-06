import { handleApi, ok } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { getBkashPaymentStatus, paymentServiceError } from "@/lib/bkash-payment";
import { getBkashMerchantNumber } from "@/lib/bkash-config";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * GET /api/payments/bkash/status/[orderId]
 *
 * Returns the latest bKash payment/verification state plus the centralized
 * merchant number. Customers can only read their own orders; administrators
 * may read any order.
 *
 * This endpoint is intentionally uncached so the client always reads the
 * latest verification status from the database.
 */
export const GET = handleApi(async (request, { params }) => {
  const user = await requireUser();
  const { orderId } = await params;

  try {
    const payment = await getBkashPaymentStatus({ user, orderId });
    return ok(
      {
        payment,
        orderNumber: payment.orderNumber,
        merchantNumber: getBkashMerchantNumber(),
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error) {
    throw paymentServiceError(error);
  }
});
