/**
 * How a passphrase becomes a key, for the drafts and for the exported archive alike. The page that
 * opens an archive (docs/issue-reporting-open.html) repeats these values; a test compares them.
 */
export const SEALING = {
  kdf: "PBKDF2",
  hash: "SHA-256",
  iterations: 600_000,
  saltBytes: 16,
  cipher: "AES-GCM",
  keyBits: 256,
  ivBytes: 12,
  tagBits: 128,
} as const;

export const PASSPHRASE = { min: 12, max: 1024 } as const;

/** Not extractable; the encoded passphrase is wiped as soon as it has been imported. */
export async function deriveKey(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  if (passphrase.length < PASSPHRASE.min || passphrase.length > PASSPHRASE.max)
    throw new Error("passphrase.length");
  const material = new TextEncoder().encode(passphrase);
  let base: CryptoKey;
  try {
    base = await crypto.subtle.importKey("raw", material, SEALING.kdf, false, ["deriveKey"]);
  } finally {
    material.fill(0);
  }
  return crypto.subtle.deriveKey(
    { name: SEALING.kdf, salt, iterations: SEALING.iterations, hash: SEALING.hash },
    base,
    { name: SEALING.cipher, length: SEALING.keyBits },
    false,
    ["encrypt", "decrypt"],
  );
}
