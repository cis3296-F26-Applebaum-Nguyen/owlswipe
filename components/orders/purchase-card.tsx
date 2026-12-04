import { Clock } from "lucide-react";

import { MessageButton } from "@/components/orders/order-chat";
import { PickupDetailsCard } from "@/components/orders/pickup-details";
import { declineReasonLabel, type OrderRequest, orderStatusStyles } from "@/lib/orders";
import { cn, formatCents } from "@/lib/utils";

type Props = {
  request: OrderRequest;
  /** The signed-in buyer, for the chat. */
  userId: string;
  restaurantName: string;
  /** Formatted on the server, since Node and the browser can space time ranges differently. */
  pickupLabel: string;
};

/** One of the user's purchases that's still in progress. */
export function PurchaseCard({ request, userId, restaurantName, pickupLabel }: Props) {
  const status = orderStatusStyles[request.status];
  const swipes = `${request.swipeCount} ${request.swipeCount === 1 ? "swipe" : "swipes"}`;

  return (
    <li className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-border">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold">
            {restaurantName} · {swipes} for {formatCents(request.totalPriceInCents)}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock aria-hidden="true" className="size-3.5" />
            {pickupLabel}
          </p>
        </div>
        <span className={cn("rounded-full px-2.5 py-1 text-xs font-semibold ring-1", status.className)}>
          {status.label}
        </span>
      </div>

      <p className="whitespace-pre-wrap break-words rounded-md bg-muted p-3 text-sm">{request.orderDetails}</p>

      {request.status === "declined" ? (
        <div className="rounded-md bg-rose-50 p-3 text-sm text-rose-900 ring-1 ring-rose-200 dark:bg-rose-400/10 dark:text-rose-100 dark:ring-rose-400/30">
          <p className="font-medium">
            {request.declineReason ? declineReasonLabel(request.declineReason) : "Declined by the seller"}
          </p>
          {request.declineNote ? (
            <p className="mt-1 text-rose-800 dark:text-rose-200">&ldquo;{request.declineNote}&rdquo;</p>
          ) : null}
        </div>
      ) : request.status === "confirmed" ? (
        <>
          {request.pickupDetails ? (
            <PickupDetailsCard details={request.pickupDetails} forBuyer />
          ) : (
            <p className="text-xs text-muted-foreground">
              The seller accepted. They&apos;ll send the GrubHub order number and name here at your pickup time.
            </p>
          )}
          <MessageButton
            chat={{ orderId: request.id, otherParty: "seller", canSend: true, restaurantName, pickupLabel }}
            userId={userId}
          />
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          The seller will check your order and accept or decline it. You can chat once they accept.
        </p>
      )}
    </li>
  );
}
