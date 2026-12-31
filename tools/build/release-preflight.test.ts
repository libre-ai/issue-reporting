import { expect, test } from "bun:test";
import { dropNotice, releaseBlockers } from "./release-preflight";

const ready = {
  version: "0.1.0",
  packageVersion: "0.1.0",
  hasNotes: true,
  install: "# Installer\n",
  tags: [] as string[],
  releases: [] as string[],
};

test("a version nobody published, with its notes and no notice, may be published", () => {
  expect(releaseBlockers(ready)).toEqual([]);
});

test("an existing tag or release is refused before anything is built", () => {
  expect(releaseBlockers({ ...ready, tags: ["v0.1.0"] })).toEqual([
    "Le tag v0.1.0 existe déjà : publiez un nouveau numéro, une version publiée ne se remplace pas.",
  ]);
  expect(releaseBlockers({ ...ready, releases: ["v0.1.0"] })).toEqual([
    "La version v0.1.0 existe déjà (publiée ou en brouillon) : publiez un nouveau numéro.",
  ]);
});

test("wrong number, missing notes and a remaining notice are each named", () => {
  const blockers = releaseBlockers({
    ...ready,
    version: "0.2.0",
    hasNotes: false,
    install: "<!-- unpublished:start -->\n",
  });
  expect(blockers).toHaveLength(3);
  expect(blockers.join(" ")).toContain("--drop-notice");
});

test("the notice leaves with its markers and nothing else", () => {
  expect(
    dropNotice("# T\n\n<!-- unpublished:start -->\n> absent\n<!-- unpublished:end -->\n\n## A\n"),
  ).toBe("# T\n\n## A\n");
});
