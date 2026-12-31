import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { type ArchiveFile, crc32 } from "../../packages/domain/zip";
import { extensionManifest } from "./manifest";

const encoder = new TextEncoder();
const byPath = (a: ArchiveFile, b: ArchiveFile) => (a.path < b.path ? -1 : 1);

/**
 * Store-only ZIP of a flat extension directory: sorted names, fixed DOS date, no
 * extra field. The export writer of `packages/domain` accepts Dossier paths only.
 */
export function packageZip(files: readonly ArchiveFile[]): Uint8Array<ArrayBuffer> {
  const ordered = [...files].sort(byPath);
  const names = ordered.map((file) => file.path);
  if (
    new Set(names).size !== names.length ||
    names.some((name) => !/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(name))
  )
    throw new Error("package.path");
  const size = ordered.reduce((sum, f) => sum + 76 + f.path.length * 2 + f.bytes.length, 22);
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  const central: { file: ArchiveFile; crc: number; offset: number }[] = [];
  let offset = 0;
  // Fields shared by the local header and the central directory entry.
  const header = (at: number, file: ArchiveFile, crc: number) => {
    view.setUint16(at, 20, true);
    view.setUint16(at + 8, 33, true);
    view.setUint32(at + 10, crc, true);
    view.setUint32(at + 14, file.bytes.length, true);
    view.setUint32(at + 18, file.bytes.length, true);
    view.setUint16(at + 22, file.path.length, true);
  };
  for (const file of ordered) {
    const crc = crc32(file.bytes);
    central.push({ file, crc, offset });
    view.setUint32(offset, 0x04034b50, true);
    header(offset + 4, file, crc);
    bytes.set(encoder.encode(file.path), offset + 30);
    bytes.set(file.bytes, offset + 30 + file.path.length);
    offset += 30 + file.path.length + file.bytes.length;
  }
  const directory = offset;
  for (const { file, crc, offset: local } of central) {
    view.setUint32(offset, 0x02014b50, true);
    view.setUint16(offset + 4, 20, true);
    header(offset + 6, file, crc);
    view.setUint32(offset + 42, local, true);
    bytes.set(encoder.encode(file.path), offset + 46);
    offset += 46 + file.path.length;
  }
  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 8, ordered.length, true);
  view.setUint16(offset + 10, ordered.length, true);
  view.setUint32(offset + 12, offset - directory, true);
  view.setUint32(offset + 16, directory, true);
  return bytes;
}

export function checksumLines(files: readonly ArchiveFile[]): string {
  return [...files]
    .sort(byPath)
    .map(
      (file) =>
        `${new Bun.CryptoHasher("sha256").update(file.bytes).digest("hex")}  ${file.path}\n`,
    )
    .join("");
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "../..");
  const output = join(root, "dist/packages");
  const built = Bun.spawnSync([process.execPath, join(import.meta.dir, "extensions.ts")], {
    cwd: root,
    stdout: "inherit",
    stderr: "inherit",
  });
  if (built.exitCode !== 0) throw new Error("package.build");
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  const packages: ArchiveFile[] = [];
  // Safari needs an Xcode wrapper and is not qualified: no Safari download is offered.
  for (const browser of ["chrome", "firefox"] as const) {
    const directory = join(root, "dist/extensions", browser);
    const inventory = (await Bun.file(join(directory, "build-evidence.json")).json()) as {
      files: { path: string }[];
    };
    const files = await Promise.all(
      inventory.files.map(async ({ path }) => ({
        path,
        bytes: new Uint8Array(await Bun.file(join(directory, path)).arrayBuffer()),
      })),
    );
    const name = `issue-reporting-${browser}-${extensionManifest(browser).version}.zip`;
    const bytes = packageZip(files);
    await Bun.write(join(output, name), bytes);
    packages.push({ path: name, bytes });
  }
  // For whoever receives an archive: opens it without the extension.
  const page = "issue-reporting-open.html";
  const html = new Uint8Array(await Bun.file(join(root, "docs", page)).arrayBuffer());
  await Bun.write(join(output, page), html);
  packages.push({ path: page, bytes: html });
  const sums = checksumLines(packages);
  await Bun.write(join(output, "SHA256SUMS"), sums);
  process.stdout.write(sums);
}
