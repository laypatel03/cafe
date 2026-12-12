import "server-only";
import type { OrderStatus, OrderType, Role, SelectionStatus } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { startOfCafeDay } from "@/lib/format";
import { balanceBills, balancesFor } from "@/lib/data/customer-balance";
import { type LivePass, livePasses } from "@/lib/data/meal-passes";
import { type StatusLogEntry, stepToUndo } from "@/lib/order-flow";
import { maskPhone } from "@/lib/phone-mask";
import { payLaterTemplateReady, whatsappReady } from "@/lib/whatsapp";
import { type WaLine, waLine } from "@/lib/whatsapp/live-status";
import type { SelectionLine } from "@/lib/validators/selection";

export type LiveSelection = {
  id: string;
  takeaway: boolean;
  /** short random number so staff can tell guests' lists apart */
  code: number;
  status: Exclude<SelectionStatus, "CONFIRMED">;
  updatedAt: string;
  items: SelectionLine[];
};

export type LiveOrderItem = {
  id: string;
  /** null if the dish was deleted from the menu since */
  itemId: string | null;
  name: string;
  quantity: number;
  addOns: { id: string; name: string }[];
  unitPricePaise: number;
  lineTotalPaise: number;
  /** "Other item" the owner typed in; a minus price is a discount */
  custom: boolean;
  /** discount line added by a meal pass */
  pass: boolean;
  /** line that settles the customer's balance */
  balance: boolean;
};

export type LiveOrder = {
  id: string;
  number: number;
  type: OrderType;
  status: OrderStatus;
  cancelReason: string | null;
  /** bills combine one guest's dine-in orders */
  customerId: string | null;
  billId: string | null;
  billNumber: number | null;
  /** its bill is paid (a takeaway can be paid before it is picked up) */
  paid: boolean;
  customerName: string;
  customerPhone: string | null;
  note: string | null;
  totalPaise: number;
  createdAt: string;
  /** placed before today and still not finished – left over from an earlier day */
  earlier: boolean;
  /** the last step staff can take back ("Send to kitchen"), or null */
  undo: string | null;
  items: LiveOrderItem[];
  /** what went to the guest on WhatsApp for its bill, or why nothing did */
  wa: WaLine | null;
  /** billed, and it's the guest's first billed visit – staff can text a thank-you with the review link */
  firstVisit: boolean;
};

export type LiveBill = {
  id: string;
  number: number;
  /** the guest the bill is for, if known – needed to keep extra or short money on account */
  customerId: string | null;
  type: OrderType;
  customerName: string;
  totalPaise: number;
  orderNumbers: number[];
  createdAt: string;
  /** set when the order was completed without payment; the guest pays later */
  payLaterAt: string | null;
  /** same value for every bill of one guest (their number, else the bill) – pay-later bills group by it */
  guestKey: string;
  /** what went to the guest on WhatsApp for this bill, or why nothing did */
  wa: WaLine | null;
};

export type LiveBoard = {
  selections: LiveSelection[];
  orders: LiveOrder[];
  bills: LiveBill[];
  /** Bills completed with "pay later" today and still not paid; earlier days' are in Order history. */
  payLater: LiveBill[];
  /** guests' meal passes usable today, by customer id (only for orders waiting to be billed) */
  passes: Record<string, LivePass[]>;
  /** guests' balances (plus = credit, minus = owed), by customer id, for orders waiting to be billed */
  balances: Record<string, number>;
  /** the bill numbers each of those balances comes from */
  balanceBills: Record<string, number[]>;
  serverTime: string;
};

/** Matches undoOrderStep: a bill is made from served orders, so only a pickup can be taken back on one. */
function undoLabel(o: { status: OrderStatus; billId: string | null; statusLogs: StatusLogEntry[] }) {
  const step = stepToUndo(o.statusLogs, o.status);
  return step && (!o.billId || step.from === "READY") ? step.label : null;
}

const OPEN: OrderStatus[] = ["NEW", "ACCEPTED", "PREPARING", "READY", "SERVED"];

/**
 * Everything the live dashboard shows: guests picking right now, today's orders, and any order
 * from an earlier day that was never finished (so it can still be moved on, billed or cancelled).
 */
export async function getLiveBoard(role: Role): Promise<LiveBoard> {
  const startOfDay = startOfCafeDay();
  const [selections, orders, bills, payLater] = await Promise.all([
    db.selection.findMany({
      where: { status: { not: "CONFIRMED" }, updatedAt: { gt: new Date(Date.now() - 12 * 60 * 60 * 1000) } },
      orderBy: { createdAt: "asc" },
    }),
    db.order.findMany({
      where: {
        deletedAt: null,
        OR: [
          { createdAt: { gte: startOfDay } },
          // left open on an earlier day – but not ones completed with "pay later"
          { status: { in: OPEN }, NOT: { bill: { is: { payLaterAt: { not: null } } } } },
        ],
      },
      orderBy: { createdAt: "desc" },
      include: {
        items: true,
        bill: { select: { number: true, paidAt: true, payLaterAt: true } },
        customer: { select: { whatsappOptOutAt: true, waBillsPaused: true } },
        statusLogs: {
          orderBy: { createdAt: "asc" },
          select: { fromStatus: true, toStatus: true, note: true },
        },
      },
    }),
    db.bill.findMany({
      where: { paidAt: null, voidedAt: null, payLaterAt: null },
      orderBy: { createdAt: "asc" },
      include: {
        orders: {
          select: {
            number: true,
            customerId: true,
            customerPhone: true,
            customer: { select: { whatsappOptOutAt: true, waBillsPaused: true } },
          },
          orderBy: { number: "asc" },
        },
      },
    }),
    db.bill.findMany({
      where: { paidAt: null, voidedAt: null, payLaterAt: { gte: startOfDay } },
      orderBy: { payLaterAt: "asc" },
      include: {
        orders: {
          select: {
            number: true,
            customerId: true,
            customerPhone: true,
            customer: { select: { whatsappOptOutAt: true, waBillsPaused: true } },
          },
          orderBy: { number: "asc" },
        },
      },
    }),
  ]);
  // pay-later bills leave Live orders when the day ends – after that they're in Order history and Bills
  const toLiveBill = (b: (typeof bills)[number]): LiveBill => {
    const guests = [...new Set(b.orders.map((o) => o.customerId).filter(Boolean))];
    return {
      id: b.id,
      number: b.number,
      customerId:
        b.orders.find((o) => o.customerId && o.customerPhone === b.customerPhone)?.customerId ??
        (guests.length === 1 ? guests[0] : null),
      type: b.type,
      customerName: b.customerName,
      totalPaise: b.totalPaise,
      orderNumbers: b.orders.map((o) => o.number),
      createdAt: b.createdAt.toISOString(),
      payLaterAt: b.payLaterAt?.toISOString() ?? null,
      guestKey: b.customerPhone ?? `bill:${b.id}`,
      // called once waFor below is ready (in the return)
      wa: waFor(b.id, b, {
        phone: !!b.customerPhone,
        customer: b.orders.find((o) => o.customer)?.customer ?? null,
      }),
    };
  };
  const toBillGuests = orders
    .filter((o) => !o.billId && o.customerId && o.status !== "CANCELLED")
    .map((o) => o.customerId!);
  const balances = await balancesFor(toBillGuests);

  // WhatsApp for today's bills: the newest message for each, and what decides whether one goes
  const billIds = [
    ...new Set([
      ...orders.map((o) => o.billId).filter((id): id is string => !!id),
      ...payLater.map((b) => b.id),
    ]),
  ];
  const [messages, settings] = await Promise.all([
    billIds.length
      ? db.whatsAppMessage.findMany({
          where: {
            kind: { in: ["BILL", "PAYMENT_RECEIVED", "PAY_LATER"] },
            OR: [{ billId: { in: billIds } }, { billIds: { hasSome: billIds } }],
          },
          orderBy: { createdAt: "desc" },
          select: { kind: true, status: true, error: true, billId: true, billIds: true },
        })
      : [],
    db.cafeSettings.findUnique({ where: { id: 1 }, select: { waBillsEnabled: true } }),
  ]);
  const sending = whatsappReady() && !!settings?.waBillsEnabled;

  // each billed guest's first billed visit ever – that bill's orders get the "Thank-you SMS" button
  const billedGuests = [
    ...new Set(
      orders
        .filter((o) => o.customerId && o.customerPhone && (o.bill?.paidAt || o.bill?.payLaterAt))
        .map((o) => o.customerId!),
    ),
  ];
  const firstBills = billedGuests.length
    ? await db.order.findMany({
        where: {
          customerId: { in: billedGuests },
          deletedAt: null,
          bill: { is: { voidedAt: null, OR: [{ paidAt: { not: null } }, { payLaterAt: { not: null } }] } },
        },
        distinct: ["customerId"],
        orderBy: [{ customerId: "asc" }, { bill: { number: "asc" } }],
        select: { customerId: true, billId: true },
      })
    : [];
  const firstBill = new Map(firstBills.map((f) => [f.customerId, f.billId]));
  const now = new Date();
  const waFor = (
    billId: string,
    bill: { paidAt: Date | null; payLaterAt: Date | null },
    guest: { phone: boolean; customer: { whatsappOptOutAt: Date | null; waBillsPaused: boolean } | null },
  ) =>
    waLine({
      msg:
        messages.find(
          (m) =>
            (m.billId === billId || m.billIds.includes(billId)) &&
            (bill.paidAt ? m.kind !== "PAY_LATER" : m.kind === "PAY_LATER"),
        ) ?? null,
      paid: !!bill.paidAt,
      payLater: !!bill.payLaterAt,
      paidAt: bill.paidAt,
      now,
      phone: guest.phone,
      optedOut: !!guest.customer?.whatsappOptOutAt,
      billsPaused: !!guest.customer?.waBillsPaused,
      sending,
      payLaterReady: payLaterTemplateReady(),
    });
  return {
    selections: selections.map((s) => ({
      id: s.id,
      takeaway: s.takeaway,
      code: s.code,
      status: s.status as LiveSelection["status"],
      updatedAt: s.updatedAt.toISOString(),
      items: s.items as SelectionLine[],
    })),
    orders: orders.map((o) => ({
      id: o.id,
      number: o.number,
      type: o.type,
      status: o.status,
      cancelReason: o.cancelReason,
      customerId: o.customerId,
      billId: o.billId,
      billNumber: o.bill?.number ?? null,
      paid: !!o.bill?.paidAt,
      customerName: o.customerName,
      customerPhone: o.customerPhone && (role === "OWNER" ? o.customerPhone : maskPhone(o.customerPhone)),
      note: o.note,
      totalPaise: o.totalPaise,
      createdAt: o.createdAt.toISOString(),
      earlier: o.createdAt < startOfDay,
      undo: undoLabel(o),
      items: o.items.map((i) => ({
        id: i.id,
        itemId: i.menuItemId,
        name: i.itemName,
        quantity: i.quantity,
        addOns: (i.addOns as { id: string; name: string }[]).map((a) => ({ id: a.id, name: a.name })),
        unitPricePaise: i.unitPricePaise,
        lineTotalPaise: i.lineTotalPaise,
        custom: i.custom,
        pass: !!i.mealPassUseId,
        balance: !!i.balanceEntryId,
      })),
      wa:
        o.billId && o.bill
          ? waFor(o.billId, o.bill, { phone: !!o.customerPhone, customer: o.customer })
          : null,
      firstVisit:
        !!o.customerId &&
        !!o.billId &&
        firstBill.get(o.customerId) === o.billId &&
        !o.customer?.whatsappOptOutAt,
    })),
    bills: bills.map(toLiveBill),
    payLater: payLater.map(toLiveBill),
    passes: await livePasses(toBillGuests),
    balances,
    balanceBills: await balanceBills(balances),
    serverTime: new Date().toISOString(),
  };
}
