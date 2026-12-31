# Politique de confidentialité de l'extension Signalement

**L'extension Signalement n'envoie rien. Ni ses auteurs ni aucun tiers ne reçoivent vos données.**

[English version below](#privacy-policy-of-the-signalement-extension).

## Ce que l'extension traite, et seulement sur votre geste

- la capture de la partie visible de l'onglet, quand vous cliquez « Capturer la zone visible » ;
- la vidéo de la source que vous choisissez ; le son n'est pris que si vous cochez la case ;
- les textes que vous saisissez.

Au moment de la capture, l'adresse de l'onglet est lue pour refuser les pages autres que `http` et `https`.
Elle n'est pas conservée.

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

- Une capture non enregistrée reste en mémoire, jusqu'à la fermeture de l'onglet de revue ou du
  navigateur.
- Un brouillon n'existe que si vous l'enregistrez. Il est gardé dans le stockage du profil de votre
  navigateur, chiffré en AES-256-GCM avec une clé tirée de votre phrase secrète, qui n'est pas conservée.
  Il expire après 24 heures ou 7 jours et il est effacé au déverrouillage suivant.
- Le fichier exporté n'est écrit qu'après votre approbation, dans votre dossier de téléchargements,
  **non chiffré**. Il contient les textes, les images et vidéos approuvées, des horodatages et des
  identifiants aléatoires. L'extension n'y ajoute ni adresse de page, ni nom de navigateur.

## Avec qui elles sont partagées

Avec personne. L'extension ne fait aucune requête réseau : pas de serveur, pas de compte, pas de mesure
d'audience, pas de publicité. Aucune donnée n'est vendue ni transférée, à aucun tiers, pour aucun motif.
Elles ne servent ni à juger d'une solvabilité ni à prêter. Personne ne les lit, sauf la personne à qui
vous remettez vous-même le fichier exporté.

## Effacer

« Supprimer le brouillon sélectionné » efface un brouillon ; désinstaller l'extension les efface tous.
Les fichiers téléchargés se suppriment à la main.

## Engagement

L'usage des données respecte la politique du Chrome Web Store sur les données utilisateur, y compris ses
exigences d'usage limité (« Limited Use »).

## Contact

[Ouvrir une issue](https://github.com/libre-ai/issue-reporting/issues) sans y joindre de donnée réelle.
Faille de sécurité :
[signalement privé](https://github.com/libre-ai/issue-reporting/security/advisories/new).

---

# Privacy policy of the Signalement extension

**The Signalement extension sends nothing. Neither its authors nor any third party receives your data.**

## What the extension processes, and only when you act

- a screenshot of the visible part of the tab, when you click the capture button;
- a video of the source you choose; sound only if you tick the box;
- the text you type.

When capturing, the tab address is read to refuse pages other than `http` and `https`. It is not kept.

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

- An unsaved screenshot stays in memory until the review tab or the browser is closed.
- A draft exists only if you save it. It is kept in your browser profile, encrypted with AES-256-GCM using
  a key derived from your passphrase, which is not kept. It expires after 24 hours or 7 days and is erased
  at the next unlock.
- The exported file is written only after you approve it, to your downloads folder, **unencrypted**. It
  holds your text, the approved images and videos, timestamps and random identifiers. The extension adds
  neither the page address nor the browser name.

## Who it is shared with

Nobody. The extension makes no network request: no server, account, analytics or advertising. No data is
sold or transferred to any third party, for any reason. It is not used to assess creditworthiness or for
lending. Nobody reads it, except the person you hand the exported file to yourself.

## Deleting

"Delete the selected draft" erases one draft; uninstalling the extension erases them all. Delete
downloaded files by hand.

## Commitment

The use of data adheres to the Chrome Web Store User Data Policy, including the Limited Use requirements.

## Contact

[Open an issue](https://github.com/libre-ai/issue-reporting/issues) without real data. Security flaws:
[private report](https://github.com/libre-ai/issue-reporting/security/advisories/new).
