/**
 * Refuses a publication before anything is built.
 *   bun tools/build/release-preflight.ts 0.1.0        checks, used by release.yml
 *   bun tools/build/release-preflight.ts --drop-notice removes the "not published" notice
 */
import { join, resolve } from "node:path";

const NOTICE = /<!-- unpublished:start -->[\s\S]*?<!-- unpublished:end -->\n\n?/;

export function dropNotice(install: string): string {
  return install.replace(NOTICE, "");
}

export function releaseBlockers(state: {
  version: string;
  packageVersion: string;
  hasNotes: boolean;
  install: string;
  tags: string[];
  releases: string[];
}): string[] {
  const tag = `v${state.version}`;
  const blockers: string[] = [];
  if (state.tags.includes(tag))
    blockers.push(
      `Le tag ${tag} existe déjà : publiez un nouveau numéro, une version publiée ne se remplace pas.`,
    );
  else if (state.releases.includes(tag))
    blockers.push(
      `La version ${tag} existe déjà (publiée ou en brouillon) : publiez un nouveau numéro.`,
    );
  if (state.version !== state.packageVersion)
    blockers.push(`package.json porte ${state.packageVersion}, pas ${state.version}.`);
  if (!state.hasNotes) blockers.push(`docs/releases/${state.version}.md manque.`);
  if (state.install.includes("<!-- unpublished:start -->"))
    blockers.push(
      "docs/INSTALL.md dit encore qu'aucune version n'est publiée : lancez `bun tools/build/release-preflight.ts --drop-notice`, fusionnez, puis relancez.",
    );
  return blockers;
}

/** A command that fails stops the publication: silence is never read as "nothing exists". */
function lines(command: string[]): string[] {
  const result = Bun.spawnSync(command, { stderr: "inherit" });
  if (result.exitCode !== 0) throw new Error(`Failed: ${command.join(" ")}`);
  return result.stdout.toString().split("\n").filter(Boolean);
}

if (import.meta.main) {
  const root = resolve(import.meta.dir, "../..");
  const installPath = join(root, "docs/INSTALL.md");
  const install = await Bun.file(installPath).text();
  const version = process.argv[2] ?? "";
  if (version === "--drop-notice") await Bun.write(installPath, dropNotice(install));
  else {
    const blockers = releaseBlockers({
      version,
      packageVersion: (await Bun.file(join(root, "package.json")).json()).version,
      hasNotes: await Bun.file(join(root, "docs/releases", `${version}.md`)).exists(),
      install,
      tags: lines(["git", "-C", root, "ls-remote", "--tags", "origin"]).map(
        (line) => line.split("refs/tags/")[1]?.replace("^{}", "") ?? "",
      ),
      releases: lines([
        "gh",
        "release",
        "list",
        "--limit",
        "1000",
        "--json",
        "tagName",
        "--jq",
        ".[].tagName",
      ]),
    });
    for (const blocker of blockers) console.error(`::error::${blocker}`);
    if (blockers.length) process.exit(1);
  }
}
