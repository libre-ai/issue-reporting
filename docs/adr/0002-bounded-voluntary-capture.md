# ADR-0002 — Bounded, voluntary capture

- Status: accepted
- Reopens when: a browser capability or a new kind of collected data changes what a capture holds

## Context

A screenshot, a video and free text can contain credentials and personal data. Browser permissions
and capture behavior differ between Chrome, Firefox and Safari.

## Decision

Capture is voluntary, visible and bounded. Opening the extension collects nothing. A screenshot is
taken only after an agreement given once and a click on the capture control, from an `http` or
`https` tab, and is refused when the tab changes meanwhile. A video records only the source the
person picks in the browser's own dialog, for 60 seconds at most. Audio is off by default, at
collection and again when the derivative is made.

The extension asks for `activeTab` alone. It has no host permission and injects no script, so it
cannot read cookies, requests, headers or the content of a page: it sees pixels, and the address of
the tab only to refuse other schemes.

A capture stays on the computer until the person has reviewed it. The person can crop, mask or
remove each image, video and audio track. Masking rewrites pixels into a new derivative; the
original stays in memory or in the encrypted local draft and never enters the export. The extension does not find sensitive data
and never claims perfect anonymization.

Chrome, Firefox and Safari are separate targets. Each is said to work only where its journey has
been played; shared WebExtension syntax proves nothing. Two documented browser behaviors shape the
code:

- `tabs.captureVisibleTab()` captures the visible area only
  ([Chrome `tabs` API](https://developer.chrome.com/docs/extensions/reference/api/tabs)), and with
  `activeTab` it reaches pages an extension cannot otherwise read, browser pages included
  ([MDN](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/tabs/captureVisibleTab)).
  The extension therefore refuses other schemes itself and never presents a capture as a full page.
- Firefox accepts `activeTab` for that call from version 126 (same MDN page, compatibility table),
  which is the `strict_min_version` of the manifest.

Suspected vulnerabilities, exposed secrets and exploit details are refused from this intake and go
to the private security report of this repository.

## Consequences

- Local drafts need encryption, retention and deletion: see
  [ADR-0005](0005-local-vault-and-reviewed-export.md).
- The state and the limits of each browser are written in [`docs/INSTALL.md`](../INSTALL.md).
- Video masks are fixed rectangles for the whole clip; when that is not enough the video is removed.
