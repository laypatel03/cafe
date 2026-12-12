import { beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

describe("meal pass invoice link", () => {
  beforeAll(() => {
    process.env.AUTH_SECRET = "test-secret-at-least-32-characters-long";
  });

  it("opens only with the token made for that pass", async () => {
    const { passInvoiceUrl, passInvoiceTokenOk } = await import("@/lib/invoice-link");
    const url = new URL(passInvoiceUrl("pass_abc"));
    expect(url.pathname).toBe("/invoice/pass/pass_abc");
    const t = url.searchParams.get("t");
    expect(passInvoiceTokenOk("pass_abc", t)).toBe(true);
    expect(passInvoiceTokenOk("pass_other", t)).toBe(false);
    expect(passInvoiceTokenOk("pass_abc", `${t}x`)).toBe(false);
    expect(passInvoiceTokenOk("pass_abc", null)).toBe(false);
  });

  it("puts the link in the invoice SMS", async () => {
    const { smsText } = await import("@/lib/whatsapp/messages");
    const text = smsText({
      kind: "PASS_INVOICE",
      guestName: "Ravi Patel",
      cafeName: "Healthy Hunger",
      amountPaise: 499900,
      pass: { number: 12, left: "", endsOn: "30 Dec 2026" },
      invoiceUrl: "https://example.com/invoice/pass/x?t=y",
    });
    expect(text).toContain("meal pass #12");
    expect(text).toContain("Valid till 30 Dec 2026");
    expect(text).toContain("Invoice: https://example.com/invoice/pass/x?t=y");
  });
});
