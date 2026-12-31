import { expect, test } from "bun:test";
import { join, resolve } from "node:path";
import metadata from "../../docs/store/amo-metadata.json";
import { extensionManifest } from "./manifest";
import { DISPLAY_NAME } from "./name";

const root = resolve(import.meta.dir, "../..");
const read = (path: string) => Bun.file(join(root, path)).text();
// The former product name, as a name or an identifier. In French, `signalement` stays a common noun.
const FORMER = /Signalement|signalement[-@_]|\.signalement/u;

test("the built extensions carry the displayed name and nothing of the former one", async () => {
  const built = Bun.spawnSync([process.execPath, join(root, "tools/build/extensions.ts")]);
  expect(built.exitCode).toBe(0);
  for (const browser of ["chrome", "firefox"]) {
    const inventory = (await Bun.file(
      join(root, "dist/extensions", browser, "build-evidence.json"),
    ).json()) as { files: { path: string }[] };
    let text = "";
    for (const { path } of inventory.files)
      if (!path.endsWith(".png")) text += await read(join("dist/extensions", browser, path));
    expect(text).not.toMatch(FORMER);
    expect(text).not.toContain("%NAME%");
    expect(text).toContain(`<h1>${DISPLAY_NAME}</h1>`);
  }
});

// Changing the name in one line makes this list the written places to follow.
test("the listings, the install page and the policy use the same name", async () => {
  expect(extensionManifest("chrome").name).toBe(`${DISPLAY_NAME} — capture locale relue`);
  expect(metadata.name.fr).toBe(extensionManifest("chrome").name);
  for (const path of [
    "docs/INSTALL.md",
    "docs/store/listing.md",
    "docs/store/privacy-policy.md",
    "docs/releases/0.1.0.md",
    "docs/store/amo-metadata.json",
  ]) {
    const text = await read(path);
    expect(text).toContain(DISPLAY_NAME);
    expect(text).not.toMatch(FORMER);
  }
});

// Without it, Chrome and Firefox keep typed text in clear in their session files (the journey's
// disk search fails).
test("no field of the review page lets the browser remember what is typed", async () => {
  const page = await read("apps/extension-shared/editor.html");
  const fields = page.match(/<(textarea|input)\b[^>]*>/gu) ?? [];
  const typed = fields.filter((tag) => !/type="(checkbox|number)"/u.test(tag));
  expect(typed.length).toBeGreaterThan(0);
  for (const tag of typed) expect(tag).toContain('autocomplete="off"');
});
