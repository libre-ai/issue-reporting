import type { Rectangle } from "../../packages/capture-core/pixels.ts";
import type { PageState } from "./capture.ts";

/** Fields the local export contract refuses to leave empty. */
const REQUIRED = ["expected", "observed", "application", "environment"] as const;
export type RequiredField = (typeof REQUIRED)[number];

export function missingForExport(values: Record<RequiredField, string>): RequiredField[] {
  return REQUIRED.filter((field) => values[field].length === 0);
}

export function draftLabel(position: number, expiresAt: number, timeZone?: string): string {
  const date = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone,
  }).format(expiresAt);
  return `Brouillon ${position} — expire le ${date}`;
}

export function maskList(masks: readonly Rectangle[]): string {
  if (masks.length === 0) return "Aucun masque vidéo.";
  return masks
    .map((m, index) => `Masque ${index + 1} : x ${m.x}, y ${m.y}, ${m.width} × ${m.height} pixels.`)
    .join(" ");
}

const AGAIN = "fermez cette fenêtre, puis cliquez de nouveau sur l’icône de l’extension.";

/** What the popup says of the page before any capture; empty when there is nothing to say. */
export function pageNotice(state: PageState): string {
  switch (state) {
    case "ready":
      return "";
    case "loading":
      return "La page charge encore : une capture montrera ce qui est déjà affiché.";
    case "no-access-loading":
      return `La page charge encore : le navigateur n’a pas donné à l’extension l’accès à cet onglet. Quand la page est affichée, ${AGAIN}`;
    case "no-access":
      // Chrome shows its own pages (settings, new tab, empty page) exactly like a web page it
      // has not given access to: the advice is for a web page, and the rest is said too.
      return `Le navigateur n’a pas donné à l’extension l’accès à cet onglet. Si c’est une page web, ${AGAIN} Les pages du navigateur lui-même (réglages, nouvel onglet, page vide) ne peuvent pas être capturées.`;
    case "not-web":
      return "Cette page ne peut pas être capturée : seules les pages web (http ou https) le sont. Créer ou reprendre un brouillon reste possible.";
  }
}

/** What the popup says when the review page cannot be opened. */
export const OPEN_REFUSAL = "Ouverture impossible. Vérifiez les permissions, puis réessayez.";

/** What the popup says when the background refuses to capture. */
export function captureRefusalNotice(code: string): string {
  if (code === "capture-changed")
    return "La page a changé pendant la capture : rien n’a été gardé. Réessayez quand elle est stable.";
  if (code === "capture-busy") return "Une capture est déjà en cours : attendez qu’elle aboutisse.";
  // Chrome shows its extension store as an ordinary web page, then refuses the picture.
  return "La capture n’a pas eu lieu. Le navigateur refuse certaines pages, comme son magasin d’extensions : elles ne peuvent pas être capturées. Sur une autre page web, gardez-la active, puis réessayez.";
}

/**
 * What the status line says when a capture is refused because the page is out of reach.
 * `notice` is what the popup shows above its buttons at that moment: when it is empty, the
 * status gives the reason itself.
 */
export function unavailableStatus(notice: string): string {
  if (notice !== "")
    return "La capture n’a pas eu lieu : la raison est indiquée au-dessus des boutons.";
  return `La capture n’a pas eu lieu : le navigateur n’a pas donné à l’extension l’accès à cet onglet, ou ce n’est pas une page web. Sur une page web affichée, ${AGAIN}`;
}
