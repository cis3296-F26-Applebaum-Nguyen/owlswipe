import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getPayment, reconcileCheckout } from "@/lib/stripe/payments";
import { PaymentControls } from "@/components/payments/payment-controls";
import { formatCents } from "@/lib/utils";

export const metadata = { title: "Payment status" };
const labels = { pending: "Payment not yet confirmed", authorized: "Payment reserved", capturing: "Completing payment", succeeded: "Payment completed", cancelling: "Cancelling payment", cancelled: "Payment cancelled" };

export default async function PaymentReturn({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const id = z.uuid().safeParse(params.payment);
  if (!id.success) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  let op;
  try { op = await getPayment(id.data); } catch { notFound(); }
  if (op.user_id !== user.id) notFound();
  // A return URL is not proof of payment. Ask Stripe, just like the webhook does.
  let delayed = false;
  if (op.checkout_id) {
    try { await reconcileCheckout(op.checkout_id); op = await getPayment(op.id); }
    catch { delayed = true; }
  }
  return <div className="mx-auto max-w-2xl space-y-6">
    <h1 className="text-4xl font-extrabold tracking-[-0.035em]">{labels[op.status]}</h1>
    <div className="space-y-4 rounded-xl border border-border bg-card p-6">
      <p className="text-3xl font-bold tabular-nums">{formatCents(op.amount_in_cents)}</p>
      <p className="text-muted-foreground">
        {op.status === "authorized" ? "Your payment is reserved. The seller can now review your order. Funds are released to the seller only after pickup is confirmed."
          : op.status === "succeeded" ? (op.purpose === "deposit" ? "Your deposit has been added to your wallet." : "Your pickup and payment are complete.")
          : op.status === "cancelled" ? "This payment was cancelled. Any reservation has been released."
          : "You can check the status or continue this payment below. Do not start another payment while this one is updating."}
      </p>
      {delayed ? <p role="status" className="text-sm text-muted-foreground">Confirmation is taking longer than usual. Refresh the status shortly.</p> : null}
      <PaymentControls id={op.id} pending={op.status === "pending"} />
    </div>
    <p className="text-xs text-muted-foreground">Test mode only. No real money is moved.</p>
    <Link href={op.purpose === "deposit" ? "/balance" : "/orders"} className="font-semibold text-primary hover:underline">{op.purpose === "deposit" ? "Back to balance" : "View orders"}</Link>
  </div>;
}
