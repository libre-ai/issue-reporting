import { expect, test } from "bun:test";
import {
  CaptureRefused,
  type CaptureTabs,
  captureExplicitly,
  latestAnswer,
  pageMayHaveChanged,
  pageState,
} from "./capture";

function fixture() {
  const listeners = new Set<() => void>();
  const windows: number[] = [];
  let queries = 0;
  let changed = false;
  const tabs: CaptureTabs = {
    async query() {
      queries++;
      return [{ id: changed ? 8 : 7, windowId: 3, url: "https://fixture.invalid/" }];
    },
    async captureVisibleTab(windowId) {
      windows.push(windowId);
      return "data:image/png;base64,c3ludGhldGlj";
    },
    onActivated: {
      addListener(fn) {
        listeners.add(fn);
      },
      removeListener(fn) {
        listeners.delete(fn);
      },
    },
    onUpdated: {
      addListener(fn) {
        listeners.add(fn);
      },
      removeListener(fn) {
        listeners.delete(fn);
      },
    },
  };
  return {
    tabs,
    windows,
    listeners,
    queryCount: () => queries,
    change: () => {
      changed = true;
    },
    navigate: () => {
      for (const fn of listeners) fn();
    },
  };
}

test("construction does not collect; explicit capture binds the original window", async () => {
  const f = fixture();
  expect(f.queryCount()).toBe(0);
  expect(await captureExplicitly(f.tabs)).toBe("data:image/png;base64,c3ludGhldGlj");
  expect(f.windows).toEqual([3]);
  expect(f.listeners.size).toBe(0);
});

test("navigation invalidates capture even when URL and tab return to their initial values", async () => {
  const f = fixture();
  f.tabs.captureVisibleTab = async () => {
    f.navigate();
    return "data:image/png;base64,c3ludGhldGlj";
  };
  await expect(captureExplicitly(f.tabs)).rejects.toThrow("Capture target changed");
  expect(f.listeners.size).toBe(0);
});

test("a different active tab is refused", async () => {
  const f = fixture();
  f.tabs.captureVisibleTab = async () => {
    f.change();
    return "data:image/png;base64,c3ludGhldGlj";
  };
  await expect(captureExplicitly(f.tabs)).rejects.toThrow("Capture target changed");
});

test("permission rejection cleans listeners and does not return bytes", async () => {
  const f = fixture();
  f.tabs.captureVisibleTab = async () => {
    throw new Error("Denied");
  };
  await expect(captureExplicitly(f.tabs)).rejects.toThrow("Denied");
  expect(f.listeners.size).toBe(0);
});

test("privileged pages and malformed capture replies are refused", async () => {
  const f = fixture();
  f.tabs.query = async () => [{ id: 7, windowId: 3, url: "chrome://settings/" }];
  await expect(captureExplicitly(f.tabs)).rejects.toThrow("Web page required");
  expect(f.windows).toEqual([]);
  const g = fixture();
  g.tabs.captureVisibleTab = async () => "data:text/html,untrusted";
  await expect(captureExplicitly(g.tabs)).rejects.toThrow("Invalid capture");
});

test("a refusal says whether the page was out of reach or changed, never why in the browser's words", async () => {
  const unreachable = fixture();
  unreachable.tabs.query = async () => [{ id: 7, windowId: 3, status: "loading" }];
  const refused = await captureExplicitly(unreachable.tabs).catch((error: unknown) => error);
  expect(refused).toBeInstanceOf(CaptureRefused);
  expect((refused as CaptureRefused).code).toBe("page-unavailable");
  expect(unreachable.windows).toEqual([]);
  const moved = fixture();
  moved.tabs.captureVisibleTab = async () => {
    moved.navigate();
    return "data:image/png;base64,c3ludGhldGlj";
  };
  const changed = await captureExplicitly(moved.tabs).catch((error: unknown) => error);
  expect((changed as CaptureRefused).code).toBe("capture-changed");
});

test.each([
  [
    "a loaded web page the extension may read",
    { url: "https://fixture.invalid/", status: "complete" },
    "ready",
  ],
  [
    "a web page still loading, already readable",
    { url: "http://fixture.invalid/", status: "loading" },
    "loading",
  ],
  [
    "a page still loading whose address the browser withholds",
    { status: "loading" },
    "no-access-loading",
  ],
  ["a loaded page whose address the browser withholds", { status: "complete" }, "no-access"],
  ["a browser page", { url: "chrome://settings/", status: "complete" }, "not-web"],
  [
    "an extension page",
    { url: "moz-extension://fixture/editor.html", status: "complete" },
    "not-web",
  ],
] as const)("the active tab is %s", async (_label, tab, expected) => {
  const f = fixture();
  f.tabs.query = async () => [{ id: 7, windowId: 3, ...tab }];
  expect(await pageState(f.tabs)).toEqual({ state: expected, tab: 7, window: 3 });
  // Asking takes no picture and leaves no listener behind.
  expect(f.windows).toEqual([]);
  expect(f.listeners.size).toBe(0);
});

test("no active tab is a page out of reach", async () => {
  const f = fixture();
  f.tabs.query = async () => [];
  expect(await pageState(f.tabs)).toEqual({ state: "no-access", tab: null, window: null });
});

test("the page is looked at again only when its own tab starts or ends a load, or gives way", () => {
  const shown = { state: "loading", tab: 7, window: 3 } as const;
  expect(pageMayHaveChanged(shown, { tab: 7, status: "complete" })).toBe(true);
  expect(pageMayHaveChanged(shown, { tab: 7, status: "loading" })).toBe(true);
  // A title or an icon that changes says nothing new about whether the page can be captured.
  expect(pageMayHaveChanged(shown, { tab: 7 })).toBe(false);
  expect(pageMayHaveChanged(shown, { tab: 8, status: "complete" })).toBe(false);
  expect(pageMayHaveChanged(shown, { activatedIn: 3 })).toBe(true);
  expect(pageMayHaveChanged(shown, { activatedIn: 4 })).toBe(false);
});

test("before the first answer, or without a tab, any load or activation is worth a look", () => {
  expect(pageMayHaveChanged(null, { tab: 8, status: "complete" })).toBe(true);
  expect(pageMayHaveChanged(null, { activatedIn: 4 })).toBe(true);
  expect(pageMayHaveChanged(null, { tab: 8 })).toBe(false);
  const none = { state: "no-access", tab: null, window: null } as const;
  expect(pageMayHaveChanged(none, { activatedIn: 4 })).toBe(true);
});

test("an answer overtaken by a later question does not count: every asker gets the latest", async () => {
  const pending: ((value: string) => void)[] = [];
  const ask = latestAnswer(() => new Promise<string>((resolve) => pending.push(resolve)));
  const first = ask();
  const second = ask();
  // The first question is answered last, with what is no longer true.
  pending[1]?.("the page as it is now");
  pending[0]?.("the page as it was");
  expect(await first).toBe("the page as it is now");
  expect(await second).toBe("the page as it is now");
  const third = ask();
  pending[2]?.("later still");
  expect(await third).toBe("later still");
});

test("an answer overtaken while it is awaited gives way to the one asked meanwhile", async () => {
  const pending: ((value: string) => void)[] = [];
  const ask = latestAnswer(() => new Promise<string>((resolve) => pending.push(resolve)));
  const first = ask();
  pending[0]?.("old");
  const second = ask();
  pending[1]?.("new");
  expect(await first).toBe("new");
  expect(await second).toBe("new");
});
