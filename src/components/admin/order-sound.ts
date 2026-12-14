// The new-order sound, shared by every dashboard page (see order-alerts.tsx).

const SOUND_KEY = "hh-order-sound";
const SOUND_EVENT = "hh-order-sound";

// used when the browser blocks storage, so the switch still works for this visit
let soundPrefInMemory = true;

/** The order sound is on unless this device turned it off. */
export function readSoundPref() {
  try {
    return localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return soundPrefInMemory;
  }
}

export function writeSoundPref(on: boolean) {
  soundPrefInMemory = on;
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // not remembered past this page
  }
  window.dispatchEvent(new Event(SOUND_EVENT));
}

/** For `useSyncExternalStore`: this tab's switch, and other tabs' (via the storage event). */
export function onSoundPref(change: () => void) {
  window.addEventListener(SOUND_EVENT, change);
  window.addEventListener("storage", change);
  return () => {
    window.removeEventListener(SOUND_EVENT, change);
    window.removeEventListener("storage", change);
  };
}

/**
 * "A new order is waiting" ring (Web Audio, no file to load): two quick bursts of a rising
 * three-note phrase – unlike any other sound on the page. Repeats until the order is handled.
 */
export function ring(ctx: AudioContext) {
  [0, 0.75].forEach((start) =>
    [784, 988, 1319].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.value = freq;
      const t = ctx.currentTime + start + i * 0.14;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.45, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.32);
    }),
  );
}

export const RING_EVERY_MS = 8_000;
