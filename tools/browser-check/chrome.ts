import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Readable, Writable } from "node:stream";

import { BROWSER_STARTUP_MS } from "../../apps/extension-shared/browser-check-watchdog";
import { readZip } from "../../packages/domain/zip";
import { recipeEvidence, snapshotBuild } from "./evidence";
import { waitForExtensionWorker } from "./extension-worker";
import { FILL_ARCHIVE_PHRASE, openDownload } from "./open-download";
import { type NativeQuotaPolicy, policyArgument, receiptFailures, receiptSummary } from "./receipt";

// Without an explicit flag the native quota stays required, as before.
const nativeQuotaArgument = process.argv.slice(2).length
  ? policyArgument(process.argv.slice(2))
  : "required";
if (nativeQuotaArgument === null)
  throw new Error("Usage: chrome.ts [--native-quota=required|non-required]");
const nativeQuotaPolicy: NativeQuotaPolicy = nativeQuotaArgument;
const root = resolve(import.meta.dir, "../..");
const storageBuild = await Bun.build({
  entrypoints: [join(root, "tools/browser-check/storage.browser-fixture.ts")],
  target: "browser",
});
if (!storageBuild.success || !storageBuild.outputs[0])
  throw new Error("Storage fixture build failed");
const storageScript = await storageBuild.outputs[0].text();
const output = join(root, "test-results/browser-check/chrome", crypto.randomUUID());
/** What the exported manifest must still declare for the resumed, cropped and masked capture. */
const EXPECTED_LINEAGE = ["crop", "redaction"] as const;
await mkdir(output, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), "issue-reporting-chrome-qualification-"));
const fixture = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch(request) {
    const path = new URL(request.url).pathname;
    if (path === "/storage.js")
      return new Response(storageScript, { headers: { "Content-Type": "application/javascript" } });
    if (path === "/storage.html")
      return new Response(
        '<!doctype html><title>Synthetic storage qualification</title><script type="module" src="/storage.js"></script>',
        { headers: { "Content-Type": "text/html" } },
      );
    if (path !== "/" && path !== "/fixture.js") return new Response("Not found", { status: 404 });
    return new Response(
      Bun.file(
        join(root, "tests/fixtures/capture-app", path === "/" ? "index.html" : "fixture.js"),
      ),
    );
  },
});
function launchBrowser() {
  const child = spawn(
    process.env.CHROME_BINARY ?? "google-chrome",
    [
      `--user-data-dir=${profile}`,
      "--remote-debugging-pipe",
      "--enable-unsafe-extension-debugging",
      "--no-first-run",
      "--no-default-browser-check",
      "--headless=new",
      "about:blank",
    ],
    // Chrome writes its own temporary files under TMPDIR: they go with the profile.
    {
      stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"],
      env: { ...process.env, TMPDIR: profile },
    },
  );
  const writerCandidate = child.stdio[3];
  const reader = child.stdio[4];
  if (!(writerCandidate instanceof Writable) || !(reader instanceof Readable))
    throw new Error("CDP pipes unavailable");
  return { child, writer: writerCandidate, reader };
}
let current = launchBrowser();
let serial = 0;
let pending = "";
const calls = new Map<
  number,
  {
    method: string;
    resolve: (value: Record<string, unknown>) => void;
    reject: (error: Error) => void;
    timer: ReturnType<typeof setTimeout>;
  }
>();
const eventWaiters = new Set<{
  method: string;
  sessionId: string;
  resolve: () => void;
  timer: ReturnType<typeof setTimeout>;
}>();
/**
 * Resolves on the next `method` event of a session; ask before the command that causes it. The
 * domain must be enabled in that session.
 */
function nextEvent(method: string, sessionId: string, what: string): Promise<void> {
  return new Promise((resolveEvent, rejectEvent) => {
    const timer = setTimeout(() => {
      eventWaiters.delete(waiter);
      rejectEvent(new Error(`Browser assertion timeout: waited for ${what}`));
    }, 25000);
    const waiter = {
      method,
      sessionId,
      timer,
      resolve: () => {
        clearTimeout(timer);
        resolveEvent();
      },
    };
    eventWaiters.add(waiter);
  });
}
function handleMessage(chunk: Buffer): void {
  pending += chunk.toString("utf8");
  let separator = pending.indexOf("\0");
  while (separator >= 0) {
    const message = JSON.parse(pending.slice(0, separator)) as {
      id?: number;
      method?: string;
      sessionId?: string;
      result?: Record<string, unknown>;
      error?: { code: number; message: string };
    };
    pending = pending.slice(separator + 1);
    if (message.id !== undefined) {
      const call = calls.get(message.id);
      if (call) {
        clearTimeout(call.timer);
        calls.delete(message.id);
        if (message.error)
          call.reject(
            new Error(`CDP ${call.method} ${message.error.code}: ${message.error.message}`),
          );
        else call.resolve(message.result ?? {});
      }
    } else if (message.method !== undefined) {
      for (const waiter of [...eventWaiters])
        if (waiter.method === message.method && waiter.sessionId === message.sessionId) {
          eventWaiters.delete(waiter);
          waiter.resolve();
        }
    }
    separator = pending.indexOf("\0");
  }
}
current.reader.on("data", handleMessage);
async function cdp(
  method: string,
  params: Record<string, unknown> = {},
  sessionId?: string,
  timeoutMs = 25000,
): Promise<Record<string, unknown>> {
  const id = ++serial;
  return new Promise((resolveCall, rejectCall) => {
    const timer = setTimeout(() => {
      calls.delete(id);
      rejectCall(new Error(`CDP timeout: ${method}`));
    }, timeoutMs);
    calls.set(id, { method, resolve: resolveCall, reject: rejectCall, timer });
    current.writer.write(
      `${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`,
    );
  });
}
async function evaluate(session: string, expression: string): Promise<unknown> {
  const reply = await cdp(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true, userGesture: true },
    session,
  );
  if (reply.exceptionDetails) {
    const detail = reply.exceptionDetails as { exception?: { description?: string } };
    // Several call sites share one expression (click("unlock") runs three times): the failing
    // document's address and the expression together name the call that failed in a receipt.
    const where = await cdp(
      "Runtime.evaluate",
      { expression: "location.href", returnByValue: true },
      session,
    ).then(
      (located) => String((located.result as { value?: unknown } | undefined)?.value ?? "unknown"),
      () => "unknown",
    );
    throw new Error(
      `Browser evaluation failed: ${detail.exception?.description?.split("\n")[0] ?? "Unknown"} (at ${where}, evaluating ${JSON.stringify(expression.slice(0, 80))})`,
    );
  }
  return (reply.result as { value?: unknown }).value;
}
/**
 * Polls `check`. On the deadline the error names `what` was awaited and, when `seen` is given,
 * what the browser showed instead: the receipt then tells which wait failed and why.
 */
async function waitFor(
  what: string,
  check: () => Promise<boolean>,
  seen?: () => Promise<unknown>,
): Promise<void> {
  const deadline = Date.now() + 25000;
  while (!(await check())) {
    if (Date.now() > deadline) {
      const observed = seen
        ? `; seen: ${JSON.stringify(await seen().catch(() => "unavailable"))}`
        : "";
      throw new Error(`Browser assertion timeout: waited for ${what}${observed}`);
    }
    await Bun.sleep(100);
  }
}
interface Target {
  targetId: string;
  type: string;
  url: string;
}
async function targets(): Promise<Target[]> {
  return (await cdp("Target.getTargets", { filter: [{}] })).targetInfos as Target[];
}
async function attach(targetId: string): Promise<string> {
  return (await cdp("Target.attachToTarget", { targetId, flatten: true })).sessionId as string;
}
const evidence: Record<string, unknown> = {
  date: new Date().toISOString(),
  provider: "local-installed-google-chrome",
  model: null,
  profile: "fresh-temporary",
  mode: "headless-installed-extension",
  steps: [],
};
const steps = evidence.steps as string[];
// readyState alone does not prove popup.html is loaded: on Chrome 157 a target listed at
// popup.html answered readyState 'complete' with no capture button (2026-11-16, intermittent).
// Either a new target still holding its initial empty document, whose readyState is also
// 'complete', or the first popup's closing target; the second is excluded where it is found.
// Wait for the popup's own button as well as the load.
const popupReady =
  "document.readyState === 'complete' && document.getElementById('capture') !== null";
/** What a popup shows, reported when a wait on it runs out. */
const popupSeen =
  "({ consentShown: !document.getElementById('consent')?.hidden, actionsShown: !document.getElementById('actions')?.hidden, status: document.getElementById('status')?.textContent })";
/** What the review page shows, reported when a wait on it runs out. */
const editorSeen =
  "({ status: document.getElementById('status')?.textContent, captureStillInAddress: location.hash !== '' })";
/**
 * The review page keeps the capture nonce in its address, so that a reload shows the capture
 * again, until the person first clicks or types: only a real input event counts, which
 * `element.click()` from an evaluation is not. Without this click the nonce left the address
 * only when an evaluation carrying a user gesture happened to land before the page finished
 * loading its capture; otherwise the later reload showed the capture again instead of an empty
 * page.
 */
async function firstTouch(session: string): Promise<void> {
  for (const type of ["mousePressed", "mouseReleased"])
    await cdp(
      "Input.dispatchMouseEvent",
      { type, x: 1, y: 1, button: "left", clickCount: 1 },
      session,
    );
  await waitFor(
    "the capture nonce to leave the review page address after the first click",
    async () => (await evaluate(session, "location.hash === ''")) === true,
    () => evaluate(session, editorSeen),
  );
}
try {
  // The first reply waits for the browser to start, which a cold runner stretches past the
  // per-call deadline (see BROWSER_STARTUP_MS); later calls keep their own deadline.
  evidence.browser = await cdp("Browser.getVersion", {}, undefined, BROWSER_STARTUP_MS);
  const storageTarget = await cdp("Target.createTarget", {
    url: `http://127.0.0.1:${fixture.port}/storage.html`,
  });
  const storageSession = await attach(String(storageTarget.targetId));
  await waitFor(
    "the storage qualification result",
    async () => (await evaluate(storageSession, "'storageQualification' in globalThis")) === true,
  );
  evidence.storageProbe = await evaluate(storageSession, "globalThis.storageQualification");
  if ((evidence.storageProbe as { status?: string }).status !== "passed")
    throw new Error("Storage qualification failed");
  evidence.storageBundleSha256 = new Bun.CryptoHasher("sha256").update(storageScript).digest("hex");
  await cdp("Target.closeTarget", { targetId: storageTarget.targetId });
  steps.push("synthetic-production-storage-application-quota-and-native-abort");
  evidence.build = await snapshotBuild(
    join(root, "dist/extensions/chrome"),
    join(profile, "unpacked"),
  );
  evidence.inputHashes = await recipeEvidence(import.meta.path, root, {
    workerReadiness: join(import.meta.dir, "extension-worker.ts"),
    watchdog: join(root, "apps/extension-shared/browser-check-watchdog.ts"),
  });
  const { id } = await cdp("Extensions.loadUnpacked", {
    path: join(profile, "unpacked"),
  });
  if (typeof id !== "string") throw new Error("Extension installation returned no id");
  steps.push("extension-installed");
  let worker: Target | undefined;
  await waitFor("the extension service worker target", async () => {
    worker = (await targets()).find(
      (target) =>
        target.type === "service_worker" && target.url === `chrome-extension://${id}/background.js`,
    );
    return !!worker;
  });
  const workerSession = await attach(worker?.targetId ?? "");
  // The target is listed before the extension API is bound in the worker (F4): wait for the
  // API the instrumentation below replaces instead of evaluating against an unbound global.
  evidence.workerReadiness = await waitForExtensionWorker(
    (expression) => evaluate(workerSession, expression),
    id,
  );
  await evaluate(
    workerSession,
    // The capture is refused when the active tab is not a web page or when any tab changes
    // while it is taken: the log keeps what the background saw, so that the receipt can
    // explain a refusal. Each entry carries the milliseconds since the log started.
    "globalThis.qualificationTabEvents = []; const logStart = Date.now(); const log = (entry) => { globalThis.qualificationTabEvents.push((Date.now() - logStart) + 'ms ' + entry); };" +
      "globalThis.qualificationCaptureCalls = 0; const originalCapture = chrome.tabs.captureVisibleTab.bind(chrome.tabs); chrome.tabs.captureVisibleTab = (...args) => { globalThis.qualificationCaptureCalls++; log('captureVisibleTab'); return originalCapture(...args); };" +
      "const originalQuery = chrome.tabs.query.bind(chrome.tabs); globalThis.qualificationTabStatuses = async () => (await originalQuery({})).map((tab) => tab.status); chrome.tabs.query = async (...args) => { const found = await originalQuery(...args); log('query ' + JSON.stringify(args[0]) + ' -> ' + JSON.stringify(found.map((tab) => [tab.id, tab.url ?? null, tab.status]))); return found; };" +
      "chrome.tabs.onUpdated.addListener((tab, change) => { log('updated ' + tab + ' ' + JSON.stringify(change)); }); chrome.tabs.onActivated.addListener((active) => { log('activated ' + active.tabId); });",
  );
  evidence.instrumentation =
    "captureVisibleTab call counter and tabs.query log forwarding the original native APIs; tab event log";

  await cdp("Browser.setDownloadBehavior", {
    behavior: "allow",
    downloadPath: output,
    eventsEnabled: true,
  });
  const { targetId } = await cdp("Target.createTarget", {
    url: `http://127.0.0.1:${fixture.port}/`,
  });
  const page = await attach(String(targetId));
  await waitFor(
    "the fixture page title",
    async () => (await evaluate(page, "document.title === 'Synthetic capture fixture'")) === true,
  );
  await evaluate(
    page,
    "document.getElementById('add').click(); document.getElementById('count').value",
  );
  await cdp("Target.activateTarget", { targetId });
  // Seen with Chrome 159: when the action is invoked while the tab still loads, the popup
  // opens but the extension is not given the tab's address, and the capture is refused as not
  // being a web page. The title above is set before the load ends, so wait for what the browser
  // itself reports about its tabs.
  await waitFor(
    "every tab to have finished loading before the action is invoked",
    async () =>
      (await evaluate(
        workerSession,
        "globalThis.qualificationTabStatuses().then((statuses) => statuses.length > 0 && statuses.every((status) => status === 'complete'))",
      )) === true,
    () => evaluate(workerSession, "globalThis.qualificationTabStatuses()"),
  );
  const tabTarget = (await targets()).find(
    (target) => target.type === "tab" && target.url === `http://127.0.0.1:${fixture.port}/`,
  );
  evidence.targetTypes = (await targets()).map((target) => target.type);
  await cdp("Extensions.triggerAction", { id, targetId: tabTarget?.targetId ?? targetId });
  let popup: Target | undefined;
  await waitFor("the popup target of the first action", async () => {
    popup = (await targets()).find((t) => t.url === `chrome-extension://${id}/popup.html`);
    return !!popup;
  });
  if ((await targets()).some((t) => t.url.includes("/editor.html")))
    throw new Error("Popup collected without capture action");
  if ((await evaluate(workerSession, "globalThis.qualificationCaptureCalls")) !== 0)
    throw new Error("Popup invoked capture without explicit action");
  steps.push("popup-open-zero-native-capture-calls");
  const popupSession = await attach(popup?.targetId ?? "");
  await waitFor(
    "the first popup document and its capture button",
    async () => (await evaluate(popupSession, popupReady)) === true,
  );
  // The popup shows nothing to click until the background has answered whether the person
  // agreed. A person waits for the request to appear; clicking the still hidden button would
  // leave what the popup shows next to the order in which two answers arrive.
  await waitFor(
    "the agreement request shown by the first popup",
    async () =>
      (await evaluate(popupSession, "document.getElementById('consent').hidden === false")) ===
      true,
    () => evaluate(popupSession, popupSeen),
  );
  await evaluate(popupSession, "document.getElementById('agree').click()");
  await waitFor(
    "the popup actions shown after the agreement",
    async () =>
      (await evaluate(popupSession, "document.getElementById('actions').hidden === false")) ===
      true,
    () => evaluate(popupSession, popupSeen),
  );
  await evaluate(popupSession, "document.getElementById('capture').click()");
  let editor: Target | undefined;
  await waitFor(
    "the editor target opened by the capture",
    async () => {
      editor = (await targets()).find((t) =>
        t.url.startsWith(`chrome-extension://${id}/editor.html`),
      );
      return !!editor;
    },
    // The popup closes itself once the capture is accepted: "unavailable" then means it did.
    async () => ({
      popup: await evaluate(popupSession, popupSeen).catch(() => "unavailable"),
      tabEvents: await evaluate(workerSession, "globalThis.qualificationTabEvents"),
    }),
  );
  let session = await attach(editor?.targetId ?? "");
  // The editor target exists before its document is parsed; reading the
  // preview element earlier throws instead of letting waitFor poll again.
  await waitFor(
    "the editor document to finish loading",
    async () => (await evaluate(session, "document.readyState === 'complete'")) === true,
  );
  await waitFor(
    "the captured screenshot shown in the editor",
    async () =>
      (await evaluate(
        session,
        "document.getElementById('screenshot')?.hidden === false && document.getElementById('screenshot').naturalWidth > 0",
      )) === true,
    () => evaluate(session, editorSeen),
  );
  await firstTouch(session);
  if ((await evaluate(workerSession, "globalThis.qualificationCaptureCalls")) !== 1)
    throw new Error("Expected exactly one explicit native capture");
  steps.push("explicit-active-tab-capture-preview");
  const fill = async (id: string, value: string) =>
    evaluate(
      session,
      `document.getElementById(${JSON.stringify(id)}).value=${JSON.stringify(value)};document.getElementById(${JSON.stringify(id)}).dispatchEvent(new Event('input',{bubbles:true}));`,
    );
  const click = async (id: string) =>
    evaluate(session, `document.getElementById(${JSON.stringify(id)}).click()`);
  const status = async (text: string) =>
    waitFor(
      `the status ${JSON.stringify(text)} in the editor`,
      async () =>
        (await evaluate(
          session,
          `document.getElementById('status')?.textContent?.includes(${JSON.stringify(text)})`,
        )) === true,
      () => evaluate(session, editorSeen),
    );
  for (const [id, value] of Object.entries({
    expected: "Counter shows 1",
    observed: "Counter shows 2",
    application: "Synthetic fixture",
    environment: "Disposable local browser",
    steps: "Open fixture\nClick Add item",
    x: "0",
    y: "0",
    width: "400",
    height: "300",
  }))
    await fill(id, value);
  await click("crop");
  await status("Pixels modifiés");
  await click("mask");
  await status("Pixels modifiés");
  // The whole 400x300 derivative is opaque black: the crop held and the mask
  // covers it. Asked again after every resume, so a resume that brought back
  // unmasked pixels cannot pass.
  const redactedPixels = async () =>
    (await evaluate(
      session,
      `(async()=>{const image=document.getElementById('screenshot');const bitmap=await createImageBitmap(await (await fetch(image.src)).blob());const canvas=new OffscreenCanvas(bitmap.width,bitmap.height);const context=canvas.getContext('2d');context.drawImage(bitmap,0,0);const pixels=context.getImageData(0,0,bitmap.width,bitmap.height).data;return bitmap.width===400&&bitmap.height===300&&pixels.every((value,index)=>value===(index%4===3?255:0));})()`,
    )) === true;
  await waitFor("the cropped and masked screenshot to be opaque black", redactedPixels);
  steps.push("decoded-redaction-every-pixel-opaque-black");
  await fill("passphrase", "synthetic qualification phrase");
  await fill("passphrase-confirm", "synthetic qualification phrase");
  await click("unlock");
  await status("Coffre déverrouillé");
  await click("save");
  await status("Brouillon chiffré enregistré");
  const envelopeSnapshot = async () =>
    evaluate(
      session,
      `(async()=>{const db=await new Promise((resolve,reject)=>{const request=indexedDB.open('issue-reporting-encrypted-drafts',1);request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});try{const item=await new Promise((resolve,reject)=>{const request=db.transaction('vault','readonly').objectStore('vault').get('encrypted');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});return {revision:item.revision,ciphertextHash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',item.ciphertext)),byte=>byte.toString(16).padStart(2,'0')).join('')};}finally{db.close();}})()`,
    );
  const beforeQuota = await envelopeSnapshot();
  const originalDraftId = await evaluate(session, "document.getElementById('drafts').value");
  const knownEditors = new Set(
    (await targets())
      .filter((target) => target.url.includes("/editor.html"))
      .map((target) => target.targetId),
  );
  await cdp("Target.activateTarget", { targetId });
  await cdp(
    "Emulation.setDeviceMetricsOverride",
    { width: 1100, height: 1200, deviceScaleFactor: 1, mobile: false },
    page,
  );
  await evaluate(
    page,
    `(async()=>{const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=1024;const context=canvas.getContext('2d');const data=context.createImageData(1024,1024);const bytes=new Uint8Array(data.data.buffer);for(let offset=0;offset<bytes.length;offset+=65536)crypto.getRandomValues(bytes.subarray(offset,Math.min(offset+65536,bytes.length)));for(let offset=3;offset<bytes.length;offset+=4)bytes[offset]=255;context.putImageData(data,0,0);document.body.replaceChildren(canvas);await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));return true;})()`,
  );
  await cdp("Target.activateTarget", { targetId });
  await cdp("Extensions.triggerAction", { id, targetId: tabTarget?.targetId ?? targetId });
  let quotaPopup: Target | undefined;
  await waitFor("the popup target of the second action", async () => {
    // The first popup closes itself after its capture, but its target can still be listed:
    // only a target other than that one is the popup this action opened.
    quotaPopup = (await targets()).find(
      (target) =>
        target.url === `chrome-extension://${id}/popup.html` && target.targetId !== popup?.targetId,
    );
    return !!quotaPopup;
  });
  const quotaPopupSession = await attach(quotaPopup?.targetId ?? "");
  await waitFor(
    "the second popup document and its capture button",
    async () => (await evaluate(quotaPopupSession, popupReady)) === true,
  );
  await waitFor(
    "the actions shown by the second popup, the agreement being recorded",
    async () =>
      (await evaluate(quotaPopupSession, "document.getElementById('actions').hidden === false")) ===
      true,
    () => evaluate(quotaPopupSession, popupSeen),
  );
  await evaluate(quotaPopupSession, "document.getElementById('capture').click()");
  let quotaEditor: Target | undefined;
  await waitFor("the second editor target opened by the capture", async () => {
    quotaEditor = (await targets()).find(
      (target) =>
        target.type === "page" &&
        target.url.startsWith(`chrome-extension://${id}/editor.html`) &&
        !knownEditors.has(target.targetId),
    );
    return !!quotaEditor;
  });
  session = await attach(quotaEditor?.targetId ?? "");
  await waitFor(
    "the second captured screenshot in the editor",
    async () =>
      (await evaluate(session, "document.getElementById('screenshot')?.naturalWidth > 0")) === true,
    () => evaluate(session, editorSeen),
  );
  await firstTouch(session);
  await fill("passphrase", "synthetic qualification phrase");
  await click("unlock");
  await status("Coffre déverrouillé");
  steps.push("synthetic-noise-capture-prepared");
  const origin = `chrome-extension://${id}`;
  await evaluate(
    session,
    "globalThis.qualificationStorageAbort=null;const nativeTransaction=IDBDatabase.prototype.transaction;IDBDatabase.prototype.transaction=function(...args){const transaction=nativeTransaction.apply(this,args);transaction.addEventListener('abort',()=>{globalThis.qualificationStorageAbort=transaction.error?.name??null;});return transaction;};",
  );
  let quotaApplied = false;
  try {
    await cdp("Storage.overrideQuotaForOrigin", { origin, quotaSize: 1 }, session);
    quotaApplied = true;
    const quota = await cdp("Storage.getUsageAndQuota", { origin }, session);
    if (quota.overrideActive !== true || quota.quota !== 1)
      throw new Error("Native quota override unavailable for extension origin");
    evidence.quota = { overrideAccepted: true, advertisedQuota: 1 };
    await click("save");
    await waitFor(
      "the save under quota to be refused or accepted",
      async () =>
        (await evaluate(
          session,
          "document.getElementById('status')?.textContent.includes('Opération refusée') || document.getElementById('status')?.textContent.includes('Brouillon chiffré enregistré')",
        )) === true,
    );
    const nativeError = await evaluate(session, "globalThis.qualificationStorageAbort");
    if (nativeError !== "QuotaExceededError")
      throw new Error("CDP Storage.overrideQuotaForOrigin did not cause native QuotaExceededError");
    if (JSON.stringify(await envelopeSnapshot()) !== JSON.stringify(beforeQuota))
      throw new Error("Quota failure changed durable draft bytes or revision");
    evidence.quota = { nativeError, preservedCiphertextAndRevision: true };
    steps.push("native-extension-quota-refusal-preserves-draft-revision-and-bytes");
  } catch (error) {
    if (!(error instanceof Error) || !error.message.startsWith("CDP Storage.")) throw error;
    evidence.quota = { status: "unverified", reason: error.message };
  } finally {
    if (quotaApplied) await cdp("Storage.overrideQuotaForOrigin", { origin }, session);
  }
  const durableBeforeRestart = await envelopeSnapshot();
  await click("lock");
  await status("Coffre verrouillé");
  // Page.reload answers before the new document exists: an evaluation sent then fails with
  // "Inspected target navigated or closed". The load event says the reloaded page is there.
  await cdp("Page.enable", {}, session);
  const reloaded = nextEvent(
    "Page.loadEventFired",
    session,
    "the load event of the review page after its reload",
  );
  await cdp("Page.reload", {}, session);
  await reloaded;
  await status("Aucune capture");
  await fill("passphrase", "synthetic qualification phrase");
  await click("unlock");
  await status("Coffre déverrouillé");
  await fill("drafts", String(originalDraftId));
  await click("load");
  await status("Brouillon repris");
  if ((await evaluate(session, "document.getElementById('observed').value")) !== "Counter shows 2")
    throw new Error("Draft mismatch");
  if (!(await redactedPixels())) throw new Error("Resume after reload lost the redaction");
  steps.push("encrypted-draft-save-lock-page-reload-unlock-resume");
  const previous = current;
  const exited = new Promise<void>((resolveExit, rejectExit) => {
    const timer = setTimeout(() => rejectExit(new Error("Browser shutdown timeout")), 25000);
    previous.child.once("exit", () => {
      clearTimeout(timer);
      resolveExit();
    });
  });
  await cdp("Browser.close");
  await exited;
  previous.reader.removeListener("data", handleMessage);
  current = launchBrowser();
  pending = "";
  current.reader.on("data", handleMessage);
  await cdp("Browser.getVersion", {}, undefined, BROWSER_STARTUP_MS);
  const installed = await cdp("Extensions.getExtensions");
  if (!(installed.extensions as { id: string }[]).some((extension) => extension.id === id)) {
    const restored = await cdp("Extensions.loadUnpacked", { path: join(profile, "unpacked") });
    if (restored.id !== id) throw new Error("Extension identity changed across browser restart");
  }
  const freshEditor = await cdp("Target.createTarget", {
    url: `chrome-extension://${id}/editor.html`,
  });
  session = await attach(String(freshEditor.targetId));
  await status("Aucune capture");
  if (
    (await evaluate(
      session,
      "document.getElementById('passphrase').value === '' && document.getElementById('screenshot').hidden",
    )) !== true
  )
    throw new Error("Restart restored unlocked or raw state");
  await click("load");
  await status("Opération refusée");
  await fill("passphrase", "synthetic qualification phrase");
  await click("unlock");
  await status("Coffre déverrouillé");
  await fill("drafts", String(originalDraftId));
  await click("load");
  await status("Brouillon repris");
  if (
    (await evaluate(session, "document.getElementById('observed').value")) !== "Counter shows 2" ||
    JSON.stringify(await envelopeSnapshot()) !== JSON.stringify(durableBeforeRestart)
  )
    throw new Error("Browser restart lost or changed saved draft");
  if (!(await redactedPixels())) throw new Error("Browser restart lost the redaction");
  evidence.restart = {
    newProcess: current.child.pid !== previous.child.pid,
    lockedBeforePhrase: true,
    durableBytesAndRevisionPreserved: true,
    redactedPixelsPreserved: true,
  };
  if (current.child.pid === previous.child.pid) throw new Error("Browser process did not change");
  steps.push("browser-process-restart-locked-key-and-durable-draft-resume");
  await cdp("Browser.setDownloadBehavior", {
    behavior: "allow",
    downloadPath: output,
    eventsEnabled: true,
  });

  await click("prepare");
  await status("Revue exacte prête");
  const reviewedHash = await evaluate(
    session,
    "(async()=>{const bytes=await (await fetch(document.getElementById('review-image').src)).arrayBuffer();return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),byte=>byte.toString(16).padStart(2,'0')).join('');})()",
  );
  await evaluate(session, "document.getElementById('approved').checked=true");
  await evaluate(session, FILL_ARCHIVE_PHRASE);
  await click("export");
  await status("Téléchargement");
  await waitFor("the downloaded encrypted archive", async () =>
    (await readdir(output)).includes("issue-reporting-dossier.enc"),
  );
  await openDownload(
    join(output, "issue-reporting-dossier.enc"),
    join(output, "issue-reporting-dossier.zip"),
  );
  const verify = Bun.spawn(
    [
      process.execPath,
      join(root, "tools/contracts/verify-export.ts"),
      join(output, "issue-reporting-dossier.zip"),
    ],
    { stdout: "pipe", stderr: "pipe" },
  );
  const verdict = await new Response(verify.stdout).text();
  if ((await verify.exited) !== 0 || !JSON.parse(verdict).valid)
    throw new Error("Independent export verifier rejected");
  const exportedFiles = readZip(
    new Uint8Array(await Bun.file(join(output, "issue-reporting-dossier.zip")).arrayBuffer()),
  );
  const exportedMedia = exportedFiles.filter((file) => file.path.endsWith(".png"));
  if (
    exportedMedia.length !== 1 ||
    new Bun.CryptoHasher("sha256")
      .update(exportedMedia[0]?.bytes ?? new Uint8Array())
      .digest("hex") !== reviewedHash
  )
    throw new Error("Export media differs from exact reviewed bytes");
  // Lineage: the draft resumed after a page reload and a browser restart must
  // still say, in the exported manifest, that its pixels were cropped and
  // redacted. A resume that kept the bytes and dropped their history would
  // export a masked image declared as untouched.
  const exportedManifest = exportedFiles.find((file) => file.path === "manifest.json");
  const declared = JSON.parse(new TextDecoder().decode(exportedManifest?.bytes ?? new Uint8Array()))
    .payload.files as { media: null | { derivation: { operations: string[] } } }[];
  const lineage = declared.flatMap((file) => file.media?.derivation.operations ?? []);
  for (const operation of EXPECTED_LINEAGE)
    if (!lineage.includes(operation))
      throw new Error(`Export manifest lost the ${operation} lineage after resume`);
  evidence.lineageAfterResume = lineage;
  evidence.reviewedMediaSha256 = reviewedHash;
  steps.push("downloaded-zip-independent-verifier");
  // The receipt keeps recording the native quota shortfall as `partial`; the
  // exit code below is decided by the receipt policy, not by this status alone.
  if ((evidence.quota as { status?: string }).status === "unverified") evidence.status = "partial";
  else evidence.status = "passed";
} catch (error) {
  evidence.status = "failed";
  evidence.reason = error instanceof Error ? error.message : "Unknown failure";
} finally {
  for (const call of calls.values()) clearTimeout(call.timer);
  calls.clear();
  for (const waiter of eventWaiters) clearTimeout(waiter.timer);
  eventWaiters.clear();
  current.child.kill("SIGKILL");
  await new Promise<void>((resolveClose) => {
    if (current.child.exitCode !== null || current.child.signalCode !== null) resolveClose();
    else current.child.once("exit", () => resolveClose());
  });
  await fixture.stop(true);
  await rm(profile, { recursive: true, force: true });
  await Bun.write(join(output, "evidence.json"), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence));
  const failures = receiptFailures(evidence, nativeQuotaPolicy);
  console.log(`${receiptSummary(evidence)} (native quota policy: ${nativeQuotaPolicy})`);
  if (failures.length > 0) {
    console.error(failures.join("\n"));
    process.exitCode = 1;
  }
}
