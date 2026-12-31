import { DISPLAY_NAME } from "./name";

export type BrowserTarget = "chrome" | "firefox" | "safari";

/** Sizes asked by the browsers (16, 32, 48, 96, 128) and by the Mozilla listing (32, 64). */
export const ICON_SIZES = [16, 32, 48, 64, 96, 128] as const;
const icons = Object.fromEntries(ICON_SIZES.map((size) => [size, `icon-${size}.png`]));

export function extensionManifest(target: BrowserTarget) {
  return {
    manifest_version: 3,
    name: `${DISPLAY_NAME} — capture locale relue`,
    version: "0.1.0",
    description:
      "Capture volontaire, brouillons chiffrés et export local approuvé. Qualification en cours.",
    permissions: ["activeTab"],
    icons,
    action: { default_popup: "popup.html", default_title: DISPLAY_NAME, default_icon: icons },
    background:
      target === "chrome" ? { service_worker: "background.js" } : { scripts: ["background.js"] },
    content_security_policy: {
      extension_pages:
        "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; media-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-src 'none'",
    },
    ...(target === "firefox"
      ? {
          browser_specific_settings: {
            gecko: {
              id: "issue-reporting@libre-ai",
              strict_min_version: "126.0",
              data_collection_permissions: { required: ["none"] },
            },
          },
        }
      : {}),
  };
}
