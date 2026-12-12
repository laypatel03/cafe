import { passInvoiceTokenOk } from "@/lib/invoice-link";
import { getPassInvoiceDoc, passInvoicePdfName, renderPassInvoicePdf } from "@/lib/whatsapp/send";

export const dynamic = "force-dynamic";

/** A guest's meal pass invoice, from the link in the invoice SMS (`?t=` signs the pass id). */
export async function GET(req: Request, { params }: RouteContext<"/invoice/pass/[id]">) {
  const { id } = await params;
  const token = new URL(req.url).searchParams.get("t");
  const found = id.length <= 40 && passInvoiceTokenOk(id, token) ? await getPassInvoiceDoc(id) : null;
  if (!found) return new Response("This invoice link isn't valid.", { status: 404 });
  const pdf = await renderPassInvoicePdf(found.doc);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${passInvoicePdfName(found.pass.number)}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
