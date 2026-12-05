import { handleApi, ok, readJson } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import { bkashPaymentRejectSchema } from "@/lib/validation";
import {
  rejectBkashPayment,
  serializeBkashPayment,
  paymentServiceError,
} from "@/lib/bkash-payment";

/**
 * POST /api/admin/bkash-payments/[id]/reject
 *
 * Records the rejection reason. A rejected payment is never marked successful.
 */
export const POST = handleApi(async (request, { params }) => {
  const admin = await requireAdmin();
  const { id } = await params;
  const body = bkashPaymentRejectSchema.parse(await readJson(request));

  try {
    const result = await rejectBkashPayment({
      admin,
      orderId: id,
      reason: body.reason,
      request,
    });
    return ok({
      payment: serializeBkashPayment(result.order),
      alreadyRejected: Boolean(result.alreadyRejected),
      message: result.alreadyRejected
        ? "This payment was already rejected with the same reason."
        : "Payment rejected.",
    });
  } catch (error) {
    throw paymentServiceError(error);
  }
});
