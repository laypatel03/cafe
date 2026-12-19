import "server-only";
import type { OrderType } from "@/generated/prisma/enums";
import { db } from "@/lib/db";

/** A guest order waiting to be accepted – just enough for an alert (no phone, no prices). */
export type WaitingOrder = {
  id: string;
  number: number;
  type: OrderType;
  name: string;
  items: number;
  createdAt: string;
};

export type WaitingOrders = {
  /** this login rings and pops up for new orders (Settings → Staff logins) */
  alerts: boolean;
  orders: WaitingOrder[];
};

/**
 * Orders still NEW, oldest first – polled by the new-order alerts on every dashboard page.
 * Every one, like Live orders shows them: with a cap, an order past it would never alert.
 */
export async function getWaitingOrders(userId: string): Promise<WaitingOrders> {
  const [me, orders] = await Promise.all([
    db.staffUser.findUnique({ where: { id: userId }, select: { orderAlerts: true } }),
    db.order.findMany({
      where: { status: "NEW", deletedAt: null },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        number: true,
        type: true,
        customerName: true,
        createdAt: true,
        items: { select: { quantity: true } },
      },
    }),
  ]);
  return {
    alerts: me?.orderAlerts ?? true,
    orders: orders.map((o) => ({
      id: o.id,
      number: o.number,
      type: o.type,
      name: o.customerName,
      items: o.items.reduce((n, i) => n + i.quantity, 0),
      createdAt: o.createdAt.toISOString(),
    })),
  };
}
