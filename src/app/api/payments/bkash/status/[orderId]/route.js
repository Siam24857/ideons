import { handleApi, ok } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { getBkashPaymentStatus, paymentServiceError } from "@/lib/bkash-payment";
import { getBkashMerchantNumber } from "@/lib/bkash-config";

/**
 * GET /api/payments/bkash/status/[orderId]
 *
 * Returns the latest bKash payment/verification state plus the centralized
 * merchant number. Customers can only read their own orders; administrators
 * may read any order.
 */
export const GET = handleApi(async (request, { params }) => {
  const user = await requireUser();
  const { orderId } = await params;

  try {
    const payment = await getBkashPaymentStatus({ user, orderId });
    return ok({
      payment,
      orderNumber: payment.orderNumber,
      merchantNumber: getBkashMerchantNumber(),
    });
  } catch (error) {
    throw paymentServiceError(error);
  }
});
