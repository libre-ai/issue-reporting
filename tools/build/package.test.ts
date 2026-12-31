import { expect, test } from "bun:test";
import packageJson from "../../package.json";
import { extensionManifest } from "./manifest";
import { checksumLines, packageZip } from "./package";

const file = (path: string, text: string) => ({ path, bytes: new TextEncoder().encode(text) });

test("a package is a function of its files only, whatever their order", () => {
  const files = [file("manifest.json", "{}"), file("background.js", "1;")];
  const first = packageZip(files);
  expect(packageZip([...files].reverse())).toEqual(first);
  const view = new DataView(first.buffer);
  expect(view.getUint32(0, true)).toBe(0x04034b50);
  // Fixed DOS date and time: no clock enters the bytes.
  expect([view.getUint16(10, true), view.getUint16(12, true)]).toEqual([0, 33]);
  expect(view.getUint32(first.length - 22, true)).toBe(0x06054b50);
});

test("a package refuses duplicate and escaping names", () => {
  expect(() => packageZip([file("a.js", "1"), file("a.js", "2")])).toThrow("package.path");
  for (const path of ["../a.js", "/a.js", "a/b.js", ""])
    expect(() => packageZip([file(path, "1")])).toThrow("package.path");
});

test("checksums use the sha256sum format a person can verify", () => {
  expect(checksumLines([file("b.zip", "b"), file("a.zip", "")])).toBe(
    "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  a.zip\n" +
      "3e23e8160039594a33894f6564e1b1348bbd7a0088d42c4acb73eeaed59c009d  b.zip\n",
  );
});

test("the released version is written once and agreed by every manifest", () => {
  for (const target of ["chrome", "firefox", "safari"] as const)
    expect(extensionManifest(target).version).toBe(packageJson.version);
});
