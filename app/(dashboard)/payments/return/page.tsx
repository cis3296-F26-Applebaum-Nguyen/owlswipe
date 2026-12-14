import { notFound, redirect } from "next/navigation";
import { z } from "zod";

import { type PaymentReturnOrder, PaymentStatusView } from "@/components/payments/payment-status-view";
import { getCurrentUser } from "@/lib/auth/current-user";
import { isDeclineReason, type OrderStatus } from "@/lib/orders";
import { getPayment, reconcileCheckout } from "@/lib/stripe/payments";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Payment status" };

type OrderStatusRow = {
  status: OrderStatus;
  decline_reason: string | null;
  decline_note: string;
  grubhub_order_number: string | null;
  pickup_name: string | null;
};

export default async function PaymentReturn({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const id = z.uuid().safeParse(params.payment);
  if (!id.success) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  let op;
  try {
    op = await getPayment(id.data);
  } catch {
    notFound();
  }
  if (op.user_id !== user.id) notFound();

  // A return URL is not proof of payment. Ask Stripe, just like the webhook does.
  let delayed = false;
  if (op.checkout_id && op.status !== "succeeded" && op.status !== "cancelled") {
    try {
      await reconcileCheckout(op.checkout_id);
      op = await getPayment(op.id);
    } catch {
      delayed = true;
    }
  }

  let order: PaymentReturnOrder | null = null;
  if (op.order_id) {
    const { data } = await createAdminClient()
      .from("orders")
      .select("status, decline_reason, decline_note, grubhub_order_number, pickup_name")
      .eq("id", op.order_id)
      .maybeSingle();
    if (data) {
      const row = data as OrderStatusRow;
      order = {
        status: row.status,
        declineReason: isDeclineReason(row.decline_reason) ? row.decline_reason : undefined,
        declineNote: row.decline_note || undefined,
        pickupDetails:
          row.grubhub_order_number && row.pickup_name
            ? { orderNumber: row.grubhub_order_number, name: row.pickup_name }
            : undefined,
      };
    }
  }

  const returnedFromCancel = params.cancelled === "1" && op.status === "pending";

  return (
    <PaymentStatusView
      amountInCents={op.amount_in_cents}
      delayed={delayed}
      id={op.id}
      order={order}
      purpose={op.purpose}
      returnedFromCancel={returnedFromCancel}
      status={op.status}
    />
  );
}
