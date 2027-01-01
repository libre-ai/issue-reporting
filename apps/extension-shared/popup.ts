import { browserApi } from "./browser-api";
import { captureRefusalNotice, pageNotice } from "./guidance";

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
/**
 * Says, above the buttons, why the page cannot be captured yet and what to do. Asked again at
 * each tab event rather than on a timer: the notice follows the page as it loads, navigates or
 * gives way to another tab.
 */
async function showPage(): Promise<void> {
  if (element("actions").hidden) return;
  const asked = ++pageAsked;
  const reply = await api.runtime.sendMessage({ kind: "page" }).catch(() => null);
  // A later question was asked meanwhile: its answer is the current one.
  if (asked !== pageAsked || element("actions").hidden) return;
  element("page").textContent = reply?.ok && reply.page ? pageNotice(reply.page) : "";
}

function show(consented: boolean): void {
  element("consent").hidden = consented;
  element("actions").hidden = !consented;
  element("withdrawal").hidden = true;
  element("page").textContent = "";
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
  const sent = await send("capture", (code) =>
    code === "page-unavailable"
      ? "La capture n’a pas eu lieu : la raison est indiquée au-dessus des boutons."
      : captureRefusalNotice(code),
  );
  if (sent) window.close();
  else void showPage();
});
onClick("open", async () => {
  if (await send("open", captureRefusalNotice("capture-unavailable"))) window.close();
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
api.tabs.onUpdated.addListener(() => void showPage());
api.tabs.onActivated.addListener(() => void showPage());
api.runtime.sendMessage({ kind: "state" }).then(
  (reply) => show(reply.ok && reply.consented === true),
  () => status("L’extension ne répond pas."),
);
