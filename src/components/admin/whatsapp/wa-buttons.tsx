"use client";

import { Download, LoaderCircle, MessageCircle, MessageSquareText, RotateCw, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  retryWhatsApp,
  sendBillNow,
  billSmsLink,
  passInvoiceSmsLink,
  sendPassInvoiceNow,
  sendPassNow,
  sendReminderNow,
  setBillsOn,
  setRemindersOn,
} from "@/app/admin/(dashboard)/whatsapp/actions";
import { ActionSwitch } from "@/components/admin/action-switch";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { SendResult } from "@/lib/whatsapp/send";

/**
 * Runs a send and says how it went. WhatsApp not connected yet → opens WhatsApp on this phone with
 * the text filled in (no PDF), for staff to press Send.
 */
function useSend(send: () => Promise<SendResult>, done: string, after?: () => void) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = () =>
    start(async () => {
      const res = await send();
      after?.();
      if (res.ok) {
        toast.success(done);
        router.refresh();
      } else if (res.link) {
        if (res.pdf) {
          downloadFile(res.pdf);
          toast.info(`${res.error} Sending from this phone instead – attach the PDF that just downloaded.`);
        } else
          toast.info("WhatsApp isn't connected yet – sending the text from this phone instead (no PDF).");
        window.open(res.link, "_blank", "noopener");
      } else toast.error(res.error);
    });
  return [pending, run] as const;
}

/** Starts a download from a same-site URL (the server names the file). */
function downloadFile(href: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = "";
  a.click();
}

/**
 * Owner: send the invoice for a meal pass purchase on WhatsApp. Not connected yet / template not
 * approved → WhatsApp opens on this phone with the text filled in and the invoice PDF downloads.
 */
export function SendPassInvoiceButton({
  pass,
  last,
  prominent = false,
}: {
  pass: { id: string; number: number; customerName: string; phone: string | null; optedOut: boolean };
  /** the newest invoice sent for this pass, e.g. "Read · 11 Dec, 10:42" */
  last?: string | null;
  /** filled button, right after a sale */
  prominent?: boolean;
}) {
  const [pending, run] = useSend(() => sendPassInvoiceNow(pass.id), `Invoice for pass #${pass.number} sent`);
  const [smsPending, startSms] = useTransition();
  const sms = () =>
    startSms(async () => {
      const res = await passInvoiceSmsLink(pass.id);
      // sms: opens the messages app; a new tab would be blocked after the await
      if (res.ok) window.location.href = res.link;
      else toast.error(res.error);
    });
  if (!pass.phone || pass.optedOut)
    return (
      <Button asChild size="sm" variant="outline" className="rounded-full">
        <a href={`/admin/passes/${pass.id}/invoice`} download>
          <Download data-icon="inline-start" /> Invoice PDF
        </a>
      </Button>
    );
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button
        size="sm"
        variant={prominent ? "default" : "outline"}
        className="rounded-full"
        disabled={pending}
        onClick={run}
      >
        {pending ? (
          <LoaderCircle className="animate-spin" data-icon="inline-start" />
        ) : (
          <Send data-icon="inline-start" />
        )}
        {last ? "Invoice again on WhatsApp" : "Invoice on WhatsApp"}
      </Button>
      <Button size="sm" variant="outline" className="rounded-full" disabled={smsPending} onClick={sms}>
        {smsPending ? (
          <LoaderCircle className="animate-spin" data-icon="inline-start" />
        ) : (
          <MessageSquareText data-icon="inline-start" />
        )}
        Invoice by SMS
      </Button>
      {last && <span className="text-xs text-muted-foreground">Invoice: {last}</span>}
    </span>
  );
}

/** Owner: send a guest their meal pass – meals used and left, with the PDF – after a confirm. */
export function SendPassButton({
  pass,
  last,
}: {
  pass: {
    id: string;
    number: number;
    customerName: string;
    phone: string | null;
    optedOut: boolean;
    used: number;
  };
  /** the newest statement sent for this pass, e.g. "Read · 11 Dec, 10:42" */
  last?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [pending, run] = useSend(
    () => sendPassNow(pass.id),
    `Pass #${pass.number} sent to ${pass.customerName}`,
    () => setOpen(false),
  );
  const pdfHref = `/admin/passes/${pass.id}/pdf`;
  // on its own line under the pass, so the row's text keeps its width
  if (!pass.phone || pass.optedOut)
    return (
      <span className="order-last basis-full text-xs text-muted-foreground">
        {pass.optedOut ? "Replied STOP – no WhatsApp messages" : "No phone number – can't send on WhatsApp"}
      </span>
    );
  return (
    <>
      <span className="order-last flex basis-full flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" className="rounded-full" onClick={() => setOpen(true)}>
          <MessageCircle data-icon="inline-start" /> Send on WhatsApp
        </Button>
        {last && <span className="text-xs text-muted-foreground">Last sent: {last}</span>}
      </span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Send pass #{pass.number} on WhatsApp?</DialogTitle>
          <DialogDescription>
            {pass.customerName} ({pass.phone}) gets a message with meals used and left, and a PDF listing the{" "}
            {pass.used} {pass.used === 1 ? "meal" : "meals"} used so far.
          </DialogDescription>
          <DialogFooter className="gap-2 sm:justify-between">
            <Button asChild variant="ghost">
              <a href={pdfHref} download>
                <Download data-icon="inline-start" /> Download PDF only
              </a>
            </Button>
            <span className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="button" disabled={pending} onClick={run}>
                {pending ? (
                  <LoaderCircle className="animate-spin" data-icon="inline-start" />
                ) : (
                  <Send data-icon="inline-start" />
                )}
                Send
              </Button>
            </span>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Owner: send this guest their dues and the statement PDF now. */
export function SendReminderButton({
  customer,
  prominent = false,
}: {
  customer: { id: string; name: string };
  /** filled WhatsApp-green button, for the customer page */
  prominent?: boolean;
}) {
  const [pending, run] = useSend(() => sendReminderNow(customer.id), `Reminder sent to ${customer.name}`);
  return (
    <Button
      size={prominent ? "lg" : "sm"}
      variant={prominent ? "default" : "outline"}
      className={cn(
        "rounded-full",
        prominent &&
          "bg-cta px-5 text-base font-bold text-cta-foreground shadow-lg ring-2 shadow-hh-orange/30 ring-hh-orange/40 ring-offset-2 ring-offset-transparent hover:bg-hh-orange-light",
      )}
      disabled={pending}
      onClick={run}
    >
      {pending ? (
        <LoaderCircle className="animate-spin" aria-hidden />
      ) : prominent ? (
        <Send data-icon="inline-start" />
      ) : (
        <MessageCircle data-icon="inline-start" />
      )}
      Send reminder now
    </Button>
  );
}

/** Owner: send a failed message again. */
export function RetryWhatsAppButton({ id }: { id: string }) {
  const [pending, run] = useSend(() => retryWhatsApp(id), "Sent again");
  return (
    <Button size="sm" variant="outline" className="rounded-full" disabled={pending} onClick={run}>
      {pending ? (
        <LoaderCircle className="animate-spin" aria-hidden />
      ) : (
        <RotateCw data-icon="inline-start" />
      )}
      Retry
    </Button>
  );
}

/** Owner: due reminders on or paused for one guest. */
export function RemindersSwitch({ customer }: { customer: { id: string; on: boolean } }) {
  return (
    <ActionSwitch
      checked={customer.on}
      action={(on) => setRemindersOn(customer.id, on)}
      label="Due reminders"
      successMessage={(on) => (on ? "Reminders on" : "Reminders paused")}
    />
  );
}

/** Owner: bills on WhatsApp on or off for one guest. */
export function BillsSwitch({ customer }: { customer: { id: string; on: boolean } }) {
  return (
    <ActionSwitch
      checked={customer.on}
      action={(on) => setBillsOn(customer.id, on)}
      label="Bills on WhatsApp"
      successMessage={(on) => (on ? "Bills will be sent on WhatsApp" : "No bills on WhatsApp for this guest")}
    />
  );
}

/** Staff: send this bill to the guest on WhatsApp by hand (payments outside Live orders don't send). */
/**
 * Staff, on Live orders: send the bill on WhatsApp (the PDF) or by SMS (the total and a private link
 * to the PDF, from this phone's messages app).
 */
export function BillSendButtons({
  bill,
  compact = false,
}: {
  bill: { id: string; number: number };
  compact?: boolean;
}) {
  const [pending, run] = useSend(() => sendBillNow(bill.id), `Bill #${bill.number} sent on WhatsApp`);
  const [smsPending, startSms] = useTransition();
  const sms = () =>
    startSms(async () => {
      const res = await billSmsLink(bill.id);
      // sms: opens the messages app; a new tab would be blocked after the await
      if (res.ok) window.location.href = res.link;
      else toast.error(res.error);
    });
  const size = compact ? "xs" : "sm";
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Button size={size} variant="outline" className="rounded-full" disabled={pending} onClick={run}>
        {pending ? (
          <LoaderCircle className="animate-spin" data-icon="inline-start" />
        ) : (
          <MessageCircle data-icon="inline-start" />
        )}
        {compact ? "WhatsApp" : "Bill on WhatsApp"}
      </Button>
      <Button size={size} variant="outline" className="rounded-full" disabled={smsPending} onClick={sms}>
        {smsPending ? (
          <LoaderCircle className="animate-spin" data-icon="inline-start" />
        ) : (
          <MessageSquareText data-icon="inline-start" />
        )}
        {compact ? "SMS" : "Bill by SMS"}
      </Button>
    </span>
  );
}

export function SendBillButton({ bill }: { bill: { id: string; number: number } }) {
  const [pending, run] = useSend(() => sendBillNow(bill.id), `Bill #${bill.number} sent on WhatsApp`);
  return (
    <Button size="sm" variant="outline" className="rounded-full" disabled={pending} onClick={run}>
      {pending ? (
        <LoaderCircle className="animate-spin" aria-hidden />
      ) : (
        <MessageCircle data-icon="inline-start" />
      )}
      WhatsApp
    </Button>
  );
}
