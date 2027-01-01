# Politique de confidentialité de l'extension Issue Reporting

**L'extension Issue Reporting n'envoie rien : elle ne transmet vos données ni à ses auteurs ni à un tiers.**

[English version below](#privacy-policy-of-the-issue-reporting-extension).

## Votre accord

À la première utilisation, l'extension montre ce qu'elle traite et où cela reste, et demande votre accord
par un bouton distinct de celui de capture. Sans accord, elle ne capture rien, n'enregistre rien et
n'ouvre pas la page de saisie. L'accord est noté dans le stockage de votre navigateur.

Vous le retirez depuis la fenêtre de l'extension (« Retirer mon accord »). Après confirmation, les
brouillons enregistrés sont supprimés, les captures en mémoire oubliées et les onglets de revue ouverts
effacés. Les fichiers déjà téléchargés restent.

## Ce que l'extension traite, et seulement sur votre geste

- la capture de la partie visible de l'onglet, quand vous cliquez « Capturer la zone visible » ;
- la vidéo de la source que vous choisissez ; le son n'est pris que si vous cochez la case ;
- les textes que vous saisissez.

Une fois votre accord donné, l'adresse de l'onglet affiché est lue pour dire si la page peut être capturée
et refuser les pages autres que `http` et `https`. Elle est lue :

- quand la fenêtre de l'extension affiche ses boutons ;
- tant que cette fenêtre reste ouverte, chaque fois que cet onglet commence ou finit de charger une page,
  et chaque fois qu'un autre onglet prend sa place dans la même fenêtre du navigateur ;
- quand vous cliquez « Capturer la zone visible » : avant et après la prise de l'image, puis une fois de
  plus si la capture est refusée.

L'adresse des autres onglets n'est pas lue. Aucune n'est conservée.

## Les catégories de données que cela peut contenir

Une capture, une vidéo ou un texte contiennent tout ce qui était visible ou saisi. Ils peuvent donc
contenir :

- des informations personnelles identifiantes (nom, adresse, courriel, numéro) ;
- des informations financières ou de paiement ;
- des informations de santé ;
- des informations d'authentification affichées en clair (identifiant, mot de passe, jeton) ;
- le contenu et les ressources des sites ;
- des données de formulaire ;
- une activité de navigation (pages consultées, adresses et onglets visibles) ;
- des communications personnelles ;
- des contenus que vous avez créés ;
- une localisation visible à l'écran ;
- votre activité filmée (pointeur, gestes).

L'extension ne cherche pas ces données, ne les reconnaît pas et ne les retire pas à votre place : masquez
ce qui ne doit pas être remis. Elle ne lit ni cookie, ni journal réseau, ni contenu de requête, et ne
demande aucune géolocalisation.

## À quoi elles servent

Uniquement à préparer le signalement que vous relisez. Aucun autre usage.

## Où elles restent

- Une capture non enregistrée reste en mémoire. Tant que vous n'avez ni cliqué ni tapé dans son onglet,
  le fermer le rouvre une fois ; la seconde fermeture, ou celle du navigateur, l'abandonne. Une capture
  qu'aucun onglet n'a reçue est oubliée après une minute.
- Un brouillon n'existe que si vous l'enregistrez. Il est gardé dans le stockage du profil de votre
  navigateur, chiffré en AES-256-GCM avec une clé tirée de votre phrase secrète, qui n'est pas conservée.
  Il expire après 24 heures ou 7 jours et il est effacé au déverrouillage suivant.
- L'archive exportée n'est écrite qu'après votre approbation, dans votre dossier de téléchargements,
  **chiffrée** en AES-256-GCM avec une clé tirée d'une phrase secrète que vous saisissez deux fois et que
  vous transmettez à part ; elle n'est pas conservée. Elle contient les textes, les images et vidéos approuvées, des horodatages et des
  identifiants aléatoires. L'extension n'y ajoute ni adresse de page, ni nom de navigateur.

## Ce que l'extension écrit sur le disque

L'extension n'écrit vos données que chiffrées : le brouillon et l'archive. Elle demande aussi au
navigateur de ne pas retenir ce que vous saisissez. La mémoire du navigateur (échange, fichiers
temporaires d'une grosse vidéo) reste gérée par le navigateur et votre système.

## Avec qui elles sont partagées

L'extension ne les partage avec personne. Elle ne fait aucune requête réseau : pas de serveur, pas de
compte, pas de mesure d'audience, pas de publicité. Elle ne vend ni ne transfère aucune donnée, et ne s'en
sert ni pour juger d'une solvabilité ni pour prêter. Si vous remettez vous-même l'archive et sa
phrase, la personne qui les reçoit peut tout y lire. Elle l'ouvre avec une page autonome qui déchiffre
dans son navigateur, sans réseau ; si elle y enregistre le contenu, il est alors en clair sur son
ordinateur.

## Effacer

« Supprimer le brouillon sélectionné » efface un brouillon ; retirer votre accord ou désinstaller
l'extension les efface tous.
Les fichiers téléchargés se suppriment à la main.

## Engagement

L'usage des données respecte la politique du Chrome Web Store sur les données utilisateur, y compris ses
exigences d'usage limité (« Limited Use »).

## Contact

[Ouvrir une issue](https://github.com/libre-ai/issue-reporting/issues) sans y joindre de donnée réelle.
Faille de sécurité :
[signalement privé](https://github.com/libre-ai/issue-reporting/security/advisories/new).

---

# Privacy policy of the Issue Reporting extension

**The Issue Reporting extension sends nothing: it transmits your data neither to its authors nor to any third
party.**

## Your agreement

On first use, the extension shows what it processes and where it stays, and asks for your agreement with a
button separate from the capture button. Without it, nothing is captured or saved and the entry page does
not open. The agreement is recorded in your browser storage.

You withdraw it from the extension popup. After a confirmation, saved drafts are deleted, captures held in
memory are forgotten and open review tabs are wiped. Files already downloaded remain.

## What the extension processes, and only when you act

- a screenshot of the visible part of the tab, when you click the capture button;
- a video of the source you choose; sound only if you tick the box;
- the text you type.

Once you have agreed, the address of the tab in front is read to say whether the page can be captured and
to refuse pages other than `http` and `https`. It is read:

- when the extension popup shows its buttons;
- while that popup stays open, each time this tab starts or finishes loading a page, and each time another
  tab takes its place in the same browser window;
- when you click the capture button: before and after the picture is taken, then once more if the capture
  is refused.

The address of other tabs is not read. None is kept.

## The categories of data this can contain

A screenshot, a video or a text holds everything that was visible or typed. It can therefore contain:

- personally identifiable information (name, address, email, number);
- financial and payment information;
- health information;
- authentication information shown in clear (user name, password, token);
- website content and resources;
- form data;
- web browsing activity (visited pages, visible addresses and tabs);
- personal communications;
- user-generated content;
- a location visible on screen;
- your filmed activity (pointer, gestures).

The extension does not look for this data, does not recognise it and does not remove it for you: mask what
must not be handed over. It reads no cookie, network log or request body, and asks for no geolocation.

## What it is used for

Only to prepare the report that you review. No other use.

## Where it stays

- An unsaved screenshot stays in memory. Until you click or type in its tab, closing it reopens it once;
  closing it again, or quitting the browser, abandons it. A screenshot no tab received is forgotten after
  one minute.
- A draft exists only if you save it. It is kept in your browser profile, encrypted with AES-256-GCM using
  a key derived from your passphrase, which is not kept. It expires after 24 hours or 7 days and is erased
  at the next unlock.
- The exported archive is written only after you approve it, to your downloads folder, **encrypted**
  with AES-256-GCM using a key derived from a passphrase that you type twice and send separately; it is not
  kept. It holds your text, the approved images and videos, timestamps and random identifiers. The extension adds
  neither the page address nor the browser name.

## What the extension writes to disk

The extension writes your data only encrypted: the draft and the archive. It also asks the browser not to
remember what you type. Browser memory (swapping, temporary files of a large video) stays in the hands of
the browser and your system.

## Who it is shared with

The extension shares it with nobody. It makes no network request: no server, account, analytics or
advertising. It does not sell or transfer any data, and does not use it to assess creditworthiness or for
lending. If you hand the archive and its passphrase to someone yourself, they can read everything in it.
They open it with a standalone page that decrypts in their browser, without network; if they save the
content there, it is then in clear on their computer.

## Deleting

"Delete the selected draft" erases one draft; withdrawing your agreement or uninstalling the extension
erases them all. Delete
downloaded files by hand.

## Commitment

The use of data adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Contact

[Open an issue](https://github.com/libre-ai/issue-reporting/issues) without real data. Security flaws:
[private report](https://github.com/libre-ai/issue-reporting/security/advisories/new).
