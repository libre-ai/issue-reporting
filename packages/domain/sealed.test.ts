import { expect, test } from "bun:test";
import { PASSPHRASE, SEALING } from "../draft-storage/passphrase.ts";
import { openArchive, sealArchive } from "./sealed.ts";

const plain = new TextEncoder().encode("PK synthetic archive content, never written in clear");
const phrase = "synthetic archive passphrase";

test("an archive is sealed with the parameters of the drafts", () => {
  expect(SEALING).toEqual({
    kdf: "PBKDF2",
    hash: "SHA-256",
    iterations: 600_000,
    saltBytes: 16,
    cipher: "AES-GCM",
    keyBits: 256,
    ivBytes: 12,
    tagBits: 128,
  });
  expect(PASSPHRASE).toEqual({ min: 12, max: 1024 });
});

test("a sealed archive opens only with its passphrase and hides its content", async () => {
  const sealed = await sealArchive(plain, phrase);
  expect(Buffer.from(sealed).includes("synthetic archive content")).toBe(false);
  expect(sealed.length).toBe(8 + 16 + 12 + plain.length + 16);
  expect(await openArchive(sealed, phrase)).toEqual(plain);
  await expect(openArchive(sealed, `${phrase}x`)).rejects.toThrow("archive.unreadable");
});

test("two archives of the same content share neither salt nor nonce", async () => {
  const [first, second] = await Promise.all([
    sealArchive(plain, phrase),
    sealArchive(plain, phrase),
  ]);
  expect(first.subarray(8, 24)).not.toEqual(second.subarray(8, 24));
  expect(first.subarray(24, 36)).not.toEqual(second.subarray(24, 36));
});

test("any changed byte, a foreign file or a weak passphrase is refused", async () => {
  const sealed = await sealArchive(plain, phrase);
  for (const index of [0, 8, 24, 36, sealed.length - 1]) {
    const altered = sealed.slice();
    altered[index] = (altered[index] ?? 0) ^ 1;
    await expect(openArchive(altered, phrase)).rejects.toThrow("archive.unreadable");
  }
  await expect(openArchive(plain.slice(), phrase)).rejects.toThrow("archive.unreadable");
  await expect(sealArchive(plain, "short")).rejects.toThrow("passphrase.length");
});
