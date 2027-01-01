/** Firefox over geckodriver. Browser UI is reached through Marionette's chrome context. */
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";

import { clickInPopup, popupRdp } from "../browser-check/popup-rdp";
import { type Driver, type ExtensionRequest, waitFor } from "./driver";
import { FIXTURE_ORIGIN } from "./proxy";

const ADDON = "issue-reporting@libre-ai";
const ELEMENT = "element-6066-11e4-a52e-4f735466cecf";

export async function firefoxDriver(options: {
  binary: string;
  geckodriver: string;
  work: string;
  proxyPort: number;
  env: Record<string, string>;
}): Promise<Driver> {
  const downloads = join(options.work, "firefox-downloads");
  const profiles = join(options.work, "firefox-profiles");
  await mkdir(downloads, { recursive: true });
  await mkdir(profiles, { recursive: true });
  const reservation = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const port = reservation.port;
  await reservation.stop(true);
  const server = Bun.spawn(
    [
      options.geckodriver,
      "--host",
      "127.0.0.1",
      "--port",
      String(port),
      "--allow-system-access",
      "--profile-root",
      profiles,
    ],
    { stdout: "ignore", stderr: "ignore", env: options.env },
  );
  let session = "";
  async function request(method: string, path: string, body?: unknown): Promise<unknown> {
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(90000),
    });
    const data = (await response.json()) as { value: unknown };
    if (!response.ok) throw new Error(`WebDriver ${path}: ${JSON.stringify(data.value)}`);
    return data.value;
  }
  const command = (method: string, path: string, body?: unknown) =>
    request(method, `/session/${session}${path}`, body);
  const script = (source: string, args: unknown[] = []) =>
    command("POST", "/execute/sync", { script: source, args });
  async function inChrome<T>(work: () => Promise<T>): Promise<T> {
    await command("POST", "/moz/context", { context: "chrome" });
    try {
      return await work();
    } finally {
      await command("POST", "/moz/context", { context: "content" });
    }
  }
  const handles = async () => (await command("GET", "/window/handles")) as string[];

  await waitFor(async () => !!(await request("GET", "/status")), "geckodriver");
  const proxy = `127.0.0.1:${options.proxyPort}`;
  const started = (await request("POST", "/session", {
    capabilities: {
      alwaysMatch: {
        browserName: "firefox",
        webSocketUrl: true,
        unhandledPromptBehavior: { default: "ignore", beforeUnload: "ignore" },
        proxy: { proxyType: "manual", httpProxy: proxy, sslProxy: proxy, noProxy: [] },
        "moz:firefoxOptions": {
          binary: options.binary,
          args: ["-width", "1280", "-height", "1000"],
          prefs: {
            "network.proxy.allow_hijacking_localhost": true,
            // Automation turns close confirmations off; a person has them on.
            "dom.disable_beforeunload": false,
            // So that the disk search sees what session restore keeps.
            "browser.sessionstore.interval": 1000,
            "browser.download.folderList": 2,
            "browser.download.dir": downloads,
            "browser.helperApps.neverAsk.saveToDisk": "application/zip",
          },
        },
      },
    },
  })) as { sessionId: string; capabilities: Record<string, string> };
  session = started.sessionId;
  const version = `Firefox ${started.capabilities.browserVersion}`;
  const profile = started.capabilities["moz:profile"] ?? "";
  await inChrome(() =>
    script(`
      window.journeyRequests = [];
      Services.obs.addObserver((subject) => {
        const channel = subject.QueryInterface(Ci.nsIHttpChannel);
        const principal = channel.loadInfo.triggeringPrincipal;
        window.journeyRequests.push({ url: channel.URI.spec,
          initiator: principal.isSystemPrincipal ? "browser" : principal.origin });
      }, "http-on-modify-request");
    `),
  );
  let fixture = "";
  async function actions(steps: unknown[]) {
    await command("POST", "/actions", {
      actions: [
        { type: "pointer", id: "mouse", parameters: { pointerType: "mouse" }, actions: steps },
      ],
    });
    await command("DELETE", "/actions");
  }
  const move = (p: { x: number; y: number }, duration = 0) => ({
    type: "pointerMove",
    x: Math.round(p.x),
    y: Math.round(p.y),
    duration,
  });
  async function alertOpen(): Promise<boolean> {
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      try {
        await command("GET", "/alert/text");
        return true;
      } catch {
        await Bun.sleep(150);
      }
    }
    return false;
  }
  async function inPopup(expression: string): Promise<unknown> {
    const reply = (await inChrome(() =>
      command("POST", "/execute/async", { script: popupRdp(expression), args: [] }),
    )) as { value?: unknown; error?: string };
    if (reply.error) throw new Error(reply.error);
    return reply.value;
  }
  async function uuid(): Promise<string> {
    return (await inChrome(() =>
      script(
        `return JSON.parse(Services.prefs.getStringPref("extensions.webextensions.uuids"))[${JSON.stringify(ADDON)}];`,
      ),
    )) as string;
  }

  async function popupClick(id: string): Promise<void> {
    // A click that closes the popup may destroy the channel before it answers.
    await inPopup(clickInPopup(id)).catch(() => {});
    await Bun.sleep(400);
  }

  return {
    browser: "firefox",
    binary: options.binary,
    version: async () => version,
    async install(packageZip) {
      const id = await command("POST", "/moz/addon/install", { path: packageZip, temporary: true });
      if (id !== ADDON) throw new Error(`Unexpected add-on ${String(id)}`);
    },
    async openPage(url) {
      await command("POST", "/url", { url });
    },
    async chooseFile(id, path) {
      const element = (await command("POST", "/element", {
        using: "css selector",
        value: `#${id}`,
      })) as Record<string, string>;
      await command("POST", `/element/${element[ELEMENT]}/value`, { text: path });
    },
    async openFixture() {
      const open = await handles();
      if (fixture === "") fixture = open[0] ?? "";
      if (open.includes(fixture)) await command("POST", "/window", { handle: fixture });
      else {
        // The fixture tab was closed: the person opens a new one.
        await command("POST", "/window", { handle: open[0] ?? "" });
        fixture = ((await command("POST", "/window/new", { type: "tab" })) as { handle: string })
          .handle;
        await command("POST", "/window", { handle: fixture });
      }
      await command("POST", "/url", { url: `${FIXTURE_ORIGIN}/` });
    },
    async startLoading(url) {
      await command("POST", "/window", { handle: fixture });
      // WebDriver navigation returns only once the page has loaded: the tab is sent there
      // from the browser itself.
      await inChrome(async () => {
        await script(
          "gBrowser.selectedBrowser.fixupAndLoadURIString(arguments[0], { triggeringPrincipal: Services.scriptSecurityManager.getSystemPrincipal() });",
          [url],
        );
        await waitFor(
          async () =>
            (await script("return gBrowser.selectedBrowser.currentURI.spec === arguments[0];", [
              url,
            ])) === true,
          "address of the loading page",
        );
      });
    },
    async closeFixture() {
      await command("POST", "/window", { handle: fixture });
      await inChrome(() => script("gBrowser.removeTab(gBrowser.selectedTab);"));
    },
    async openPopup() {
      await command("POST", "/window", { handle: fixture });
      await inChrome(async () => {
        await script("document.getElementById('unified-extensions-button').click();");
        const button = `[data-extensionid="${ADDON}"] .unified-extensions-item-action-button`;
        await waitFor(
          async () => (await script(`return !!document.querySelector('${button}');`)) === true,
          "extension menu",
        );
        await script(`document.querySelector('${button}').click();`);
        await waitFor(
          async () =>
            (await script(
              "const b=document.querySelector('browser[webextension-view-type=popup]');return !!b && b.currentURI.spec.endsWith('/popup.html') && b.closest('panel')?.state==='open';",
            )) === true,
          "popup",
        );
      });
      await Bun.sleep(700);
      // The popup shows nothing until the background says whether the person agreed.
      await waitFor(
        async () =>
          (await inPopup(
            "!document.getElementById('consent').hidden || !document.getElementById('actions').hidden",
          )) === true,
        "popup loaded",
      );
    },
    popupEvaluate: inPopup,
    popupClick,
    editorIsOpen: async () => (await handles()).length > 1,
    // Every tab but the fixture is a review tab: the journey opens nothing else.
    reviewTabs: async () => (await handles()).filter((handle) => handle !== fixture).length,
    async selectReviewTab() {
      const editor = (await handles()).filter((handle) => handle !== fixture).at(-1);
      if (!editor) throw new Error("No review tab");
      await command("POST", "/window", { handle: editor });
    },
    async captureFromPopup() {
      const known = new Set(await handles());
      await popupClick("capture");
      await waitFor(async () => (await handles()).some((h) => !known.has(h)), "review tab");
      const editor = (await handles()).find((handle) => !known.has(handle)) ?? "";
      await command("POST", "/window", { handle: editor });
    },
    evaluate: async (expression) => {
      const result = (await command("POST", "/execute/async", {
        script: `const done=arguments[arguments.length-1];Promise.resolve(${expression}).then(value=>done({value}),error=>done({error:String(error)}));`,
        args: [],
      })) as { value?: unknown; error?: string };
      if (result.error) throw new Error(result.error);
      return result.value;
    },
    click: (x, y) =>
      actions([
        move({ x, y }),
        { type: "pointerDown", button: 0 },
        { type: "pointerUp", button: 0 },
      ]),
    drag: (from, to) =>
      actions([
        move(from),
        { type: "pointerDown", button: 0 },
        move(to, 400),
        { type: "pointerUp", button: 0 },
      ]),
    async type(text) {
      const element = (await command("GET", "/element/active")) as Record<string, string>;
      await command("POST", `/element/${element[ELEMENT]}/value`, { text });
    },
    async leaveAndStay(how) {
      if (how === "reload") await script("setTimeout(() => location.reload(), 50);");
      else
        await inChrome(() =>
          script("setTimeout(() => gBrowser.removeTab(gBrowser.selectedTab), 50);"),
        );
      const asked = await alertOpen();
      if (asked) await command("POST", "/alert/dismiss", {});
      await Bun.sleep(500);
      return asked;
    },
    async reload() {
      await command("POST", "/refresh", {});
      const asked = await alertOpen();
      if (asked) await command("POST", "/alert/accept", {});
      return asked;
    },
    async closeTab() {
      const known = new Set(await handles());
      await inChrome(() => script("gBrowser.removeTab(gBrowser.selectedTab);"));
      const deadline = Date.now() + 6000;
      while (Date.now() < deadline) {
        const next = (await handles()).find((handle) => !known.has(handle));
        if (next) {
          await command("POST", "/window", { handle: next });
          return true;
        }
        await Bun.sleep(150);
      }
      await command("POST", "/window", { handle: fixture });
      return false;
    },
    async uninstall() {
      const storage = join(profile, "storage/default");
      const prefix = `moz-extension+++${await uuid()}`;
      const owned = async () =>
        (await readdir(storage).catch(() => [])).filter((name) => name.startsWith(prefix));
      if ((await owned()).length === 0) throw new Error("No draft storage found before removal");
      await command("POST", "/moz/addon/uninstall", { id: ADDON });
      await waitFor(async () => (await owned()).length === 0, "draft storage removed");
      await command("POST", "/window", { handle: fixture });
      await command("POST", "/url", { url: "about:addons" }).catch(() => {});
      await Bun.sleep(1500);
      return "add-on removed; its storage directory is gone from the profile";
    },
    requests: async () =>
      (await inChrome(() => script("return window.journeyRequests;"))) as ExtensionRequest[],
    async close() {
      await command("DELETE", "").catch(() => {});
      server.kill();
      await server.exited;
    },
  };
}
