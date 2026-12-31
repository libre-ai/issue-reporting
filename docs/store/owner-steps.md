# Gestes du propriétaire, dans l'ordre

Commandes pour fish. Chaque secret est lu au clavier ou depuis un fichier, jamais passé en argument.
Ce qu'exigent les éditeurs et ce qui ne se défait pas : [`README.md`](README.md).

## 0. Trois décisions, avant tout ce qui suit

| Décision | Recommandation | Ce qu'elle engage |
| --- | --- | --- |
| identifiant Firefox `issue-reporting@libre-ai` | le garder s'il convient comme identifiant définitif ; sinon le changer **maintenant** dans `tools/build/manifest.ts` et `tools/journey/firefox.ts` | définitif à la première signature |
| canal Firefox : `listed` ou `unlisted` | `listed` : bouton « Ajouter à Firefox » et mises à jour sans rien héberger | `listed` rend le nom et la fiche publics |
| nom public : « Issue Reporting — capture locale relue », éditeur « Libre AI » | — | visible dans les deux magasins |

Une quatrième décision **bloque le Chrome Web Store** (étapes 6 à 8) : le fichier exporté n'est pas
chiffré. Voir [`data-disclosure.md`](data-disclosure.md), « Point ouvert ». Après elle, la phrase d'usage
limité est à remettre dans la politique de confidentialité. Firefox n'est pas concerné.

## 1. Fusionner la pull request de distribution

Engage : la politique de confidentialité devient publique à son adresse.

```fish
set pr (gh pr view constantin-jais/distribution -R libre-ai/issue-reporting --json number -q .number); and gh pr ready $pr -R libre-ai/issue-reporting; and gh pr merge $pr -R libre-ai/issue-reporting --merge
```

## 2. Créer l'environnement `stores`, limité à `main`

Engage : un réglage du dépôt. Les secrets ne seront lisibles que par une exécution partie de `main`.

```fish
echo '{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}' | gh api -X PUT repos/libre-ai/issue-reporting/environments/stores --input -; and gh api -X POST repos/libre-ai/issue-reporting/environments/stores/deployment-branch-policies -f name=main
```

## 3. Publier la version 0.1.0 sur GitHub

Engage : le numéro 0.1.0, définitivement. Les deux magasins restent inactifs et l'exécution le dit.

```fish
gh workflow run release.yml -R libre-ai/issue-reporting -f version=0.1.0
```

```fish
gh run watch (gh run list -R libre-ai/issue-reporting -w release.yml -L 1 --json databaseId -q '.[0].databaseId') -R libre-ai/issue-reporting --exit-status
```

Puis retirer la mention « non publié » de la page d'installation, par une pull request :

```fish
cd ~/Documents/github/libre-ai/issue-reporting; and git switch main; and git pull --ff-only; and git switch -c docs/version-published; and bun tools/build/release-preflight.ts --drop-notice; and git commit -asm "docs: version 0.1.0 is published"; and git push -u origin HEAD; and gh pr create --fill
```

Le commit doit porter l'identité publique admise par
[`development-history.md`](../audits/development-history.md) : vérifiez `git config user.email` avant, sinon
le contrôle de la pull request échoue.

## 4. Mozilla : compte, contrat, clés

1. <https://addons.mozilla.org/developers/> : se connecter avec un compte Mozilla, activer la double
   authentification, régler le nom d'affichage, accepter le
   [contrat de distribution](https://extensionworkshop.com/documentation/publish/firefox-add-on-distribution-agreement/).
   Engage : ce contrat et les règles des modules ; y mettre fin demande un préavis écrit de 30 jours.
2. <https://addons.mozilla.org/en-US/developers/addon/api/key/> : créer la clé (« JWT issuer ») et le
   secret. Engage : qui les détient publie sous votre compte.

```fish
gh secret set AMO_API_KEY -R libre-ai/issue-reporting --env stores
```

```fish
gh secret set AMO_API_SECRET -R libre-ai/issue-reporting --env stores
```

```fish
gh variable set AMO_CHANNEL -R libre-ai/issue-reporting --env stores --body listed
```

## 5. Première signature

Engage : **l'identifiant Firefox, définitivement**, le numéro 0.1.0 chez Mozilla et, en `listed`, une
fiche publique.

```fish
gh workflow run stores.yml -R libre-ai/issue-reporting -f version=0.1.0
```

Si la tâche « Mozilla signature » échoue avec « not signed yet », attendre le courriel de Mozilla puis :

```fish
gh run rerun (gh run list -R libre-ai/issue-reporting -w stores.yml -L 1 --json databaseId -q '.[0].databaseId') -R libre-ai/issue-reporting --failed
```

Après l'étape 3, `stores.yml` peut aussi avoir été appelé par `release.yml`. Avant de le relancer quand la
tâche Chrome a échoué, lire « Relancer après un envoi à Chrome ».

Ensuite, dans le Developer Hub : ajouter les cinq captures Firefox ([`listing.md`](listing.md)), relire la
fiche.

## 6. Google : compte développeur

**Pas avant la décision sur l'export** (début de cette page).

1. Créer de préférence un compte Google réservé à la publication : son adresse **ne se change plus** dans
   le magasin.
2. <https://myaccount.google.com/signinoptions/two-step-verification> : activer la validation en deux
   étapes.
3. <https://chrome.google.com/webstore/devconsole/> : accepter le contrat et **payer les frais
   d'inscription** (dépense, montant affiché à cet écran).
4. Onglet Account : nom d'éditeur, adresse de contact vérifiée, déclaration professionnel ou non
   professionnel (information publique ; un professionnel publie ses coordonnées).

## 7. Première version sur le Chrome Web Store, à la main

Engage : la fiche, son identifiant, le numéro 0.1.0 chez Google.

1. Prendre `issue-reporting-chrome-0.1.0.zip` de la version GitHub :

```fish
gh release download v0.1.0 -R libre-ai/issue-reporting -p issue-reporting-chrome-0.1.0.zip -D ~/Téléchargements
```

2. Tableau de bord, « Add new item » : déposer le fichier.
3. Store listing : [`listing.md`](listing.md), icône et captures.
4. Privacy : [`permissions.md`](permissions.md), [`data-disclosure.md`](data-disclosure.md) en entier (toutes
   les catégories ; les trois attestations après la décision sur l'export) et l'adresse de la politique.
5. Distribution : « Public », toutes les régions.
6. « Submit for review », et **décocher la publication automatique** dans la fenêtre de confirmation : la
   version acceptée attend alors votre geste.

## 8. Ouvrir l'API pour les versions suivantes

1. <https://console.cloud.google.com/> : un projet, activer « Chrome Web Store API », créer un compte de
   service sans rôle, puis une clé JSON
   ([marche à suivre](https://developer.chrome.com/docs/webstore/service-accounts)).
2. Tableau de bord, Account : ajouter l'adresse du compte de service. Engage : qui détient la clé peut
   envoyer et publier des versions. Le workflow dépose et soumet en publication différée : il ne rend aucune
   version publique.
3. Poser la clé, puis supprimer le fichier :

```fish
gh secret set CWS_SERVICE_ACCOUNT_KEY -R libre-ai/issue-reporting --env stores < ~/Téléchargements/CLE.json; and rm ~/Téléchargements/CLE.json
```

4. Identifiant d'éditeur (Publisher, Settings) et identifiant de l'extension (onglet Package), saisis à
   l'invite :

```fish
gh secret set CWS_PUBLISHER_ID -R libre-ai/issue-reporting --env stores
```

```fish
gh secret set CWS_ITEM_ID -R libre-ai/issue-reporting --env stores
```

## Publier une version Chrome acceptée

Engage : la version devient publique et arrive chez les personnes installées.

Tableau de bord <https://chrome.google.com/webstore/devconsole/> : quand la version est « ready to publish »
(acceptée, en attente), cliquer « Publish ». **Délai : 30 jours** après l'acceptation ; passé ce délai elle
redevient un brouillon à soumettre de nouveau
([publication différée](https://developer.chrome.com/docs/webstore/publish)).

## Relancer après un envoi à Chrome

Le magasin peut accepter un envoi sans que son API montre tout de suite la version. Une relance renverrait
alors le même numéro, que le magasin refuse. **Ne relancez pas avant d'avoir regardé** le tableau de bord,
extension Issue Reporting, onglet Package (numéro du paquet) et état de la fiche :

| Ce que le tableau de bord montre pour ce numéro | Quoi faire | Ne pas faire |
| --- | --- | --- |
| en attente de revue | rien ; attendre | relancer, annuler la revue |
| acceptée, en attente de publication | publier quand vous le décidez | relancer |
| brouillon : paquet présent, pas soumis | « Submit for review » à la main, publication automatique décochée | relancer la tâche Chrome |
| publiée | rien | relancer |
| le numéro n'apparaît pas | attendre quelques minutes, regarder de nouveau, puis relancer les tâches en échec | monter le numéro de version |
| rejetée | corriger, publier un **nouveau** numéro | relancer le même numéro |

Pour relancer seulement les tâches en échec (une signature Mozilla en attente, par exemple). Si les magasins
ont été appelés par la publication, l'exécution est celle de `release.yml` : remplacez `stores.yml` par
`release.yml` dans les deux commandes.

```fish
gh run view (gh run list -R libre-ai/issue-reporting -w stores.yml -L 1 --json databaseId -q '.[0].databaseId') -R libre-ai/issue-reporting
```

puis la commande `gh run rerun … --failed` de l'étape 5. Elle relance **toutes** les tâches en échec, Chrome
comprise : si la tâche Chrome est en échec et que le numéro est déjà au tableau de bord, relancez la seule
tâche Mozilla avec `gh run rerun --job <identifiant affiché par la commande ci-dessus>`.

## 9. Quand les deux fiches sont en ligne

Donner les deux adresses et remplacer dans [`../INSTALL.md`](../INSTALL.md) la section « Depuis le
magasin de votre navigateur » par les liens. Vérifier l'installation depuis les fiches sur un profil neuf :
aucune commande ne l'a fait.
