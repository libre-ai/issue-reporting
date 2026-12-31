import { type CaptureTabs, captureExplicitly } from "./capture";

export interface ExtensionApi {
  runtime: { id: string; getURL(path: string): string; getPlatformInfo?(): unknown };
  tabs: CaptureTabs & {
    create(options: { url: string }): Promise<unknown>;
    onRemoved?: { addListener(callback: (tabId: number) => void): void };
  };
}
export interface MessageSender {
  id?: string;
  url?: string;
  tab?: { id?: number };
}
export type Reply =
  | { ok: true; data?: string | null; reopened?: boolean }
  | { ok: false; error: string };

interface Held {
  data: string;
  created: number;
  /** The review tab showing it; null before the first one asks. */
  tab: number | null;
  reopened: boolean;
}
/** Untouched captures kept at once; the oldest is dropped beyond this. */
const MAX_HELD = 4;

/**
 * Only extension-owned pages can use the memory-only capture handoff. Browsers ask before leaving
 * a page only once the person has clicked or typed in it, so until then the capture is also held
 * here: the same tab gets it back after a reload, and closing that tab reopens it once.
 */
export function createController(
  api: ExtensionApi,
  now: () => number = Date.now,
  nonce: () => string = () => crypto.randomUUID(),
) {
  const held = new Map<string, Held>();
  let busy = false;
  let awake: ReturnType<typeof setInterval> | null = null;
  const editorUrl = () => api.runtime.getURL("editor.html");
  function drop(token: string): void {
    held.delete(token);
    if (held.size === 0 && awake !== null) {
      clearInterval(awake);
      awake = null;
    }
  }
  api.tabs.onRemoved?.addListener((tabId) => {
    for (const [token, item] of held) {
      if (item.tab !== tabId) continue;
      if (item.reopened) drop(token);
      else {
        item.tab = null;
        item.reopened = true;
        api.tabs.create({ url: `${editorUrl()}#${token}` }).catch(() => drop(token));
      }
    }
  });
  return async function handle(input: unknown, sender: MessageSender): Promise<Reply> {
    if (sender.id !== api.runtime.id) return { ok: false, error: "not-authorized" };
    if (!input || typeof input !== "object" || Array.isArray(input))
      return { ok: false, error: "invalid-message" };
    const message = input as Record<string, unknown>;
    const keys = Object.keys(message).sort().join(",");
    if (
      !(
        (keys === "kind" && (message.kind === "capture" || message.kind === "open")) ||
        (keys === "kind,nonce" &&
          (message.kind === "consume" || message.kind === "release") &&
          typeof message.nonce === "string")
      )
    )
      return { ok: false, error: "invalid-message" };
    const fromEditor = message.kind === "consume" || message.kind === "release";
    if (
      sender.url?.split(/[?#]/u)[0] !==
      api.runtime.getURL(fromEditor ? "editor.html" : "popup.html")
    )
      return { ok: false, error: "not-authorized" };
    if (fromEditor) {
      const token = message.nonce as string;
      const item = held.get(token);
      const tab = sender.tab?.id ?? null;
      const expired = { ok: false, error: "capture-expired" } as const;
      if (!item || (item.tab !== null && item.tab !== tab)) return expired;
      if (message.kind === "release") {
        drop(token);
        return { ok: true };
      }
      const elapsed = now() - item.created;
      if (item.tab === null && !item.reopened && (elapsed < 0 || elapsed > 60_000)) {
        drop(token);
        return expired;
      }
      const reply = { ok: true, data: item.data, reopened: item.reopened } as const;
      // Without a tab to watch, the capture is handed over once and forgotten.
      if (tab === null) {
        drop(token);
        return { ok: true, data: item.data };
      }
      item.tab = tab;
      return reply;
    }
    if (busy) return { ok: false, error: "capture-busy" };
    busy = true;
    let token: string | null = null;
    try {
      let url = editorUrl();
      if (message.kind === "capture") {
        const data = await captureExplicitly(api.tabs);
        token = nonce();
        held.set(token, { data, created: now(), tab: null, reopened: false });
        for (const oldest of held.keys()) {
          if (held.size <= MAX_HELD) break;
          held.delete(oldest);
        }
        // Calling an extension API keeps the background awake while a capture is held.
        awake ??= setInterval(() => api.runtime.getPlatformInfo?.(), 20_000);
        const unclaimed = token;
        setTimeout(() => {
          const item = held.get(unclaimed);
          if (item && item.tab === null && !item.reopened) drop(unclaimed);
        }, 60_000);
        url += `#${token}`;
      }
      await api.tabs.create({ url });
      return { ok: true };
    } catch {
      if (token) drop(token);
      return { ok: false, error: "capture-unavailable" };
    } finally {
      busy = false;
    }
  };
}
