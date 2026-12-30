import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import pin from "../../vendor/contracts/pin.json";
import { generatedValidator } from "./generate-validator.ts";

// Pin the inventory itself: editing a contract file and its listed hash must not be enough.
// The files here are the authority; a change is deliberate when this digest moves with them.
const PIN_DIGEST = "1def611d422a4249344d21af7d4303053ac090c2248e3fba3813d219dcbd4600";

function sha256(bytes: string | Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Checks over the local contracts: pin digest, inventory, hashes, generated validator. */
export async function contractDriftFailures(
  root = new URL("../../vendor/contracts/", import.meta.url),
): Promise<string[]> {
  const failures: string[] = [];
  if (sha256(await readFile(new URL("pin.json", root))) !== PIN_DIGEST) failures.push("pin.digest");
  const declared = new Set(Object.keys(pin.files));
  const present = new Set<string>();
  async function walk(path: string, prefix: string): Promise<void> {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      const relative = prefix + entry.name;
      if (entry.isDirectory()) await walk(resolve(path, entry.name), `${relative}/`);
      else if (!entry.isFile() || (relative !== "pin.json" && !declared.has(relative)))
        failures.push("vendor.inventory");
      else present.add(relative);
    }
  }
  await walk(root.pathname, "");
  for (const [path, expected] of Object.entries(pin.files)) {
    if (!present.has(path)) failures.push(`vendor.missing:${path}`);
    else if (sha256(await readFile(new URL(path, root))) !== expected)
      failures.push(`vendor.drift:${path}`);
  }
  if (
    (await readFile(
      new URL("../../packages/domain/schema-validator.js", import.meta.url),
      "utf8",
    )) !== generatedValidator()
  )
    failures.push("validator.drift");
  return failures;
}

export async function runContractCheck(root?: URL): Promise<number> {
  const failures = await contractDriftFailures(root);
  if (failures.length) {
    console.error(failures.join("\n"));
    return 1;
  }
  console.log(
    `${Object.keys(pin.files).length} contract files and the generated validator verified.`,
  );
  return 0;
}

if (import.meta.main) process.exitCode = await runContractCheck();
