import type { Metadata } from "next";
import { AdminMobileBar, AdminSidebar } from "@/components/admin/admin-nav";
import { OfflineBanner } from "@/components/admin/offline-banner";
import { OrderAlertsProvider } from "@/components/admin/order-alerts";
import { canAccess, requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";

export const metadata: Metadata = {
  title: { default: "Dashboard", template: "%s · Dashboard" },
  robots: { index: false },
};

export default async function DashboardLayout({ children }: LayoutProps<"/admin">) {
  const user = await requireUser("anyone");
  // new-order alerts on every dashboard page, for logins that handle orders
  const team = canAccess(user.role, "team");
  const me = team
    ? await db.staffUser.findUnique({ where: { id: user.id }, select: { orderAlerts: true } })
    : null;
  return (
    <OrderAlertsProvider enabled={team} initialAlerts={me?.orderAlerts ?? true}>
      <div className="flex min-h-svh bg-background">
        <AdminSidebar user={user} />
        <div className="flex min-w-0 flex-1 flex-col">
          <OfflineBanner />
          <AdminMobileBar user={user} />
          <main className="flex-1 px-4 py-6 lg:px-8">{children}</main>
        </div>
      </div>
    </OrderAlertsProvider>
  );
}
