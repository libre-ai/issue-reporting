import { browserApi } from "./browser-api";
import { pageMayHaveChanged, type ShownPage } from "./capture";
import { captureRefusalNotice, OPEN_REFUSAL, pageNotice, unavailableStatus } from "./guidance";

const api = browserApi();
const element = (id: string) => {
  const found = document.getElementById(id);
  if (!found) throw new Error("Missing control");
  return found;
};
const status = (text: string) => {
  element("status").textContent = text;
};
const onClick = (id: string, action: () => unknown) =>
  element(id).addEventListener("click", () => void action());

let pageAsked = 0;
let shown: ShownPage | null = null;
/**
 * Says, above the buttons, why the page cannot be captured yet and what to do, and returns
 * what it says. Asked again when a tab event may have changed the answer rather than on a
 * timer: the notice follows the page as it loads, navigates or gives way to another tab.
 */
async function showPage(): Promise<string> {
  if (element("actions").hidden) return "";
  const asked = ++pageAsked;
  const reply = await api.runtime.sendMessage({ kind: "page" }).catch(() => null);
  // A later question was asked meanwhile: its answer is the current one.
  if (asked !== pageAsked || element("actions").hidden) return element("page").textContent ?? "";
  shown =
    reply?.ok && reply.page
      ? { state: reply.page, tab: reply.tab ?? null, window: reply.window ?? null }
      : null;
  const notice = shown ? pageNotice(shown.state) : "";
  element("page").textContent = notice;
  return notice;
}

function show(consented: boolean): void {
  element("consent").hidden = consented;
  element("actions").hidden = !consented;
  element("withdrawal").hidden = true;
  element("page").textContent = "";
  shown = null;
  void showPage();
}

/** Sends one request; shows `failure` and returns false when it is refused. */
async function send(kind: string, failure: string | ((code: string) => string)): Promise<boolean> {
  let code = "";
  try {
    const reply = await api.runtime.sendMessage({ kind });
    if (!reply.ok) {
      code = reply.error;
      throw new Error("Unavailable");
    }
    status("");
    return true;
  } catch {
    status(typeof failure === "string" ? failure : failure(code));
    return false;
  }
}

onClick("capture", async () => {
  // The browser answers only once the page has something to show: say that the click was taken.
  status("Capture en cours…");
  let unavailable = false;
  const sent = await send("capture", (code) => {
    unavailable = code === "page-unavailable";
    return unavailable ? "Capture en cours…" : captureRefusalNotice(code);
  });
  if (sent) window.close();
  // The reason is the notice above the buttons; if the page changed meanwhile and there is
  // none, the status gives it.
  else if (unavailable) status(unavailableStatus(await showPage()));
});
onClick("open", async () => {
  if (await send("open", OPEN_REFUSAL)) window.close();
});
onClick("agree", async () => {
  if (await send("agree", "L’accord n’a pas pu être enregistré.")) show(true);
});
onClick("refuse", () => window.close());
onClick("withdraw", () => {
  element("withdrawal").hidden = false;
});
onClick("cancel-withdraw", () => {
  element("withdrawal").hidden = true;
});
onClick("confirm-withdraw", async () => {
  const done = await send(
    "withdraw",
    "Les brouillons n’ont pas pu être supprimés : l’accord est conservé. Fermez les onglets de revue et réessayez.",
  );
  if (done) {
    show(false);
    status("Accord retiré. Les brouillons sont supprimés.");
  }
});

// A listener cannot be awaited; `showPage` leaves the notice empty when the background fails.
api.tabs.onUpdated.addListener((tab, change) => {
  const status = (change as { status?: string } | undefined)?.status;
  if (typeof tab === "number" && pageMayHaveChanged(shown, { tab, status })) void showPage();
});
api.tabs.onActivated.addListener((active) => {
  const activatedIn = (active as { windowId?: number } | undefined)?.windowId;
  if (typeof activatedIn === "number" && pageMayHaveChanged(shown, { activatedIn }))
    void showPage();
});
api.runtime.sendMessage({ kind: "state" }).then(
  (reply) => show(reply.ok && reply.consented === true),
  () => status("L’extension ne répond pas."),
);
