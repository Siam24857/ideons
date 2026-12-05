import { handleApi, ok, readJson } from "@/lib/api";
import { requireUser } from "@/lib/session";
import { assertRateLimit } from "@/lib/rate-limit";
import { bkashPaymentSubmitSchema } from "@/lib/validation";
import {
  submitBkashPayment,
  serializeBkashPayment,
  paymentServiceError,
} from "@/lib/bkash-payment";

/**
 * POST /api/payments/bkash/submit
 *
 * Stores the customer's bKash Transaction ID + sender number on their existing
 * order. This NEVER verifies the payment: the status becomes `pending` and an
 * administrator must confirm the money in the merchant bKash account.
 */
export const POST = handleApi(async (request) => {
  const user = await requireUser();
  assertRateLimit(request, "bkash-submit", { limit: 10, windowMs: 60_000 });

  const body = bkashPaymentSubmitSchema.parse(await readJson(request));

  try {
    const result = await submitBkashPayment({
      user,
      orderNumber: body.orderNumber,
      transactionId: body.transactionId,
      senderNumber: body.senderNumber,
    });

    return ok({
      orderNumber: result.order.orderNumber,
      alreadySubmitted: Boolean(result.alreadySubmitted),
      payment: serializeBkashPayment(result.order),
      message: result.alreadySubmitted
        ? "Your payment details were already submitted."
        : "Your payment details have been submitted for verification.",
    });
  } catch (error) {
    throw paymentServiceError(error);
  }
});
