import { expect, test } from "bun:test";
import { gate } from "./gate";

const none = { AMO_API_KEY_SET: "false", AMO_API_SECRET_SET: "false", AMO_CHANNEL: "" };

test("a store step stays inactive and says why until its secrets are set", () => {
  expect(gate("firefox", none)).toEqual({
    active: false,
    message:
      "Firefox signing is inactive: AMO_API_KEY, AMO_API_SECRET not set in the environment `stores`. Nothing was sent to Mozilla.",
  });
  expect(gate("chrome", {}).active).toBe(false);
});

test("a half-configured store is an error, never a silent skip", () => {
  expect(() => gate("firefox", { ...none, AMO_API_KEY_SET: "true" })).toThrow("AMO_API_SECRET");
  expect(() => gate("chrome", { CWS_PUBLISHER_ID_SET: "true" })).toThrow("CWS_ITEM_ID");
});

test("signing needs the channel to be chosen explicitly", () => {
  const set = { AMO_API_KEY_SET: "true", AMO_API_SECRET_SET: "true" };
  expect(() => gate("firefox", set)).toThrow("AMO_CHANNEL");
  expect(() => gate("firefox", { ...set, AMO_CHANNEL: "public" })).toThrow("AMO_CHANNEL");
  expect(gate("firefox", { ...set, AMO_CHANNEL: "listed" }).active).toBe(true);
});
