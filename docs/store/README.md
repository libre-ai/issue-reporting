# Distribution par les canaux des navigateurs

Rien n'est soumis, signé ni publié. Ce dossier contient les pièces ; les gestes du propriétaire sont dans
[`owner-steps.md`](owner-steps.md).

| Fichier | Rôle |
| --- | --- |
| [`owner-steps.md`](owner-steps.md) | ce que le propriétaire fait, dans l'ordre |
| [`listing.md`](listing.md) | textes des fiches et images |
| [`permissions.md`](permissions.md) | justification des permissions |
| [`data-disclosure.md`](data-disclosure.md) | déclaration des données et attestations du Chrome Web Store |
| [`privacy-policy.md`](privacy-policy.md) | politique de confidentialité, à l'adresse publique du dépôt |
| [`build-from-source.md`](build-from-source.md) | notice de reconstruction pour les relecteurs de Mozilla |

## Ce qu'exigent les éditeurs

Pages officielles lues le 2026-12-31. Elles changent : relisez-les avant de soumettre.

### Signature Mozilla

| Exigence | Source |
| --- | --- |
| Firefox (versions courantes et bêta) n'installe que des modules signés par Mozilla, répertoriés ou distribués par soi-même | <https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/> |
| validation automatique avant signature ; signature sous 24 h, plus si revue manuelle ; revue manuelle possible à tout moment | même page |
| règles et contrat de distribution, pour les deux canaux | <https://extensionworkshop.com/documentation/publish/add-on-policies/> · <https://extensionworkshop.com/documentation/publish/firefox-add-on-distribution-agreement/> |
| compte Mozilla ; nom d'affichage sur addons.mozilla.org | <https://extensionworkshop.com/documentation/publish/developer-accounts/> |
| clé et secret d'API, jetons de cinq minutes au plus | <https://mozilla.github.io/addons-server/topics/api/auth.html> |
| identifiant obligatoire dans le manifeste (MV3) | <https://extensionworkshop.com/documentation/develop/extensions-and-the-add-on-id/> |
| sources et notice de construction dès qu'un outil assemble des fichiers (notre cas) | <https://extensionworkshop.com/documentation/publish/source-code-submission/> |
| fiche répertoriée : nom, résumé (250 caractères), catégories, licence ; sources jointes par version | <https://mozilla.github.io/addons-server/topics/api/addons.html> |
| licence EUPL absente des licences prédéfinies : envoyée comme licence personnalisée | <https://mozilla.github.io/addons-server/topics/api/licenses.html> |
| déclaration de collecte dans le manifeste, « none » compris | <https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/> |
| politique de confidentialité exigée seulement si des données quittent le poste | <https://extensionworkshop.com/documentation/publish/submitting-an-add-on/> |

`web-ext lint` 10.10.0 sur le paquet construit : 0 erreur, 2 avertissements (la déclaration de collecte
est ignorée avant Firefox 140, alors que le manifeste accepte 126).

### Chrome Web Store

| Exigence | Source |
| --- | --- |
| compte développeur, frais d'inscription payés une fois ; l'adresse du compte ne se change plus. Le montant n'est pas écrit sur les pages lues : il s'affiche à l'inscription | <https://developer.chrome.com/docs/webstore/register> · <https://developer.chrome.com/docs/webstore/program-policies/terms> |
| validation en deux étapes sur le compte Google | <https://developer.chrome.com/docs/webstore/program-policies/two-step-verification> |
| nom d'éditeur public, adresse de contact vérifiée | <https://developer.chrome.com/docs/webstore/set-up-account> |
| déclaration « professionnel » ou « non professionnel » (Union européenne) | <https://developer.chrome.com/docs/webstore/program-policies/trader-disclosure> |
| icône 128×128 PNG dans le paquet (dessin de 96, marge de 16), au moins une capture 1280×800, cinq au plus ; vignette 440×280 facultative | <https://developer.chrome.com/docs/webstore/images> |
| description, icône et captures, sinon rejet | <https://developer.chrome.com/docs/webstore/program-policies/listing-requirements> |
| résumé du manifeste : 132 caractères au plus | <https://developer.chrome.com/docs/webstore/prepare> |
| fonction unique, justification de chaque permission, déclaration d'usage des données, lien de confidentialité | <https://developer.chrome.com/docs/webstore/cws-dashboard-privacy> |
| une capture d'écran traitée localement est une donnée utilisateur : politique exigée | <https://developer.chrome.com/docs/webstore/program-policies/user-data-faq> |
| montrer dans l'interface ce qui est traité et obtenir un accord par une action dédiée, avant le traitement (écran de première utilisation) | même page, question 10 |
| données chiffrées au repos : **point ouvert** pour le fichier exporté | même page, question 9 |
| phrase d'usage limité sur une page de l'extension : **retirée tant que le point sur l'export est ouvert** | <https://developer.chrome.com/docs/webstore/program-policies/limited-use> |
| revue : quelques jours en général, jusqu'à quelques semaines ; au-delà de trois, contacter l'assistance | <https://developer.chrome.com/docs/webstore/review-process> |
| la première version se dépose à la main ; l'API ne crée pas de fiche | <https://developer.chrome.com/docs/webstore/using-api> |
| compte de service pour l'API, un seul par éditeur | <https://developer.chrome.com/docs/webstore/service-accounts> |
| limite de deux extensions publiées pour un nouvel éditeur | <https://developer.chrome.com/docs/webstore/publish> |

## Ce qui engage, ce qui se défait

| Choix | Réversible ? | Source |
| --- | --- | --- |
| identifiant Firefox `signalement@libre-ai.invalid` | **non** après la première signature ; un module supprimé rend l'identifiant inutilisable pour toujours | <https://mozilla.github.io/addons-server/topics/api/addons.html> (Delete) |
| numéro d'une version envoyée à un magasin | **non** : il faut un numéro supérieur | même page ; <https://developer.chrome.com/docs/webstore/update> |
| fichier signé remis à une personne | **non** : Mozilla peut seulement le bloquer | <https://extensionworkshop.com/documentation/publish/add-on-policies/> |
| `update_url` (distribution par soi-même) | **non** pour les installations existantes | <https://extensionworkshop.com/documentation/manage/updating-your-extension/> |
| adresse du compte Chrome | **non** : nouveau compte et transfert | <https://developer.chrome.com/docs/webstore/register> |
| nom et description sur addons.mozilla.org, adresse de la fiche | oui, modifiables | <https://mozilla.github.io/addons-server/topics/api/addons.html> (Edit) |
| nom sur le Chrome Web Store | oui, par une nouvelle version (il vient du manifeste) et une revue | <https://developer.chrome.com/docs/webstore/prepare> |
| visibilité Chrome (publique, non répertoriée, privée) | oui, avec une nouvelle revue dans certains sens | <https://developer.chrome.com/docs/webstore/update> |
| retour à la version précédente sur Chrome | oui, sous un nouveau numéro, sans revue | <https://developer.chrome.com/docs/webstore/rollback> |

## Mise à jour automatique : qu'une version suivante arrive sans réinstallation

- **Chrome Web Store** : rien à ajouter. Chrome met à jour les extensions installées depuis le magasin, une
  fois que le propriétaire a publié la version acceptée : le workflow la dépose en publication différée.
  Une version qui demande une permission de plus est désactivée jusqu'à l'accord de la personne.
- **Firefox, canal répertorié (`listed`)** : rien à ajouter. Firefox met à jour depuis
  addons.mozilla.org.
- **Firefox, distribution par soi-même (`unlisted`)** : le manifeste doit porter, **avant la première
  signature**, `browser_specific_settings.gecko.update_url`, une adresse HTTPS stable vers un fichier
  JSON qui liste chaque version signée. Ce n'est pas construit : le script de signature refuse le canal
  `unlisted` tant que l'adresse manque.

Dans les trois cas, chaque version a un numéro supérieur, écrit dans `package.json` et dans
`tools/build/manifest.ts`, avec ses notes dans `docs/releases/`. `release.yml` publie puis envoie aux
magasins.

## Ce que la comparaison des paquets prouve

- **Firefox** : le fichier signé doit contenir les mêmes noms et les mêmes octets que le paquet publié,
  signature `META-INF/` mise à part. Sinon l'exécution échoue et rien n'est joint à la version.
- **Chrome** : le paquet envoyé est celui de la version publiée, contrôlé par `SHA256SUMS`, et le magasin
  doit annoncer le même numéro. Le magasin signe après sa revue et ne rend pas le fichier par l'API : **le
  paquet signé par Chrome n'est pas comparé**.
