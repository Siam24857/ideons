import { handleApi, ok } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import { revalidatePath } from "next/cache";
import {
  approveBkashPayment,
  serializeBkashPayment,
  paymentServiceError,
} from "@/lib/bkash-payment";

/**
 * POST /api/admin/bkash-payments/[id]/approve
 *
 * The only way a bKash order becomes paid/confirmed. The admin must have
 * checked the merchant account first. Approvals are atomic and idempotent.
 */
export const POST = handleApi(async (request, { params }) => {
  const admin = await requireAdmin();
  const { id } = await params;

  try {
    const result = await approveBkashPayment({
      admin,
      orderId: id,
      request,
    });

    // ✅ Bust Next.js cache for user pages so the status flips immediately
    revalidatePath(`/payment/bkash/${result.order.orderNumber}`);
    revalidatePath(`/payment/bkash/${result.order.orderNumber}/submitted`);
    revalidatePath(`/account/orders/${result.order.orderNumber}`);
    revalidatePath(`/account/orders`);

    return ok({
      payment: serializeBkashPayment(result.order),
      alreadyApproved: Boolean(result.alreadyApproved),
      message: result.alreadyApproved
        ? "This payment was already approved."
        : "Payment approved and order confirmed.",
    });
  } catch (error) {
    throw paymentServiceError(error);
  }
});
