import { expect, test } from "bun:test";
import validate from "../../packages/domain/schema-validator.js";
import fixtures from "../../vendor/contracts/contracts/fixtures/issue-reporting-local-export-v1/schema-fixtures.json";
import synthetic from "../../vendor/contracts/contracts/fixtures/issue-reporting-local-export-v1/synthetic.json";
import { canonicalJson } from "../../vendor/contracts/tools/quality/authorized-execution.ts";
import { localExportFailures } from "../../vendor/contracts/tools/quality/issue-reporting-local-export-v1.ts";

type Mutation = { name: string; path: string; value?: unknown; remove?: boolean };

/** Apply one JSON-pointer mutation to a copy of the valid fixture. */
function mutate(valid: unknown, { path, value, remove }: Mutation): unknown {
  const copy = structuredClone(valid);
  const keys = path.slice(1).split("/");
  const last = keys.pop() as string;
  let target = copy as Record<string, unknown>;
  for (const key of keys) target = target[key] as Record<string, unknown>;
  if (remove) delete target[last];
  else target[last] = value;
  return copy;
}

test("the shipped validator accepts the valid fixture and rejects every invalid mutation", () => {
  for (const { valid, invalidMutations } of fixtures.cases) {
    expect(validate(valid)).toBe(true);
    expect(invalidMutations.length).toBeGreaterThan(0);
    for (const mutation of invalidMutations as Mutation[])
      expect([mutation.name, validate(mutate(valid, mutation))]).toEqual([mutation.name, false]);
  }
});

test("the synthetic dossier matches its frozen canonical form and passes the verifier", () => {
  expect(canonicalJson(synthetic.manifest.payload)).toBe(synthetic.oracle.canonicalPayloadUtf8);
  const files = synthetic.files.map(({ path, utf8 }) => ({
    path,
    kind: "file" as const,
    bytes: new TextEncoder().encode(utf8),
  }));
  expect(localExportFailures(synthetic.manifest, files)).toEqual([]);
});
