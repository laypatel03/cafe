"use client";

import { BellPlus, BellRing } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Button } from "@/components/ui/button";
import type { WaitingOrder, WaitingOrders } from "@/lib/data/new-orders";
import { onSoundPref, readSoundPref, ring, RING_EVERY_MS, writeSoundPref } from "./order-sound";

/*
 * New-order alerts on every dashboard page and tab.
 * - One live stream per tab (the Live orders board listens to it too, through `useLivePing`).
 * - Our tab in front → the normal in-page alert: sound + popup (Live orders has its own popup with
 *   Accept / Decline; other pages show `WaitingOrdersBanner`).
 * - Another tab or app in front → a browser notification. Only one dashboard tab speaks then (a Web
 *   Lock picks it), and none does while another dashboard tab is in front – that tab shows it.
 */

type Connection = "live" | "reconnecting";
export type LivePing = "open" | "change";
type Permission = NotificationPermission | "unsupported";

type OrderAlerts = {
  connection: Connection;
  /** listen to this tab's live stream; returns the unsubscribe */
  subscribe: (listener: (ping: LivePing) => void) => () => void;
  soundOn: boolean;
  /** browsers keep sound blocked until the first tap or key press on the page */
  soundAllowed: boolean;
  toggleSound: () => void;
  /** browser notifications for when another tab or app is in front */
  permission: Permission;
  askPermission: () => void;
};

const OrderAlertsContext = createContext<OrderAlerts | null>(null);

export function useOrderAlerts() {
  const value = useContext(OrderAlertsContext);
  if (!value) throw new Error("useOrderAlerts needs <OrderAlertsProvider>");
  return value;
}

/** Runs `onPing` on every ping of the dashboard's live stream, and when it (re)connects. */
export function useLivePing(onPing: (ping: LivePing) => void) {
  const { subscribe } = useOrderAlerts();
  const latest = useRef(onPing);
  useEffect(() => {
    latest.current = onPing;
  });
  useEffect(() => subscribe((ping) => latest.current(ping)), [subscribe]);
}

// ── which tab speaks ──────────────────────────────────────────────────────────

const FRONT_KEY = "hh-admin-front";
const FRONT_FRESH_MS = 5_000;
const LEADER_LOCK = "hh-order-alerts";

type Tab = { id: string; leader: boolean; audio: AudioContext | null; soundOn: boolean };

const inFront = () => document.visibilityState === "visible" && document.hasFocus();

function readFront(): { tab: string; at: number } | null {
  try {
    const raw = localStorage.getItem(FRONT_KEY);
    return raw ? (JSON.parse(raw) as { tab: string; at: number }) : null;
  } catch {
    return null;
  }
}

/** Another dashboard tab is in front (it says so every 2 s): that tab shows the order itself. */
function otherTabInFront(tab: Tab) {
  const front = readFront();
  return !!front && front.tab !== tab.id && Date.now() - front.at < FRONT_FRESH_MS;
}

/** This tab rings and notifies: it's in front, or no dashboard tab is and it holds the lock. */
const speaks = (tab: Tab) => inFront() || (!otherTabInFront(tab) && tab.leader);

function play(tab: Tab) {
  if (tab.soundOn && tab.audio?.state === "running") ring(tab.audio);
}

// ── browser notifications ─────────────────────────────────────────────────────

const PERMISSION_EVENT = "hh-notify-permission";
/** While orders wait and no dashboard tab is in front, the oldest one's notification sounds again this often. */
const RENOTIFY_EVERY_MS = 30_000;
const orderTag = (id: string) => `hh-order-${id}`;
const kindLabel = (o: WaitingOrder) => (o.type === "PARCEL" ? "Takeaway" : "Dine-in");
const itemsLabel = (n: number) => `${n} item${n === 1 ? "" : "s"}`;

function readPermission(): Permission {
  if (typeof window === "undefined" || !window.isSecureContext || !("Notification" in window))
    return "unsupported";
  return Notification.permission;
}

function onPermission(change: () => void) {
  window.addEventListener(PERMISSION_EVENT, change);
  // also catches a change made in the browser's site settings
  let status: PermissionStatus | undefined;
  navigator.permissions
    ?.query({ name: "notifications" })
    .then((s) => {
      status = s;
      s.addEventListener("change", change);
    })
    .catch(() => {});
  return () => {
    window.removeEventListener(PERMISSION_EVENT, change);
    status?.removeEventListener("change", change);
  };
}

const registration = async () => {
  try {
    return (await navigator.serviceWorker?.getRegistration("/admin")) ?? null;
  } catch {
    return null;
  }
};

/**
 * A notification that stays until it's tapped, or until the order is handled (see `dismiss`).
 * `again`: replace the order's notification and sound it again (it also comes back if it was swiped away).
 */
async function notify(
  o: WaitingOrder,
  shown: Map<string, Notification>,
  open: (url: string) => void,
  again = false,
) {
  if (readPermission() !== "granted") return;
  const url = `/admin#order-${o.id}`;
  const title = `New order #${o.number}`;
  // `renotify` is missing from TypeScript's DOM types; Chrome, Edge and Android honour it
  const options: NotificationOptions & { renotify?: boolean } = {
    body: `${kindLabel(o)} · ${o.name} · ${itemsLabel(o.items)} – accept or decline`,
    tag: orderTag(o.id),
    renotify: again,
    icon: "/brand/hh-icon.png",
    requireInteraction: true,
    data: { url },
  };
  // phones and tablets (Android Chrome) only show notifications from a service worker
  const reg = await registration();
  if (reg) {
    try {
      await reg.showNotification(title, options);
      return;
    } catch {
      // fall back to a page notification below
    }
  }
  try {
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      open(url);
      n.close();
    };
    shown.set(o.id, n);
  } catch {
    // not allowed here: the flashing tab title and the sound still alert
  }
}

/** Orders accepted or declined meanwhile (on any screen): take their notifications away. */
async function dismiss(ids: string[], shown: Map<string, Notification>) {
  for (const id of ids) {
    shown.get(id)?.close();
    shown.delete(id);
  }
  const reg = await registration();
  if (!reg) return;
  for (const id of ids) {
    try {
      for (const n of await reg.getNotifications({ tag: orderTag(id) })) n.close();
    } catch {
      // nothing to close
    }
  }
}

// ── provider ──────────────────────────────────────────────────────────────────

export function OrderAlertsProvider({
  enabled,
  initialAlerts,
  banner = true,
  children,
}: {
  /** staff and owner logins (the live stream is closed to developer logins) */
  enabled: boolean;
  /** this login rings and pops up for new orders (Settings → Staff logins); refreshed on every check */
  initialAlerts: boolean;
  /** off on the counter order screen: it would cover the guest's list, and leaving loses it */
  banner?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [connection, setConnection] = useState<Connection>("live");
  const [alerts, setAlerts] = useState(initialAlerts);
  const [waiting, setWaiting] = useState<WaitingOrder[]>([]);
  const [soundAllowed, setSoundAllowed] = useState(false);
  // on by default; a "turn it off" is remembered on this device
  const devicePref = useSyncExternalStore(onSoundPref, readSoundPref, () => true);
  const soundOn = alerts && devicePref;
  const permission = useSyncExternalStore(onPermission, readPermission, () => "unsupported" as const);
  const tab = useRef<Tab>({ id: "", leader: false, audio: null, soundOn: false });
  const listeners = useRef(new Set<(ping: LivePing) => void>());
  const shown = useRef(new Map<string, Notification>());
  const waitingNow = useRef<WaitingOrder[]>([]);

  useEffect(() => {
    tab.current.soundOn = soundOn;
  }, [soundOn]);

  useEffect(() => {
    waitingNow.current = waiting;
  }, [waiting]);

  const subscribe = useCallback((listener: (ping: LivePing) => void) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  // The live stream: pings the board (if open) and re-checks the waiting orders.
  useEffect(() => {
    if (!enabled) return;
    // null until the first answer: orders already waiting when the page opened don't notify again
    let known: Set<string> | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const open = (url: string) => router.push(url);

    const check = async () => {
      try {
        const res = await fetch("/api/admin/new-orders", { cache: "no-store" });
        if (res.status === 401) {
          // full navigation: this route clears the cookie, then sends the browser to login
          window.location.assign(new URL("/admin/session-ended", window.location.origin));
          return;
        }
        if (!res.ok) return;
        const next: WaitingOrders = await res.json();
        setAlerts(next.alerts);
        setWaiting(next.orders);
        const ids = new Set(next.orders.map((o) => o.id));
        const before = known;
        known = ids;
        if (!before) return;
        const handled = [...before].filter((id) => !ids.has(id));
        if (handled.length > 0) void dismiss(handled, shown.current);
        const fresh = next.orders.filter((o) => !before.has(o.id));
        if (fresh.length === 0 || !next.alerts || !speaks(tab.current)) return;
        tab.current.soundOn = next.alerts && readSoundPref();
        play(tab.current);
        if (!inFront()) for (const o of fresh) void notify(o, shown.current, open);
      } catch {
        // offline for a moment: the next ping or poll catches up
      }
    };
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void check(), 150); // several pings in a burst → one fetch
    };
    const emit = (ping: LivePing) => listeners.current.forEach((listener) => listener(ping));

    const source = new EventSource("/api/admin/live/stream");
    source.addEventListener("change", () => {
      emit("change");
      schedule();
    });
    source.onopen = () => {
      setConnection("live");
      emit("open"); // catch up on anything missed while disconnected
      schedule();
    };
    source.onerror = () => setConnection("reconnecting");
    // safety net in case a proxy silently drops the stream
    const poll = setInterval(schedule, 30_000);
    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      source.close();
    };
  }, [enabled, router]);

  // This tab says when it's in front, so hidden tabs leave the alert to it.
  useEffect(() => {
    if (!enabled) return;
    const me = tab.current;
    me.id ||= Math.random().toString(36).slice(2);
    const mine = () => readFront()?.tab === me.id;
    const mark = () => {
      try {
        if (inFront()) localStorage.setItem(FRONT_KEY, JSON.stringify({ tab: me.id, at: Date.now() }));
        else if (mine()) localStorage.removeItem(FRONT_KEY);
      } catch {
        // storage blocked: every tab decides on its own
      }
    };
    mark();
    const beat = setInterval(mark, 2_000);
    window.addEventListener("focus", mark);
    window.addEventListener("blur", mark);
    window.addEventListener("pagehide", mark);
    document.addEventListener("visibilitychange", mark);
    return () => {
      clearInterval(beat);
      window.removeEventListener("focus", mark);
      window.removeEventListener("blur", mark);
      window.removeEventListener("pagehide", mark);
      document.removeEventListener("visibilitychange", mark);
      try {
        if (mine()) localStorage.removeItem(FRONT_KEY);
      } catch {
        // storage blocked
      }
    };
  }, [enabled]);

  // One dashboard tab holds the lock and speaks while none is in front; the next takes over when it closes.
  useEffect(() => {
    if (!enabled) return;
    const me = tab.current;
    if (!navigator.locks) {
      me.leader = true; // older browsers: each tab speaks (notifications share a tag, so they replace)
      return;
    }
    const stop = new AbortController();
    navigator.locks
      .request(LEADER_LOCK, { signal: stop.signal }, () => {
        me.leader = true;
        return new Promise<void>((release) => stop.signal.addEventListener("abort", () => release()));
      })
      .catch(() => {});
    return () => {
      me.leader = false;
      stop.abort();
    };
  }, [enabled]);

  // The service worker shows notifications on phones and opens the order when one is tapped.
  useEffect(() => {
    if (!enabled || !window.isSecureContext || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" }).catch(() => {});
    const onMessage = (e: MessageEvent) => {
      const data = e.data as { type?: string; url?: string } | null;
      if (data?.type !== "hh-open" || !data.url) return;
      const url = new URL(data.url, window.location.origin);
      router.push(url.pathname + url.hash);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [enabled, router]);

  // The first tap or key press anywhere unlocks sound for the rest of the visit.
  useEffect(() => {
    if (!enabled) return;
    const me = tab.current;
    const unlock = () => {
      me.audio ??= new AudioContext();
      void me.audio.resume().then(() => {
        if (me.audio?.state !== "running") return;
        setSoundAllowed(true);
        window.removeEventListener("pointerdown", unlock);
        window.removeEventListener("keydown", unlock);
      });
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [enabled]);

  // a login without alerts stays quiet: no ring, popup, notification or flashing tab
  const count = enabled && alerts ? waiting.length : 0;

  // Keep alerting until every new order is accepted or declined: the ring every 8 s and, while another
  // tab or app is in front, the oldest order's notification again every 30 s – that one sounds even when
  // the page can't (no tap since it loaded).
  useEffect(() => {
    if (count === 0) return;
    const open = (url: string) => router.push(url);
    let notified = Date.now();
    const t = setInterval(() => {
      const me = tab.current;
      if (!speaks(me)) return;
      play(me);
      if (inFront() || Date.now() - notified < RENOTIFY_EVERY_MS) return;
      notified = Date.now();
      const oldest = waitingNow.current[0];
      if (oldest) void notify(oldest, shown.current, open, true);
    }, RING_EVERY_MS);
    return () => clearInterval(t);
  }, [count, router]);

  // The browser tab flashes while orders wait, for when another tab or app is in front.
  useEffect(() => {
    if (count === 0) return;
    const original = document.title;
    const alert = `🔔 ${count} new order${count === 1 ? "" : "s"}`;
    let on = false;
    const t = setInterval(() => {
      on = !on;
      document.title = on ? alert : original;
    }, 1000);
    return () => {
      clearInterval(t);
      document.title = original;
    };
  }, [count]);

  const toggleSound = useCallback(() => {
    const me = tab.current;
    const next = !soundOn;
    me.audio ??= new AudioContext();
    void me.audio.resume();
    if (next) ring(me.audio);
    writeSoundPref(next);
  }, [soundOn]);

  const askPermission = useCallback(() => {
    if (readPermission() !== "default") return;
    void Notification.requestPermission().then(() => window.dispatchEvent(new Event(PERMISSION_EVENT)));
  }, []);

  const value = useMemo(
    () => ({ connection, subscribe, soundOn, soundAllowed, toggleSound, permission, askPermission }),
    [connection, subscribe, soundOn, soundAllowed, toggleSound, permission, askPermission],
  );

  return (
    <OrderAlertsContext.Provider value={value}>
      {children}
      {/* Live orders has its own popup, with Accept and Decline */}
      {banner && count > 0 && pathname !== "/admin" && <WaitingOrdersBanner orders={waiting} />}
    </OrderAlertsContext.Provider>
  );
}

// ── UI ────────────────────────────────────────────────────────────────────────

/** "Alerts in other tabs": asks the browser once; says where it stands after that. */
export function DesktopAlertsButton({ className }: { className?: string }) {
  const { permission, askPermission } = useOrderAlerts();
  if (permission === "unsupported" || permission === "granted") return null;
  if (permission === "denied")
    return (
      <span className="text-xs text-muted-foreground">
        Alerts in other tabs are blocked – allow notifications for this site in the browser
      </span>
    );
  return (
    <Button variant="outline" size="sm" className={className ?? "rounded-full"} onClick={askPermission}>
      <BellPlus data-icon="inline-start" /> Alert me in other tabs
    </Button>
  );
}

/** On dashboard pages other than Live orders: stays while guest orders wait to be accepted. */
function WaitingOrdersBanner({ orders }: { orders: WaitingOrder[] }) {
  const shown = orders.slice(0, 3);
  const box = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const resized = new ResizeObserver(() => setRoom(el.offsetHeight + 24));
    resized.observe(el);
    return () => resized.disconnect();
  }, []);
  return (
    <>
      {/* room under the page, so its last buttons (Save, Add…) can scroll clear of the banner on a phone */}
      <div aria-hidden style={{ height: room }} />
      <WaitingOrdersBox ref={box} orders={orders} shown={shown} />
    </>
  );
}

function WaitingOrdersBox({
  ref,
  orders,
  shown,
}: {
  ref: React.Ref<HTMLDivElement>;
  orders: WaitingOrder[];
  shown: WaitingOrder[];
}) {
  const { soundOn, soundAllowed } = useOrderAlerts();
  return (
    <div
      ref={ref}
      role="alertdialog"
      aria-live="assertive"
      aria-label={`${orders.length} new order${orders.length === 1 ? "" : "s"} waiting`}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-md rounded-3xl border-2 border-hh-orange bg-card p-4 shadow-2xl ring-4 ring-hh-orange/30 sm:right-4 sm:left-auto sm:mx-0"
    >
      <p className="flex items-center gap-2 text-base font-bold">
        <BellRing className="size-5 text-brand-text" aria-hidden />
        {orders.length === 1 ? "New order" : `${orders.length} new orders`} waiting
      </p>
      <ul className="mt-2 divide-y divide-border text-sm">
        {shown.map((o) => (
          <li key={o.id} className="flex items-center gap-2 py-2">
            <span className="flex-1">
              <span className="font-semibold">#{o.number}</span> · {kindLabel(o)} · {o.name}
              <span className="block text-xs text-muted-foreground">{itemsLabel(o.items)}</span>
            </span>
            <Button asChild size="sm" variant="outline" className="rounded-full">
              <Link href={`/admin#order-${o.id}`}>View</Link>
            </Button>
          </li>
        ))}
      </ul>
      {orders.length > shown.length && (
        <p className="text-xs text-muted-foreground">+ {orders.length - shown.length} more</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          asChild
          size="sm"
          className="rounded-full bg-cta font-bold text-cta-foreground hover:bg-hh-orange-light"
        >
          <Link href="/admin">Open Live orders to accept</Link>
        </Button>
        <DesktopAlertsButton />
      </div>
      {soundOn && !soundAllowed && (
        <p className="mt-2 text-xs text-muted-foreground">Tap anywhere once to allow sound</p>
      )}
    </div>
  );
}
