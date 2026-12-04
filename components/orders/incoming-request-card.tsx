import { OrderCard } from "@/components/orders/order-card";
import type { OrderRequest } from "@/lib/orders";

export function IncomingRequestCard(props: { request: OrderRequest; restaurantName: string; pickupLabel: string }) {
  return <OrderCard {...props} seller />;
}
