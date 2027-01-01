# Native video sanitation and evidence boundary

No new dependency. The raw recording is quarantined locally. A new derivative is
created by decoding video frames, painting an opaque canvas with optional permanent
black masks, and recording that canvas. Audio is off by default at collection and
again at derivative creation. Opted-in audio is decoded through WebAudio and routed
only to a MediaStreamDestination, never implicitly to speakers. Playback and explicit
video/audio review are separate conditions before export. Seeking or changing speed
cannot satisfy uninterrupted playback evidence. That evidence cannot prove attention.

All rectangles apply throughout the clip. Temporal trimming, moving masks and selective
speech removal are unavailable; discard the whole audio track or video when necessary.
No automatic transcript/captions are fabricated. The UI exposes that limitation and
asks for an accessible written account in the observed-behavior field.

## Boundaries

- 60-second source recording; 64 MiB source/output; 16,777,216 decoded pixels;
  at most 128 bounded masks; sanitation cancels after 70 seconds.
- Frame zero is presented and rewound before canvas capture begins. Chrome uses
  explicit `CanvasCaptureMediaStreamTrack.requestFrame`. When unavailable, the
  separate fallback uses captureStream(30), subject to its own browser evidence.
- The page lock, pagehide and video-removal action abort active sanitation and stop
  capture tracks. The original and derivative are encrypted with the existing draft
  vault. Resume invalidates prior human review. Only the exact reviewed derivative
  is sent to the export domain.
- Fresh WebM output is parsed under an allowlist. Free-form names, timestamps, tags,
  attachments, chapters, seek tables and source software strings are discarded.
  Required software fields contain the constant `issue-reporting`; TrackUIDs use local
  track numbers. Codec data is restricted to VP8/VP9 and the bounded OpusHead profile.
  Unknown elements fail closed. This restricted parser is for freshly reencoded
  streams, not arbitrary imported WebM containers or encrypted input formats.
- Container metadata removal is distinct from visual/acoustic redaction. Rendering
  can change color, cadence and compression; output must be reviewed. This pipeline
  does not claim lossless frame accuracy or perfect anonymization. Real-time capture
  and transcoding can be throttled in background tabs; timeout is a visible failure.
- The format constants follow the primary [Matroska element specification](https://www.matroska.org/technical/elements.html).

## Reproducible synthetic checks

`bun test apps/extension-shared/video-*.test.ts apps/extension-shared/browser-media.test.ts`
checks container rejection, geometry, review gates, playback seeking and resource
cleanup with explicit doubles; these are not browser qualification.

`bun apps/extension-shared/video.browser-check.ts` creates a fresh branded Chrome
profile and synthetic canvas/oscillator source. It decodes the resulting WebM to
check black masks, retained green pixels and nonzero decoded PCM; it verifies no
audio track in the silent variant and idempotent container filtering. The runner's
process-local autoplay override is synthetic-fixture setup, not evidence of real
permission or gesture behavior. No captured media is written to the repository.

`bun apps/extension-shared/editor.browser-check.ts` exercises the real UI with a
synthetic getDisplayMedia double, including raw-video refusal, sanitation, exact ZIP
bytes, encrypted save/resume and reapproval. Native MediaRecorder, canvas, WebCrypto
and IndexedDB run in the real browser. The download anchor is intercepted, so archive
byte equality is proved without claiming a filesystem download receipt.

CI runs these Chrome checks on Linux at every pull request. The same pipeline is played in Firefox
by hand with `bun tools/browser-check/firefox-video.ts`; no check plays a video in Safari. An engine
substitute or a package that builds qualifies no browser. Maximum resource workloads, background
throttling and spoken-word intelligibility are unverified.

Two choices come from Firefox. A derivative names its codecs explicitly (`selectVideoMime`): left
to its default for a silent output, Firefox's recorder did not stop. The optional Matroska
`CodecName` element (0x258688), which Firefox writes, is dropped as free-form text; unknown track
elements stay refused, and a unit test covers the difference.

## Chrome runner commands

Both runners honor `CHROME_BINARY` and otherwise look for `google-chrome` on the `PATH`. A missing
executable fails before a server or a profile is created. No sandbox-disabling flag is added: run as a non-root user with the browser sandbox
available.

```sh
bun apps/extension-shared/video.browser-check.ts
bun apps/extension-shared/editor.browser-check.ts
bun apps/extension-shared/editor.browser-check.ts --audio-fixture
bun apps/extension-shared/editor.browser-check.ts --init-lock
```
