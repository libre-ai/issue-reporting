/**
 * The browsers the journey drives: exact versions, downloaded from their publishers into the
 * ignored `.tools/journey/`, checked against pinned digests. Linux x86-64 only.
 *   bun run journey:browsers
 */
import { mkdir, rm } from "node:fs/promises";
import { join, resolve } from "node:path";

export const toolsDirectory = join(resolve(import.meta.dir, "../.."), ".tools/journey");
export const DEFAULT_BINARIES = {
  chrome: join(toolsDirectory, "chrome/opt/google/chrome/chrome"),
  firefox: join(toolsDirectory, "firefox/firefox"),
  geckodriver: join(toolsDirectory, "geckodriver/geckodriver"),
};
const DOWNLOADS = [
  {
    name: "chrome",
    url: "https://dl.google.com/linux/chrome/deb/pool/main/g/google-chrome-stable/google-chrome-stable_159.0.8154.112-1_amd64.deb",
    sha256: "41145cd1d7b45a1e6138cb5dd57af3ceadd500693c011638c9befc8be8cede84",
  },
  {
    name: "firefox",
    url: "https://ftp.mozilla.org/pub/firefox/releases/162.0.2/linux-x86_64/fr/firefox-162.0.2.tar.xz",
    sha256: "7c9f5a477bf0be79a67236c28edd5367eb8039345365db503a4eceab72a67156",
  },
  {
    name: "geckodriver",
    url: "https://github.com/mozilla/geckodriver/releases/download/v0.37.1/geckodriver-v0.37.1-linux64.tar.gz",
    sha256: "e815130ea95983e162ae91843b48d3a3ce991735635fce83a647afde21e09f7e",
  },
] as const;

function run(command: string[], cwd: string): void {
  const result = Bun.spawnSync(command, { cwd, stdout: "inherit", stderr: "inherit" });
  if (result.exitCode !== 0) throw new Error(`Failed: ${command.join(" ")}`);
}

if (import.meta.main) {
  const cache = join(toolsDirectory, "dl");
  await mkdir(cache, { recursive: true });
  for (const { name, url, sha256 } of DOWNLOADS) {
    const archive = join(cache, url.slice(url.lastIndexOf("/") + 1));
    if (!(await Bun.file(archive).exists())) {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      await Bun.write(archive, response);
    }
    const digest = new Bun.CryptoHasher("sha256")
      .update(await Bun.file(archive).arrayBuffer())
      .digest("hex");
    if (digest !== sha256) throw new Error(`${archive}: digest ${digest}, expected ${sha256}`);
    const target = join(toolsDirectory, name);
    await rm(target, { recursive: true, force: true });
    await mkdir(target, { recursive: true });
    if (name === "chrome") {
      run(["ar", "x", archive, "data.tar.xz"], target);
      run(["tar", "-xf", "data.tar.xz"], target);
      await rm(join(target, "data.tar.xz"));
    } else if (name === "firefox") run(["tar", "-xf", archive, "--strip-components=1"], target);
    else run(["tar", "-xf", archive], target);
    console.info(`${name}: ${url}`);
  }
}
