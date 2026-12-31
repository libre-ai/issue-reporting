import { browserApi } from "./browser-api";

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

function show(consented: boolean): void {
  element("consent").hidden = consented;
  element("actions").hidden = !consented;
  element("withdrawal").hidden = true;
}

/** Sends one request; shows `failure` and returns false when it is refused. */
async function send(kind: string, failure: string): Promise<boolean> {
  try {
    const reply = await api.runtime.sendMessage({ kind });
    if (!reply.ok) throw new Error("Unavailable");
    status("");
    return true;
  } catch {
    status(failure);
    return false;
  }
}

for (const kind of ["capture", "open"] as const)
  onClick(kind, async () => {
    const sent = await send(
      kind,
      "Ouverture impossible. Vérifiez les permissions et gardez la page web active, puis réessayez.",
    );
    if (sent) window.close();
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

api.runtime.sendMessage({ kind: "state" }).then(
  (reply) => show(reply.ok && reply.consented === true),
  () => status("L’extension ne répond pas."),
);
