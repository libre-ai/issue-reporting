# Internal encrypted draft storage

One encrypted vault envelope, written with an atomic IndexedDB compare-and-swap. No export
schema is defined here.

PBKDF2-HMAC-SHA256 uses 600,000 iterations, checked 2026-10-07 against
https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#pbkdf2 .
AES-256-GCM uses a random 16-byte salt and a fresh random 12-byte IV on every write.
Only nonextractable CryptoKey objects are held in memory. The passphrase is never
persisted. JavaScript cannot promise zeroization of strings or garbage-collected keys.

A single encrypted binary envelope hides draft identifiers, contents, attachment kinds
and expiry. Plaintext exposes format/revision, salt, IV and ciphertext length only.
A read decrypts internally, removes expired entries before returning anything, and
atomically persists cleanup. Cleanup write failures fail closed. Closed browsers cannot
perform physical timed deletion. Whole-vault writes trade memory/CPU for atomicity and
hidden metadata; the ciphertext limit is 256 MiB. Concurrent writes fail explicitly.

## UI integration

```ts
import { DraftVault } from "./vault.ts";
import { IndexedDbStore } from "./indexeddb.ts";
const storage = await IndexedDbStore.open();
const vault = new DraftVault(storage);
await vault.unlock(passphrase); // 12–1024 characters; UI must clear its input.
const revision = await vault.save({
  id: crypto.randomUUID(),
  content: new TextEncoder().encode(JSON.stringify(internalDraft)),
  attachments: [{ kind: "screenshot", bytes: approvedOrQuarantinedBytes }],
  expiresAt: Date.now() + 24 * 60 * 60 * 1000,
}, null); // null for create, last returned revision for update.
// load(id), list(), delete(id, revision); lock() drops in-memory key references.
```

Consumers must clear decrypted state on lock and teardown. Never send the passphrase
to background messages or persist it in DOM state. Lock cannot retract plaintext
already returned to a caller or promise guaranteed memory zeroization. A write already
committing at the instant of lock may finish; its return is rejected as Locked.
No passphrase recovery or rotation is implemented. Authenticated ciphertext detects
modification, not rollback of an entire previously valid vault by a profile attacker.

## Checks

- `bun test packages/draft-storage`: real WebCrypto, with an injected atomic in-memory store for
  deterministic quota and conflict failures. `bun run check:core` holds these files at the
  coverage threshold of `tools/ci/core-coverage.toml`; that metric is not proof that every
  security branch or the IndexedDB adapter was exercised.
- `bun packages/draft-storage/run-browser-check.ts`: Chrome, new temporary profile, headless.
  Four checks: durable encrypted envelope; close, reopen and decrypt; two competing IndexedDB
  compare-and-swap operations with exactly one winner; delete and read back. The reopen restarts
  the database connection, not the browser: `tools/browser-check/chrome.ts` restarts the process.
  CI runs both.
- Unverified: this check in Firefox and Safari, a refusal at the browser's own quota, and a vault
  at its 256 MiB limit in a browser.
- Tests and fixtures contain synthetic data only.

## Bounded metadata and owned buffers

The vault accepts at most 128 drafts, 64 attachments per draft and 1 MiB of text
per draft. Its encoded metadata header is bounded to 1 MiB before JSON parsing;
attachment metadata is checked before allocating decoded copies. The screenshot,
video, draft and whole-vault byte bounds remain separately enforced.

Saving snapshots identity and bytes before the first asynchronous read. Temporary
plaintext encryption/decryption buffers and decoded copies not returned to the
caller are cleared on success and failure. This is best-effort buffer hygiene,
not a guarantee about JavaScript strings, engine copies or physical RAM. The caller
owns a returned draft and must clear or release it when locking its editor.

## Resource benchmark

`bun tools/bench/vault.ts` writes and reads two near-limit drafts with Bun's WebCrypto and a cloning
in-memory store. It allocates synthetic bytes only and writes no file. One run on Linux x86-64 with
Bun 1.4.4: 268,419,403 ciphertext bytes (limit 268,435,456) round-tripped with checked edge bytes,
and the process ended at 1,238,994,944 bytes of RSS. That figure includes allocations the runtime
has not returned; it is neither a live-object nor a browser-heap measurement. The gap between
payload and process footprint is why the 256 MiB storage cap is not a browser memory guarantee.
