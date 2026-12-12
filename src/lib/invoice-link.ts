import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE_URL } from "@/lib/site-url";

// A private link to one meal pass invoice, for the SMS (an SMS can't carry a PDF). The token is an
// HMAC of the pass id with AUTH_SECRET, so only links the café sent open – and only that invoice.

const sign = (passId: string) => {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`pass-invoice:${passId}`).digest("base64url").slice(0, 24);
};

export const passInvoiceUrl = (passId: string) =>
  new URL(`/invoice/pass/${encodeURIComponent(passId)}?t=${sign(passId)}`, SITE_URL).toString();

export function passInvoiceTokenOk(passId: string, token: string | null) {
  if (!token) return false;
  const want = Buffer.from(sign(passId));
  const got = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}
