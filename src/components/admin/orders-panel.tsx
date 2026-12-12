"use client";

import { ChefHat, LoaderCircle, MessageSquareText, Pencil, Undo2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { advanceOrder, cancelOrder, updateOrderItems, welcomeSmsLink } from "@/app/admin/(dashboard)/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { OrderStatus } from "@/generated/prisma/enums";
import type { LiveBill, LiveOrder } from "@/lib/data/live";
import type { PublicMenu } from "@/lib/data/menu";
import { CAFE_TZ, formatINR } from "@/lib/format";
import { toRupees } from "@/lib/money";
import { ACTION_LABEL, availableActions, canCancel, canEditItems } from "@/lib/order-flow";
import { cn } from "@/lib/utils";
import type { LivePass } from "@/lib/data/meal-passes";
import { BillingPanel } from "./billing-panel";
import { NewOrderAlert } from "./new-order-alert";
import { type EditableLine, ItemLinesEditor, otherItems, toEditableLines } from "./item-lines-editor";
import { WaStatusLine } from "@/components/admin/whatsapp/wa-status-line";
import { BillSendButtons } from "@/components/admin/whatsapp/wa-buttons";
import { OrderStatusBadge } from "./order-status-badge";
import { undoStep } from "./undo-step";

const GROUPS: { title: string; statuses: OrderStatus[]; hint: string }[] = [
  {
    title: "New orders",
    statuses: ["NEW"],
    hint: "Orders guests place from the QR menu appear here. Check them and accept.",
  },
  {
    title: "Accepted",
    statuses: ["ACCEPTED"],
    hint: "Edit the items if needed, then send to the kitchen.",
  },
  {
    title: "In the kitchen",
    statuses: ["PREPARING"],
    hint: "Mark served (or ready to collect) when it leaves the kitchen.",
  },
  { title: "Ready to collect", statuses: ["READY"], hint: "Takeaway orders waiting for the guest." },
];

export function OrdersPanel({
  orders,
  bills,
  payLater,
  passes,
  balances,
  balanceBills,
  menu,
  isOwner,
  alerts,
  onChanged,
}: {
  orders: LiveOrder[];
  bills: LiveBill[];
  payLater: LiveBill[];
  passes: Record<string, LivePass[]>;
  balances: Record<string, number>;
  balanceBills: Record<string, number[]>;
  menu: PublicMenu;
  isOwner: boolean;
  /** show the new-order popup on this login */
  alerts: boolean;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState<LiveOrder | null>(null);
  const [cancelling, setCancelling] = useState<LiveOrder | null>(null);
  const served = orders.filter((o) => o.status === "PAID");
  const leftOver = orders.filter((o) => o.earlier && !["PAID", "CANCELLED"].includes(o.status)).length;
  const cancelled = orders.filter((o) => o.status === "CANCELLED");

  return (
    <>
      {leftOver > 0 && (
        <p role="status" className="rounded-2xl bg-accent px-4 py-3 text-sm">
          <span className="font-semibold">
            {leftOver} order{leftOver === 1 ? "" : "s"} from an earlier day {leftOver === 1 ? "is" : "are"}{" "}
            still open
          </span>{" "}
          – marked with their date below. Move {leftOver === 1 ? "it" : "them"} on, bill, or cancel.
        </p>
      )}
      {GROUPS.map((g) => {
        const list = orders.filter((o) => g.statuses.includes(o.status));
        if (g.statuses.includes("READY") && list.length === 0) return null;
        return (
          <section key={g.title} className="space-y-3" aria-label={g.title}>
            <h2 className="text-lg font-bold">
              {g.title} <span className="text-sm font-normal text-muted-foreground">{list.length}</span>
            </h2>
            {list.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
                {g.hint}
              </p>
            ) : (
              <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {list.map((o) => (
                  <OrderCard
                    key={o.id}
                    order={o}
                    onEdit={() => setEditing(o)}
                    onCancel={() => setCancelling(o)}
                    onChanged={onChanged}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <BillingPanel
        orders={orders}
        bills={bills}
        payLater={payLater}
        passes={passes}
        balances={balances}
        balanceBills={balanceBills}
        onChanged={onChanged}
      />

      {served.length + cancelled.length > 0 && (
        <section className="space-y-3" aria-label="Done today">
          <details className="group">
            <summary className="cursor-pointer text-lg font-bold">
              Done today{" "}
              <span className="text-sm font-normal text-muted-foreground">
                {served.length} paid{cancelled.length > 0 && ` · ${cancelled.length} cancelled`}
              </span>
            </summary>
            <ul className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {[...served, ...cancelled].map((o) => (
                <OrderCard key={o.id} order={o} onEdit={() => {}} onCancel={() => {}} onChanged={onChanged} />
              ))}
            </ul>
          </details>
        </section>
      )}

      <EditItemsDialog
        order={editing}
        menu={menu}
        isOwner={isOwner}
        onClose={() => setEditing(null)}
        onSaved={onChanged}
      />
      <CancelDialog order={cancelling} onClose={() => setCancelling(null)} onDone={onChanged} />
      {/* hidden while declining one, so the reason dialog isn't covered */}
      {alerts && !cancelling && (
        <NewOrderAlert
          orders={orders.filter((o) => o.status === "NEW")}
          onDecline={setCancelling}
          onChanged={onChanged}
        />
      )}
    </>
  );
}

function OrderCard({
  order: o,
  onEdit,
  onCancel,
  onChanged,
}: {
  order: LiveOrder;
  onEdit: () => void;
  onCancel: () => void;
  onChanged: () => void;
}) {
  const [pending, start] = useTransition();
  const actions = availableActions(o.status, o.type);
  const done = o.status === "SERVED" || o.status === "PAID" || o.status === "CANCELLED";

  const run = (action: (typeof actions)[number]) =>
    start(async () => {
      const res = await advanceOrder(o.id, action);
      if (res.ok) {
        toast.success(`#${o.number} · ${ACTION_LABEL[action]}`, {
          action: { label: "Undo", onClick: () => start(() => undoStep(o, onChanged)) },
        });
        onChanged();
      } else toast.error(res.error);
    });

  return (
    <li
      id={`order-${o.id}`}
      className={cn(
        "flex scroll-mt-24 flex-col rounded-3xl border border-border bg-card p-4",
        done && "opacity-75",
        o.status === "NEW" && "border-2 border-hh-orange",
      )}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <p className="text-lg font-bold">
            #{o.number} · {o.type === "PARCEL" ? "Takeaway" : "Dine-in"}
          </p>
          <p className="text-xs text-muted-foreground">
            {o.customerName}
            {o.customerPhone && ` · ${o.customerPhone}`} ·{" "}
            {new Date(o.createdAt).toLocaleString("en-IN", {
              ...(o.earlier && { day: "numeric", month: "short" }),
              hour: "numeric",
              minute: "2-digit",
              timeZone: CAFE_TZ,
            })}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <OrderStatusBadge status={o.status} />
          {o.earlier && !done && (
            <span className="rounded-full bg-hh-orange/15 px-2 py-0.5 text-[11px] font-semibold text-brand-text">
              Earlier day
            </span>
          )}
        </div>
      </div>
      <ul className="mt-3 flex-1 space-y-1 text-sm">
        {o.items.map((i) => (
          <li key={i.id} className="flex gap-2">
            <span className="w-7 shrink-0 tabular font-bold text-brand-text">{i.quantity}×</span>
            <span className="flex-1">
              {i.name}
              {i.addOns.length > 0 && (
                <span className="block text-xs text-muted-foreground">
                  + {i.addOns.map((a) => a.name).join(", ")}
                </span>
              )}
            </span>
            <span className="tabular text-muted-foreground">{formatINR(toRupees(i.lineTotalPaise))}</span>
          </li>
        ))}
      </ul>
      {o.note && <p className="mt-2 rounded-xl bg-accent px-3 py-2 text-sm">Note: {o.note}</p>}
      {o.status === "CANCELLED" && o.cancelReason && (
        <p className="mt-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Cancelled: {o.cancelReason}
        </p>
      )}
      <p className="mt-3 border-t border-border pt-2 text-right tabular font-semibold">
        {formatINR(toRupees(o.totalPaise))}
      </p>
      {/* the bill is done – show whether it reached the guest on WhatsApp */}
      {done && o.status !== "CANCELLED" && <WaStatusLine wa={o.wa} className="mt-2" />}
      {done && o.status !== "CANCELLED" && o.billId && o.customerPhone && (
        <div className="mt-2">
          <BillSendButtons bill={{ id: o.billId, number: o.billNumber ?? o.number }} />
        </div>
      )}
      {done && o.status !== "CANCELLED" && o.firstVisit && <WelcomeSmsButton orderId={o.id} />}

      {!done && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {actions.map((a) => (
            <Button
              key={a}
              size="sm"
              disabled={pending}
              className={cn(
                "rounded-full",
                (a === "accept" || a === "toKitchen") &&
                  "bg-cta font-bold text-cta-foreground hover:bg-hh-orange-light",
              )}
              onClick={() => run(a)}
            >
              {pending ? (
                <LoaderCircle className="animate-spin" aria-hidden />
              ) : a === "toKitchen" ? (
                <ChefHat data-icon="inline-start" />
              ) : null}
              {ACTION_LABEL[a]}
            </Button>
          ))}
          {canEditItems(o.status) && (
            <Button size="sm" variant="outline" className="rounded-full" disabled={pending} onClick={onEdit}>
              <Pencil data-icon="inline-start" /> Edit items
            </Button>
          )}
          {o.paid && <span className="text-sm font-semibold text-brand-text">Paid</span>}
          {canCancel(o.status, o.paid) && (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto rounded-full text-destructive"
              disabled={pending}
              onClick={onCancel}
            >
              <X data-icon="inline-start" /> Cancel
            </Button>
          )}
        </div>
      )}
      {o.undo && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-2 self-start rounded-full text-muted-foreground"
          disabled={pending}
          onClick={() => start(() => undoStep(o, onChanged))}
        >
          <Undo2 data-icon="inline-start" /> Undo “{o.undo}”
        </Button>
      )}
    </li>
  );
}

function EditItemsDialog({
  order,
  menu,
  isOwner,
  onClose,
  onSaved,
}: {
  order: LiveOrder | null;
  menu: PublicMenu;
  isOwner: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        {order && (
          <EditItemsForm
            key={order.id}
            order={order}
            menu={menu}
            isOwner={isOwner}
            onClose={onClose}
            onSaved={onSaved}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditItemsForm({
  order,
  menu,
  isOwner,
  onClose,
  onSaved,
}: {
  order: LiveOrder;
  menu: PublicMenu;
  isOwner: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [lines, setLines] = useState<EditableLine[]>(() => toEditableLines(editableItems(order)));
  const [error, setError] = useState<{ message: string; problems?: string[] } | null>(null);
  const [pending, start] = useTransition();
  const dropped = order.items.length - toEditableLines(editableItems(order)).length;

  const save = () =>
    start(async () => {
      const res = await updateOrderItems(
        order.id,
        lines
          .filter((l) => !l.custom)
          .map((l) => ({ itemId: l.itemId, addOnIds: l.addOns.map((a) => a.id), quantity: l.quantity })),
        // staff can't change other items, so the server keeps the ones already on the order
        isOwner ? otherItems(lines) : undefined,
      );
      if (res.ok) {
        toast.success(`Order #${order.number} updated`);
        onSaved();
        onClose();
      } else setError({ message: res.error, problems: res.problems });
    });

  return (
    <div className="space-y-4">
      <div>
        <DialogTitle className="text-xl">
          Edit order #{order.number} · {order.type === "PARCEL" ? "Takeaway" : "Dine-in"}
        </DialogTitle>
        <DialogDescription>
          Change, remove or add items before it goes to the kitchen. Prices update from the menu.
        </DialogDescription>
      </div>
      {dropped > 0 && (
        <p className="rounded-xl bg-accent px-3 py-2 text-sm">
          {dropped} item{dropped > 1 ? "s were" : " was"} removed from the menu and will be dropped when you
          save.
        </p>
      )}
      <ItemLinesEditor lines={lines} onChange={setLines} menu={menu} allowOther={isOwner} />
      {error && (
        <div role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <p>{error.message}</p>
          {error.problems && (
            <ul className="mt-1 list-disc pl-5">
              {error.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Keep as it was
        </Button>
        <Button onClick={save} disabled={pending || lines.length === 0}>
          {pending && <LoaderCircle className="animate-spin" aria-hidden />}
          Save changes
        </Button>
      </DialogFooter>
    </div>
  );
}

/** Order items for the editor; other items bring their price along. */
const editableItems = (order: LiveOrder) =>
  order.items.map((i) => ({ ...i, ...(i.custom && { unitPrice: toRupees(i.unitPricePaise) }) }));

const QUICK_REASONS = ["Guest left", "Item not available", "Duplicate order", "Guest changed their mind"];

function CancelDialog({
  order,
  onClose,
  onDone,
}: {
  order: LiveOrder | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const close = () => {
    setReason("");
    onClose();
  };
  const submit = () =>
    order &&
    start(async () => {
      const res = await cancelOrder(order.id, reason);
      if (res.ok) {
        toast.success(`Order #${order.number} cancelled`, {
          action: { label: "Undo", onClick: () => void undoStep(order, onDone) },
        });
        onDone();
        close();
      } else toast.error(res.error);
    });

  return (
    <Dialog open={!!order} onOpenChange={(o) => !o && close()}>
      <DialogContent>
        <DialogTitle>Cancel order #{order?.number}?</DialogTitle>
        <DialogDescription>
          The guest&apos;s phone will show it as cancelled. Say why – it&apos;s kept in the order history.
        </DialogDescription>
        <div className="flex flex-wrap gap-2">
          {QUICK_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReason(r)}
              className={cn(
                "rounded-full border px-3 py-1 text-sm",
                reason === r
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:bg-muted",
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <Textarea
          aria-label="Reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={200}
          rows={2}
          placeholder="Or type a reason"
        />
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Keep order
          </Button>
          <Button variant="destructive" disabled={pending || reason.trim().length < 3} onClick={submit}>
            Cancel order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** First-time guest: open the counter phone's messages app with a thank-you and the Google review link. */
function WelcomeSmsButton({ orderId }: { orderId: string }) {
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      const res = await welcomeSmsLink(orderId);
      // sms: links open the messages app; a new tab would be blocked after the await
      if (res.ok) window.location.href = res.link;
      else toast.error(res.error);
    });
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
        First visit
      </span>
      <Button size="sm" variant="outline" className="rounded-full" disabled={pending} onClick={send}>
        {pending ? (
          <LoaderCircle className="animate-spin" aria-hidden />
        ) : (
          <MessageSquareText data-icon="inline-start" />
        )}
        Thank-you SMS
      </Button>
    </div>
  );
}
