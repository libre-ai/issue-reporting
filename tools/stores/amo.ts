/**
 * Submits the built Firefox package to addons.mozilla.org (API v5), waits for the signed file and
 * checks that it carries exactly the built package. Running it again resumes: a version already
 * submitted is never uploaded twice. No third-party code runs next to the API secret.
 * The version is listed in the public catalogue, which also delivers its updates.
 *   AMO_API_KEY=… AMO_API_SECRET=… bun tools/stores/amo.ts <version> <built.zip> <source.zip>
 */
import { createHmac, randomUUID } from "node:crypto";
import { join } from "node:path";
import { signedPackageDifferences, unzip } from "./signed-package";

const ORIGIN = "https://addons.mozilla.org";
const API = `${ORIGIN}/api/v5/addons`;

interface Version {
  file: { status: string; url: string };
  source?: string | null;
}

export interface Submission {
  key: string;
  secret: string;
  version: string;
  built: Uint8Array<ArrayBuffer>;
  source: Uint8Array<ArrayBuffer>;
  /** Listing fields, sent only when the add-on does not exist yet. */
  metadata: { version: object } & Record<string, unknown>;
  fetch: typeof fetch;
  pause: () => Promise<unknown>;
  attempts: number;
}

export type Outcome = { state: "pending" } | { state: "signed" };

/** A token per request, valid for one minute. */
function token(key: string, secret: string): string {
  const now = Math.floor(Date.now() / 1000);
  const body = [
    { alg: "HS256", typ: "JWT" },
    { iss: key, jti: randomUUID(), iat: now, exp: now + 60 },
  ]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");
  return `${body}.${createHmac("sha256", secret).update(body).digest("base64url")}`;
}

export async function signFirefox(input: Submission): Promise<Outcome> {
  const manifestBytes = unzip(input.built).get("manifest.json");
  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes)) as {
    version: string;
    browser_specific_settings: { gecko: { id: string } };
  };
  const { id } = manifest.browser_specific_settings.gecko;
  if (manifest.version !== input.version) throw new Error("amo.version-mismatch");

  const call = (url: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `JWT ${token(input.key, input.secret)}`);
    return input.fetch(url, { ...init, headers, redirect: "manual" });
  };
  async function json<T>(url: string, init: RequestInit = {}): Promise<T> {
    const response = await call(url, init);
    if (!response.ok)
      throw new Error(
        `amo.${response.status} ${init.method ?? "GET"} ${new URL(url).pathname}: ${(await response.text()).slice(0, 2000)}`,
      );
    return (await response.json()) as T;
  }
  const send = (method: string, url: string, body: object) =>
    json(url, {
      method,
      body: JSON.stringify(body),
      headers: { "Content-Type": "application/json" },
    });
  async function exists(url: string): Promise<boolean> {
    const response = await call(url);
    if (response.status === 404) return false;
    if (!response.ok) throw new Error(`amo.${response.status} GET ${new URL(url).pathname}`);
    return true;
  }

  const addon = `${API}/addon/${id}/`;
  const versionUrl = `${addon}versions/${input.version}/`;
  const addonExists = await exists(addon);
  if (!addonExists || !(await exists(versionUrl))) {
    const form = new FormData();
    form.set("upload", new Blob([input.built]), "issue-reporting.zip");
    form.set("channel", "listed");
    let upload = await json<{ uuid: string; processed: boolean; valid?: boolean }>(
      `${API}/upload/`,
      { method: "POST", body: form },
    );
    for (let attempt = 0; !upload.processed; attempt += 1) {
      if (attempt >= input.attempts) throw new Error("amo.validation-timeout");
      await input.pause();
      upload = await json(`${API}/upload/${upload.uuid}/`);
    }
    if (!upload.valid) throw new Error(`amo.invalid: ${JSON.stringify(upload).slice(0, 4000)}`);
    if (addonExists) await send("POST", `${addon}versions/`, { upload: upload.uuid });
    else {
      await send("PUT", addon, {
        ...input.metadata,
        version: { ...input.metadata.version, upload: upload.uuid },
      });
    }
  }

  // Mozilla asks for the sources of a bundled extension, for every version.
  let version = await json<Version>(versionUrl);
  if (!version.source) {
    const form = new FormData();
    form.set("source", new Blob([input.source]), "source.zip");
    await json(versionUrl, { method: "PATCH", body: form });
  }

  for (let attempt = 0; version.file.status !== "public"; attempt += 1) {
    // `disabled` covers rejected, disabled and never reviewed.
    if (version.file.status === "disabled") throw new Error("amo.disabled: see the developer hub");
    if (attempt >= input.attempts) return { state: "pending" };
    await input.pause();
    version = await json(versionUrl);
  }

  const download = new URL(version.file.url);
  if (download.origin !== ORIGIN) throw new Error("amo.download-host");
  let response = await call(download.href);
  const location = response.headers.get("location");
  // A redirect to the file server is followed without the token.
  if (location)
    response = await input.fetch(new URL(location, download).href, { redirect: "error" });
  if (!response.ok) throw new Error(`amo.download ${response.status}`);
  const xpi = new Uint8Array(await response.arrayBuffer());
  const differences = signedPackageDifferences(input.built, xpi);
  if (differences.length) throw new Error(`amo.signed-differs: ${differences.join(", ")}`);
  return { state: "signed" };
}

if (import.meta.main) {
  const [version, builtPath, sourcePath] = process.argv.slice(2);
  const { AMO_API_KEY: key, AMO_API_SECRET: secret } = process.env;
  if (!version || !builtPath || !sourcePath)
    throw new Error("amo.ts <version> <built.zip> <source.zip>");
  if (!key || !secret) throw new Error("AMO_API_KEY and AMO_API_SECRET are required");
  const read = async (path: string) => new Uint8Array(await Bun.file(path).arrayBuffer());
  const metadata = (await Bun.file(
    join(import.meta.dir, "../../docs/store/amo-metadata.json"),
  ).json()) as Submission["metadata"];
  metadata.version = {
    custom_license: {
      name: { "en-US": "EUPL-1.2" },
      text: { "en-US": await Bun.file(join(import.meta.dir, "../../LICENSE")).text() },
    },
  };
  const outcome = await signFirefox({
    key,
    secret,
    version,
    built: await read(builtPath),
    source: await read(sourcePath),
    metadata,
    fetch,
    pause: () => Bun.sleep(10_000),
    attempts: 90,
  });
  if (outcome.state === "pending") {
    console.error(
      "::error::Submitted to Mozilla, not signed yet. Run this job again once the signature e-mail arrives.",
    );
    process.exit(1);
  }
  console.log("Signed, and it carries exactly the built package.");
}
