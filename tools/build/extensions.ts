import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { extensionManifest, ICON_SIZES } from "./manifest";
import { DISPLAY_NAME } from "./name";

const root = resolve(import.meta.dir, "../..");
const source = join(root, "apps/extension-shared");
for (const browser of ["chrome", "firefox", "safari"] as const) {
  const outdir = join(root, "dist/extensions", browser);
  await mkdir(outdir, { recursive: true });
  const result = await Bun.build({
    entrypoints: ["background.ts", "popup.ts", "editor.ts"].map((file) => join(source, file)),
    outdir,
    target: "browser",
    format: "iife",
    minify: false,
    sourcemap: "none",
  });
  if (!result.success) throw new AggregateError(result.logs, "Extension build failed");
  for (const name of ["popup.html", "editor.html", "styles.css"]) {
    const content = await Bun.file(join(source, name)).text();
    await Bun.write(join(outdir, name), content.replaceAll("%NAME%", DISPLAY_NAME));
  }
  await Bun.write(
    join(outdir, "THIRD-PARTY-NOTICES.txt"),
    Bun.file(join(root, "LICENSES/MIT.txt")),
  );
  await Bun.write(join(outdir, "LICENSE.txt"), Bun.file(join(root, "LICENSES/EUPL-1.2.txt")));
  await Bun.write(
    join(outdir, "PROJECT-NOTICE.txt"),
    `${DISPLAY_NAME}\nCopyright 2026 Libre AI contributors\nLicensed under EUPL-1.2; see LICENSE.txt.\nSource: https://github.com/libre-ai/issue-reporting\nGenerated Ajv validator: MIT; see THIRD-PARTY-NOTICES.txt.\n`,
  );
  await Bun.write(
    join(outdir, "manifest.json"),
    `${JSON.stringify(extensionManifest(browser), null, 2)}\n`,
  );
  // PNG are derived at build time: the repository tracks only the SVG source.
  const icons = ICON_SIZES.map((size) => {
    const name = `icon-${size}.png`;
    const rendered = Bun.spawnSync(
      [
        "rsvg-convert",
        `--width=${size}`,
        `--height=${size}`,
        `--output=${join(outdir, name)}`,
        join(source, "icon.svg"),
      ],
      { stderr: "inherit" },
    );
    if (rendered.exitCode !== 0) throw new Error("Icons did not render (is librsvg installed?)");
    return name;
  });
  const files = await Promise.all(
    [
      "background.js",
      "popup.js",
      "editor.js",
      "popup.html",
      "editor.html",
      "styles.css",
      "manifest.json",
      "THIRD-PARTY-NOTICES.txt",
      "LICENSE.txt",
      "PROJECT-NOTICE.txt",
      ...icons,
    ].map(async (path) => ({
      path,
      sha256: new Bun.CryptoHasher("sha256")
        .update(await Bun.file(join(outdir, path)).arrayBuffer())
        .digest("hex"),
    })),
  );
  await Bun.write(
    join(outdir, "build-evidence.json"),
    `${JSON.stringify({ browser, qualification: "unverified", runtime: Bun.version, files }, null, 2)}\n`,
  );
  console.info(
    `Built ${browser}: ${files.length} files; capability qualification remains separate`,
  );
}
