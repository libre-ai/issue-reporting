# Archive chiffrée

Le fichier que l'extension télécharge, `issue-reporting-dossier.enc`, est le ZIP du contrat
[`issue-reporting-local-export-v1`](../../vendor/contracts/README.md) chiffré avant de quitter la mémoire.

| Octets | Contenu |
| --- | --- |
| 8 | marque `IRARCH`, `0x00`, `0x01` (version 1 du format) |
| 16 | sel aléatoire |
| 12 | nonce aléatoire |
| reste | AES-256-GCM du ZIP, étiquette de 128 bits comprise |

- Les 36 premiers octets sont authentifiés avec le contenu (données associées).
- Clé : PBKDF2-HMAC-SHA-256, 600 000 itérations, sel de 16 octets. Ce sont les primitives et paramètres
  des brouillons (`packages/draft-storage/passphrase.ts`). Phrase de 12 à 1 024 caractères, encodée en UTF-8.
- Les paramètres sont fixés par la version du format : rien n'est lu dans le fichier pour les choisir.
- La taille du fichier révèle la taille du contenu ; rien d'autre.

Lecteur : [`issue-reporting-open.html`](../issue-reporting-open.html), une page autonome sans dépendance ni
réseau. Un changement de format prend un nouveau numéro de version et garde la lecture de l'ancien.
