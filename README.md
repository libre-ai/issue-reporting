# Libre AI issue-reporting

**Installer l'extension et faire un premier signalement : [`docs/INSTALL.md`](docs/INSTALL.md)**
(Chrome et Firefox, installation à la main ; Safari non qualifié).

Rapports d’incident web, reproduction exécutable et validation des correctifs. Un Dossier rassemble
ce que la personne déclare, ce que le navigateur a observé, les preuves qu'elle autorise, le
scénario approuvé et les résultats de vérification.

Le produit n'est pas un nouveau ticketing. Jira, GitHub, GitLab, Linear, Plane et les outils
internes reçoivent des projections indépendantes du Dossier. Une destination en échec ne doit
ni bloquer ni dupliquer les autres.

Ce parcours ne reçoit jamais les vulnérabilités suspectées, secrets exposés ou détails
d'exploitation. Ils suivent le canal
[signalement privé de ce dépôt](https://github.com/libre-ai/issue-reporting/security/advisories/new).

## Parcours cible

Observer → capturer → qualifier → transmettre → reproduire → vérifier le correctif →
joindre les résultats aux systèmes choisis.

## État

Le dépôt contient une extension locale expérimentale : capture volontaire, masquage par
pixels, brouillons chiffrés par phrase secrète et archive relue puis [chiffrée](docs/contracts/encrypted-archive.md),
au format défini dans
[`vendor/contracts/`](vendor/contracts/README.md). La qualification de Chrome, Firefox et
Safari reste ouverte. Aucune API serveur, synchronisation fournisseur ni worker de
reproduction n'est livré.

Les [recettes de qualification](tools/browser-check/README.md) distinguent le parcours
exécuté des contrôles incomplets. Un paquet compilé ne qualifie pas un navigateur.
[`project.v1.yaml`](project.v1.yaml) liste le périmètre et les critères d'acceptation.

## Vérification locale

```sh
bun install --frozen-lockfile
bun run check
```

`check` exécute `check:tree` puis `check:development-history`. Le premier inspecte l'arbre
indexé, vérifie les contrats, construit les extensions et lance lint, types et essais. Le
second inspecte `HEAD` et toute son ascendance dans une copie isolée, sans modifier de ref.
Après un commit, relancer `check` pour couvrir ce commit.

La version de Bun de l'intégration continue est écrite dans
[`toolchains/bun/Dockerfile`](toolchains/bun/Dockerfile).

Pour construire et essayer l'extension depuis les sources :
[`docs/runbooks/local-extension.md`](docs/runbooks/local-extension.md). `bun run package:extensions`
écrit les paquets et `SHA256SUMS` dans `dist/packages/`. La construction dessine les icônes avec
`rsvg-convert` (librsvg).

## Documents

| Document | Rôle |
| --- | --- |
| [`AGENTS.md`](AGENTS.md) | règles pour tout agent |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | signature des commits et règles de contribution |
| [`docs/store/`](docs/store/README.md) | distribution par les magasins : exigences, fiches, confidentialité, gestes |
| [`docs/specs/2026-09-10-signalement-foundation.md`](docs/specs/2026-09-10-signalement-foundation.md) | architecture cible et limites |
| [`docs/threat-model.md`](docs/threat-model.md) | ce que l'extension protège, ce qu'elle ne protège pas, ce qui reste non vérifié |
| [`docs/qualification/official-capability-baseline.md`](docs/qualification/official-capability-baseline.md) | capacités documentées par les éditeurs de navigateurs et de tickets |
| [`docs/audits/dependency-licenses.md`](docs/audits/dependency-licenses.md) | audit des licences et vulnérabilités |
| [`docs/audits/development-history.md`](docs/audits/development-history.md) | ce que le contrôle d'historique admet et refuse |
| [`docs/adr/`](docs/adr/) | décisions d'architecture |
| [`docs/contracts/`](docs/contracts/) | interfaces internes des connecteurs et du moteur d'exécution |

## Licences

- Code et outillage de première partie : EUPL-1.2.
- Documentation éditoriale : CC-BY-4.0.

L'attribution par chemin dans [`REUSE.toml`](REUSE.toml) fait foi.
