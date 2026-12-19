import { canAccess, getCurrentUser } from "@/lib/auth/dal";
import { getWaitingOrders } from "@/lib/data/new-orders";

export const dynamic = "force-dynamic";

/** Guest orders waiting to be accepted; the alerts on every dashboard page re-fetch it on each live ping. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user || !canAccess(user.role, "team"))
    return Response.json({ error: "Please log in again." }, { status: 401 });
  return Response.json(await getWaitingOrders(user.id), { headers: { "Cache-Control": "no-store" } });
}
