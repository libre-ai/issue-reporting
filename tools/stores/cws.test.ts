import { expect, test } from "bun:test";
import { submitChrome } from "./cws";

async function serviceAccount(): Promise<string> {
  const { privateKey } = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const der = Buffer.from(await crypto.subtle.exportKey("pkcs8", privateKey)).toString("base64");
  const label = ["PRIVATE", "KEY"].join(" ");
  return JSON.stringify({
    client_email: "publisher@example.com",
    private_key: `-----BEGIN ${label}-----\n${der}\n-----END ${label}-----\n`,
    token_uri: "https://elsewhere.example.com/token",
  });
}

interface World {
  published?: string;
  submitted?: { state: string; version: string };
  upload: string;
  crxVersion?: string;
}

async function run(world: World) {
  const calls: string[] = [];
  const bodies: string[] = [];
  const revision = (state: string, crxVersion: string) => ({
    state,
    distributionChannels: [{ crxVersion }],
  });
  const fetcher = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(`${init?.method ?? "GET"} ${url.host}${url.pathname}`);
    if (typeof init?.body === "string") bodies.push(init.body);
    if (url.host === "oauth2.googleapis.com") return Response.json({ access_token: "t" });
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer t");
    if (url.pathname.endsWith(":fetchStatus"))
      return Response.json({
        lastAsyncUploadState: "SUCCEEDED",
        ...(world.published
          ? { publishedItemRevisionStatus: revision("PUBLISHED", world.published) }
          : {}),
        ...(world.submitted
          ? {
              submittedItemRevisionStatus: revision(world.submitted.state, world.submitted.version),
            }
          : {}),
      });
    if (url.pathname.endsWith(":upload"))
      return Response.json({ uploadState: world.upload, crxVersion: world.crxVersion });
    return Response.json({ state: "PENDING_REVIEW" });
  };
  const result = submitChrome({
    serviceAccount: await serviceAccount(),
    publisherId: "p",
    itemId: "i",
    version: "0.2.0",
    built: new Uint8Array([1]),
    fetch: fetcher as typeof fetch,
    pause: async () => {},
    attempts: 2,
  });
  return { calls, bodies, result };
}

test("a new version is uploaded then submitted for review", async () => {
  const { calls, result } = await run({ published: "0.1.0", upload: "IN_PROGRESS" });
  expect(await result).toEqual({ state: "PENDING_REVIEW", uploaded: true });
  expect(calls[0]).toBe("POST oauth2.googleapis.com/token");
  expect(calls).toContain(
    "POST chromewebstore.googleapis.com/upload/v2/publishers/p/items/i:upload",
  );
  expect(calls.at(-1)).toBe("POST chromewebstore.googleapis.com/v2/publishers/p/items/i:publish");
});

test("acceptance never makes a version public: the submission is staged", async () => {
  const { bodies, result } = await run({ published: "0.1.0", upload: "SUCCEEDED" });
  await result;
  expect(bodies.map((body) => JSON.parse(body))).toEqual([{ publishType: "STAGED_PUBLISH" }]);
});

test("a version already submitted or published is not sent again", async () => {
  for (const world of [
    { published: "0.2.0", upload: "SUCCEEDED" },
    { submitted: { state: "PENDING_REVIEW", version: "0.2.0" }, upload: "SUCCEEDED" },
    // `publish` on a staged item releases it: it must not be called again.
    { submitted: { state: "STAGED", version: "0.2.0" }, upload: "SUCCEEDED" },
  ]) {
    const { calls, result } = await run(world);
    expect((await result).uploaded).toBe(false);
    expect(calls.filter((call) => /:(upload|publish)$/.test(call))).toEqual([]);
  }
});

test("a failed upload or another version number is never published", async () => {
  for (const world of [{ upload: "FAILED" }, { upload: "SUCCEEDED", crxVersion: "0.1.9" }]) {
    const { calls, result } = await run(world);
    await expect(result).rejects.toThrow("cws.");
    expect(calls.filter((call) => call.endsWith(":publish"))).toEqual([]);
  }
});

test("a rejected submission of this version is reported, not resent silently", async () => {
  const { result } = await run({
    submitted: { state: "REJECTED", version: "0.2.0" },
    upload: "SUCCEEDED",
  });
  await expect(result).rejects.toThrow("cws.rejected");
});
