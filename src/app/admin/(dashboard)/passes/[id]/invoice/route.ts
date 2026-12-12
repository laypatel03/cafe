import { canAccess, getCurrentUser } from "@/lib/auth/dal";
import { getPassInvoiceDoc, passInvoicePdfName, renderPassInvoicePdf } from "@/lib/whatsapp/send";

export const dynamic = "force-dynamic";

/** Owner: the invoice for a meal pass purchase, to attach by hand or print. */
export async function GET(_req: Request, { params }: RouteContext<"/admin/passes/[id]/invoice">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please log in again.", { status: 401 });
  if (!canAccess(user.role, "OWNER")) return new Response("Only the owner can do this.", { status: 403 });
  const { id } = await params;
  const found = id.length <= 40 ? await getPassInvoiceDoc(id) : null;
  if (!found) return new Response("Meal pass not found.", { status: 404 });
  const pdf = await renderPassInvoicePdf(found.doc);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${passInvoicePdfName(found.pass.number)}"`,
      "Cache-Control": "no-store",
    },
  });
}
