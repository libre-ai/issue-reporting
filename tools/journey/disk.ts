/**
 * Looks for clear text left on disk by the browser. Firefox compresses its session files with LZ4
 * ("mozLz4"), so those are decompressed before being searched.
 */
import { readdir } from "node:fs/promises";
import { join } from "node:path";

const MOZLZ4 = "mozLz40\0";

/** LZ4 block format, as used after the 8-byte magic and 4-byte size of a mozLz4 file. */
export function unMozLz4(input: Uint8Array): Uint8Array {
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  const output = new Uint8Array(view.getUint32(8, true));
  let at = 12;
  let out = 0;
  const length = (start: number) => {
    let total = start;
    if (start === 15) {
      let next = 255;
      while (next === 255) {
        next = input[at++] ?? 0;
        total += next;
      }
    }
    return total;
  };
  while (at < input.length) {
    const token = input[at++] ?? 0;
    const literals = length(token >> 4);
    output.set(input.subarray(at, at + literals), out);
    at += literals;
    out += literals;
    if (at >= input.length) break;
    const offset = (input[at] ?? 0) | ((input[at + 1] ?? 0) << 8);
    at += 2;
    let match = length(token & 15) + 4;
    while (match-- > 0) {
      output[out] = output[out - offset] ?? 0;
      out += 1;
    }
  }
  return output;
}

/**
 * Files under `directory` holding one of the texts or having one of the digests. A text is sought
 * as UTF-8, UTF-16 and Latin-1, which is how browser engines keep a string without wide characters.
 */
export async function clearCopies(
  directory: string,
  texts: readonly string[],
  digests: readonly string[],
): Promise<{ found: string[]; files: number }> {
  const needles = texts.flatMap((text) => [
    Buffer.from(text),
    Buffer.from(text, "utf16le"),
    // Latin-1 cannot write other characters: such a text has no third form.
    ...([...text].every((character) => character.charCodeAt(0) <= 0xff)
      ? [Buffer.from(text, "latin1")]
      : []),
  ]);
  const found: string[] = [];
  let files = 0;
  for (const entry of await readdir(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    let bytes = Buffer.from(await Bun.file(path).arrayBuffer());
    files += 1;
    if (bytes.subarray(0, MOZLZ4.length).toString("latin1") === MOZLZ4)
      bytes = Buffer.from(unMozLz4(bytes));
    const digest = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
    if (needles.some((needle) => bytes.includes(needle)) || digests.includes(digest))
      found.push(path.slice(directory.length + 1));
  }
  return { found, files };
}
