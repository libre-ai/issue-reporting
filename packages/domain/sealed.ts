/**
 * The exported file: the reviewed ZIP, encrypted before it leaves memory.
 *   magic (8) | salt (16) | nonce (12) | AES-256-GCM ciphertext and tag
 * The first 36 bytes are authenticated with the content. Format: docs/contracts/encrypted-archive.md.
 */
import { deriveKey, SEALING } from "../draft-storage/passphrase.ts";

export const ARCHIVE_MAGIC = "IRARCH\u0000\u0001";
const HEADER = ARCHIVE_MAGIC.length + SEALING.saltBytes + SEALING.ivBytes;

const algorithm = (header: Uint8Array<ArrayBuffer>) => ({
  name: SEALING.cipher,
  iv: header.slice(ARCHIVE_MAGIC.length + SEALING.saltBytes),
  additionalData: header,
  tagLength: SEALING.tagBits,
});

export async function sealArchive(
  zip: Uint8Array<ArrayBuffer>,
  passphrase: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const header = new Uint8Array(HEADER);
  header.set(new TextEncoder().encode(ARCHIVE_MAGIC));
  crypto.getRandomValues(header.subarray(ARCHIVE_MAGIC.length));
  const salt = header.slice(ARCHIVE_MAGIC.length, ARCHIVE_MAGIC.length + SEALING.saltBytes);
  const key = await deriveKey(passphrase, salt);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(algorithm(header), key, zip));
  const sealed = new Uint8Array(HEADER + ciphertext.length);
  sealed.set(header);
  sealed.set(ciphertext, HEADER);
  return sealed;
}

/** Used by the checks; the recipient uses the standalone page, which does the same. */
export async function openArchive(
  sealed: Uint8Array<ArrayBuffer>,
  passphrase: string,
): Promise<Uint8Array<ArrayBuffer>> {
  try {
    const header = sealed.slice(0, HEADER);
    const salt = header.slice(ARCHIVE_MAGIC.length, ARCHIVE_MAGIC.length + SEALING.saltBytes);
    const key = await deriveKey(passphrase, salt);
    return new Uint8Array(
      await crypto.subtle.decrypt(algorithm(header), key, sealed.subarray(HEADER)),
    );
  } catch {
    throw new Error("archive.unreadable");
  }
}
