# Local export consumer

Consumes the local export format v1 defined in
[`vendor/contracts/`](../../vendor/contracts/README.md). Capture, sanitation, user approval UX
and real-data/browser admission remain separate.

`buildReview(input, reviewedAt)` copies all caller-owned strings, arrays and byte
buffers before awaiting hashes. It returns readonly Markdown, manifest, filenames
and `toZip()`, which always creates fresh bytes. An actual user must review this
snapshot before the UI invokes export. This API cannot prove that human action.

Markdown renders untrusted text as escaped plain content: no raw HTML, active links
or remote image references are introduced. Original captures/source names are not
accepted. Only reviewed derivative bytes and opaque source IDs belong here.
