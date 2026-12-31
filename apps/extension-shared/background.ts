import { browserApi } from "./browser-api";
import {
  consentGranted,
  eraseDrafts,
  grantConsent,
  revokeConsent,
  WITHDRAWAL_CHANNEL,
} from "./consent";
import { createController } from "./controller";

const api = browserApi();
const channel = new BroadcastChannel(WITHDRAWAL_CHANNEL);
const handle = createController(api, {
  granted: consentGranted,
  grant: grantConsent,
  revoke: revokeConsent,
  announceWithdrawal: () => channel.postMessage("withdrawn"),
  eraseDrafts,
});
api.runtime.onMessage.addListener((message, sender, respond) => {
  void handle(message, sender).then(respond, () =>
    respond({ ok: false, error: "capture-unavailable" }),
  );
  return true;
});
