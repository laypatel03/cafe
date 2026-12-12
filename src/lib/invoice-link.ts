import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE_URL } from "@/lib/site-url";

// Private links to one bill or one meal pass invoice, for SMS (an SMS can't carry a PDF). The token is
// an HMAC of the kind and id with AUTH_SECRET, so only links the café sent open – and only that one.

export type InvoiceKind = "bill" | "pass";

const sign = (kind: InvoiceKind, id: string) => {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`${kind}-invoice:${id}`).digest("base64url").slice(0, 24);
};

export const invoiceUrl = (kind: InvoiceKind, id: string) =>
  new URL(`/invoice/${kind}/${encodeURIComponent(id)}?t=${sign(kind, id)}`, SITE_URL).toString();

export const passInvoiceUrl = (passId: string) => invoiceUrl("pass", passId);
export const billInvoiceUrl = (billId: string) => invoiceUrl("bill", billId);

export function invoiceTokenOk(kind: InvoiceKind, id: string, token: string | null) {
  if (!token) return false;
  const want = Buffer.from(sign(kind, id));
  const got = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

export const passInvoiceTokenOk = (passId: string, token: string | null) =>
  invoiceTokenOk("pass", passId, token);
