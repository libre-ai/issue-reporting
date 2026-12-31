import { expect, test } from "bun:test";
import { packageZip } from "../build/package";
import { signedPackageDifferences, unzip } from "./signed-package";
import { testZip } from "./test-zip";

const file = (path: string, text: string) => ({ path, bytes: new TextEncoder().encode(text) });
const built = packageZip([file("manifest.json", "{}"), file("background.js", "1;")]);
const signature = ["META-INF/mozilla.rsa", "sig"] as const;
const same = [["manifest.json", "{}"], ["background.js", "1;"], signature] as const;

test("a signed package that only adds its signature carries the built package", () => {
  for (const method of [0, 8] as const)
    expect(signedPackageDifferences(built, testZip(same, method))).toEqual([]);
});

test("any changed, added, missing or unsigned content is reported", () => {
  const differences = (entries: Parameters<typeof testZip>[0]) =>
    signedPackageDifferences(built, testZip(entries));
  expect(differences([["manifest.json", "{ }"], ["background.js", "1;"], signature])).toEqual([
    "changed: manifest.json",
  ]);
  expect(differences([...same, ["extra.js", "2;"]])).toEqual(["added: extra.js"]);
  expect(differences([["manifest.json", "{}"], signature])).toEqual(["missing: background.js"]);
  expect(differences(same.slice(0, 2))).toEqual(["not signed: no META-INF signature"]);
});

test("an ambiguous or oversized archive is refused before it is compared", () => {
  expect(() => unzip(testZip([...same, ["manifest.json", "evil"]]))).toThrow("zip.duplicate");
  expect(() => unzip(new Uint8Array(10))).toThrow("zip.end");
  expect(() => unzip(testZip([["a", "x".repeat(100)]]), 50)).toThrow("zip.size");
});
