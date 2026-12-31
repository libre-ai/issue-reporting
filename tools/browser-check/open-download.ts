/** The checks open the downloaded archive as its recipient would, before verifying the ZIP. */
import { openArchive } from "../../packages/domain/sealed";

export const ARCHIVE_PHRASE = "synthetic archive passphrase";
export const FILL_ARCHIVE_PHRASE = `for (const id of ['archive-passphrase','archive-passphrase-confirm']) document.getElementById(id).value='${ARCHIVE_PHRASE}'`;

/** Writes the decrypted ZIP next to the download: synthetic data only. */
export async function openDownload(sealedPath: string, zipPath: string): Promise<void> {
  const sealed = new Uint8Array(await Bun.file(sealedPath).arrayBuffer());
  await Bun.write(zipPath, await openArchive(sealed, ARCHIVE_PHRASE));
}
