import BkashPaymentClient from "../BkashPaymentClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "bKash Payment Submitted | IDeons",
};

export default function BkashPaymentSubmittedPage() {
  return (
    <main className="min-h-screen bg-[#FFF7FA] px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <BkashPaymentClient mode="submitted" />
      </div>
    </main>
  );
}
