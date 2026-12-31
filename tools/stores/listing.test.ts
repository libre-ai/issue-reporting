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
