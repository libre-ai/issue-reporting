/**
 * Compares a package signed by a store with the package built here: apart from the signature
 * under META-INF/, both must hold the same names with the same bytes.
 *   bun tools/stores/signed-package.ts built.zip signed.xpi
 */
import { inflateRawSync } from "node:zlib";

const SIGNATURE = /^META-INF\//;
const SIGNED = ["META-INF/mozilla.rsa", "META-INF/cose.sig"];

/** Bounded ZIP reader for archives received from outside; nothing is written to disk. */
export function unzip(input: Uint8Array, maxTotal = 32 * 1024 ** 2): Map<string, Uint8Array> {
  const view = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  let end = view.length - 22;
  while (end >= 0 && end > view.length - 22 - 65536 && view.readUInt32LE(end) !== 0x06054b50)
    end -= 1;
  if (end < 0 || view.readUInt32LE(end) !== 0x06054b50) throw new Error("zip.end");
  const count = view.readUInt16LE(end + 10);
  let cursor = view.readUInt32LE(end + 16);
  let total = 0;
  const files = new Map<string, Uint8Array>();
  for (let index = 0; index < count; index += 1) {
    if (view.readUInt32LE(cursor) !== 0x02014b50) throw new Error("zip.central");
    const method = view.readUInt16LE(cursor + 10);
    const stored = view.readUInt32LE(cursor + 20);
    const size = view.readUInt32LE(cursor + 24);
    const nameLength = view.readUInt16LE(cursor + 28);
    const local = view.readUInt32LE(cursor + 42);
    const name = view.toString("utf8", cursor + 46, cursor + 46 + nameLength);
    cursor += 46 + nameLength + view.readUInt16LE(cursor + 30) + view.readUInt16LE(cursor + 32);
    total += size;
    if (total > maxTotal) throw new Error("zip.size");
    if (files.has(name)) throw new Error("zip.duplicate");
    if (view.readUInt32LE(local) !== 0x04034b50) throw new Error("zip.local");
    const start = local + 30 + view.readUInt16LE(local + 26) + view.readUInt16LE(local + 28);
    const data = view.subarray(start, start + stored);
    if (method !== 0 && method !== 8) throw new Error("zip.method");
    const bytes = method === 0 ? data : inflateRawSync(data, { maxOutputLength: size || 1 });
    if (data.length !== stored || bytes.length !== size) throw new Error("zip.truncated");
    files.set(name, bytes);
  }
  return files;
}

export function signedPackageDifferences(built: Uint8Array, signed: Uint8Array): string[] {
  const expected = unzip(built);
  const actual = unzip(signed);
  const differences: string[] = [];
  if (!SIGNED.some((name) => actual.has(name)))
    differences.push("not signed: no META-INF signature");
  for (const [name, bytes] of expected) {
    const other = actual.get(name);
    if (!other) differences.push(`missing: ${name}`);
    else if (Buffer.compare(bytes, other) !== 0) differences.push(`changed: ${name}`);
  }
  for (const name of actual.keys())
    if (!expected.has(name) && !SIGNATURE.test(name)) differences.push(`added: ${name}`);
  return differences;
}

if (import.meta.main) {
  const [built, signed] = process.argv.slice(2);
  if (!built || !signed) throw new Error("signed-package.ts built.zip signed.xpi");
  const read = async (path: string) => new Uint8Array(await Bun.file(path).arrayBuffer());
  const differences = signedPackageDifferences(await read(built), await read(signed));
  for (const difference of differences) console.error(`::error::${difference}`);
  if (differences.length) process.exit(1);
  console.log("The signed package carries exactly the built package.");
}
