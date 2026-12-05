import { handleApi, ok } from "@/lib/api";
import { requireAdmin } from "@/lib/session";
import { adminBkashQuerySchema } from "@/lib/validation";
import { listBkashPayments, paymentServiceError } from "@/lib/bkash-payment";

/**
 * GET /api/admin/bkash-payments
 *
 * Every submitted manual bKash payment with status/search/pagination.
 * Search supports Order ID, Transaction ID and sender mobile number.
 */
export const GET = handleApi(async (request) => {
  await requireAdmin();

  const input = adminBkashQuerySchema.parse(
    Object.fromEntries(request.nextUrl.searchParams.entries())
  );

  try {
    const result = await listBkashPayments(input);
    return ok(result);
  } catch (error) {
    throw paymentServiceError(error);
  }
});
