# Textes des fiches

Firefox : `bun tools/stores/amo.ts` envoie [`amo-metadata.json`](amo-metadata.json) à la première
soumission répertoriée ; ensuite la fiche se modifie dans le Developer Hub. Chrome : à copier à la main
dans le tableau de bord. Un essai vérifie que ces textes, ce fichier et le manifeste disent la même chose.

## Langue déclarée

L'interface est en français seulement. La fiche Chrome déclare **une seule langue, le français**, et le
paquet n'a pas de dossier `_locales` : en ajouter un annoncerait une extension traduite qu'elle n'est
pas. Sans lui, le magasin Chrome n'offre qu'une description : collez la française puis l'anglaise, qui
dit dès son début que l'interface est en français. Firefox accepte les deux langues sur la même fiche.

## Nom

- français : Issue Reporting — capture locale relue
- anglais (fiche Firefox) : Issue Reporting — reviewed local capture

## Description courte

Chrome la lit dans le manifeste (132 caractères au plus) :

> Capture volontaire, brouillons chiffrés et export local approuvé. Qualification en cours.

Firefox (250 caractères au plus), français :

> Décrivez un problème constaté sur une page web : capture, masquage, relecture, puis une archive chiffrée que vous remettez vous-même, avec sa phrase à part. Rien n'est envoyé. Version expérimentale.

Anglais :

> Describe a problem seen on a web page: capture, mask, review, then hand over an encrypted archive yourself, passphrase sent apart. Nothing is sent. Experimental. The interface is in French only.

## Description longue, français

```text
Issue Reporting sert à décrire un problème constaté sur une page web et à remettre vous-même le fichier obtenu à qui de droit.

- capture de la partie visible de la page, seulement quand vous le demandez ;
- vidéo d'une source que vous choisissez, sans le son par défaut ;
- masquage, recadrage et encadrement avant tout export ;
- brouillons chiffrés par votre phrase secrète, conservés 24 heures ou 7 jours ;
- archive chiffrée par une phrase secrète, après relecture et approbation ; le destinataire l'ouvre avec une page autonome du projet, sans rien installer.

L'extension n'envoie rien : ni serveur, ni ticket, ni synchronisation. Elle ne collecte ni journal réseau, ni contenu de requête, ni cookie. Elle ne repère pas les données sensibles à votre place : la capture montre tout ce qui était visible. Elle ne reproduit pas le problème et ne valide aucun correctif.

Version expérimentale. L'interface est en français seulement. Ne l'utilisez pas pour signaler une vulnérabilité ou un secret exposé.
```

## Description longue, anglais

```text
Issue Reporting helps you describe a problem seen on a web page and hand the resulting file to whoever should get it.

The interface is in French only.

- captures the visible part of the page, only when you ask;
- records a video of a source you choose, without sound by default;
- masks, crops and frames before any export;
- keeps drafts encrypted with your passphrase, for 24 hours or 7 days;
- produces an archive encrypted with a passphrase, after you reviewed and approved it; the recipient opens it with a standalone page of the project, without installing anything.

The extension sends nothing: no server, no ticket, no synchronisation. It collects no network log, request body or cookie. It does not find sensitive data for you: the capture shows everything that was visible. It does not reproduce the problem and validates no fix.

Experimental version. Do not use it to report a vulnerability or an exposed secret.
```

## Images

| Pièce | Source |
| --- | --- |
| icône 128×128 du magasin Chrome | `dist/extensions/chrome/icon-128.png`, après `bun run build:extensions` |
| captures 1280×800 | `test-results/journey/<navigateur>/store/`, après `bun run journey:browsers` (une fois : télécharge les navigateurs) puis `bun run journey`, sous Linux x86-64 avec `Xvfb`, ImageMagick, `bsdtar`, `ar`, `tar` et `rsvg-convert` ; ou l'artefact `journey-evidence` d'une exécution de l'intégration continue |

Cinq captures par navigateur, dans l'ordre : ouverture, capture, masquage, description, revue avant
export. La page montrée est fictive (`tools/journey/demo/index.html`).

## Autres champs

- Catégorie : « Développement web » (Firefox). Chrome : la catégorie des outils de développement, à
  choisir dans le tableau de bord.
- Page d'accueil : <https://github.com/libre-ai/issue-reporting/blob/main/docs/INSTALL.md>
- Assistance : <https://github.com/libre-ai/issue-reporting/issues>
- Politique de confidentialité :
  <https://github.com/libre-ai/issue-reporting/blob/main/docs/store/privacy-policy.md>
- Payant : non. Contenu adulte : non.
