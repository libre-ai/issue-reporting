# Development history boundary

CI tests the pull-request merge tree against the target branch, then audits the immutable
pull-request head or pushed commit, including all ancestors. It packs that history into a
temporary isolated bare repository and scans every object. Unrelated local branches are not
covered.

Shallow history, grafts, replacement refs, unexpected revisions, malformed packs and size or
time limit violations fail closed. Ambient Git variables and global or system configuration are
excluded from audit subprocesses. Snapshot packing uses the source object store as a temporary
alternate, removed before pack ingestion and scanning. This is not a sandbox for executing
untrusted working-tree code. The subprocess output bound also bounds compressed snapshot packs;
increasing it requires a separate measured change.

## Identities

`tools/ci/public-policy.ts` is the list. Every commit carries exactly one terminal
`Signed-off-by` matching an approved author.

- GitHub's technical identity is accepted only as committer.
- One author alias, same address, resolves to the approved signer in the author header. One
  named commit may also carry it in its sign-off.
- Dependabot is accepted only as the exact triple GitHub produces: its author identity, GitHub
  as committer, its own support address as sign-off. No other bot is accepted.

A Dependabot pull request is merged with a merge commit. A rebase changes the committer, and a
squash or an added sign-off changes the message; the check then refuses the commit.

Git identities are declared, not proven: this check does not verify commit signatures.
