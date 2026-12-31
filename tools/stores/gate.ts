/**
 * Says whether a store step may run. It is given only whether each secret exists, never its value.
 *   bun tools/stores/gate.ts firefox|chrome
 */
import { appendFile } from "node:fs/promises";

export type Store = "firefox" | "chrome";

const STORES = {
  firefox: {
    label: "Firefox signing",
    vendor: "Mozilla",
    secrets: ["AMO_API_KEY", "AMO_API_SECRET"],
  },
  chrome: {
    label: "Chrome Web Store submission",
    vendor: "Google",
    secrets: ["CWS_SERVICE_ACCOUNT_KEY", "CWS_PUBLISHER_ID", "CWS_ITEM_ID"],
  },
} as const;

export function gate(
  store: Store,
  env: Record<string, string | undefined>,
): { active: boolean; message: string } {
  const { label, vendor, secrets } = STORES[store];
  const missing = secrets.filter((name) => env[`${name}_SET`] !== "true");
  if (missing.length === secrets.length)
    return {
      active: false,
      message: `${label} is inactive: ${missing.join(", ")} not set in the environment \`stores\`. Nothing was sent to ${vendor}.`,
    };
  if (missing.length) throw new Error(`${label} is half configured: ${missing.join(", ")} missing`);
  // Listed or unlisted commits the public name differently: no default.
  if (store === "firefox" && env.AMO_CHANNEL !== "listed" && env.AMO_CHANNEL !== "unlisted")
    throw new Error("The variable AMO_CHANNEL must be `listed` or `unlisted`");
  return { active: true, message: `${label} is active.` };
}

if (import.meta.main) {
  const store = process.argv[2];
  if (store !== "firefox" && store !== "chrome") throw new Error("gate.ts firefox|chrome");
  const { active, message } = gate(store, process.env);
  console.log(`::notice::${message}`);
  if (process.env.GITHUB_STEP_SUMMARY)
    await appendFile(process.env.GITHUB_STEP_SUMMARY, `${message}\n`);
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, `active=${active}\n`);
}
