interface EventSource {
  addListener(callback: (...details: unknown[]) => void): void;
  removeListener(callback: (...details: unknown[]) => void): void;
}
export interface CaptureTab {
  id?: number;
  windowId?: number;
  url?: string;
  status?: string;
}
export interface CaptureTabs {
  query(query: {
    active: boolean;
    currentWindow?: boolean;
    windowId?: number;
  }): Promise<CaptureTab[]>;
  captureVisibleTab(windowId: number, options: { format: "png" }): Promise<string>;
  onActivated: EventSource;
  onUpdated: EventSource;
}

/**
 * Whether the active tab can be captured now. With `activeTab` alone, the browser shows the
 * extension a tab's address only once the person has invoked the extension on it; Chrome gives
 * nothing when that happens on a page that has not displayed anything yet, and gives it back
 * only at the next invocation.
 */
export type PageState = "ready" | "loading" | "no-access" | "no-access-loading" | "not-web";

/** A capture refused for a reason the person can act on. The message never leaves this module. */
export class CaptureRefused extends Error {
  constructor(
    readonly code: "page-unavailable" | "capture-changed",
    message: string,
  ) {
    super(message);
  }
}

const isWebPage = (url: string | undefined): url is string => /^https?:\/\//u.test(url ?? "");

/** What the popup shows of a page, and the tab it is about. */
export interface ShownPage {
  state: PageState;
  tab: number | null;
  window: number | null;
}

/** Reads what the browser says of the active tab. Takes no picture and keeps nothing. */
export async function pageState(tabs: Pick<CaptureTabs, "query">): Promise<ShownPage> {
  const [target] = await tabs.query({ active: true, currentWindow: true });
  const loading = target?.status === "loading";
  let state: PageState;
  if (target?.url === undefined) state = loading ? "no-access-loading" : "no-access";
  else if (!isWebPage(target.url)) state = "not-web";
  else state = loading ? "loading" : "ready";
  return { state, tab: target?.id ?? null, window: target?.windowId ?? null };
}

/**
 * Whether a tab event can have changed what `shown` says. The tab address is read again only
 * then: when the tab it is about starts or ends a load, or when another tab takes its place
 * in the same window. Other tabs, titles and icons are left alone.
 */
export function pageMayHaveChanged(
  shown: ShownPage | null,
  event: { tab: number; status?: string | undefined } | { activatedIn: number },
): boolean {
  if ("activatedIn" in event)
    return shown === null || shown.window === null || shown.window === event.activatedIn;
  if (event.status === undefined) return false;
  return shown === null || shown.tab === null || shown.tab === event.tab;
}

/** Caller invokes this only from an explicit extension action. No page script is injected. */
export async function captureExplicitly(tabs: CaptureTabs): Promise<string> {
  let changed = false;
  function invalidate(): void {
    changed = true;
  }
  tabs.onActivated.addListener(invalidate);
  tabs.onUpdated.addListener(invalidate);
  try {
    const [target] = await tabs.query({ active: true, currentWindow: true });
    if (
      !target ||
      !Number.isSafeInteger(target.id) ||
      typeof target.windowId !== "number" ||
      !Number.isSafeInteger(target.windowId) ||
      !isWebPage(target.url)
    ) {
      throw new CaptureRefused("page-unavailable", "Web page required");
    }
    // Conservatively refuse any tab event during capture, including navigation away and back.
    if (changed) throw new CaptureRefused("capture-changed", "Capture target changed");
    const data = await tabs.captureVisibleTab(target.windowId, { format: "png" });
    const [current] = await tabs.query({ active: true, windowId: target.windowId });
    if (
      changed ||
      current?.id !== target.id ||
      current?.windowId !== target.windowId ||
      current?.url !== target.url
    )
      throw new CaptureRefused("capture-changed", "Capture target changed");
    const prefix = "data:image/png;base64,";
    if (
      !data.startsWith(prefix) ||
      data.length > prefix.length + 4 * Math.ceil((16 * 1024 ** 2) / 3) ||
      !/^[A-Za-z0-9+/]+={0,2}$/u.test(data.slice(prefix.length))
    )
      throw new Error("Invalid capture");
    return data;
  } finally {
    tabs.onActivated.removeListener(invalidate);
    tabs.onUpdated.removeListener(invalidate);
  }
}

/**
 * Wraps a question so that an answer overtaken by a later question does not count: whoever
 * asked gets the answer to the latest question, once it has come.
 */
export function latestAnswer<T>(ask: () => Promise<T>): () => Promise<T> {
  let latest: Promise<T> | null = null;
  return async () => {
    let awaited = ask();
    latest = awaited;
    let answer = await awaited;
    while (latest !== awaited) {
      awaited = latest;
      answer = await awaited;
    }
    return answer;
  };
}
