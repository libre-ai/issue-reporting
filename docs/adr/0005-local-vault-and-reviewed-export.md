# ADR-0005 — Passphrase vault and exact reviewed local export

- Status: accepted; browser qualification is separate
- Reopens when: the unlocking method, the envelope or the export format changes

## Decision

The local editor derives a nonextractable AES-256-GCM key from a passphrase using
PBKDF2-HMAC-SHA256, a random salt and 600,000 iterations. Only memory holds the key;
lock or process restart requires unlocking again. There is no recovery or rotation.
A complete authenticated envelope encrypts draft identifiers, text, original media,
derivatives and retention metadata. IndexedDB compare-and-swap provides atomic
revision conflict detection. No server or mandatory identity provider is introduced.

The alternative of persisting an unlock key next to the ciphertext would not provide
the selected at-rest boundary. Per-draft plaintext indexes would expose identifiers
and retention metadata. Whole-envelope writes avoid that exposure at the expense of
copying and memory use, measured separately from browser quota behavior.

Temporary owned byte buffers are cleared on completion and failure. JavaScript
strings, browser internals, returned caller-owned data and garbage-collected keys
cannot be guaranteed physically erased. Encryption detects changed ciphertext, not
rollback of an entire older valid envelope by a profile attacker. Expired bytes are
purged when the extension next runs; a closed browser cannot execute timed erasure.

The export follows the locked contract `issue-reporting-local-export-v1`. Its files in
[`vendor/contracts/`](../../vendor/contracts/README.md) are the authority: `check:contracts`
checks their digests and the generated browser validator, and contacts no remote. Only
copied reviewed derivatives enter the deterministic, store-only ZIP, which is then
[encrypted](../contracts/encrypted-archive.md) with a second passphrase before it is
downloaded. The independent CLI (`tools/contracts/verify-export.ts`) verifies inventory,
bounds, digests and canonical semantics of the opened ZIP. A digest proves integrity, not
a person's identity, attention or intent.

Each preparation creates a new approval boundary. Changes, replacement media,
resume, lock and late asynchronous results cannot reuse approval for different bytes.
Originals remain local encrypted quarantine and are excluded from the export.
Video/audio sanitation and browser permissions require their own concrete evidence;
a valid manifest does not prove redaction or consent.

## Consequences and acceptance boundary

- Permission surface is voluntary active-tab capture, with no host permissions or
  content-script collection. The editor cannot contact a remote service under its CSP.
- The selected passphrase boundary protects closed local storage, not a compromised
  unlocked extension, malicious browser or fully compromised operating system.
- Maximum payload bounds do not establish a browser heap bound: the near-limit Bun
  benchmark (`bun tools/bench/vault.ts`) ends with a process several times larger than
  its 256 MiB envelope. Browser memory at that load is unverified.
- Snapshot, mutable-input, lock, stale-event, approval and ZIP alias regressions have
  concrete tests.
- This ADR qualifies no browser. What is unverified is listed in the
  [threat model](../threat-model.md).
