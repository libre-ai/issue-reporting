import { expect, test } from "bun:test";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import pin from "../../vendor/contracts/pin.json";
import { contractDriftFailures, runContractCheck } from "./check-drift.ts";

const vendor = new URL("../../vendor/contracts/", import.meta.url);

async function withCopy(
  change: (root: string) => Promise<void>,
  inspect: (root: URL) => Promise<void> = async () => {},
): Promise<readonly string[]> {
  const root = await mkdtemp(join(tmpdir(), "issue-reporting-contracts-test-"));
  try {
    await cp(vendor, root, { recursive: true });
    await change(root);
    const url = pathToFileURL(`${root}/`);
    await inspect(url);
    return await contractDriftFailures(url);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const victim = Object.keys(pin.files).find((path) => path.endsWith(".schema.json")) ?? "";

test("an untouched copy passes", async () => {
  expect(await withCopy(async () => {})).toEqual([]);
});

test("a changed, added or removed contract file fails", async () => {
  expect(await withCopy((root) => writeFile(join(root, victim), "{}"))).toEqual([
    `vendor.drift:${victim}`,
  ]);
  expect(await withCopy((root) => writeFile(join(root, "extra.txt"), "undeclared"))).toEqual([
    "vendor.inventory",
  ]);
  expect(await withCopy((root) => rm(join(root, victim)))).toEqual([`vendor.missing:${victim}`]);
});

test("rewriting the pin to match a changed file still fails", async () => {
  const failures = await withCopy((root) =>
    writeFile(join(root, "pin.json"), JSON.stringify({ ...pin, status: "draft" })),
  );
  expect(failures).toEqual(["pin.digest"]);
});

test("the command reports success and failure through its exit code", async () => {
  expect(await runContractCheck()).toBe(0);
  let exit = 0;
  await withCopy(
    (root) => writeFile(join(root, victim), "{}"),
    async (root) => {
      exit = await runContractCheck(root);
    },
  );
  expect(exit).toBe(1);
});
