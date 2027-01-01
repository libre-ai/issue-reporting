# Threat model of the local extension

What the extension protects, what it does not, and what is still unverified. It covers the code in
this repository only: capture, masking, encrypted drafts and the encrypted export. Nothing is sent
anywhere, so there is no server, account or recipient to model.

## What is protected, and by what

| Threat | Protection | Where it is enforced or tried |
| --- | --- | --- |
| The extension collects without the person asking | One permission, `activeTab`; no host permission and no content script. A capture needs an agreement, then a click. Only `http` and `https` tabs; a tab that changes during the capture refuses it | `tools/build/manifest.ts`, `apps/extension-shared/capture.ts`, `apps/extension-shared/controller.ts` and their tests |
| Captured data leaves the computer | The extension pages cannot open a connection (`connect-src 'none'`). The export is a file the person downloads and hands over | `tools/build/manifest.ts`; step `network` of `bun run journey` |
| Someone reads the browser profile while the vault is locked | Drafts are one AES-256-GCM envelope; the key comes from a passphrase (PBKDF2-HMAC-SHA-256, 600,000 iterations), is not extractable and stays in memory. Identifiers, text, media and expiry are inside the envelope | `packages/draft-storage/`, [ADR-0005](adr/0005-local-vault-and-reviewed-export.md) |
| Someone reads the exported file without its passphrase | The ZIP is encrypted before it leaves memory, with a second passphrase | [`contracts/encrypted-archive.md`](contracts/encrypted-archive.md), `packages/domain/sealed.ts` |
| Typed text or an approved image stays in clear on disk | Fields ask the browser not to remember input; the journey searches the profile for a clear copy of every text it typed, passphrases included, and of the approved image, browser running and closed | `tools/build/name.test.ts`; steps `no-clear-copy-*` of `bun run journey` |
| A masked area is still readable | Masks and crops rewrite pixels and produce a new image; the original never enters the export | `packages/capture-core/`, `packages/domain/` |
| The exported bytes differ from what was reviewed | An approval is bound to the digest of the exact payload; any change asks for a new approval | [`vendor/contracts/`](../vendor/contracts/README.md), `bun run check:export` |
| Text of the page or of the person is taken as an instruction or as markup | Page content is only pixels. Typed text is escaped in the exported Markdown: no raw HTML, link or remote image | `packages/domain/export.ts` |
| A hostile archive harms the recipient | The standalone page runs only its own code, cannot reach the network and refuses a hostile member name. The ZIP reader of the checks refuses duplicate, oversized and ambiguous entries | `docs/issue-reporting-open.html`, `packages/domain/open-page.test.ts`, `packages/domain/zip.ts` |
| A capture, credential or personal identifier reaches this public repository | The staged tree and every object reachable from `HEAD` are scanned | `bun run check:public-boundary`, `bun run check:development-history`, [`audits/development-history.md`](audits/development-history.md) |

## What is not protected

- An unlocked extension, a malicious browser or a compromised operating system.
- A weak passphrase: a draft or an archive can be guessed offline.
- Rollback of the whole vault to an older valid envelope by someone who can write the profile.
- Browser memory, swap and temporary files of a large video; JavaScript strings cannot be erased.
- What the person leaves visible: the extension neither finds nor removes sensitive data.
- A video mask stays at the same place for the whole clip.
- The size of the archive reveals the size of its content.
- The recipient can save the content in clear.
- A digest proves integrity, not who reviewed or agreed.
- A closed browser erases nothing: an expired draft is removed at the next unlock.

## Unverified

- Chrome refusing a write at its native storage quota: the quota override was accepted and the write
  still succeeded. CI reports it as a warning (`tools/browser-check/README.md`).
- Browser memory with a vault at its 256 MiB limit.
- Safari, Windows and macOS: never tried. See the state of each browser in the
  [README](../README.md).
- The journey records no video, so its search for clear copies covers none; DNS and WebRTC do not
  go through its proxy.

Suspected vulnerabilities go to the
[private security report](https://github.com/libre-ai/issue-reporting/security/advisories/new), never to
an issue.
