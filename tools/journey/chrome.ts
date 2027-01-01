/** Chrome over the DevTools pipe: the only interface that can load an unpacked extension. */
import { spawn } from "node:child_process";
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";

import { type Driver, type ExtensionRequest, waitFor } from "./driver";
import { FIXTURE_ORIGIN } from "./proxy";

type Message = {
  id?: number;
  method?: string;
  sessionId?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string };
};
interface Target {
  targetId: string;
  type: string;
  url: string;
}

export async function chromeDriver(options: {
  binary: string;
  work: string;
  proxyPort: number;
  env: Record<string, string>;
}): Promise<Driver> {
  const profile = join(options.work, "chrome-profile");
  const downloads = join(options.work, "chrome-downloads");
  await mkdir(downloads, { recursive: true });
  const child = spawn(
    options.binary,
    [
      `--user-data-dir=${profile}`,
      "--remote-debugging-pipe",
      "--enable-unsafe-extension-debugging",
      "--no-first-run",
      "--no-default-browser-check",
      "--password-store=basic",
      // Its bubble would cover the popup in the store screenshots.
      "--disable-features=Translate",
      `--proxy-server=127.0.0.1:${options.proxyPort}`,
      "--proxy-bypass-list=<-loopback>",
      "--window-position=0,0",
      "--window-size=1280,1000",
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], env: options.env },
  );
  const [writer, reader] = [child.stdio[3], child.stdio[4]];
  if (!(writer instanceof Writable) || !(reader instanceof Readable)) throw new Error("No pipe");

  let serial = 0;
  let pending = "";
  const calls = new Map<number, (message: Message) => void>();
  const sessions = new Map<string, Target>();
  const recorded: ExtensionRequest[] = [];
  const dialogs: string[] = [];
  function cdp(method: string, params: Record<string, unknown> = {}, sessionId?: string) {
    const id = ++serial;
    return new Promise<Record<string, unknown>>((done, fail) => {
      const timer = setTimeout(() => fail(new Error(`CDP timeout: ${method}`)), 60000);
      calls.set(id, (message) => {
        clearTimeout(timer);
        if (message.error) fail(new Error(`CDP ${method}: ${message.error.message}`));
        else done(message.result ?? {});
      });
      writer instanceof Writable &&
        writer.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
    });
  }
  async function attached(params: Record<string, unknown>) {
    const sessionId = String(params.sessionId);
    const target = params.targetInfo as Target;
    sessions.set(sessionId, target);
    await cdp("Network.enable", {}, sessionId).catch(() => {});
    if (target.type === "page") await cdp("Page.enable", {}, sessionId).catch(() => {});
    await cdp("Runtime.runIfWaitingForDebugger", {}, sessionId).catch(() => {});
  }
  function received(message: Message) {
    if (message.id !== undefined) {
      calls.get(message.id)?.(message);
      calls.delete(message.id);
      return;
    }
    const params = message.params ?? {};
    if (message.method === "Target.attachedToTarget") void attached(params);
    if (message.method === "Target.targetInfoChanged") {
      const info = params.targetInfo as Target;
      for (const [session, target] of sessions)
        if (target.targetId === info.targetId) sessions.set(session, info);
    }
    if (message.method === "Page.javascriptDialogOpening" && message.sessionId)
      dialogs.push(message.sessionId);
    if (message.method === "Network.requestWillBeSent") {
      const url = (params.request as { url: string }).url;
      const initiator = sessions.get(message.sessionId ?? "")?.url || String(params.documentURL);
      recorded.push({ url, initiator });
    }
  }
  reader.on("data", (chunk: Buffer) => {
    pending += chunk.toString("utf8");
    let end = pending.indexOf("\0");
    while (end >= 0) {
      received(JSON.parse(pending.slice(0, end)) as Message);
      pending = pending.slice(end + 1);
      end = pending.indexOf("\0");
    }
  });
  const targets = async () =>
    (await cdp("Target.getTargets", { filter: [{}] })).targetInfos as Target[];
  const sessionOf = async (targetId: string) => {
    await waitFor(
      async () => [...sessions.values()].some((t) => t.targetId === targetId),
      "target attached",
    );
    return [...sessions].find(([, t]) => t.targetId === targetId)?.[0] ?? "";
  };

  const version = String((await cdp("Browser.getVersion")).product);
  await cdp("Target.setDiscoverTargets", { discover: true });
  await cdp("Target.setAutoAttach", {
    autoAttach: true,
    waitForDebuggerOnStart: true,
    flatten: true,
  });
  await cdp("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });

  let extension = "";
  let fixture = "";
  let popup = "";
  let tab = "";
  const current = () => sessions.has(tab) && tab;
  async function evaluate(expression: string, session = tab): Promise<unknown> {
    const reply = await cdp(
      "Runtime.evaluate",
      { expression, awaitPromise: true, returnByValue: true },
      session,
    );
    if (reply.exceptionDetails) throw new Error(`Evaluation failed: ${expression.slice(0, 80)}`);
    return (reply.result as { value?: unknown }).value;
  }
  async function mouse(type: string, x: number, y: number, session: string, buttons = 1) {
    await cdp(
      "Input.dispatchMouseEvent",
      { type, x, y, button: "left", buttons, clickCount: 1 },
      session,
    );
  }
  async function click(x: number, y: number, session = tab) {
    await mouse("mousePressed", x, y, session);
    await mouse("mouseReleased", x, y, session, 0);
  }
  async function dialogAsked(): Promise<boolean> {
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      if (dialogs.includes(tab)) {
        dialogs.length = 0;
        return true;
      }
      await Bun.sleep(100);
    }
    return false;
  }

  async function popupClick(id: string): Promise<void> {
    const at = (await evaluate(
      `(()=>{const e=document.getElementById('${id}');e.scrollIntoView({block:'center',behavior:'instant'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`,
      popup,
    )) as { x: number; y: number };
    // A click that closes the popup may find its target gone on release.
    await mouse("mousePressed", at.x, at.y, popup);
    await mouse("mouseReleased", at.x, at.y, popup, 0).catch(() => {});
  }

  return {
    browser: "chrome",
    binary: options.binary,
    version: async () => version,
    async install(packageZip) {
      const unpacked = join(options.work, "chrome-unpacked");
      await mkdir(unpacked, { recursive: true });
      const unzip = Bun.spawnSync(["bsdtar", "-xf", packageZip, "-C", unpacked]);
      if (unzip.exitCode !== 0) throw new Error("Package did not unzip");
      extension = String((await cdp("Extensions.loadUnpacked", { path: unpacked })).id);
    },
    async openPage(url) {
      const { targetId } = await cdp("Target.createTarget", { url });
      tab = await sessionOf(String(targetId));
      await cdp("Target.activateTarget", { targetId });
      await waitFor(
        async () =>
          (await evaluate(
            "location.href !== 'about:blank' && document.readyState === 'complete'",
          )) === true,
        "page loaded",
      );
    },
    async chooseFile(id, path) {
      const reply = await cdp(
        "Runtime.evaluate",
        { expression: `document.getElementById('${id}')` },
        tab,
      );
      const { objectId } = reply.result as { objectId: string };
      await cdp("DOM.setFileInputFiles", { files: [path], objectId }, tab);
    },
    async openFixture() {
      const { targetId } = await cdp("Target.createTarget", { url: `${FIXTURE_ORIGIN}/` });
      fixture = String(targetId);
      tab = await sessionOf(fixture);
      await waitFor(
        async () =>
          (await evaluate(
            "location.hostname === 'fixture.test' && document.readyState === 'complete'",
          )) === true,
        "fixture loaded",
      );
      // Chrome gives the extension access to a tab only when its icon is clicked on a page
      // that has displayed something or finished loading, as the browser sees it. The page
      // above says it is loaded slightly before the browser does: ask the browser itself,
      // through the extension's background, which sees the state of tabs and nothing else.
      if (extension === "") return;
      const background = (await targets()).find(
        (t) =>
          t.type === "service_worker" && t.url === `chrome-extension://${extension}/background.js`,
      );
      if (!background) throw new Error("No running background to ask whether the tab has loaded");
      const worker = await sessionOf(background.targetId);
      await waitFor(
        async () =>
          (await evaluate(
            "chrome.tabs.query({ active: true }).then((tabs) => tabs.length > 0 && tabs.every((tab) => tab.status === 'complete'))",
            worker,
          )) === true,
        "the tab in front loaded, as the browser reports it",
      );
    },
    async startLoading(url) {
      tab = await sessionOf(fixture);
      await cdp("Target.activateTarget", { targetId: fixture });
      await cdp("Page.navigate", { url }, tab);
      await waitFor(
        async () => (await evaluate(`location.href === ${JSON.stringify(url)}`)) === true,
        "address of the loading page",
      );
    },
    async closeFixture() {
      await cdp("Target.closeTarget", { targetId: fixture });
    },
    async openPopup() {
      await cdp("Target.activateTarget", { targetId: fixture });
      const listed = await targets();
      const shown = listed.find((t) => t.targetId === fixture)?.url;
      const tabTarget = listed.find((t) => t.type === "tab" && t.url === shown);
      await cdp("Extensions.triggerAction", {
        id: extension,
        targetId: tabTarget?.targetId ?? fixture,
      });
      let id = "";
      await waitFor(async () => {
        id =
          (await targets()).find((t) => t.url === `chrome-extension://${extension}/popup.html`)
            ?.targetId ?? "";
        return id !== "";
      }, "popup");
      popup = await sessionOf(id);
      // The popup shows nothing until the background says whether the person agreed.
      await waitFor(
        async () =>
          (await evaluate(
            "document.getElementById('consent')?.hidden === false || document.getElementById('actions')?.hidden === false",
            popup,
          )) === true,
        "popup loaded",
      );
    },
    popupEvaluate: (expression) => evaluate(expression, popup),
    popupClick,
    editorIsOpen: async () => (await targets()).some((t) => t.url.includes("/editor.html")),
    reviewTabs: async () => (await targets()).filter((t) => t.url.includes("/editor.html")).length,
    async selectReviewTab() {
      const editor = (await targets()).find((t) => t.url.includes("/editor.html"));
      if (!editor) throw new Error("No review tab");
      tab = await sessionOf(editor.targetId);
      await cdp("Target.activateTarget", { targetId: editor.targetId });
    },
    async captureFromPopup() {
      const known = new Set((await targets()).map((t) => t.targetId));
      await popupClick("capture");
      let id = "";
      await waitFor(async () => {
        id =
          (await targets()).find((t) => !known.has(t.targetId) && t.url.includes("/editor.html"))
            ?.targetId ?? "";
        return id !== "";
      }, "review tab");
      tab = await sessionOf(id);
      await cdp("Target.activateTarget", { targetId: id });
    },
    evaluate: (expression) => evaluate(expression),
    click: (x, y) => click(x, y),
    async drag(from, to) {
      await mouse("mousePressed", from.x, from.y, tab);
      for (let step = 1; step <= 10; step++)
        await mouse(
          "mouseMoved",
          from.x + ((to.x - from.x) * step) / 10,
          from.y + ((to.y - from.y) * step) / 10,
          tab,
        );
      await mouse("mouseReleased", to.x, to.y, tab, 0);
    },
    async type(text) {
      await cdp("Input.insertText", { text }, tab);
    },
    async leaveAndStay(how) {
      dialogs.length = 0;
      const session = current() || tab;
      if (how === "reload") await cdp("Page.reload", {}, session).catch(() => {});
      else void cdp("Page.close", {}, session).catch(() => {});
      const asked = await dialogAsked();
      if (asked) await cdp("Page.handleJavaScriptDialog", { accept: false }, session);
      return asked;
    },
    async reload() {
      dialogs.length = 0;
      await cdp("Page.reload", {}, tab);
      const asked = await dialogAsked();
      if (asked) await cdp("Page.handleJavaScriptDialog", { accept: true }, tab);
      return asked;
    },
    async closeTab() {
      const known = new Set((await targets()).map((t) => t.targetId));
      await cdp("Page.close", {}, tab);
      const deadline = Date.now() + 6000;
      while (Date.now() < deadline) {
        const next = (await targets()).find(
          (t) => !known.has(t.targetId) && t.url.includes("/editor.html"),
        );
        if (next) {
          tab = await sessionOf(next.targetId);
          await cdp("Target.activateTarget", { targetId: next.targetId });
          return true;
        }
        await Bun.sleep(150);
      }
      return false;
    },
    async uninstall() {
      const storage = join(profile, "Default/IndexedDB");
      const owned = async () =>
        (await readdir(storage).catch(() => [])).filter((name) => name.includes(extension));
      if ((await owned()).length === 0) throw new Error("No draft storage found before removal");
      await cdp("Extensions.uninstall", { id: extension });
      await waitFor(async () => (await owned()).length === 0, "draft storage removed");
      const { targetId } = await cdp("Target.createTarget", { url: "chrome://extensions" });
      await cdp("Target.activateTarget", { targetId });
      await Bun.sleep(1500);
      return "extension removed; its IndexedDB directory is gone from the profile";
    },
    requests: async () => recorded,
    async close() {
      const exited = new Promise<void>((done) => child.once("exit", () => done()));
      await cdp("Browser.close").catch(() => {});
      const force = setTimeout(() => child.kill("SIGKILL"), 10000);
      if (child.exitCode === null && child.signalCode === null) await exited;
      clearTimeout(force);
    },
  };
}
