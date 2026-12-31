/**
 * Uploads the built Chrome package to an existing Chrome Web Store item (API v2) and submits it
 * for review, staged: it never makes a version public. The first version and the listing are
 * created by hand in the dashboard. Running it again for a version the store reports does nothing.
 *   CWS_SERVICE_ACCOUNT_KEY=… CWS_PUBLISHER_ID=… CWS_ITEM_ID=… \
 *     bun tools/stores/cws.ts <version> <built.zip>
 */
import { unzip } from "./signed-package";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://chromewebstore.googleapis.com";

export interface Submission {
  serviceAccount: string;
  publisherId: string;
  itemId: string;
  version: string;
  built: Uint8Array<ArrayBuffer>;
  fetch: typeof fetch;
  pause: () => Promise<unknown>;
  attempts: number;
}

interface Revision {
  state: string;
  distributionChannels?: { crxVersion: string }[];
}
interface Status {
  publishedItemRevisionStatus?: Revision;
  submittedItemRevisionStatus?: Revision;
  lastAsyncUploadState?: string;
}

/** Service-account assertion (RFC 7523). The token endpoint is fixed, not read from the key. */
async function accessToken(serviceAccount: string, fetcher: typeof fetch): Promise<string> {
  const account = JSON.parse(serviceAccount) as { client_email: string; private_key: string };
  const der = Buffer.from(account.private_key.replace(/-----[^-]+-----|\s/g, ""), "base64");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const now = Math.floor(Date.now() / 1000);
  const body = [
    { alg: "RS256", typ: "JWT" },
    {
      iss: account.client_email,
      scope: "https://www.googleapis.com/auth/chromewebstore",
      aud: TOKEN_URL,
      iat: now,
      exp: now + 600,
    },
  ]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, Buffer.from(body));
  const response = await fetcher(TOKEN_URL, {
    method: "POST",
    redirect: "error",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${body}.${Buffer.from(signature).toString("base64url")}`,
    }),
  });
  if (!response.ok) throw new Error(`cws.token ${response.status}`);
  return ((await response.json()) as { access_token: string }).access_token;
}

export async function submitChrome(
  input: Submission,
): Promise<{ state: string; uploaded: boolean }> {
  const token = await accessToken(input.serviceAccount, input.fetch);
  const item = `publishers/${input.publisherId}/items/${input.itemId}`;
  async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
    const response = await input.fetch(url, {
      ...init,
      redirect: "error",
      headers: { ...init.headers, Authorization: `Bearer ${token}` },
    });
    if (!response.ok)
      throw new Error(
        `cws.${response.status} ${new URL(url).pathname}: ${(await response.text()).slice(0, 2000)}`,
      );
    return (await response.json()) as T;
  }
  const status = () => call<Status>(`${API}/v2/${item}:fetchStatus`);

  const before = await status();
  for (const revision of [before.submittedItemRevisionStatus, before.publishedItemRevisionStatus]) {
    if (!revision?.distributionChannels?.some((c) => c.crxVersion === input.version)) continue;
    if (revision.state === "REJECTED" || revision.state === "CANCELLED")
      throw new Error(
        `cws.${revision.state.toLowerCase()}: version ${input.version}, see the dashboard`,
      );
    return { state: revision.state, uploaded: false };
  }

  const upload = await call<{ uploadState: string; crxVersion?: string }>(
    `${API}/upload/v2/${item}:upload`,
    { method: "POST", body: input.built, headers: { "Content-Type": "application/zip" } },
  );
  let state = upload.uploadState;
  for (let attempt = 0; state === "IN_PROGRESS" && attempt < input.attempts; attempt += 1) {
    await input.pause();
    state = (await status()).lastAsyncUploadState ?? "NOT_FOUND";
  }
  if (state !== "SUCCEEDED") throw new Error(`cws.upload ${state}`);
  if (upload.crxVersion && upload.crxVersion !== input.version)
    throw new Error(`cws.version-mismatch ${upload.crxVersion}`);
  const published = await call<{ state: string }>(`${API}/v2/${item}:publish`, {
    method: "POST",
    // Staged: once accepted, the version waits for the owner to publish it in the dashboard. Calling
    // `publish` again on a staged item would release it, hence the early return above.
    body: JSON.stringify({ publishType: "STAGED_PUBLISH" }),
    headers: { "Content-Type": "application/json" },
  });
  return { state: published.state, uploaded: true };
}

if (import.meta.main) {
  const [version, builtPath] = process.argv.slice(2);
  const {
    CWS_SERVICE_ACCOUNT_KEY: serviceAccount,
    CWS_PUBLISHER_ID: publisherId,
    CWS_ITEM_ID: itemId,
  } = process.env;
  if (!version || !builtPath) throw new Error("cws.ts <version> <built.zip>");
  if (!serviceAccount || !publisherId || !itemId)
    throw new Error("CWS_SERVICE_ACCOUNT_KEY, CWS_PUBLISHER_ID and CWS_ITEM_ID are required");
  if (!/^[\w-]+$/.test(publisherId) || !/^[a-p]{32}$/.test(itemId))
    throw new Error("CWS_PUBLISHER_ID or CWS_ITEM_ID is malformed");
  const built = new Uint8Array(await Bun.file(builtPath).arrayBuffer());
  const manifest = JSON.parse(new TextDecoder().decode(unzip(built).get("manifest.json"))) as {
    version: string;
  };
  if (manifest.version !== version) throw new Error("cws.version-mismatch");
  const outcome = await submitChrome({
    serviceAccount,
    publisherId,
    itemId,
    version,
    built,
    fetch,
    pause: () => Bun.sleep(5000),
    attempts: 60,
  });
  console.log(
    `Chrome Web Store: version ${version} is ${outcome.state}${outcome.uploaded ? " (uploaded now)" : " (already there)"}. Publication is manual: after acceptance, publish it in the dashboard within 30 days.`,
  );
}
