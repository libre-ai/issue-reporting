/**
 * Order of publication: publish first, then remove the "not published" notice of the install page.
 *   bun tools/build/release-preflight.ts 0.1.0         refuses before building, used by release.yml
 *   bun tools/build/release-preflight.ts --drop-notice  removes the notice, once the release is public
 */
import { join, resolve } from "node:path";

const NOTICE = /<!-- unpublished:start -->[\s\S]*?<!-- unpublished:end -->\n\n?/;

export function dropNotice(install: string): string {
  return install.replace(NOTICE, "");
}

/** `published` lists the releases that are public: neither drafts nor missing. */
export function noticeBlocker(version: string, published: string[]): string | null {
  return published.includes(`v${version}`)
    ? null
    : `La version v${version} n'est pas publiée : publiez-la d'abord, la mention reste jusque-là.`;
}

export function releaseBlockers(state: {
  version: string;
  packageVersion: string;
  hasNotes: boolean;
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
  const packageVersion = (await Bun.file(join(root, "package.json")).json()).version as string;
  const releases = (filter: string) =>
    lines([
      "gh",
      "release",
      "list",
      "--limit",
      "1000",
      "--json",
      "tagName,isDraft",
      "--jq",
      filter,
    ]);
  const argument = process.argv[2] ?? "";
  let blockers: string[];
  if (argument === "--drop-notice") {
    const blocker = noticeBlocker(
      packageVersion,
      releases(".[] | select(.isDraft | not) | .tagName"),
    );
    blockers = blocker ? [blocker] : [];
    if (!blocker) {
      const path = join(root, "docs/INSTALL.md");
      await Bun.write(path, dropNotice(await Bun.file(path).text()));
    }
  } else
    blockers = releaseBlockers({
      version: argument,
      packageVersion,
      hasNotes: await Bun.file(join(root, "docs/releases", `${argument}.md`)).exists(),
      tags: lines(["git", "-C", root, "ls-remote", "--tags", "origin"]).map(
        (line) => line.split("refs/tags/")[1]?.replace("^{}", "") ?? "",
      ),
      releases: releases(".[].tagName"),
    });
  for (const blocker of blockers) console.error(`::error::${blocker}`);
  if (blockers.length) process.exit(1);
}
