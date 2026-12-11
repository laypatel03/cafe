import { canAccess, getCurrentUser } from "@/lib/auth/dal";
import { getPassDoc, passPdfName, renderPassPdf } from "@/lib/whatsapp/send";

export const dynamic = "force-dynamic";

/** Owner: a meal pass statement PDF, to attach by hand when it can't go on WhatsApp from the app. */
export async function GET(_req: Request, { params }: RouteContext<"/admin/passes/[id]/pdf">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Please log in again.", { status: 401 });
  if (!canAccess(user.role, "OWNER")) return new Response("Only the owner can do this.", { status: 403 });
  const { id } = await params;
  const found = id.length <= 40 ? await getPassDoc(id) : null;
  if (!found) return new Response("Meal pass not found.", { status: 404 });
  const pdf = await renderPassPdf(found.doc);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${passPdfName(found.pass.number)}"`,
      "Cache-Control": "no-store",
    },
  });
}
