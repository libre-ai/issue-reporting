# Déclaration des données au Chrome Web Store

À reporter dans l'onglet « Privacy », champ « Data usage ». Rien n'y est laissé au choix.

## La règle appliquée

La [FAQ sur les données utilisateur](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
(lue le 2026-12-31) :

- « manipuler » couvre la collecte, la transmission, l'usage et le partage ; prendre des captures d'écran
  d'une page en est un exemple cité (question 2) ;
- un traitement seulement local se déclare aussi (question 3).

L'extension enregistre ce qui est **visible** dans l'onglet ou dans la source vidéo choisie, et du **texte
libre**. Ni la personne ni l'extension ne peuvent borner d'avance ce que cela contient. Chaque catégorie
qu'une image, une vidéo ou un texte peut contenir est donc cochée.

## L'accord demandé avant tout traitement

La question 10 de la même FAQ demande de montrer les types de données et leur usage, puis d'obtenir un
accord par une action dédiée, avant le traitement. À la première utilisation, la fenêtre de l'extension le
fait (« J'accepte ce traitement »). Sans accord, l'arrière-plan refuse la capture et la page de saisie ne
traite rien. L'accord se retire depuis la fenêtre, ce qui supprime les brouillons après confirmation. Si ce
qui est traité change, `CONSENT_VERSION` monte et l'accord est redemandé.

## Ce que l'extension fait de chaque catégorie

Le même traitement vaut pour toutes :

- **collecte** : seulement sur un geste de la personne (capturer, enregistrer une vidéo, saisir) ;
- **usage** : préparer le signalement qu'elle relit, et rien d'autre ; traitement sur son poste ;
- **conservation** : en mémoire tant que la revue est ouverte ; dans un brouillon seulement si elle
  l'enregistre, chiffré en AES-256-GCM avec une clé dérivée de sa phrase secrète, 24 heures ou 7 jours ;
- **export** : une archive **chiffrée** (AES-256-GCM, mêmes paramètres que le brouillon) dans ses
  téléchargements, seulement après approbation ; la phrase est saisie deux fois et transmise à part ;
- **transmission** : aucune. Ni serveur, ni tiers, ni les auteurs.

| Catégorie (FAQ, question 4) | Cochée | Pourquoi l'extension peut la traiter |
| --- | --- | --- |
| Personally identifiable information | oui | nom, adresse, courriel ou numéro visibles à l'écran ou saisis |
| Financial and payment information | oui | une page de paiement ou de banque capturée |
| Health information | oui | une page de santé capturée, ou un texte saisi |
| Authentication information | oui | un identifiant, un mot de passe ou un jeton affichés en clair ; l'extension ne lit ni cookie ni champ de mot de passe |
| Website content and resources | oui | c'est l'objet de la capture et de la vidéo |
| Form data | oui | les valeurs visibles d'un formulaire |
| Web browsing activity | oui | la capture montre une page consultée ; une vidéo d'écran peut montrer adresses et onglets ; une fois l'accord donné, tant que la fenêtre de l'extension est ouverte et pendant une capture, l'extension peut lire l'adresse de l'onglet affiché, pour dire si la page peut être capturée et vérifier qu'elle n'a pas changé. Elle ne garde pas cette adresse ; la capture n'enregistre que ce que la page affiche, que la politique de confidentialité décrit. Elle ne lit pas l'adresse des autres onglets |
| Personal communications | oui | une messagerie affichée |
| User-generated content | oui | les textes saisis, les captures, les vidéos et le son |

Le tableau de bord peut nommer des catégories que la FAQ ne liste pas. Les pages publiques lues ne donnent
pas ses libellés ; la réponse est fixée d'avance :

- « Location » : oui (une carte ou une adresse visibles ; aucune géolocalisation n'est demandée) ;
- « User activity » : oui (une vidéo montre le pointeur et les gestes ; aucune saisie n'est surveillée) ;
- tout autre libellé décrivant un contenu qu'un écran, un son ou un texte peut porter : oui.

## Les trois attestations d'usage limité

Les trois sont certifiées. Leur libellé exact est celui du tableau de bord ; leur contenu vient de la
[règle d'usage limité](https://developer.chrome.com/docs/webstore/program-policies/limited-use).

| Attestation | Ce qui la fonde |
| --- | --- |
| aucune vente ni transfert des données à des tiers hors des cas admis | aucune requête réseau : `connect-src 'none'`, journal du parcours |
| aucun usage ni transfert sans rapport avec la fonction unique | les données ne servent qu'au fichier que la personne relit et remet |
| aucun usage ni transfert pour juger d'une solvabilité ou prêter | aucune donnée n'est reçue par quiconque |

La même règle interdit aussi la publicité personnalisée et la lecture par des humains : l'extension n'a ni
publicité, ni destinataire.

## Ce que cette déclaration a comme effet

La fiche affichera toutes ces catégories aux visiteurs, bien que rien ne quitte leur poste. En déclarer
moins reviendrait à parier sur ce que les gens capturent.

## Chiffrement au repos

La question 9 de la FAQ demande un chiffrement fort des données au repos. Ce que l'extension écrit est
chiffré : le brouillon et l'archive exportée
([format](../contracts/encrypted-archive.md)). La politique porte donc la phrase d'usage limité.

Limites à connaître : la mémoire du navigateur (échange, fichiers temporaires d'une grosse vidéo) échappe
à l'extension ; la recherche de copies en clair du parcours ne joue pas la vidéo ; le destinataire peut
enregistrer le contenu en clair. L'appréciation finale revient à la revue du magasin.
