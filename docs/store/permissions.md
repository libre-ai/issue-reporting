# Justification des permissions et déclarations des magasins

Le manifeste (`tools/build/manifest.ts`) demande une seule permission et aucune permission d'hôte.

## `activeTab`

Français : capturer la partie visible de l'onglet en cours, uniquement après un clic de la personne sur
l'icône puis sur « Capturer la zone visible ». Sans cette permission il n'y a pas de capture. Elle ne
donne accès ni aux autres onglets, ni à l'historique, ni à un site en dehors de ce clic.

English (champ Chrome) : Takes a screenshot of the visible part of the current tab, only after the
user clicks the toolbar icon and then the capture button. No other tab, site or history is accessed.

## Ce qui n'est pas demandé

Ni permission d'hôte, ni script de contenu, ni `tabs`, `storage`, `downloads` ou `scripting`. La vidéo
passe par la fenêtre de partage du navigateur, les brouillons par IndexedDB, le fichier par un
téléchargement ordinaire.

## Champs de l'onglet « Privacy » du magasin Chrome

- **Single purpose** : « Prepare a reviewed, local bug report about a web page: capture it, mask
  sensitive areas, review, and save a ZIP file. »
- **Remote code** : non. La politique de sécurité du manifeste n'autorise que les scripts du paquet
  (`script-src 'self'`) et interdit toute connexion (`connect-src 'none'`).
- **Data usage** : cocher « Website content » (la capture et la vidéo montrent le contenu choisi par la
  personne, traité sur son poste) et la catégorie des contenus saisis si le tableau de bord en propose
  une ; aucune autre. Les intitulés exacts se lisent dans le tableau de bord : les pages officielles lues
  ne les listent pas. Certifier les trois déclarations : pas de vente ni de transfert à des tiers, pas
  d'usage hors de la fonction unique, pas d'usage de solvabilité.
- **Privacy policy URL** :
  <https://github.com/libre-ai/issue-reporting/blob/main/docs/store/privacy-policy.md>

## Firefox

Le manifeste déclare `data_collection_permissions: { required: ["none"] }` : rien n'est transmis hors de
l'extension ou du navigateur local, au sens de la section 6 des
[règles des modules](https://extensionworkshop.com/documentation/publish/add-on-policies/). L'export est
un téléchargement sur le poste, lancé par la personne.

## Ce qui fonde « aucune requête »

`bun run journey` fait passer tout le trafic des navigateurs par un mandataire local et observe les
requêtes de chaque page : son étape `network` échoue si une page de l'extension émet une requête HTTP(S)
ou WebSocket. Les journaux sont `requests-all.jsonl` et `requests-pages.jsonl`. Limites : la vidéo n'est
pas jouée ; DNS et WebRTC ne passent pas par le mandataire.
