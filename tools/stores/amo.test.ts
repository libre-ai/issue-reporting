import { expect, test } from "bun:test";
import { packageZip } from "../build/package";
import { signFirefox } from "./amo";
import { testZip } from "./test-zip";

const ADDON = "issue-reporting@libre-ai";
const manifest = (extra: object = {}) =>
  JSON.stringify({
    version: "0.1.0",
    browser_specific_settings: { gecko: { id: ADDON, ...extra } },
  });
const file = (path: string, text: string) => ({ path, bytes: new TextEncoder().encode(text) });
const built = packageZip([file("manifest.json", manifest()), file("background.js", "1;")]);
const signed = testZip([
  ["manifest.json", manifest()],
  ["background.js", "1;"],
  ["META-INF/mozilla.rsa", "s"],
]);
const FILE_URL = "https://addons.mozilla.org/firefox/downloads/file/1/issue-reporting-0.1.0.xpi";

interface World {
  addon: boolean;
  version: boolean;
  status: string;
  url?: string;
  xpi?: Uint8Array<ArrayBuffer>;
}

function server(world: World) {
  const calls: string[] = [];
  const bodies: unknown[] = [];
  const fetcher = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const call = `${init?.method ?? "GET"} ${url.pathname}`;
    calls.push(call);
    expect(url.host).toBe("addons.mozilla.org");
    expect(new Headers(init?.headers).get("authorization")).toStartWith("JWT ");
    if (typeof init?.body === "string") bodies.push(JSON.parse(init.body));
    const json = (body: unknown, status = 200) => Response.json(body as object, { status });
    const addon = `/api/v5/addons/addon/${ADDON}/`;
    if (call === `GET ${addon}`) return json({}, world.addon ? 200 : 404);
    if (call === `GET ${addon}versions/0.1.0/`)
      return world.version
        ? json({ file: { status: world.status, url: world.url ?? FILE_URL } })
        : json({}, 404);
    if (call === "POST /api/v5/addons/upload/") return json({ uuid: "u1", processed: false }, 201);
    if (call === "GET /api/v5/addons/upload/u1/")
      return json({ uuid: "u1", processed: true, valid: true });
    if (call === `PUT ${addon}` || call === `POST ${addon}versions/`) {
      world.version = true;
      return json({}, 201);
    }
    if (call === `PATCH ${addon}versions/0.1.0/`) return json({});
    if (url.href === FILE_URL) return new Response(world.xpi ?? signed);
    return json({ detail: "unexpected" }, 500);
  };
  return { calls, bodies, fetcher: fetcher as typeof fetch };
}

const run = (world: World, over: Partial<Parameters<typeof signFirefox>[0]> = {}) => {
  const fake = server(world);
  const result = signFirefox({
    key: "user:1:1",
    secret: "s",
    channel: "listed",
    version: "0.1.0",
    built,
    source: new Uint8Array([1]),
    metadata: {
      name: { fr: "Signalement" },
      version: { custom_license: { name: { "en-US": "x" } } },
    },
    fetch: fake.fetcher,
    pause: async () => {},
    attempts: 3,
    ...over,
  });
  return { fake, result };
};

test("a first listed submission creates the add-on, attaches the source and checks the file", async () => {
  const { fake, result } = run({ addon: false, version: false, status: "public" });
  expect(await result).toEqual({ state: "signed", xpi: signed });
  expect(fake.calls).toContain(`PUT /api/v5/addons/addon/${ADDON}/`);
  expect(fake.calls).toContain(`PATCH /api/v5/addons/addon/${ADDON}/versions/0.1.0/`);
  expect(fake.bodies[0]).toEqual({
    name: { fr: "Signalement" },
    version: { custom_license: { name: { "en-US": "x" } }, upload: "u1" },
  });
});

test("a new version of a known add-on leaves its listing untouched", async () => {
  const { fake, result } = run({ addon: true, version: false, status: "public" });
  expect((await result).state).toBe("signed");
  expect(fake.bodies[0]).toEqual({ upload: "u1" });
});

test("a submitted version is never uploaded twice, and waiting is not signed", async () => {
  const { fake, result } = run({ addon: true, version: true, status: "unreviewed" });
  expect(await result).toEqual({ state: "pending" });
  expect(fake.calls.filter((call) => call.startsWith("POST"))).toEqual([]);
});

test("a signed file that differs from the built package is refused", async () => {
  const xpi = testZip([
    ["manifest.json", "{}"],
    ["META-INF/mozilla.rsa", "s"],
  ]);
  const { result } = run({ addon: true, version: true, status: "public", xpi });
  await expect(result).rejects.toThrow("missing: background.js");
});

test("the token never leaves Mozilla", async () => {
  const { result } = run({
    addon: true,
    version: true,
    status: "public",
    url: "https://files.example.com/x.xpi",
  });
  await expect(result).rejects.toThrow("amo.download-host");
});

test("a rejected version, a wrong version or an unlisted package without updates stops", async () => {
  await expect(run({ addon: true, version: true, status: "disabled" }).result).rejects.toThrow(
    "amo.disabled",
  );
  const world = { addon: false, version: false, status: "public" };
  await expect(run(world, { version: "0.2.0" }).result).rejects.toThrow("amo.version-mismatch");
  const unlisted = run(world, { channel: "unlisted" });
  await expect(unlisted.result).rejects.toThrow("update_url");
  expect(unlisted.fake.calls).toEqual([]);
});
