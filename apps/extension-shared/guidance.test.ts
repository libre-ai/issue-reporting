import { expect, test } from "bun:test";
import {
  captureRefusalNotice,
  draftLabel,
  maskList,
  missingForExport,
  pageNotice,
} from "./guidance";

test("every field the export contract requires is named when missing", () => {
  expect(
    missingForExport({ expected: "", observed: "x", application: "", environment: "" }),
  ).toEqual(["expected", "application", "environment"]);
  expect(
    missingForExport({ expected: "a", observed: "b", application: "c", environment: "d" }),
  ).toEqual([]);
});

test("a draft is offered by its expiry date, not by its identifier", () => {
  expect(draftLabel(2, Date.UTC(2027, 0, 1, 3, 33), "UTC")).toBe(
    "Brouillon 2 — expire le 01/01/2027 03:33",
  );
});

test("video masks are listed in words, including when there is none", () => {
  expect(maskList([])).toBe("Aucun masque vidéo.");
  expect(maskList([{ x: 1, y: 2, width: 3, height: 4 }])).toBe(
    "Masque 1 : x 1, y 2, 3 × 4 pixels.",
  );
});

test("a page that can be captured needs no notice", () => {
  expect(pageNotice("ready")).toBe("");
});

test("a page out of reach says to click the extension icon again, since only that gives access", () => {
  for (const state of ["no-access", "no-access-loading"] as const) {
    expect(pageNotice(state)).toContain("fermez cette fenêtre");
    expect(pageNotice(state)).toContain("cliquez de nouveau sur l’icône de l’extension");
  }
  expect(pageNotice("no-access-loading")).toContain("charge encore");
  expect(pageNotice("no-access")).not.toContain("charge encore");
});

test("a loading page and a page that is not a web page each get their own words", () => {
  expect(pageNotice("loading")).toContain("charge encore");
  expect(pageNotice("loading")).not.toContain("icône");
  expect(pageNotice("not-web")).toContain("http");
});

test("a refused capture is explained by its code; an unknown code gets the general advice", () => {
  expect(captureRefusalNotice("capture-changed")).toContain("a changé pendant la capture");
  expect(captureRefusalNotice("capture-busy")).toContain("déjà en cours");
  expect(captureRefusalNotice("capture-unavailable")).toContain("Ouverture impossible");
  expect(captureRefusalNotice("anything else")).toBe(captureRefusalNotice("capture-unavailable"));
});
