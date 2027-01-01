interface EventSource {
  addListener(callback: () => void): void;
  removeListener(callback: () => void): void;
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

/** Reads what the browser says of the active tab. Takes no picture and keeps nothing. */
export async function pageState(tabs: Pick<CaptureTabs, "query">): Promise<PageState> {
  const [target] = await tabs.query({ active: true, currentWindow: true });
  const loading = target?.status === "loading";
  if (target?.url === undefined) return loading ? "no-access-loading" : "no-access";
  if (!isWebPage(target.url)) return "not-web";
  return loading ? "loading" : "ready";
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
