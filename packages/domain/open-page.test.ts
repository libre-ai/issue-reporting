import { expect, test } from "bun:test";
import { SEALING } from "../draft-storage/passphrase.ts";
import { ARCHIVE_MAGIC, sealArchive } from "./sealed.ts";
import { writeZip } from "./zip.ts";

const page = await Bun.file(
  new URL("../../docs/issue-reporting-open.html", import.meta.url),
).text();
const between = (tag: string) => page.split(`<${tag}>`)[1]?.split(`</${tag}>`)[0] ?? "";
const script = between("script");
const sha256 = (text: string) =>
  `'sha256-${new Bun.CryptoHasher("sha256").update(text).digest("base64")}'`;

// The page as shipped, evaluated without a document: only its two pure functions are used here.
const { openSealed, readStoredZip } = new Function(
  `${script}; return { openSealed, readStoredZip };`,
)() as {
  openSealed(sealed: Uint8Array, passphrase: string): Promise<Uint8Array<ArrayBuffer>>;
  readStoredZip(zip: Uint8Array): { path: string; bytes: Uint8Array }[];
};

const file = (path: string, text: string) => ({ path, bytes: new TextEncoder().encode(text) });
const files = [file("README.md", "# synthetic"), file("manifest.json", "{}")];

test("the standalone page opens what the extension seals, byte for byte", async () => {
  const zip = writeZip(files);
  const sealed = await sealArchive(zip, "synthetic archive passphrase");
  const opened = await openSealed(sealed, "synthetic archive passphrase");
  expect(opened).toEqual(zip);
  expect(readStoredZip(opened)).toEqual(files);
  await expect(openSealed(sealed, "another passphrase here")).rejects.toThrow();
});

test("the page repeats the sealing parameters exactly", () => {
  expect(script).toContain(`const ITERATIONS = ${SEALING.iterations};`);
  expect(script).toContain(`const SALT_BYTES = ${SEALING.saltBytes};`);
  expect(script).toContain(`const IV_BYTES = ${SEALING.ivBytes};`);
  expect(script).toContain(`const MAGIC = ${JSON.stringify(ARCHIVE_MAGIC)};`);
});

test("the page runs only its own code and cannot reach the network", () => {
  const policy = page.split('Content-Security-Policy" content="')[1]?.split('"')[0] ?? "";
  expect(policy).toContain(`script-src ${sha256(script)}`);
  expect(policy).toContain(`style-src ${sha256(between("style"))}`);
  for (const directive of ["default-src 'none'", "connect-src 'none'", "form-action 'none'"])
    expect(policy).toContain(directive);
  expect(page).not.toMatch(/(src|href)="(https?:)?\/\//u);
  expect(script).not.toMatch(/innerHTML|fetch\(|XMLHttpRequest|WebSocket|eval\(/u);
});

test("a hostile member name is refused", () => {
  const zip = writeZip(files);
  // Same length, a path that leaves the archive.
  const bytes = Buffer.from(zip).toString("latin1").replaceAll("README.md", "../../../x");
  expect(() => readStoredZip(new Uint8Array(Buffer.from(bytes, "latin1")))).toThrow();
});
