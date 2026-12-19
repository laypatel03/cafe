import type { Metadata } from "next";
import { OrderAlertsProvider } from "@/components/admin/order-alerts";
import { MenuBrowser } from "@/components/menu/menu-browser";
import { requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { getMenuWithOffers } from "@/lib/data/offers";

export const metadata: Metadata = { title: "Counter order", robots: { index: false } };

/**
 * Staff take a walk-in guest's order with the same menu guests see on their phones.
 * Full screen (outside the dashboard layout) so it looks and works exactly like the QR menu.
 * `?customer=<id>` (owner, from a customer's page) fills in that guest's name and number, and the
 * owner can pick a saved customer while typing the number or name.
 */
export default async function CounterOrderPage({ searchParams }: PageProps<"/admin/counter-order">) {
  const me = await requireUser();
  const { customer: customerId } = await searchParams;
  const [menu, guest, alerts] = await Promise.all([
    getMenuWithOffers(),
    // owner only: staff see masked numbers everywhere else
    me.role === "OWNER" && typeof customerId === "string"
      ? db.customer.findUnique({ where: { id: customerId }, select: { name: true, phone: true } })
      : null,
    db.staffUser.findUnique({ where: { id: me.id }, select: { orderAlerts: true } }),
  ]);
  return (
    // guest orders still ring (and notify when another tab is in front) while staff take this one
    // (requireUser() lets in staff and owner only, the logins that handle orders)
    <OrderAlertsProvider enabled initialAlerts={alerts?.orderAlerts ?? true} banner={false}>
      <MenuBrowser
        categories={menu.categories}
        items={menu.items}
        addOns={menu.addOns}
        // staff can take counter orders even while guest ordering is switched off
        orderingEnabled
        counter
        counterGuest={guest ?? undefined}
        // owner only: the pick list shows full numbers
        suggestGuests={me.role === "OWNER"}
      />
    </OrderAlertsProvider>
  );
}
