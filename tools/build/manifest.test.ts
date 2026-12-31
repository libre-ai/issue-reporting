import { expect, test } from "bun:test";
import { extensionManifest, ICON_SIZES } from "./manifest";

test("all packages restrict authority to voluntary active-tab capture and deny remote code", () => {
  for (const target of ["chrome", "firefox", "safari"] as const) {
    const manifest = extensionManifest(target);
    expect(manifest.permissions).toEqual(["activeTab"]);
    expect(manifest).not.toHaveProperty("host_permissions");
    expect(manifest).not.toHaveProperty("content_scripts");
    expect(manifest).not.toHaveProperty("externally_connectable");
    expect(manifest.content_security_policy.extension_pages).toContain("connect-src 'none'");
    expect(manifest.content_security_policy.extension_pages).not.toContain("unsafe-eval");
  }
  expect(extensionManifest("chrome").background).toEqual({ service_worker: "background.js" });
  expect(extensionManifest("firefox").background).toEqual({ scripts: ["background.js"] });
});

test("every package declares the icons the browsers and the stores ask for", () => {
  expect(ICON_SIZES).toContain(128);
  for (const target of ["chrome", "firefox", "safari"] as const) {
    const manifest = extensionManifest(target);
    expect(Object.keys(manifest.icons).map(Number)).toEqual([...ICON_SIZES]);
    expect(manifest.icons[128]).toBe("icon-128.png");
    expect(manifest.action.default_icon).toEqual(manifest.icons);
  }
});

test("the manifest summary fits the Chrome Web Store limit", () => {
  expect(extensionManifest("chrome").description.length).toBeLessThanOrEqual(132);
});
