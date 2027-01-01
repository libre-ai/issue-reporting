# Libre AI issue-reporting

**Installer l'extension et faire un premier signalement : [`docs/INSTALL.md`](docs/INSTALL.md)**
(Chrome et Firefox, installation à la main ; Safari non qualifié).

Une extension de navigateur pour décrire un problème constaté sur une page web. Elle fait trois
choses, sur le poste de la personne :

- **capturer** la zone visible d'un onglet ou une vidéo d'une source choisie, seulement sur demande ;
- **masquer** : recadrer, noircir ou retirer ce qui ne doit pas être remis, puis relire le résultat exact ;
- **exporter** une archive [chiffrée](docs/contracts/encrypted-archive.md) que la personne remet
  elle-même, au format défini dans [`vendor/contracts/`](vendor/contracts/README.md).

Elle n'envoie rien : ni serveur, ni compte, ni ticket. Les brouillons sont chiffrés par une phrase
secrète et restent dans le profil du navigateur.

Ce parcours ne reçoit jamais les vulnérabilités suspectées, secrets exposés ou détails
d'exploitation. Ils suivent le canal
[signalement privé de ce dépôt](https://github.com/libre-ai/issue-reporting/security/advisories/new).

## État

Extension expérimentale. La [version 0.1.0](https://github.com/libre-ai/issue-reporting/releases/tag/v0.1.0) s'installe à la main ; aucune n'est soumise à un magasin.

| Navigateur | Ce qui est rejoué | Ce qui ne l'est pas |
| --- | --- | --- |
| Chrome | le parcours entier (`bun run journey`) sous Linux, à chaque pull request, avec la version écrite dans [`tools/journey/browsers.ts`](tools/journey/browsers.ts) ; les contrôles de l'éditeur, de la vidéo et du stockage, avec le Chrome de l'exécuteur | Windows, macOS ; le refus d'écriture au quota natif du navigateur |
| Firefox | le même parcours sous Linux, à chaque pull request | Windows, macOS ; la vidéo, rejouée à la main seulement ; l'installation durable, qui demande la signature de Mozilla |
| Safari | rien : **non qualifié**. La construction produit son dossier, aucun paquet | tout ; jamais essayé sur un appareil Apple |

Le parcours installe l'extension par le protocole d'automatisation, pas par les écrans du navigateur :
il ne prouve pas qu'une personne réussit l'installation décrite dans
[`docs/INSTALL.md`](docs/INSTALL.md). Les [contrôles par navigateur](tools/browser-check/README.md)
disent ce que chacun couvre. Un paquet compilé ne qualifie pas un navigateur.

[`project.v1.yaml`](project.v1.yaml) liste le périmètre et les critères d'acceptation ;
[`docs/threat-model.md`](docs/threat-model.md), ce qui est protégé, ce qui ne l'est pas et ce qui
reste non vérifié.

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
| [`docs/INSTALL.md`](docs/INSTALL.md) | installer, faire un premier signalement, ouvrir une archive |
| [`docs/runbooks/local-extension.md`](docs/runbooks/local-extension.md) | construire, essayer et rejouer le parcours depuis les sources |
| [`docs/threat-model.md`](docs/threat-model.md) | ce que l'extension protège, ce qu'elle ne protège pas, ce qui reste non vérifié |
| [`docs/adr/`](docs/adr/) | décisions qui expliquent le code : capture, coffre, export |
| [`docs/contracts/encrypted-archive.md`](docs/contracts/encrypted-archive.md) | format du fichier exporté |
| [`docs/store/`](docs/store/README.md) | distribution par les magasins : exigences, fiches, confidentialité, gestes |
| [`docs/audits/dependency-licenses.md`](docs/audits/dependency-licenses.md) | audit des licences et vulnérabilités |
| [`docs/audits/development-history.md`](docs/audits/development-history.md) | ce que le contrôle d'historique admet et refuse |

## Licences

- Code et outillage de première partie : EUPL-1.2.
- Documentation éditoriale : CC-BY-4.0.

L'attribution par chemin dans [`REUSE.toml`](REUSE.toml) fait foi.
