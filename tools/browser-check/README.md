# Browser checks

Every check loads the built extension, or a page bundled from its modules, into a new temporary
browser profile. None selects a person's profile, loosens signature policy, changes a global
browser setting or replaces the extension by a web page. Only synthetic fixtures are served, on
loopback. Chrome's unsafe-extension-debugging flag and Firefox's system-access flag are passed to
these temporary profiles only.

| Check | Command | Browser | Run by CI |
| --- | --- | --- | --- |
| whole journey of a person | `bun run journey` ([runbook](../../docs/runbooks/local-extension.md#replay-the-whole-journey)) | Chrome and Firefox at the versions of `tools/journey/browsers.ts`, visible windows on a virtual display | job `Installed journey in Chrome and Firefox` |
| installed extension, storage and restart | `bun tools/browser-check/chrome.ts` | Chrome, headless | job `Bun quality` |
| verdict over its receipt | `bun tools/browser-check/receipt.ts test-results/browser-check/chrome --native-quota=non-required` | none | jobs `Bun quality` and `Native quota qualification` |
| editor page and video pipeline | the four commands of [`video.README.md`](../../apps/extension-shared/video.README.md#chrome-runner-commands) | Chrome, headless | job `Bun quality` |
| draft storage in IndexedDB | `bun packages/draft-storage/run-browser-check.ts` | Chrome, headless | job `Bun quality` |
| video pipeline in Firefox | `bun tools/browser-check/firefox-video.ts` | Firefox, headless | no: by hand |

A successful launch, installation or partial result is not a successful journey. Safari has no
check.

## Running one

Build first with `bun run build:extensions`. `CHROME_BINARY` and `FIREFOX_BINARY` name the browser
to drive; without them the checks look for `google-chrome` and `firefox` on the `PATH`.
`bun run journey:browsers` downloads the pinned ones into the ignored `.tools/journey/`.

Each run writes a new subdirectory under the ignored `test-results/browser-check/<check>/`.
Captures and downloaded archives never enter Git. The extension is copied into temporary storage
only after each file matches the SHA-256 inventory of the build, and the receipt binds the browser
version, the recipe, its helpers and the fixture to that snapshot. Profiles and processes are
removed in `finally`.

In `chrome.ts`, every protocol call and wait has a 25-second deadline, except the first reply
after a launch, which waits for a cold start (60 s, `BROWSER_STARTUP_MS` in
`apps/extension-shared/browser-check-watchdog.ts`). Chrome lists the extension service worker
before its `chrome` API is bound, so `chrome.ts` polls the worker until `chrome.runtime.id` and
`chrome.tabs.captureVisibleTab` exist (10 s at most, `extension-worker.ts`) and records the polls
in `workerReadiness`. The page checks bound browser startup and the silence between two beacons of
the page separately.

## What `chrome.ts` observes

Its steps, in order, are `REQUIRED_STEPS` in `receipt.ts`:

1. A synthetic page bundled from the real `DraftVault` and `IndexedDbStore` modules: a WebCrypto
   ciphertext persists in IndexedDB; a buffer of 256 MiB plus one byte is refused by the
   application before any write; a compare-and-swap conflict aborts; a native `put` followed by
   `transaction.abort()` rolls back; the original draft still decrypts. Ciphertext digest and
   revision are compared after each refusal. This proves the application guard and transaction
   atomicity, not a refusal by the browser at its own quota.
2. The extension is installed through the protocol, and opening its popup makes no call to the
   native screenshot function. The counter forwards the original function; it supplies no bytes.
3. One call follows the explicit capture click. After crop and mask, the preview PNG is decoded
   and every pixel, alpha included, is opaque black.
4. A draft is saved, locked, reloaded, unlocked and resumed; then the browser process is closed
   and started again on the same profile: the editor opens locked and empty, and the draft comes
   back with the same revision and ciphertext digest.
5. The downloaded archive is opened and accepted by `tools/contracts/verify-export.ts`; its PNG has
   the SHA-256 of the reviewed image, and its manifest still declares the crop and the redaction
   after the resume.

Input is injected through the debugging protocol, not by the operating system.

## Native quota: unverified

`chrome.ts` also sets a one-byte quota with `Storage.overrideQuotaForOrigin` and saves a second
screenshot. Chrome accepts the override, reports it, and still completes the write without
`QuotaExceededError`. Whether a draft survives a refusal at the browser's own quota is therefore
unverified; the receipt says `partial` and no storage error is injected to stand in for it.

The verdict over that receipt is taken twice (`receipt.ts`):

- The required job `Bun quality` runs `chrome.ts --native-quota=non-required`. It admits a
  `partial` receipt only when native quota is the sole shortfall and the nine other steps are
  present in order; any other missing, extra, reordered or failed step fails. It then reads the
  published file again with `receipt.ts`, because `chrome.ts` judges what it holds in memory: a run
  that wrote no `evidence.json` would otherwise stay green.
- The job `Native quota qualification`, not required, downloads the same receipt and applies
  `--native-quota=advisory`: an unverified native quota becomes the warning
  `native quota unverified (non-required, owner decision D2)` and a line in the step summary,
  instead of a failure. A missing, unreadable, ambiguous, failed or inconsistent receipt still
  fails that job. The workflow uses no `continue-on-error`.

Without a flag, `chrome.ts` requires native quota; `advisory` is accepted by `receipt.ts` only.

## Firefox video

`firefox-video.ts` plays the synthetic canvas and oscillator fixture as an ordinary page. It covers
the video pipeline (container policy, masks on every decoded frame, absent or decoded audio), not
the installation of the extension nor the choice of a source or a microphone. Autoplay is allowed
inside that profile only. Its wrapper forwards native media calls unchanged and logs object
numbers, method names and event names, never media bytes. The receipt says `unverified` and the
command exits nonzero when the fixture does not report completion.

## References

- [Chrome DevTools protocol, Extensions domain](https://chromedevtools.github.io/devtools-protocol/tot/Extensions/)
- [geckodriver usage](https://firefox-source-docs.mozilla.org/testing/geckodriver/Usage.html),
  [profiles](https://firefox-source-docs.mozilla.org/testing/geckodriver/Profiles.html) and
  [flags](https://firefox-source-docs.mozilla.org/testing/geckodriver/Flags.html)
- [Debugging extension popups in Firefox](https://extensionworkshop.com/documentation/develop/debugging/#debugging-popups)
- [Firefox remote debugging protocol](https://firefox-source-docs.mozilla.org/devtools/backend/protocol.html)
