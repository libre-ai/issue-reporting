# Dependency license and vulnerability audit

State on 2027-01-01, for the exact graph of `bun.lock`. Re-run on every lockfile change: a changed,
missing, ambiguous, AGPL, SSPL or proprietary license blocks adoption until reviewed explicitly.

## Result

- No AGPL, SSPL, proprietary or missing license in the installed package manifests.
- Accepted identifiers are EUPL-1.2, Apache-2.0, MIT, BSD-2-Clause, BSD-3-Clause and ISC.
- `bun audit --json` returns `{}` and exits 0. This is a snapshot of the advisory database, not a
  claim that no unknown vulnerability exists.
- `npm audit` is not evidence for this repository: npm refuses a Bun-only lock, and no
  `package-lock.json` is generated to manufacture a second dependency authority.
- What ships in the extension: the validator that Ajv generates from the export schema
  (`packages/domain/schema-validator.js`) and the runtime modules it requires from `ajv`,
  `ajv-formats` and `fast-deep-equal`, all MIT. The bundles carry that notice, the EUPL-1.2
  license and the project notice. Every other package is development tooling.

## Packages

| Package | Locked version | Declared license |
| --- | --- | --- |
| `@biomejs/biome`, platform CLI | 2.6.12 | MIT OR Apache-2.0 |
| `typescript`, platform binaries | 7.1.2 | Apache-2.0 |
| `@types/bun`, `bun-types` | 1.5.0 | MIT |
| `@types/node` | 26.4.1 | MIT |
| `ajv` | 8.21.0 | MIT |
| `ajv-formats` | 3.0.1 | MIT |
| `entities` | 9.0.0 | BSD-2-Clause |
| `fast-deep-equal` | 3.1.5 | MIT |
| `fast-uri` | 4.2.3 | BSD-3-Clause |
| `json-schema-traverse` | 1.0.0 | MIT |
| `oxlint`, platform binding | 1.100.0 | MIT |
| `oxlint-tsgolint`, platform binary | 7.1.2000 | MIT |
| `require-from-string` | 2.0.2 | MIT |
| `undici-types` | 8.3.0 | MIT |

Manifests nested in installed tools also declare ISC or MIT. They are not dependencies of the
extension.

`fast-uri` is reached through `ajv` and held at 4.2.3 by the override of `package.json`. Earlier
versions of the 4.x line carry published advisories:
[GHSA-hrr3-gc8f-f4qj](https://github.com/advisories/GHSA-hrr3-gc8f-f4qj),
[GHSA-jvvf-x445-j334](https://github.com/advisories/GHSA-jvvf-x445-j334),
[GHSA-w74x-v6f9-j3xg](https://github.com/advisories/GHSA-w74x-v6f9-j3xg),
[GHSA-xhq7-xmqj-769h](https://github.com/advisories/GHSA-xhq7-xmqj-769h),
[GHSA-wjr9-j795-jxcr](https://github.com/advisories/GHSA-wjr9-j795-jxcr) and
[GHSA-333x-w4r6-6crp](https://github.com/advisories/GHSA-333x-w4r6-6crp).

## Reproduction

```sh
bun install --frozen-lockfile
bun pm ls --all
find node_modules -name package.json -type f -print0 \
  | xargs -0 jq -r '[.name, .version, .license] | @tsv' \
  | sort -u
bun audit --json
```
