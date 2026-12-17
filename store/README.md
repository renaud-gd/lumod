<!--
  Lumod — textes et éléments de la fiche du Chrome Web Store.
  @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
  © 2026 Renaud Godefroid — licence AGPL-3.0-or-later (voir LICENSE).
-->

# Fiche du Chrome Web Store

Fiche : <https://chromewebstore.google.com/detail/lumod/ijmhfekdbmiknfijllefpdllgpggfnle> — identifiant `ijmhfekdbmiknfijllefpdllgpggfnle`, **non répertoriée**, gratuite. Éditeur : Renaud Godefroid, renaud.godefroid.pro@outlook.com. Politique de confidentialité : document Google Docs (contenu de `PRIVACY.md` + page légale de l'extension).

Ce dossier garde une copie de ce qui est saisi sur le tableau de bord du Store, pour le tenir à jour à chaque version. Il n'est jamais mis dans le zip.

| Fichier | Contenu | État |
|---|---|---|
| `captures/1-appel-entrant.png` … `5-confidentialite.png` | Captures 1280 × 800, PNG 24 bits, données fictives, mises en page (titre + fenêtre) | Refaites pour la 4.0.0 (4 : patients du jour) |
| `vignette-440x280.png` | Petite vignette promotionnelle (obligatoire) | Refaite pour la 3.6.0 |
| `vignette-1400x560.png` | Grande vignette promotionnelle (facultative) | Nouvelle en 3.6.0 |
| `icone-128.png` | Icône de la fiche (= `extension/icons/lumod-on-128.png`) | Publiée avec la 3.2.0 |
| `politique-de-confidentialite.html` | Politique de confidentialité (fr, en) | À jour pour la 4.0.0 |
| `politique-de-confidentialite.docx` | Ancienne source Word du Google Docs (3.6.0) | Remplacée depuis la 4.0.0 par la page du site : **https://renaud-gd.github.io/lumod/confidentialite.html** (à indiquer comme « URL des règles de confidentialité » dans le tableau de bord) |
| `objectif-unique.md` | Objectif unique déclaré | Repris de vos consignes (à vérifier mot pour mot avec le tableau de bord) |
| `declarations-donnees.md` | Onglet « Confidentialité » : données collectées, certifications | Repris de vos consignes |
| `justifications-permissions.md` | Justification de chaque permission et de l'hôte | **Proposition** : à remplacer par le texte réellement envoyé |
| `description.md` | Description de la fiche (fr) | Version détaillée 3.6.0 |
| `note-examinateurs.md` | Note pour les examinateurs | Texte complet 3.6.0, prêt à coller |
| `permissions-validees.json` | Permissions, hôtes et correspondances validés ; lu par `npm run check-store` | À jour pour 3.2.0 |

Le paquet d'origine de ces éléments est archivé sans modification : `publiees/3.2.0/Lumod-publication-Store.zip`.

## Refaire les images (nouvelle fonction, écran modifié)

```bash
npm run store-images
```

L'outil lance la vraie extension avec un faux OrthoADVANCE et des données **fictives**, capture l'interface réelle en haute définition, la met en page (`tools/store-images/cadre.html` : titre, sous-titre, fenêtre de navigateur) et refait les 5 captures, les deux vignettes et l'icône dans `livraison/Lumod-<version>-store-images/`, pour relecture. Une fois validées : `npm run store-images -- --remplacer` les écrit ici (puis commit, et envoi sur le tableau de bord du Store).

Pour modifier le contenu des images :
- titres et sous-titres : appels `compose(…)` dans `tools/store-images.mjs` ;
- capture 1 (appel entrant) : liste `ROWS` dans `tools/store-images.mjs` (horloge des pages figée à 10:05 le jour de la capture) ;
- capture 2 (fiche patient) : `tools/store-images/fiche-demo.html` (patient, numéros, alertes fictifs), ouverte depuis un appel ;
- capture 3 (numéro inconnu) et 5 (options) : pages réelles de l'extension ;
- capture 4 (saisie) : `tools/store-images/formulaire-demo.html` ;
- vignettes : `tools/store-images/vignette.html` et `vignette-large.html`.

Le Store accepte jusqu'à 5 captures. Le test `store-assets` vérifie les formats exigés (1280 × 800 et 440 × 280 en PNG 24 bits sans transparence) et que l'icône est celle de l'extension.

À chaque changement de données traitées, de permission ou de fonction visible : mettre à jour ces fichiers (et refaire les images si un écran montré change), `PRIVACY.md`, `politique-de-confidentialite.html`, la page légale (fr, en, nl) et la liste des changements à reporter dans le Google Docs et dans l'onglet Confidentialité du tableau de bord.
