import { expect, test } from "bun:test";
import { dropNotice, noticeBlocker, releaseBlockers } from "./release-preflight";

const ready = {
  version: "0.1.0",
  packageVersion: "0.1.0",
  hasNotes: true,
  tags: [] as string[],
  releases: [] as string[],
};

test("a version nobody published, with its notes, may be published", () => {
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

test("wrong number and missing notes are each named", () => {
  expect(releaseBlockers({ ...ready, version: "0.2.0", hasNotes: false })).toHaveLength(2);
});

// Publication comes first: the page must never announce a download that does not exist.
test("the notice may only leave once the release is published", () => {
  expect(noticeBlocker("0.1.0", [])).toContain("v0.1.0");
  expect(noticeBlocker("0.1.0", ["v0.1.0"])).toBeNull();
});

test("the notice leaves with its markers and nothing else", () => {
  expect(
    dropNotice("# T\n\n<!-- unpublished:start -->\n> absent\n<!-- unpublished:end -->\n\n## A\n"),
  ).toBe("# T\n\n## A\n");
});
