import { expect, test } from "bun:test";
import metadata from "../../docs/store/amo-metadata.json";
import { extensionManifest } from "../build/manifest";

const listing = await Bun.file(new URL("../../docs/store/listing.md", import.meta.url)).text();
const permissions = await Bun.file(
  new URL("../../docs/store/permissions.md", import.meta.url),
).text();

test("the listing text is the one that is submitted, within the store limits", () => {
  for (const locale of ["fr", "en-US"] as const) {
    expect(metadata.summary[locale].length).toBeLessThanOrEqual(250);
    expect(listing).toContain(metadata.summary[locale]);
    expect(listing).toContain(metadata.description[locale]);
  }
  expect(listing).toContain(extensionManifest("chrome").description);
});

test("an English listing says that the interface is in French only", () => {
  for (const text of [metadata.summary["en-US"], metadata.description["en-US"]])
    expect(text).toContain("The interface is in French only.");
});

test("every permission of the manifest is justified", () => {
  for (const permission of extensionManifest("chrome").permissions)
    expect(permissions).toContain(`## \`${permission}\``);
});

test("every category declared to the Chrome Web Store is in the privacy policy", async () => {
  const read = (name: string) =>
    Bun.file(new URL(`../../docs/store/${name}`, import.meta.url)).text();
  const declared = [
    ...(await read("data-disclosure.md")).matchAll(/^\| ([A-Z][A-Za-z -]+) \| oui \|/gmu),
  ].map((match) => match[1]?.toLowerCase() ?? "");
  expect(declared).toHaveLength(9);
  const english = (await read("privacy-policy.md")).split("# Privacy policy")[1] ?? "";
  for (const category of declared) expect(english.toLowerCase()).toContain(category);
});

// The limited-use statement holds because everything the extension writes is encrypted.
test("the privacy policy states the encryption, the agreement and the limited use", async () => {
  const policy = await Bun.file(
    new URL("../../docs/store/privacy-policy.md", import.meta.url),
  ).text();
  for (const text of ["**chiffrée** en AES-256-GCM", "**encrypted**", "Limited Use"])
    expect(policy).toContain(text);
  expect(policy).not.toMatch(/non chiffré|unencrypted/u);
  expect(policy).toContain("## Votre accord");
  expect(policy).toContain("## Your agreement");
});
