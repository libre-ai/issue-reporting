/**
 * Plays the whole journey of a person in real, visible Chrome and Firefox windows on a virtual
 * display, from the built packages, with a new profile.
 *   bun run journey:browsers
 *   bun run journey [--browser chrome|firefox] [--out DIR] [--packages DIR]
 * Writes, per browser: one screenshot per step, every request, a verdict per step, and in `store/`
 * the screenshots of the store listings at the size the stores ask for.
 */
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import { readZip } from "../../packages/domain/zip";
import { DEFAULT_BINARIES } from "./browsers";
import { chromeDriver } from "./chrome";
import { type Driver, waitFor } from "./driver";
import { firefoxDriver } from "./firefox";
import { FIXTURE_ORIGIN, startProxy } from "./proxy";

const root = resolve(import.meta.dir, "../..");
const options = new Map<string, string>();
for (let i = 2; i < process.argv.length; i += 2)
  options.set(process.argv[i]?.replace(/^--/, "") ?? "", process.argv[i + 1] ?? "");
const DEMO_PAGE = join(import.meta.dir, "demo/index.html");
const out = resolve(options.get("out") ?? join(root, "test-results/journey"));
const only = options.get("browser");
const PHRASE = "phrase synthetique du parcours";
const STATEMENTS = {
  expected: "Le panier compte un article",
  observed: "Le panier compte deux articles",
  application: "Boutique de démonstration",
  environment: "Écran virtuel sous Linux",
};

let packages = options.has("packages") ? resolve(options.get("packages") ?? "") : undefined;
if (!packages) {
  const built = Bun.spawnSync([process.execPath, join(root, "tools/build/package.ts")], {
    cwd: root,
    stdout: "inherit",
    stderr: "inherit",
  });
  if (built.exitCode !== 0) throw new Error("Packages did not build");
  packages = join(root, "dist/packages");
}
/** At most five: the Chrome Web Store takes no more. 1280x800 is what both stores ask for. */
const STORE_SHOTS: readonly { step: string; show?: string }[] = [
  { step: "popup-collects-nothing" },
  { step: "capture", show: "image-title" },
  { step: "mask-by-dragging", show: "image-title" },
  { step: "describe", show: "description" },
  { step: "exact-review", show: "review-image" },
];
const version = (await Bun.file(join(root, "package.json")).json()).version as string;

async function startDisplay() {
  const server = spawn(
    "Xvfb",
    ["-displayfd", "1", "-screen", "0", "1280x1000x24", "-nolisten", "tcp"],
    { stdio: ["ignore", "pipe", "ignore"] },
  );
  const number = await new Promise<string>((done, fail) => {
    server.stdout?.once("data", (chunk: Buffer) => done(chunk.toString().trim()));
    server.once("error", fail);
  });
  return { display: `:${number}`, stop: () => server.kill() };
}

async function journey(browser: "chrome" | "firefox", display: string): Promise<boolean> {
  const directory = join(out, browser);
  await rm(directory, { recursive: true, force: true });
  await mkdir(join(directory, "store"), { recursive: true });
  const work = await mkdtemp(join(tmpdir(), `signalement-journey-${browser}-`));
  // A neutral page in French: its screenshots go to the store listings.
  const proxy = await startProxy({
    "/": { type: "text/html; charset=utf-8", body: await Bun.file(DEMO_PAGE).text() },
  });
  // The browser gets its own HOME and no session bus: nothing reaches the user's desktop.
  const env = {
    PATH: process.env.PATH ?? "/usr/bin:/bin",
    HOME: work,
    DISPLAY: display,
    XDG_RUNTIME_DIR: work,
    DBUS_SESSION_BUS_ADDRESS: "disabled:",
    LANG: "fr_FR.UTF-8",
    MOZ_ENABLE_WAYLAND: "0",
  };
  const binary = resolve(
    process.env[browser === "chrome" ? "CHROME_BINARY" : "FIREFOX_BINARY"] ??
      DEFAULT_BINARIES[browser],
  );
  const zip = join(packages as string, `issue-reporting-${browser}-${version}.zip`);
  const report = {
    browser,
    binary,
    browserVersion: "unknown",
    package: zip,
    packageSha256: new Bun.CryptoHasher("sha256")
      .update(await Bun.file(zip).arrayBuffer())
      .digest("hex"),
    profile: "new, disposable",
    display: `${display} (Xvfb, visible window, not headless)`,
    input: "pointer and text events injected by the browser's automation protocol",
    notProven:
      "The extension is installed and removed by the automation protocol, not through the browser screens docs/INSTALL.md describes. Only a person can prove that someone installs and completes the journey without help.",
    steps: [] as { step: string; verdict: "pass" | "fail"; detail: string; screenshot: string }[],
  };
  let driver: Driver | undefined;
  async function step(name: string, work: () => Promise<string>) {
    let verdict: "pass" | "fail" = "pass";
    let detail: string;
    try {
      detail = await work();
    } catch (error) {
      verdict = "fail";
      detail = error instanceof Error ? error.message : String(error);
    }
    const screenshot = `${String(report.steps.length + 1).padStart(2, "0")}-${name}.png`;
    Bun.spawnSync(["import", "-window", "root", join(directory, screenshot)], { env });
    const shot = STORE_SHOTS.findIndex((candidate) => candidate.step === name);
    if (shot >= 0 && verdict === "pass") {
      const show = STORE_SHOTS[shot]?.show;
      // The listing shows what the step is about; the next step scrolls on its own.
      if (show)
        await driver?.evaluate(
          `(document.getElementById('${show}').scrollIntoView({block:'start',behavior:'instant'}), window.scrollBy(0,-90), true)`,
        );
      // Give the compositor the time to paint: a popup still fading in, or the new position.
      await Bun.sleep(500);
      // `import` crops by itself: Ubuntu 24.04 ships ImageMagick 6, without the `magick` command.
      const cropped = Bun.spawnSync(
        [
          "import",
          "-window",
          "root",
          "-crop",
          "1280x800+0+0",
          "+repage",
          // PNG24: eight bits per channel and no alpha.
          `PNG24:${join(directory, "store", `${shot + 1}-${name}.png`)}`,
        ],
        { env },
      );
      if (cropped.exitCode !== 0) {
        verdict = "fail";
        detail = "The store screenshot could not be written";
      }
    }
    report.steps.push({ step: name, verdict, detail, screenshot });
    console.info(`${browser} ${verdict.toUpperCase()} ${name}: ${detail}`);
  }
  try {
    driver =
      browser === "chrome"
        ? await chromeDriver({ binary, work, proxyPort: proxy.port, env })
        : await firefoxDriver({
            binary,
            geckodriver: resolve(process.env.GECKODRIVER_BINARY ?? DEFAULT_BINARIES.geckodriver),
            work,
            proxyPort: proxy.port,
            env,
          });
    await play(driver, step, zip, work, report);
    const requests = await driver.requests();
    await Bun.write(
      join(directory, "requests-pages.jsonl"),
      requests.map((r) => `${JSON.stringify(r)}\n`).join(""),
    );
    await step("network", async () => {
      if (!requests.some((r) => r.url.startsWith(FIXTURE_ORIGIN)))
        throw new Error("The page journal missed the fixture: it proves nothing");
      const fromExtension = requests.filter(
        (r) => /^(chrome|moz)-extension:/.test(r.initiator) && /^(https?|wss?):/.test(r.url),
      );
      if (fromExtension.length)
        throw new Error(`Extension requests: ${fromExtension.map((r) => r.url).join(" ")}`);
      const hosts = [
        ...new Set(
          proxy.requests
            .filter((r) => !r.served)
            .map((r) => r.target.replace(/^https?:\/\//, "").split(/[/:]/)[0]),
        ),
      ].sort();
      return `no network request from an extension page; refused requests of the browser itself or of the fixture tab: ${hosts.join(", ") || "none"}`;
    });
  } catch (error) {
    report.steps.push({
      step: "driver",
      verdict: "fail",
      detail: error instanceof Error ? error.message : String(error),
      screenshot: "",
    });
    console.error(error);
  } finally {
    report.browserVersion = (await driver?.version()) ?? "unknown";
    await driver?.close();
    proxy.stop();
    await Bun.write(
      join(directory, "requests-all.jsonl"),
      proxy.requests.map((r) => `${JSON.stringify(r)}\n`).join(""),
    );
    await Bun.write(join(directory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    // Browser helpers outlive their parent briefly and would recreate the directory.
    await Bun.sleep(2000);
    await rm(work, { recursive: true, force: true, maxRetries: 5 });
  }
  return report.steps.length > 0 && report.steps.every((s) => s.verdict === "pass");
}

type Step = (name: string, work: () => Promise<string>) => Promise<void>;
type Point = { x: number; y: number };

async function play(driver: Driver, step: Step, zip: string, work: string, report: object) {
  const value = async <T>(expression: string) => (await driver.evaluate(expression)) as T;
  const status = (text: string) =>
    waitFor(
      async () =>
        await value<boolean>(
          `document.getElementById('status')?.textContent.includes(${JSON.stringify(text)})`,
        ),
      `status "${text}"`,
    );
  /** Brings a control into view and clicks its centre with the pointer. */
  async function press(id: string) {
    const at = await value<Point>(
      `new Promise(done=>{const e=document.getElementById('${id}');e.scrollIntoView({block:'center',behavior:'instant'});requestAnimationFrame(()=>requestAnimationFrame(()=>{const r=e.getBoundingClientRect();done({x:r.x+Math.min(r.width/2,200),y:r.y+r.height/2})}))})`,
    );
    await driver.click(at.x, at.y);
    await Bun.sleep(150);
  }
  async function fill(id: string, text: string) {
    await press(id);
    await driver.evaluate(`(document.getElementById('${id}').value = '', true)`);
    await driver.type(text);
  }
  let canary = { x: 0, y: 0, width: 0, height: 0 };
  async function openFixtureAndPopup() {
    await driver.openFixture();
    canary = await value(
      "(()=>{const range=document.createRange();range.selectNodeContents(document.getElementById('canary'));const r=range.getBoundingClientRect(),d=devicePixelRatio;return {x:r.x*d,y:r.y*d,width:r.width*d,height:r.height*d}})()",
    );
    await driver.openPopup();
  }
  async function capture() {
    await driver.captureFromPopup();
    await waitFor(
      async () => await value<boolean>("document.getElementById('screenshot')?.naturalWidth > 0"),
      "capture preview",
    );
  }
  async function dragAndMask() {
    // Drag from just outside one corner of the canary to just outside the other, on the preview.
    const corners = await value<[Point, Point]>(
      `new Promise(done=>{const e=document.getElementById('screenshot');e.scrollIntoView({block:'start',behavior:'instant'});window.scrollBy(0,-80);requestAnimationFrame(()=>requestAnimationFrame(()=>{const r=e.getBoundingClientRect(),s=Math.min(r.width/e.naturalWidth,r.height/e.naturalHeight),l=r.x+(r.width-e.naturalWidth*s)/2,t=r.y+(r.height-e.naturalHeight*s)/2,c=${JSON.stringify(canary)};done([{x:l+c.x*s-4,y:t+c.y*s-4},{x:l+(c.x+c.width)*s+4,y:t+(c.y+c.height)*s+4}])}))})`,
    );
    await driver.drag(corners[0], corners[1]);
    await press("mask");
    await status("Pixels modifiés");
  }
  const blackCanary = (source: string) =>
    value<boolean>(
      `(async()=>{const image=document.getElementById('${source}');await image.decode();const canvas=new OffscreenCanvas(image.naturalWidth,image.naturalHeight),context=canvas.getContext('2d');context.drawImage(image,0,0);const c=${JSON.stringify(canary)};return context.getImageData(Math.ceil(c.x),Math.ceil(c.y),Math.floor(c.width),Math.floor(c.height)).data.every((v,i)=>v===(i%4===3?255:0))})()`,
    );
  /** A reload that must go through without a question, checked to have really happened. */
  async function reloadWithoutAsking() {
    await driver.evaluate("(document.body.dataset.beforeReload = '1', true)");
    if (await driver.reload()) throw new Error("Asked although there is nothing to lose");
    await waitFor(
      async () =>
        await value<boolean>(
          "document.readyState === 'complete' && !document.body.dataset.beforeReload",
        ),
      "page really reloaded",
    );
  }

  await step("browser-started", async () => `${await driver.version()} at ${driver.binary}`);
  await step("install-from-package", async () => {
    await driver.install(zip);
    return `loaded ${zip}`;
  });
  const shown = async (id: string) =>
    (await driver.popupEvaluate(`document.getElementById('${id}').checkVisibility()`)) === true;
  const waitShown = (id: string) => waitFor(() => shown(id), `popup shows ${id}`, 10000);
  /** Asks the background directly, whatever the popup shows. */
  async function ask(kind: string): Promise<string> {
    await driver.popupEvaluate(
      `(document.body.dataset.reply = '', (globalThis.browser ?? chrome).runtime.sendMessage({kind:'${kind}'}).then(reply => { document.body.dataset.reply = JSON.stringify(reply) }), true)`,
    );
    let reply = "";
    await waitFor(
      async () => {
        reply = String(await driver.popupEvaluate("document.body.dataset.reply"));
        return reply !== "";
      },
      `reply to ${kind}`,
      10000,
    );
    return reply;
  }
  const closePopup = async () => {
    await driver.popupEvaluate("(setTimeout(() => window.close(), 100), true)").catch(() => {});
    await Bun.sleep(600);
  };
  async function draftsStored(): Promise<boolean> {
    await driver.popupEvaluate(
      "(document.body.dataset.drafts = '', indexedDB.databases().then(all => { document.body.dataset.drafts = String(all.some(d => d.name === 'issue-reporting-encrypted-drafts')) }), true)",
    );
    let found = "";
    await waitFor(
      async () => {
        found = String(await driver.popupEvaluate("document.body.dataset.drafts"));
        return found !== "";
      },
      "list of databases",
      10000,
    );
    return found === "true";
  }

  await step("popup-collects-nothing", async () => {
    await openFixtureAndPopup();
    if (await driver.editorIsOpen()) throw new Error("A review tab opened before the click");
    if (!(await shown("agree")) || (await shown("capture")))
      throw new Error("First use must show the agreement, not the capture button");
    // Both answers are on screen without scrolling.
    const fits = await driver.popupEvaluate(
      "['agree','refuse'].every(id => document.getElementById(id).getBoundingClientRect().bottom <= window.innerHeight)",
    );
    if (fits !== true) throw new Error("The answer to the agreement needs scrolling");
    return "first use: what is processed is shown, both answers visible, no capture button";
  });
  await step("refusal-captures-nothing", async () => {
    await driver.popupClick("refuse");
    await Bun.sleep(600);
    await openFixtureAndPopup();
    if (await shown("capture")) throw new Error("Refusing left the capture button");
    const reply = await ask("capture");
    if (!reply.includes("consent-required"))
      throw new Error(`The background captured without agreement: ${reply}`);
    if (await driver.editorIsOpen()) throw new Error("A review tab opened without agreement");
    return "refused: no capture button, and the background refuses a capture request";
  });
  await step("agreement-allows-capture", async () => {
    await driver.popupClick("agree");
    await waitShown("capture");
    if (await driver.editorIsOpen()) throw new Error("Agreeing captured something");
    return "agreeing is its own action and captures nothing; the capture button appears";
  });
  await step("capture", async () => {
    await capture();
    return "review tab shows the captured page";
  });
  await step("mask-by-dragging", async () => {
    await dragAndMask();
    if (!(await blackCanary("screenshot"))) throw new Error("The canary is not fully masked");
    return "every pixel of the canary text is opaque black";
  });
  for (const how of ["reload", "close"] as const)
    await step(`${how}-asks-with-unsaved-capture`, async () => {
      const asked = await driver.leaveAndStay(how);
      if (!asked) {
        await openFixtureAndPopup();
        await capture();
        await dragAndMask();
        throw new Error(`${how} did not ask: the unsaved capture was lost`);
      }
      if (!(await blackCanary("screenshot"))) throw new Error("The capture did not survive");
      return "the browser asked; staying kept the capture";
    });
  await step("describe", async () => {
    for (const [id, text] of Object.entries(STATEMENTS)) await fill(id, text);
    return "four required statements typed";
  });
  await step("new-passphrase-mismatch-refused", async () => {
    await fill("passphrase", PHRASE);
    if (await value<boolean>("!document.getElementById('passphrase-confirm')?.checkVisibility()"))
      throw new Error("No confirmation field: a typo would be accepted");
    await fill("passphrase-confirm", `${PHRASE} x`);
    await press("unlock");
    await status("identiques");
    // Nothing else is clicked: the screenshot of this step shows the refusal itself.
    const stored = await value<boolean>(
      "new Promise((done,fail)=>{const open=indexedDB.open('issue-reporting-encrypted-drafts',1);open.onerror=()=>fail(open.error);open.onsuccess=()=>{const get=open.result.transaction('vault','readonly').objectStore('vault').get('encrypted');get.onsuccess=()=>{open.result.close();done(get.result!==undefined)}}})",
    );
    if (stored) throw new Error("A vault was written");
    return "two different entries are refused and nothing is stored";
  });
  await step("save-encrypted-draft", async () => {
    await fill("passphrase", PHRASE);
    if (await value<boolean>("!!document.getElementById('passphrase-confirm')?.checkVisibility()"))
      await fill("passphrase-confirm", PHRASE);
    await press("unlock");
    await status("Coffre déverrouillé");
    await press("save");
    await status("Brouillon chiffré enregistré");
    return "draft stored";
  });
  await step("saved-draft-reloads-without-asking", async () => {
    await reloadWithoutAsking();
    await status("Aucune capture");
    return "reload went through";
  });
  await step("resume-draft", async () => {
    await fill("passphrase", PHRASE);
    await press("unlock");
    await status("Coffre déverrouillé");
    await press("load");
    await status("Brouillon repris");
    if ((await value("document.getElementById('observed').value")) !== STATEMENTS.observed)
      throw new Error("Statement lost");
    if (!(await blackCanary("screenshot"))) throw new Error("Mask lost");
    return "statements and mask restored";
  });
  await step("reload-asks-with-unsaved-input", async () => {
    await fill("steps", "Cliquer sur « Ajouter au panier »");
    if (!(await driver.leaveAndStay("reload"))) throw new Error("Unsaved input was lost");
    return "the browser asked; staying kept the input";
  });
  await step("exact-review", async () => {
    await press("prepare");
    await status("Revue exacte prête");
    if (!(await blackCanary("review-image"))) throw new Error("Review image is not masked");
    return "review shows the masked image";
  });
  await step("export", async () => {
    await press("approved");
    await press("export");
    await status("Téléchargement");
    const downloads = join(work, `${driver.browser}-downloads`);
    await waitFor(
      async () => (await readdir(downloads)).includes("issue-reporting-dossier.zip"),
      "download",
    );
    const bytes = new Uint8Array(
      await Bun.file(join(downloads, "issue-reporting-dossier.zip")).arrayBuffer(),
    );
    const verify = Bun.spawnSync([
      process.execPath,
      join(root, "tools/contracts/verify-export.ts"),
      join(downloads, "issue-reporting-dossier.zip"),
    ]);
    if (verify.exitCode !== 0) throw new Error(`Verifier rejected: ${verify.stdout}`);
    const files = readZip(bytes);
    const readme = new TextDecoder().decode(files.find((f) => f.path === "README.md")?.bytes);
    if (!readme.includes("l'extension n'envoie rien"))
      throw new Error("The archive does not say that nothing was sent");
    Object.assign(report, { export: { files: files.map((f) => f.path), verifier: "valid" } });
    return `issue-reporting-dossier.zip verified: ${files.map((f) => f.path).join(", ")}`;
  });
  await step("lock-erases-and-leaves-without-asking", async () => {
    await press("lock");
    await status("Coffre verrouillé");
    await reloadWithoutAsking();
    return "screen erased; reload went through";
  });
  const hasCapture = () =>
    waitFor(
      async () => await value<boolean>("document.getElementById('screenshot')?.naturalWidth > 0"),
      "capture preview",
      10000,
    );
  const untouched = async () => {
    if (await value<boolean>("navigator.userActivation.hasBeenActive"))
      throw new Error("The tab counts as touched: this step would prove nothing");
  };
  await step("untouched-capture-survives-reload", async () => {
    await openFixtureAndPopup();
    await capture();
    await untouched();
    // Longer than the 30 seconds after which an idle background is stopped.
    await Bun.sleep(45000);
    await driver.evaluate("(document.body.dataset.beforeReload = '1', true)");
    await driver.reload();
    await waitFor(
      async () => await value<boolean>("!document.body.dataset.beforeReload"),
      "page reloaded",
    );
    await hasCapture();
    return "never clicked nor typed, reloaded after 45 s: the capture is there again";
  });
  await step("closing-an-untouched-capture-asks", async () => {
    await untouched();
    if (!(await driver.closeTab())) throw new Error("Closed without a word: the capture is lost");
    await hasCapture();
    await status("Fermez à nouveau");
    return "the tab came back with the capture and says how to abandon it";
  });
  await step("closing-it-again-abandons-the-capture", async () => {
    await untouched();
    if (await driver.closeTab()) throw new Error("The tab came back a second time");
    return "the second untouched close is final";
  });
  await step("withdrawal-asks-before-deleting", async () => {
    await openFixtureAndPopup();
    if (!(await draftsStored())) throw new Error("No saved draft: this step would prove nothing");
    await driver.popupClick("withdraw");
    await waitShown("confirm-withdraw");
    await driver.popupClick("cancel-withdraw");
    if (!(await draftsStored())) throw new Error("Cancelling deleted the drafts");
    return "withdrawing asks first; cancelling keeps the drafts";
  });
  await step("withdrawal-erases-drafts-and-stops-capture", async () => {
    // A review tab holding a capture stays open while the agreement is withdrawn.
    await capture();
    await openFixtureAndPopup();
    await driver.popupClick("withdraw");
    await waitShown("confirm-withdraw");
    await driver.popupClick("confirm-withdraw");
    await waitShown("agree");
    if (await draftsStored()) throw new Error("The drafts are still stored");
    const reply = await ask("capture");
    if (!reply.includes("consent-required")) throw new Error(`Capture after withdrawal: ${reply}`);
    await closePopup();
    await driver.selectReviewTab();
    await waitFor(
      async () =>
        await value<boolean>(
          "document.getElementById('workspace').hidden && !document.getElementById('consent-missing').hidden && !document.getElementById('screenshot').hasAttribute('src')",
        ),
      "open review tab wiped",
      10000,
    );
    return "drafts deleted, capture refused, the open review tab is wiped";
  });
  await step("uninstall", () => driver.uninstall());
}

const display = await startDisplay();
let passed = true;
try {
  for (const browser of ["chrome", "firefox"] as const)
    if (!only || only === browser) passed = (await journey(browser, display.display)) && passed;
} finally {
  display.stop();
}
console.info(`${passed ? "PASS" : "FAIL"}: evidence in ${out}`);
process.exit(passed ? 0 : 1);
