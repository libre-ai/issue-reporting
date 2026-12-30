# Contributing

Shared rules: [`RULES.md`](https://github.com/libre-ai/project-governance/blob/HEAD/RULES.md).
Every commit carries a `Signed-off-by` trailer matching its author (Developer Certificate of
Origin). No Contributor License Agreement grants proprietary relicensing.

The history check (`bun run check:development-history`) admits only the identities listed in
[`tools/ci/public-policy.ts`](tools/ci/public-policy.ts): a new contributor is added there by pull
request. See [`docs/audits/development-history.md`](docs/audits/development-history.md).

## Before opening a pull request

```sh
bun install --frozen-lockfile
bun run check
```

Logic changes start with a failing test and include contract, integration, and end-to-end
coverage proportional to the affected boundary. Lint and typecheck warnings are failures.

Do not commit captured pages, screenshots, videos, production configuration, credentials,
personal data, or provider-instance fixtures. Use reserved `.test` or `.invalid` identities
and synthetic artifacts generated outside Git history.

Suspected vulnerabilities, exposed secrets, and exploit details must never enter a public
issue or pull request. Use the [private security report of this repository](https://github.com/libre-ai/issue-reporting/security/advisories/new).

An architecture or contract change records its decision in [`docs/adr/`](docs/adr/). A provider,
browser, or execution capability remains unqualified until its exact acceptance suite passes; a
mock or interface alone is not an operational integration.
