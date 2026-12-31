import { expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clearCopies, unMozLz4 } from "./disk";

// "abcabcabcabc!": three literals, a 9-byte match 3 back, then one literal.
const block = Buffer.concat([
  Buffer.from("mozLz40\0"),
  Buffer.from([13, 0, 0, 0, 0x35]),
  Buffer.from("abc"),
  Buffer.from([3, 0, 0x10]),
  Buffer.from("!"),
]);

test("a compressed session file is read", () => {
  expect(Buffer.from(unMozLz4(block)).toString()).toBe("abcabcabcabc!");
});

test("clear text is found whatever its encoding or compression, and by digest", async () => {
  const directory = await mkdtemp(join(tmpdir(), "issue-reporting-disk-test-"));
  try {
    await Bun.write(join(directory, "a/session.jsonlz4"), block);
    await Bun.write(join(directory, "wide"), Buffer.from("phrase", "utf16le"));
    await Bun.write(join(directory, "image"), "pixels");
    await Bun.write(join(directory, "other"), "nothing here");
    const digest = new Bun.CryptoHasher("sha256").update("pixels").digest("hex");
    const { found, files } = await clearCopies(directory, ["cabcab", "phrase"], [digest]);
    expect(found.sort()).toEqual(["a/session.jsonlz4", "image", "wide"]);
    expect(files).toBe(4);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
