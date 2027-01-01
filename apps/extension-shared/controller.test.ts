import { expect, spyOn, test } from "bun:test";
import { createController, type ExtensionApi, type Privacy } from "./controller";

function privacy(agreed = true) {
  const log: string[] = [];
  const state = { agreed, eraseFails: false };
  const fake: Privacy = {
    granted: async () => state.agreed,
    grant: async () => {
      state.agreed = true;
    },
    revoke: async () => {
      state.agreed = false;
      log.push("revoke");
    },
    announceWithdrawal: () => log.push("announce"),
    eraseDrafts: async () => {
      if (state.eraseFails) throw new Error("storage");
      log.push("erase");
    },
  };
  return { fake, state, log };
}

test("only the extension popup can request capture; the editor consumes its nonce once", async () => {
  let captures = 0;
  let opened = "";
  let now = 0;
  const api: ExtensionApi = {
    runtime: { id: "fixture-extension", getURL: (path) => `chrome-extension://fixture/${path}` },
    tabs: {
      query: async () => [{ id: 1, windowId: 2, url: "https://fixture.invalid/" }],
      captureVisibleTab: async () => {
        captures++;
        return "data:image/png;base64,c3ludGhldGlj";
      },
      create: async ({ url }) => {
        opened = url;
      },
      onActivated: { addListener() {}, removeListener() {} },
      onUpdated: { addListener() {}, removeListener() {} },
    },
  };
  const handle = createController(
    api,
    privacy().fake,
    () => now,
    () => "test-nonce",
  );
  const popup = { id: api.runtime.id, url: api.runtime.getURL("popup.html") };
  const editor = { id: api.runtime.id, url: api.runtime.getURL("editor.html") };
  expect(captures).toBe(0);
  expect(
    await handle({ kind: "capture" }, { id: "page", url: "https://fixture.invalid/" }),
  ).toEqual({ ok: false, error: "not-authorized" });
  expect(await handle({ kind: "capture" }, editor)).toEqual({ ok: false, error: "not-authorized" });
  expect(captures).toBe(0);
  expect(await handle({ kind: "capture" }, popup)).toEqual({ ok: true });
  expect(opened).toBe(`${api.runtime.getURL("editor.html")}#test-nonce`);
  expect(await handle({ kind: "consume", nonce: "test-nonce" }, editor)).toEqual({
    ok: true,
    data: "data:image/png;base64,c3ludGhldGlj",
  });
  expect(await handle({ kind: "consume", nonce: "test-nonce" }, editor)).toEqual({
    ok: false,
    error: "capture-expired",
  });
  await handle({ kind: "capture" }, popup);
  now = 61_000;
  expect(await handle({ kind: "consume", nonce: "test-nonce" }, editor)).toEqual({
    ok: false,
    error: "capture-expired",
  });
  expect(await handle({ kind: "open" }, popup)).toEqual({ ok: true });
  expect(opened).toBe(api.runtime.getURL("editor.html"));
});

test("a closed reply protocol refuses unknown fields and never returns provider error text", async () => {
  const api: ExtensionApi = {
    runtime: { id: "test", getURL: (path) => `moz-extension://fixture/${path}` },
    tabs: {
      query: async () => {
        throw new Error("sensitive diagnostic");
      },
      captureVisibleTab: async () => "",
      create: async () => {},
      onActivated: { addListener() {}, removeListener() {} },
      onUpdated: { addListener() {}, removeListener() {} },
    },
  };
  const handle = createController(api, privacy().fake);
  const sender = { id: "test", url: api.runtime.getURL("popup.html") };
  expect(await handle({ kind: "capture", unexpected: true }, sender)).toEqual({
    ok: false,
    error: "invalid-message",
  });
  expect(await handle({ kind: "capture" }, sender)).toEqual({
    ok: false,
    error: "capture-unavailable",
  });
});

test("capture uses an opaque nonce and timer expiry clears its one-shot buffer", async () => {
  let timer: (() => void) | undefined;
  let opened = "";
  const timeout = spyOn(globalThis, "setTimeout").mockImplementation(((callback: () => void) => {
    timer = callback;
    return 0;
  }) as unknown as typeof setTimeout);
  try {
    const api: ExtensionApi = {
      runtime: { id: "synthetic", getURL: (path) => `chrome-extension://synthetic/${path}` },
      tabs: {
        query: async () => [{ id: 1, windowId: 2, url: "https://fixture.invalid/" }],
        captureVisibleTab: async () => "data:image/png;base64,c3ludGhldGlj",
        create: async ({ url }) => {
          opened = url;
        },
        onActivated: { addListener() {}, removeListener() {} },
        onUpdated: { addListener() {}, removeListener() {} },
      },
    };
    const handle = createController(api, privacy().fake);
    expect(
      await handle({ kind: "capture" }, { id: "synthetic", url: api.runtime.getURL("popup.html") }),
    ).toEqual({ ok: true });
    const nonce = new URL(opened).hash.slice(1);
    expect(nonce).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    if (!timer) throw new Error("Missing expiry timer");
    timer();
    expect(
      await handle(
        { kind: "consume", nonce },
        { id: "synthetic", url: api.runtime.getURL("editor.html") },
      ),
    ).toEqual({ ok: false, error: "capture-expired" });
  } finally {
    timeout.mockRestore();
  }
});

function held(agreed = true) {
  const opened: string[] = [];
  let removed: (tabId: number) => void = () => {};
  let now = 0;
  let serial = 0;
  const api: ExtensionApi = {
    runtime: { id: "held", getURL: (path) => `chrome-extension://held/${path}` },
    tabs: {
      query: async () => [{ id: 1, windowId: 2, url: "https://fixture.invalid/" }],
      captureVisibleTab: async () => "data:image/png;base64,c3ludGhldGlj",
      create: async ({ url }) => {
        opened.push(url);
      },
      onActivated: { addListener() {}, removeListener() {} },
      onUpdated: { addListener() {}, removeListener() {} },
      onRemoved: {
        addListener(callback) {
          removed = callback;
        },
      },
    },
  };
  const consent = privacy(agreed);
  const handle = createController(
    api,
    consent.fake,
    () => now,
    () => `nonce-${++serial}`,
  );
  const popup = { id: "held", url: api.runtime.getURL("popup.html") };
  const editor = (tab: number) => ({
    id: "held",
    url: api.runtime.getURL("editor.html"),
    tab: { id: tab },
  });
  const data = "data:image/png;base64,c3ludGhldGlj";
  return {
    api,
    consent,
    opened,
    handle,
    popup,
    editor,
    data,
    close: (tab: number) => removed(tab),
    later: (ms: number) => {
      now += ms;
    },
  };
}

test("an untouched review tab gets its capture back after a reload, long after the handoff", async () => {
  const { handle, popup, editor, data, later } = held();
  await handle({ kind: "capture" }, popup);
  expect(await handle({ kind: "consume", nonce: "nonce-1" }, editor(7))).toEqual({
    ok: true,
    data,
    reopened: false,
  });
  later(600_000);
  expect(await handle({ kind: "consume", nonce: "nonce-1" }, editor(7))).toEqual({
    ok: true,
    data,
    reopened: false,
  });
  expect(await handle({ kind: "consume", nonce: "nonce-1" }, editor(8))).toEqual({
    ok: false,
    error: "capture-expired",
  });
});

test("closing an untouched tab reopens it once; closing again abandons the capture", async () => {
  const { handle, popup, editor, data, close, opened } = held();
  await handle({ kind: "capture" }, popup);
  await handle({ kind: "consume", nonce: "nonce-1" }, editor(7));
  close(7);
  expect(opened).toEqual([
    "chrome-extension://held/editor.html#nonce-1",
    "chrome-extension://held/editor.html#nonce-1",
  ]);
  expect(await handle({ kind: "consume", nonce: "nonce-1" }, editor(9))).toEqual({
    ok: true,
    data,
    reopened: true,
  });
  close(9);
  expect(opened).toHaveLength(2);
  expect(await handle({ kind: "consume", nonce: "nonce-1" }, editor(10))).toEqual({
    ok: false,
    error: "capture-expired",
  });
});

test("once the person has touched the tab, the capture is released and nothing reopens", async () => {
  const { handle, popup, editor, close, opened } = held();
  await handle({ kind: "capture" }, popup);
  await handle({ kind: "consume", nonce: "nonce-1" }, editor(7));
  expect(await handle({ kind: "release", nonce: "nonce-1" }, editor(8))).toEqual({
    ok: false,
    error: "capture-expired",
  });
  expect(await handle({ kind: "release", nonce: "nonce-1" }, editor(7))).toEqual({ ok: true });
  close(7);
  expect(opened).toHaveLength(1);
  expect(await handle({ kind: "consume", nonce: "nonce-1" }, editor(7))).toEqual({
    ok: false,
    error: "capture-expired",
  });
});

test("a second capture does not take away the first untouched one", async () => {
  const { handle, popup, editor, data } = held();
  await handle({ kind: "capture" }, popup);
  await handle({ kind: "consume", nonce: "nonce-1" }, editor(7));
  await handle({ kind: "capture" }, popup);
  await handle({ kind: "consume", nonce: "nonce-2" }, editor(8));
  expect(await handle({ kind: "consume", nonce: "nonce-1" }, editor(7))).toEqual({
    ok: true,
    data,
    reopened: false,
  });
});

test("the background stays awake only while a capture is held, and forgets one it cannot reopen", async () => {
  let tick: (() => void) | undefined;
  let cleared = 0;
  let pings = 0;
  let removed: (tabId: number) => void = () => {};
  let failing = false;
  const interval = spyOn(globalThis, "setInterval").mockImplementation(((callback: () => void) => {
    tick = callback;
    return 0;
  }) as unknown as typeof setInterval);
  const clear = spyOn(globalThis, "clearInterval").mockImplementation((() => {
    cleared++;
  }) as typeof clearInterval);
  try {
    const api: ExtensionApi = {
      runtime: {
        id: "awake",
        getURL: (path) => `chrome-extension://awake/${path}`,
        getPlatformInfo: () => pings++,
      },
      tabs: {
        query: async () => [{ id: 1, windowId: 2, url: "https://fixture.invalid/" }],
        captureVisibleTab: async () => "data:image/png;base64,c3ludGhldGlj",
        create: async () => {
          if (failing) throw new Error("no window");
        },
        onActivated: { addListener() {}, removeListener() {} },
        onUpdated: { addListener() {}, removeListener() {} },
        onRemoved: {
          addListener(callback) {
            removed = callback;
          },
        },
      },
    };
    const handle = createController(
      api,
      privacy().fake,
      () => 0,
      () => "nonce",
    );
    await handle({ kind: "capture" }, { id: "awake", url: api.runtime.getURL("popup.html") });
    tick?.();
    expect(pings).toBe(1);
    const editor = { id: "awake", url: api.runtime.getURL("editor.html"), tab: { id: 3 } };
    await handle({ kind: "consume", nonce: "nonce" }, editor);
    failing = true;
    removed(3);
    await Bun.sleep(0);
    expect(cleared).toBe(1);
    expect(await handle({ kind: "consume", nonce: "nonce" }, editor)).toEqual({
      ok: false,
      error: "capture-expired",
    });
  } finally {
    interval.mockRestore();
    clear.mockRestore();
  }
});

test("without agreement nothing is captured or opened; agreeing is a separate action", async () => {
  const { handle, popup, opened, consent, api } = held(false);
  const capture = spyOn(api.tabs, "captureVisibleTab");
  expect(await handle({ kind: "state" }, popup)).toEqual({ ok: true, consented: false });
  for (const kind of ["capture", "open"])
    expect(await handle({ kind }, popup)).toEqual({ ok: false, error: "consent-required" });
  expect(capture).not.toHaveBeenCalled();
  expect(opened).toEqual([]);
  expect(await handle({ kind: "agree" }, popup)).toEqual({ ok: true, consented: true });
  expect(capture).not.toHaveBeenCalled();
  expect(consent.state.agreed).toBe(true);
  expect(await handle({ kind: "capture" }, popup)).toEqual({ ok: true });
});

test("only the popup can give or withdraw the agreement", async () => {
  const { handle, editor, consent } = held(false);
  for (const kind of ["agree", "withdraw", "state"])
    expect(await handle({ kind }, editor(7))).toEqual({ ok: false, error: "not-authorized" });
  expect(consent.state.agreed).toBe(false);
});

test("withdrawing forgets held captures, warns open pages, then erases the drafts", async () => {
  const { handle, popup, editor, close, opened, consent } = held();
  await handle({ kind: "capture" }, popup);
  await handle({ kind: "consume", nonce: "nonce-1" }, editor(7));
  expect(await handle({ kind: "withdraw" }, popup)).toEqual({ ok: true, consented: false });
  expect(consent.log).toEqual(["revoke", "announce", "erase"]);
  close(7);
  expect(opened).toHaveLength(1);
  // Agreeing again does not bring the capture back: it was forgotten.
  await handle({ kind: "agree" }, popup);
  expect(await handle({ kind: "consume", nonce: "nonce-1" }, editor(7))).toEqual({
    ok: false,
    error: "capture-expired",
  });
});

test("drafts that cannot be erased are reported and the agreement stays", async () => {
  const { handle, popup, consent } = held();
  consent.state.eraseFails = true;
  expect(await handle({ kind: "withdraw" }, popup)).toEqual({
    ok: false,
    error: "drafts-not-erased",
  });
  expect(consent.state.agreed).toBe(true);
});

test("an agreement withdrawn while a capture is being taken keeps nothing", async () => {
  const { handle, popup, opened, consent, api, data } = held();
  api.tabs.captureVisibleTab = async () => {
    consent.state.agreed = false;
    return data;
  };
  expect(await handle({ kind: "capture" }, popup)).toEqual({
    ok: false,
    error: "consent-required",
  });
  expect(opened).toEqual([]);
});

function pageApi(tab: { url?: string; status?: string }) {
  let captures = 0;
  const listeners = new Set<() => void>();
  const api: ExtensionApi = {
    runtime: { id: "test", getURL: (path) => `chrome-extension://fixture/${path}` },
    tabs: {
      query: async () => [{ id: 1, windowId: 2, ...tab }],
      captureVisibleTab: async () => {
        captures++;
        for (const listener of listeners) listener();
        return "data:image/png;base64,c3ludGhldGlj";
      },
      create: async () => {},
      onActivated: { addListener() {}, removeListener() {} },
      onUpdated: {
        addListener: (listener) => listeners.add(listener),
        removeListener: (listener) => listeners.delete(listener),
      },
    },
  };
  const popup = { id: api.runtime.id, url: api.runtime.getURL("popup.html") };
  const editor = { id: api.runtime.id, url: api.runtime.getURL("editor.html") };
  return { api, popup, editor, captures: () => captures };
}

test("the popup is told whether the page can be captured, without a picture being taken", async () => {
  const loading = pageApi({ status: "loading" });
  const handle = createController(loading.api, privacy().fake);
  expect(await handle({ kind: "page" }, loading.popup)).toEqual({
    ok: true,
    page: "no-access-loading",
    tab: 1,
    window: 2,
  });
  expect(loading.captures()).toBe(0);
  // What the browser says when it fails stays in the background.
  loading.api.tabs.query = async () => {
    throw new Error("sensitive diagnostic");
  };
  expect(await handle({ kind: "page" }, loading.popup)).toEqual({
    ok: false,
    error: "capture-unavailable",
  });
  // Only the popup may ask, and only once the person has agreed.
  expect(await handle({ kind: "page" }, loading.editor)).toEqual({
    ok: false,
    error: "not-authorized",
  });
  expect(
    await createController(loading.api, privacy(false).fake)({ kind: "page" }, loading.popup),
  ).toEqual({ ok: false, error: "consent-required" });
});

test("a capture refused because the page is out of reach says so, and keeps nothing", async () => {
  const loading = pageApi({ status: "loading" });
  const handle = createController(loading.api, privacy().fake);
  expect(await handle({ kind: "capture" }, loading.popup)).toEqual({
    ok: false,
    error: "page-unavailable",
  });
  expect(loading.captures()).toBe(0);
});

test("a capture refused because a tab changed meanwhile says so, and keeps nothing", async () => {
  const moving = pageApi({ url: "https://fixture.invalid/", status: "loading" });
  const handle = createController(
    moving.api,
    privacy().fake,
    () => 0,
    () => "kept-nonce",
  );
  expect(await handle({ kind: "capture" }, moving.popup)).toEqual({
    ok: false,
    error: "capture-changed",
  });
  expect(moving.captures()).toBe(1);
  expect(await handle({ kind: "consume", nonce: "kept-nonce" }, moving.editor)).toEqual({
    ok: false,
    error: "capture-expired",
  });
});

test("an agreement withdrawn while the page is being looked at gets no answer about it", async () => {
  const consent = privacy();
  const slow = pageApi({ url: "https://fixture.invalid/", status: "complete" });
  const found = await slow.api.tabs.query({ active: true, currentWindow: true });
  slow.api.tabs.query = async () => {
    // The person withdraws in another window while the browser is answering.
    consent.state.agreed = false;
    return found;
  };
  const handle = createController(slow.api, consent.fake);
  expect(await handle({ kind: "page" }, slow.popup)).toEqual({
    ok: false,
    error: "consent-required",
  });
});

test("the popup learns which tab its notice is about, and nothing else of it", async () => {
  const ready = pageApi({ url: "https://fixture.invalid/", status: "complete" });
  const handle = createController(ready.api, privacy().fake);
  expect(await handle({ kind: "page" }, ready.popup)).toEqual({
    ok: true,
    page: "ready",
    tab: 1,
    window: 2,
  });
});

test.each(["capture", "open"] as const)(
  "an agreement withdrawn while the review tab opens closes it: %s",
  async (kind) => {
    const consent = privacy();
    const page = pageApi({ url: "https://fixture.invalid/", status: "complete" });
    const closed: number[] = [];
    let opened = 0;
    page.api.tabs.create = async () => {
      opened++;
      // The person withdraws in another window while the browser opens the tab.
      consent.state.agreed = false;
      return { id: 41 };
    };
    page.api.tabs.captureVisibleTab = async () => "data:image/png;base64,c3ludGhldGlj";
    page.api.tabs.remove = async (tab) => {
      closed.push(tab);
    };
    const handle = createController(
      page.api,
      consent.fake,
      () => 0,
      () => "withdrawn-nonce",
    );
    expect(await handle({ kind }, page.popup)).toEqual({ ok: false, error: "consent-required" });
    expect(closed).toEqual([41]);
    // Closing it must not bring it back, and nothing stays held for a later agreement.
    expect(opened).toBe(1);
    consent.state.agreed = true;
    expect(await handle({ kind: "consume", nonce: "withdrawn-nonce" }, page.editor)).toEqual({
      ok: false,
      error: "capture-expired",
    });
  },
);

test("a tab that cannot be closed does not change the answer to a withdrawn agreement", async () => {
  for (const kind of ["capture", "open"]) {
    const { fake, state } = privacy();
    const api: ExtensionApi = {
      runtime: { id: "test", getURL: (path) => `moz-extension://fixture/${path}` },
      tabs: {
        query: async () => [{ id: 1, windowId: 2, url: "https://fixture.invalid/" }],
        captureVisibleTab: async () => "data:image/png;base64,c3ludGhldGlj",
        create: async () => {
          state.agreed = false;
          return { id: 41 };
        },
        remove: async () => {
          throw new Error("cannot close");
        },
        onActivated: { addListener() {}, removeListener() {} },
        onUpdated: { addListener() {}, removeListener() {} },
      },
    };
    const handle = createController(api, fake);
    const popup = { id: api.runtime.id, url: api.runtime.getURL("popup.html") };
    expect(await handle({ kind }, popup)).toEqual({ ok: false, error: "consent-required" });
  }
});
