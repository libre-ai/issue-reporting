# Justification des permissions et déclarations des magasins

Le manifeste (`tools/build/manifest.ts`) demande une seule permission et aucune permission d'hôte.

## `activeTab`

Français : capturer la partie visible de l'onglet en cours, uniquement après un clic de la personne
sur l'icône puis sur « Capturer la zone visible ». Sans cette permission il n'y a pas de capture. De
plus, une fois l'accord donné, tant que la fenêtre de l'extension est ouverte et pendant une capture,
l'extension peut lire l'adresse de l'onglet affiché, pour dire si la page peut être capturée et
vérifier qu'elle n'a pas changé. Elle ne garde pas cette adresse ; la capture n'enregistre que ce que
la page affiche, que la politique de confidentialité décrit. Elle ne lit pas l'adresse des autres
onglets. La permission ne donne accès ni à l'historique, ni à un site en dehors de ce clic.

English (champ Chrome) : Takes a screenshot of the visible part of the current tab, only after the
user clicks the toolbar icon and then the capture button. In addition, once the user has agreed, while
the extension popup is open and during a capture, the extension may read the address of the tab in
front, to say whether the page can be captured and to check that it has not changed. It does not keep
that address; a capture records only what the page displays, which the privacy policy describes. It
does not read the address of other tabs. No other tab, site or history is accessed.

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
