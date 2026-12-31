# Contracts

These files are the authority for the local export format `issue-reporting-local-export-v1`.
There is no other copy.

- `contracts/`: JSON schema, semantics and synthetic fixtures.
- `tools/quality/`: verifier used by the export consumer and `tools/contracts/verify-export.ts`.
- `pin.json`: SHA-256 of every file here. `bun run check:contracts` refuses a changed, missing or
  added file, and a generated validator that no longer matches the schema.

## Changing a contract

- v1 rejects unknown fields.
- Removing or renaming a field, or changing its type or meaning, needs a new major version.
- A change carries schema, fixtures, verifier and generated validator together
  (`bun tools/contracts/generate-validator.ts`).
- Then update the hashes in `pin.json` and `PIN_DIGEST` in `tools/contracts/check-drift.ts`.
