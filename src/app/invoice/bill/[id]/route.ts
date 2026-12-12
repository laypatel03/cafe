import { invoiceTokenOk } from "@/lib/invoice-link";
import { getBillDoc, renderBillPdf } from "@/lib/whatsapp/send";

export const dynamic = "force-dynamic";

/** A guest's bill as a PDF, from the link in the bill SMS (`?t=` signs the bill id). Void bills don't open. */
export async function GET(req: Request, { params }: RouteContext<"/invoice/bill/[id]">) {
  const { id } = await params;
  const token = new URL(req.url).searchParams.get("t");
  const found = id.length <= 40 && invoiceTokenOk("bill", id, token) ? await getBillDoc(id) : null;
  if (!found || found.voided) return new Response("This bill link isn't valid.", { status: 404 });
  const pdf = await renderBillPdf(found.doc);
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Bill-${found.doc.number}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
