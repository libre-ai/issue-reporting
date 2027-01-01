# Installer Issue Reporting 0.1.0

<!-- unpublished:start -->
> **Aucune version n'est encore publiée : le téléchargement décrit plus bas n'existe pas.**
> Construisez les paquets vous-même avec [git](https://git-scm.com), [Bun](https://bun.sh) 1.4 ou
> plus et `rsvg-convert` (paquet `librsvg` ou `librsvg2-bin`, qui dessine les icônes) :
>
> ```sh
> git clone https://github.com/libre-ai/issue-reporting.git
> cd issue-reporting
> bun install --frozen-lockfile
> bun run package:extensions
> ```
>
> Les deux `.zip` et `SHA256SUMS` sont dans `dist/packages/`. Sautez « Télécharger » et continuez à
> « Installer ».
<!-- unpublished:end -->

## Pour qui

Pour une personne qui veut décrire un problème constaté sur une page web, avec une capture dont
elle a masqué les zones sensibles, et remettre elle-même le fichier obtenu à qui de droit.

C'est une version expérimentale.

## Deux façons d'installer, selon ce qui existe

| Voie | État aujourd'hui |
| --- | --- |
| depuis le magasin de votre navigateur (Chrome Web Store, addons.mozilla.org) | **pas encore disponible** : rien n'y a été soumis |
| à la main, à partir d'un fichier | c'est la seule voie, décrite plus bas |

Tant que cette page ne donne pas de lien vers une fiche, l'extension n'est dans aucun magasin : un module
portant le même nom n'est pas celui-ci.

### Depuis le magasin de votre navigateur — pas encore disponible

Quand les fiches existeront, leurs liens seront ici. L'installation se fera alors par « Ajouter à Chrome »
ou « Ajouter à Firefox », sans mode développeur, l'extension restera après un redémarrage, et les versions
suivantes arriveront toutes seules. Rien de cela n'a été essayé.

Si vous avez d'abord installé à la main : **exportez ce que vous voulez garder avant de changer**. La
version du magasin Chrome est pour le navigateur une autre extension et ne voit pas vos brouillons ; pour
Firefox, leur conservation n'a pas été essayée.

| Navigateur | État |
| --- | --- |
| Chrome | parcours essayé sous Linux avec Chrome 159 |
| Firefox | parcours essayé sous Linux avec Firefox 162 ; **à recharger après chaque redémarrage** |
| Safari | **non qualifié** : jamais essayé sur un appareil Apple, aucun téléchargement |

Windows et macOS n'ont pas été essayés.

## Ce qui a été essayé, et ce que cela ne prouve pas

Un parcours automatisé est joué dans Chrome et Firefox sous Linux (capture, masquage, brouillon,
archive, ouverture par la page autonome, retrait). **Il n'installe pas l'extension par les écrans du navigateur décrits ici : le
protocole d'automatisation le fait à la place.** Il ne prouve donc pas que vous réussirez à
l'installer en suivant cette page. Seule une personne qui le fait peut le prouver, et aucune personne
extérieure au projet ne l'a encore fait.

## Ce que l'extension fait

- capture la partie visible de la page, seulement quand vous le demandez ;
- enregistre une vidéo de la source que vous choisissez, sans le son par défaut ;
- permet de masquer, recadrer et encadrer avant tout export ;
- garde des brouillons chiffrés par votre phrase secrète, 24 heures ou 7 jours ;
- produit une archive chiffrée, `issue-reporting-dossier.enc`, après que vous l'avez relue et approuvée.

## Ce qu'elle ne fait pas

- elle n'envoie rien : ni serveur, ni ticket, ni synchronisation. Vous transmettez le fichier et sa phrase vous-même ;
- elle ne collecte ni journal réseau, ni contenu de requête, ni cookie ;
- elle ne repère pas les données sensibles à votre place : la capture montre tout ce qui était visible ;
- elle ne reproduit pas le problème et ne valide aucun correctif.

**Ne signalez jamais ici une vulnérabilité, un secret exposé ou un détail d'exploitation.** Utilisez le
[signalement privé](https://github.com/libre-ai/issue-reporting/security/advisories/new).

## Installer à la main : télécharger

Ouvrez la [page de la version 0.1.0](https://github.com/libre-ai/issue-reporting/releases/tag/v0.1.0)
et prenez le fichier de votre navigateur, sous « Assets » :

- `issue-reporting-chrome-0.1.0.zip`
- `issue-reporting-firefox-0.1.0.zip`

Pour vérifier le fichier (facultatif, Linux), téléchargez aussi `SHA256SUMS` dans le même dossier puis :

```sh
sha256sum --check --ignore-missing SHA256SUMS
```

La ligne de votre fichier doit se terminer par `OK` (ou `Réussi`).

Ce que cela prouve : votre fichier est, octet pour octet, celui que décrit la liste téléchargée.
Il n'a pas été tronqué ni abîmé en route.

Ce que cela ne prouve pas : qui a produit ce fichier. La liste vient de la même page que le paquet et
n'est pas signée ; qui pourrait remplacer l'un pourrait remplacer l'autre.

## Installer dans Chrome

1. Décompressez `issue-reporting-chrome-0.1.0.zip` dans un dossier que vous **garderez** : Chrome lit
   l'extension dans ce dossier à chaque démarrage.
2. Tapez `chrome://extensions` dans la barre d'adresse.
3. Activez **Mode développeur**, en haut à droite.
4. Cliquez **Charger l'extension non empaquetée** et choisissez le dossier décompressé (celui qui
   contient `manifest.json`).
5. Une carte « Issue Reporting — capture locale relue 0.1.0 » apparaît, et l'icône d’Issue Reporting (un cadre
   blanc sur fond bleu) dans la barre d'outils. Sinon, ouvrez l'icône en forme de pièce de puzzle.

L'extension reste après un redémarrage. Ne déplacez pas et ne renommez pas le dossier : l'extension
cesserait de fonctionner, et la recharger d'ailleurs ne retrouverait pas vos brouillons.

## Installer dans Firefox

Firefox refuse d'installer durablement une extension non signée par Mozilla : « Installer un module
depuis un fichier » répond que le module « n’a pas pu être installé car il n’a pas été vérifié ». Cette version n'est pas signée.
Elle se charge donc comme module **temporaire**. Ne décompressez pas le fichier.

1. Tapez `about:debugging#/runtime/this-firefox` dans la barre d'adresse.
2. Cliquez **Charger un module complémentaire temporaire…** et choisissez
   `issue-reporting-firefox-0.1.0.zip`.
3. « Issue Reporting — capture locale relue » apparaît sous « Extensions temporaires ».
4. Sur une page web, ouvrez l'icône en forme de pièce de puzzle, puis cliquez
   « Issue Reporting ». Firefox écrit « Permission requise pour lire et modifier des données » : le clic
   accorde l'accès à l'onglet en cours, pour cette fois.

**À chaque redémarrage de Firefox, l'extension disparaît.** Refaites les étapes 1 et 2 avec le même
fichier. Vos brouillons sont retrouvés. Si au contraire vous cliquez **Supprimer** dans
`about:debugging`, ils sont effacés.

## Premier signalement

1. Ouvrez la page qui pose problème (une adresse `http` ou `https` ; les pages internes du
   navigateur sont refusées, ainsi que le magasin d'extensions dans Chrome).
2. Cliquez l'icône Issue Reporting. La première fois, lisez ce que l'extension traite et cliquez
   **J'accepte ce traitement** ; sans cela rien n'est capturé. Attendez que la page soit affichée
   avant de cliquer l'icône : dans Chrome, un clic sur une page qui n'a encore rien affiché ne donne
   pas à l'extension l'accès à l'onglet. La fenêtre le dit ; fermez-la puis cliquez l'icône de
   nouveau. Puis **Capturer la zone visible**. Un onglet « revue locale »
   s'ouvre avec votre capture. Elle n'est qu'en mémoire : si vous fermez ou rechargez cet onglet
   sans avoir enregistré de brouillon, elle est perdue. Le navigateur demande alors confirmation.
   Tant que vous n'avez ni cliqué ni tapé dans l'onglet, les navigateurs ne posent pas cette
   question : l'extension rend alors la capture après un rechargement, et **rouvre une fois** l'onglet
   que vous fermez. Fermez-le à nouveau, sans rien toucher, pour abandonner la capture. Quitter le
   navigateur entier la perd sans question.
3. Remplissez les quatre champs obligatoires : comportement attendu, comportement observé,
   application, environnement (par exemple « Firefox sous Linux »).
4. Pour masquer : **glissez la souris sur l'image** autour de la donnée, puis cliquez **Masquer la
   zone**. Un rectangle noir la remplace. Répétez pour chaque donnée. « Recadrer » retire tout ce qui
   est hors de la zone.
5. Pour garder un brouillon (facultatif) : saisissez une phrase secrète d'au moins 12 caractères,
   et, la première fois, saisissez-la une seconde fois dans le champ de confirmation. Cliquez
   **Déverrouiller**, puis **Enregistrer le brouillon**. Il n'existe aucune récupération d'une phrase
   oubliée.
6. Cliquez **Préparer la revue exacte**. Relisez le texte et l'image affichés : c'est exactement ce
   que contiendra le fichier.
7. Cochez « J'ai relu les textes et chaque pixel du média… ». Saisissez **deux fois** une phrase secrète
   pour l'archive (12 caractères au moins, différente de celle de vos brouillons), puis **Approuver et
   télécharger l'archive chiffrée**. `issue-reporting-dossier.enc` arrive dans votre dossier de
   téléchargements. L'extension ne l'envoie à personne : vous remettez le fichier à qui vous voulez, et la
   phrase **à part**, par un autre moyen (au téléphone si le fichier part par courriel). Une phrase oubliée
   rend l'archive illisible. Télécharger l'archive n'enregistre pas de brouillon : fermer l'onglet demande
   encore confirmation.

Pour reprendre un brouillon : icône Issue Reporting, **Créer ou reprendre un brouillon**, phrase,
**Déverrouiller**, **Reprendre le brouillon**.

Pour une vidéo : **Choisir une source et enregistrer**, choisissez la source dans la fenêtre du
navigateur, **Arrêter**. Glissez sur la vidéo (au-dessus des commandes de lecture ; lisez-la avec le bouton de la barre du bas) pour choisir une
zone, ajoutez-la comme masque, **Réencoder et assainir la vidéo**, lisez-la jusqu'au bout sans sauter,
puis cochez la relecture. Un masque vidéo reste à la même place pendant toute la durée.

## Ouvrir une archive reçue

Il n'y a rien à installer. La page [`issue-reporting-open.html`](issue-reporting-open.html) déchiffre
l'archive dans votre navigateur et n'envoie rien.

1. Enregistrez la page sur votre ordinateur : sur la page de la version, sous « Assets », ou dans le
   dépôt avec le bouton de téléchargement du fichier brut.
2. Ouvrez-la (double-clic).
3. Choisissez le fichier `.enc` reçu, saisissez la phrase transmise à part, **Ouvrir**.

La page affiche le texte, les images et les vidéos sans rien écrire sur votre disque. **Enregistrer le ZIP
en clair** écrit le contenu non chiffré : ne le faites que si vous en avez besoin, puis supprimez-le.

N'ouvrez pas une page « de déchiffrement » jointe à un message : prenez celle du projet. Essayé sous Linux
avec Chrome 159 et Firefox 162.

## Où sont vos données

- Brouillons : dans le stockage du profil de votre navigateur, chiffrés. Ils ne quittent pas
  l'ordinateur. Ils expirent après 24 heures ou 7 jours ; un brouillon expiré est effacé au
  déverrouillage suivant.
- Archive exportée : dans votre dossier de téléchargements, chiffrée. Qui a le fichier **et** la phrase
  le lit. La résistance dépend de la phrase : une phrase courte ou courante se devine.
- Rien d'autre : l'extension n'a pas le droit d'ouvrir de connexion réseau.

## Retirer votre accord

Icône Issue Reporting, **Retirer mon accord**, puis **Supprimer les brouillons et retirer**. Les brouillons
sont supprimés et les onglets de revue ouverts effacés ; les fichiers déjà téléchargés restent.

## Désinstaller

Désinstaller efface les brouillons. Les fichiers déjà téléchargés restent.

- Chrome : `chrome://extensions`, **Supprimer** sur la carte Issue Reporting, confirmez, puis supprimez
  le dossier décompressé.
- Firefox : `about:debugging#/runtime/this-firefox`, **Supprimer**. Redémarrer Firefox retire aussi
  l'extension, mais laisse les brouillons dans le profil : pour les effacer, supprimez-les depuis
  l'extension ou utilisez **Supprimer**.

## Signaler un problème de l'extension

[Ouvrez une issue](https://github.com/libre-ai/issue-reporting/issues/new) avec le navigateur, sa
version, le système, ce que vous avez fait et le message affiché. N'y joignez pas de capture
contenant des données réelles. Pour une faille de sécurité, utilisez le
[signalement privé](https://github.com/libre-ai/issue-reporting/security/advisories/new).
