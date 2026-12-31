import type { Rectangle } from "../../packages/capture-core/pixels.ts";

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
