import {
  CaptureRefused,
  type CaptureTabs,
  captureExplicitly,
  type PageState,
  pageState,
} from "./capture";

export interface ExtensionApi {
  runtime: { id: string; getURL(path: string): string; getPlatformInfo?(): unknown };
  tabs: CaptureTabs & {
    create(options: { url: string }): Promise<unknown>;
    remove?(tabId: number): Promise<unknown>;
    onRemoved?: { addListener(callback: (tabId: number) => void): void };
  };
}
/**
 * The person's explicit agreement, asked before anything is processed, and what withdrawing it does.
 * The background holds it: it refuses to capture without it, whatever a page asks.
 */
export interface Privacy {
  granted(): Promise<boolean>;
  grant(): Promise<void>;
  revoke(): Promise<void>;
  /** Tells every open review page to wipe its screen and stop. */
  announceWithdrawal(): void;
  eraseDrafts(): Promise<void>;
}
export interface MessageSender {
  id?: string;
  url?: string;
  tab?: { id?: number };
}
export type Reply =
  | {
      ok: true;
      data?: string | null;
      reopened?: boolean;
      consented?: boolean;
      page?: PageState;
      tab?: number | null;
      window?: number | null;
    }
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
  privacy: Privacy,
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
  async function withdraw(): Promise<Reply> {
    // Revoked first, so that nothing new starts while the drafts are being erased.
    await privacy.revoke();
    for (const token of [...held.keys()]) drop(token);
    privacy.announceWithdrawal();
    try {
      await privacy.eraseDrafts();
    } catch {
      // Nothing is half done: the agreement stays until the drafts can be erased.
      await privacy.grant();
      return { ok: false, error: "drafts-not-erased" };
    }
    return { ok: true, consented: false };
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
    const popupOnly = ["capture", "open", "state", "agree", "withdraw", "page"];
    if (
      !(
        (keys === "kind" && popupOnly.includes(message.kind as string)) ||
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
    if (message.kind === "state") return { ok: true, consented: await privacy.granted() };
    if (message.kind === "agree") {
      await privacy.grant();
      return { ok: true, consented: true };
    }
    if (message.kind === "withdraw") return withdraw();
    const refused = { ok: false, error: "consent-required" } as const;
    if (!(await privacy.granted())) return refused;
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
    if (message.kind === "page") {
      try {
        const shown = await pageState(api.tabs);
        // Withdrawn while the browser was answering: nothing is said of the page.
        if (!(await privacy.granted())) return refused;
        return { ok: true, page: shown.state, tab: shown.tab, window: shown.window };
      } catch {
        return { ok: false, error: "capture-unavailable" };
      }
    }
    if (busy) return { ok: false, error: "capture-busy" };
    busy = true;
    let token: string | null = null;
    try {
      let url = editorUrl();
      if (message.kind === "capture") {
        const data = await captureExplicitly(api.tabs);
        // Withdrawn while the picture was being taken: it is not kept.
        if (!(await privacy.granted())) return refused;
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
      const created = (await api.tabs.create({ url })) as { id?: unknown } | undefined;
      if (!(await privacy.granted())) {
        // Withdrawn while the tab was opening: the capture is forgotten first, so that closing
        // the tab does not bring it back, then the tab is closed.
        if (token) drop(token);
        if (typeof created?.id === "number") {
          // A tab that will not close shows nothing: what it would have read is forgotten.
          await api.tabs.remove?.(created.id).catch(() => undefined);
        }
        return refused;
      }
      return { ok: true };
    } catch (error) {
      if (token) drop(token);
      // Only these two codes leave: never the browser's own words.
      return {
        ok: false,
        error: error instanceof CaptureRefused ? error.code : "capture-unavailable",
      };
    } finally {
      busy = false;
    }
  };
}
