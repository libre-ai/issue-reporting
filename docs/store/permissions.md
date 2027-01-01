# Justification des permissions et déclarations des magasins

Le manifeste (`tools/build/manifest.ts`) demande une seule permission et aucune permission d'hôte.

## `activeTab`

Français : capturer la partie visible de l'onglet en cours, uniquement après un clic de la personne sur
l'icône puis sur « Capturer la zone visible ». Elle sert aussi, dès le clic sur l'icône, à lire l'adresse
de cet onglet pour dire dans la fenêtre si la page peut être capturée. Sans cette permission il n'y a pas
de capture. Elle ne donne accès ni aux autres onglets, ni à l'historique, ni à un site en dehors de ce
clic.

English (champ Chrome) : Takes a screenshot of the visible part of the current tab, only after the
user clicks the toolbar icon and then the capture button. From the click on the icon, it is also used to
read the address of that tab, to tell the user in the popup whether the page can be captured. No other
tab, site or history is accessed.

## Ce qui n'est pas demandé

Ni permission d'hôte, ni script de contenu, ni `tabs`, `storage`, `downloads` ou `scripting`. La vidéo
passe par la fenêtre de partage du navigateur, les brouillons par IndexedDB, le fichier par un
téléchargement ordinaire.

## Champs de l'onglet « Privacy » du magasin Chrome

- **Single purpose** : « Prepare a reviewed, local bug report about a web page: capture it, review, and save an encrypted file. »
- **Remote code** : non. La politique de sécurité du manifeste n'autorise que les scripts du paquet
  (`script-src 'self'`) et interdit toute connexion (`connect-src 'none'`).
- **Data usage** : la déclaration exacte est dans [`data-disclosure.md`](data-disclosure.md) : toutes les
  catégories sont cochées.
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
