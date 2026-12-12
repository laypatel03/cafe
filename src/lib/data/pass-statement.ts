import "server-only";
import { today as todayKey } from "@/lib/data/cash";
import { COUNTED_USES } from "@/lib/data/meal-passes";
import { db } from "@/lib/db";
import { CAFE_TZ } from "@/lib/format";
import { mealsLeft, mealsSummary, passStatus, readParts } from "@/lib/meal-pass";

/** One meal taken from a pass, as listed on the statement. */
export type PassUseRow = {
  at: Date;
  orderNumber: number;
  dish: string;
  partName: string;
  swap: boolean;
  coveredPaise: number;
};

/** "2026-12-30" → "30 Dec 2026" */
export const passDay = (d: string) => {
  const [y, m, dd] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, dd)).toLocaleDateString("en-IN", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
};

/** A pass with what was used and what's left, for the statement PDF and WhatsApp message. */
export async function getPassStatement(passId: string, day = todayKey()) {
  const pass = await db.mealPass.findUnique({
    where: { id: passId },
    include: {
      uses: {
        where: COUNTED_USES,
        orderBy: { createdAt: "asc" },
        include: {
          order: { select: { number: true, items: { select: { menuItemId: true, itemName: true } } } },
        },
      },
      customer: { select: { id: true, phone: true, whatsappOptOutAt: true } },
    },
  });
  if (!pass) return null;
  const parts = readParts(pass.parts);
  const left = mealsLeft({ parts }, pass.uses);
  const used = parts.map((_, i) => pass.uses.filter((u) => u.part === i).length);
  const status = passStatus(
    { parts, startsOn: pass.startsOn, endsOn: pass.endsOn, refunded: !!pass.refundedAt },
    left,
    day,
  );
  const uses: PassUseRow[] = pass.uses.map((u) => ({
    at: u.createdAt,
    orderNumber: u.order.number,
    dish: u.order.items.find((i) => u.menuItemId && i.menuItemId === u.menuItemId)?.itemName ?? u.partName,
    partName: u.partName,
    swap: u.swap,
    coveredPaise: u.coveredPaise,
  }));
  return {
    pass,
    parts,
    used,
    left,
    status,
    uses,
    // the phone on the customer record wins: it's the one kept up to date
    phone: pass.customer?.phone ?? pass.customerPhone,
    optedOut: !!pass.customer?.whatsappOptOutAt,
    usedText: mealsSummary(parts, used),
    leftText: mealsSummary(parts, left),
  };
}

const WA_WORD = { SENDING: "Sending", SENT: "Sent", DELIVERED: "Delivered", READ: "Read", FAILED: "Failed" };

/**
 * For the Send on WhatsApp button on each pass: the phone it goes to (the customer record's, else the
 * one on the pass), whether the guest replied STOP, and how the newest statement went, e.g. "Read · 11 Dec, 10:42".
 */
export async function passSendInfo(
  passes: { id: string; customerId: string | null; customerPhone: string | null }[],
) {
  const customerIds = [...new Set(passes.flatMap((p) => (p.customerId ? [p.customerId] : [])))];
  const [customers, messages] = await Promise.all([
    customerIds.length
      ? db.customer.findMany({
          where: { id: { in: customerIds } },
          select: { id: true, phone: true, whatsappOptOutAt: true },
        })
      : [],
    passes.length
      ? db.whatsAppMessage.findMany({
          where: { kind: { in: ["MEAL_PASS", "PASS_INVOICE"] }, mealPassId: { in: passes.map((p) => p.id) } },
          orderBy: { createdAt: "desc" },
          distinct: ["mealPassId", "kind"],
          select: { mealPassId: true, kind: true, status: true, createdAt: true },
        })
      : [],
  ]);
  const byId = new Map(customers.map((c) => [c.id, c]));
  const said = (m: (typeof messages)[number]) =>
    `${WA_WORD[m.status]} · ${m.createdAt.toLocaleString("en-IN", {
      timeZone: CAFE_TZ,
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    })}`;
  const invoices = new Map(
    messages.filter((m) => m.kind === "PASS_INVOICE").map((m) => [m.mealPassId, said(m)]),
  );
  const last = new Map(
    messages
      .filter((m) => m.kind === "MEAL_PASS")
      .map((m) => [
        m.mealPassId,
        `${WA_WORD[m.status]} · ${m.createdAt.toLocaleString("en-IN", {
          timeZone: CAFE_TZ,
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit",
        })}`,
      ]),
  );
  return new Map(
    passes.map((p) => [
      p.id,
      {
        phone: (p.customerId && byId.get(p.customerId)?.phone) || p.customerPhone,
        optedOut: !!(p.customerId && byId.get(p.customerId)?.whatsappOptOutAt),
        last: last.get(p.id) ?? null,
        /** the newest invoice for the pass, e.g. "Sent · 11 Dec, 10:42" */
        invoice: invoices.get(p.id) ?? null,
      },
    ]),
  );
}
