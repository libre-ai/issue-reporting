import { expect, test } from "bun:test";
import { draftLabel, maskList, missingForExport } from "./guidance";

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
