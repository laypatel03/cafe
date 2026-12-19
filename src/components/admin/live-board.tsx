"use client";

import { Bell, BellOff, Eye, Phone, Plus, Trash2, Utensils } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { removeSelection } from "@/app/admin/(dashboard)/actions";
import { Button } from "@/components/ui/button";
import type { LiveBoard as LiveBoardData, LiveSelection } from "@/lib/data/live";
import type { PublicMenu } from "@/lib/data/menu";
import { CAFE_TZ } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DesktopAlertsButton, useLivePing, useOrderAlerts } from "./order-alerts";
import { OrdersPanel } from "./orders-panel";

function ago(iso: string, now: number) {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

/** The café's time now, ticking every second (corrected for this device's clock). */
function Clock({ skew }: { skew: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now() - skew);
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [skew]);
  if (now === null) return null;
  const d = new Date(now);
  return (
    <p className="tabular text-sm font-semibold" aria-label="Café time">
      <time dateTime={d.toISOString()}>
        <span className="text-2xl font-bold">
          {d.toLocaleTimeString("en-IN", {
            hour: "numeric",
            minute: "2-digit",
            second: "2-digit",
            timeZone: CAFE_TZ,
          })}
        </span>{" "}
        <span className="text-muted-foreground">
          {d.toLocaleDateString("en-IN", {
            weekday: "short",
            day: "numeric",
            month: "short",
            timeZone: CAFE_TZ,
          })}
        </span>
      </time>
    </p>
  );
}

export function LiveBoard({
  initial,
  menu,
  isOwner,
  alerts,
}: {
  initial: LiveBoardData;
  menu: PublicMenu;
  /** the owner can add "Other item" lines (any name, plus or minus price) */
  isOwner: boolean;
  /** this login rings and pops up for new orders (Settings → Staff logins) */
  alerts: boolean;
}) {
  const [data, setData] = useState(initial);
  const [offline, setOffline] = useState(false);
  const [skew, setSkew] = useState(() => Date.now() - new Date(initial.serverTime).getTime());
  const [now, setNow] = useState(() => Date.now());
  // the stream, ring, flashing tab and browser notifications live in OrderAlertsProvider (dashboard layout)
  const { connection: stream, soundOn, soundAllowed, toggleSound } = useOrderAlerts();
  const connection = offline ? "reconnecting" : stream;

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/live", { cache: "no-store" });
      if (res.status === 401) {
        // full navigation: this route clears the cookie, then sends the browser to login
        window.location.assign(new URL("/admin/session-ended", window.location.origin));
        return;
      }
      if (!res.ok) throw new Error();
      const next: LiveBoardData = await res.json();
      setData(next);
      setSkew(Date.now() - new Date(next.serverTime).getTime());
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);

  // Live push: the stream pings on every change, then we fetch the latest board.
  const pingTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useLivePing((kind) => {
    clearTimeout(pingTimer.current);
    // (re)connected: catch up at once; otherwise several pings in a burst → one fetch
    if (kind === "open") void refresh();
    else pingTimer.current = setTimeout(refresh, 150);
  });
  useEffect(() => {
    // safety net in case a proxy silently drops the stream
    const poll = setInterval(refresh, 30_000);
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      clearTimeout(pingTimer.current);
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [refresh]);

  const serverNow = now - skew;
  const picking = data.selections;

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Live orders</h1>
          <Clock skew={skew} />
          <p className="text-sm text-muted-foreground">
            Guests order from the café QR with their name and number. Accept new orders, then send them to the
            kitchen. You can also watch what guests are picking.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild size="sm" className="rounded-full">
            <Link href="/admin/counter-order">
              <Plus data-icon="inline-start" /> New counter order
            </Link>
          </Button>
          {alerts ? (
            <>
              <Button
                variant={soundOn ? "secondary" : "outline"}
                size="sm"
                className="rounded-full"
                onClick={toggleSound}
              >
                {soundOn ? <Bell data-icon="inline-start" /> : <BellOff data-icon="inline-start" />}
                Sound {soundOn ? "on" : "off"}
              </Button>
              <DesktopAlertsButton />
            </>
          ) : (
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <BellOff className="size-4" aria-hidden /> New-order alert off for this login
            </span>
          )}
          {soundOn && !soundAllowed && (
            <span className="text-xs text-muted-foreground">Tap anywhere once to allow sound</span>
          )}
          <span
            role="status"
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold",
              connection === "live"
                ? "bg-secondary text-secondary-foreground"
                : "bg-destructive/10 text-destructive",
            )}
          >
            <span
              className={cn(
                "size-2 rounded-full",
                connection === "live" ? "animate-pulse bg-hh-green" : "bg-destructive",
              )}
            />
            {connection === "live" ? "Live" : "Reconnecting…"}
          </span>
        </div>
      </div>

      <OrdersPanel
        orders={data.orders}
        bills={data.bills}
        payLater={data.payLater}
        passes={data.passes}
        balances={data.balances}
        balanceBills={data.balanceBills}
        menu={menu}
        isOwner={isOwner}
        alerts={alerts}
        onChanged={refresh}
      />
      <section aria-labelledby="picking-h" className="space-y-3">
        <h2 id="picking-h" className="flex items-center gap-2 text-lg font-bold">
          <Eye className="size-5 text-hh-green dark:text-hh-green-light" aria-hidden /> Selecting now
          <span className="text-sm font-normal text-muted-foreground">{picking.length}</span>
        </h2>
        {picking.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border p-5 text-center text-sm text-muted-foreground">
            No one is picking right now.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {picking.map((s) => (
              <SelectionCard key={s.id} selection={s} now={serverNow} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function SelectionCard({ selection: s, now }: { selection: LiveSelection; now: number }) {
  const [pending, start] = useTransition();
  const count = s.items.reduce((n, i) => n + i.quantity, 0);
  const title = `${s.takeaway ? "Takeaway" : "Dine-in"} · guest ${s.code}`;

  return (
    <article className="flex flex-col rounded-3xl border border-border bg-card p-4">
      <header className="flex items-center gap-2">
        <span className="flex size-8 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          {s.takeaway ? (
            <Phone className="size-4" aria-hidden />
          ) : (
            <Utensils className="size-4" aria-hidden />
          )}
        </span>
        <h3 className="flex-1 text-lg font-bold">{title}</h3>
        <span className="flex items-center gap-1 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-foreground">
          <span className="size-1.5 animate-pulse rounded-full bg-hh-green" /> Selecting
        </span>
      </header>
      <p className="mt-1 tabular text-xs text-muted-foreground">
        {count} item{count === 1 ? "" : "s"} · updated {ago(s.updatedAt, now)}
      </p>
      <ul className="mt-3 flex-1 space-y-1.5">
        {s.items.map((it, j) => (
          <li key={j} className="flex gap-2 text-sm">
            <span className="w-7 shrink-0 tabular font-bold text-brand-text">{it.quantity}×</span>
            <span className="min-w-0">
              <span className="font-medium">{it.name}</span>
              {it.addOns.length > 0 && (
                <span className="block text-xs text-muted-foreground">
                  + {it.addOns.map((a) => a.name).join(", ")}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex items-center gap-2">
        <p className="text-xs text-muted-foreground">Not ordered yet</p>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={`Remove ${title}'s list`}
          disabled={pending}
          className="ml-auto"
          onClick={() =>
            start(async () => {
              const res = await removeSelection(s.id);
              if (!res.ok) toast.error(res.error);
            })
          }
        >
          <Trash2 />
        </Button>
      </div>
    </article>
  );
}
