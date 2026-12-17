<!--
  Lumod — documentation.
  @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
  © 2026 Renaud Godefroid — licence AGPL-3.0-or-later (voir LICENSE).
-->

# Lumod

[![Licence : AGPL-3.0-or-later](https://img.shields.io/badge/licence-AGPL--3.0--or--later-blue.svg)](LICENSE)
[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Lumod-4285F4.svg)](https://chromewebstore.google.com/detail/lumod/ijmhfekdbmiknfijllefpdllgpggfnle)
[![Tests](https://github.com/renaud-gd/lumod/actions/workflows/tests.yml/badge.svg)](https://github.com/renaud-gd/lumod/actions/workflows/tests.yml)

**Extension Chrome libre qui fait gagner du temps aux secrétariats et praticiens qui travaillent avec OrthoADVANCE.**
Au téléphone, au planning, dans le dossier du patient : moins de clics, moins de recopie, moins d'erreurs.

🌐 Site : **https://renaud-gd.github.io/lumod/** · 🧩 Installation : [Chrome Web Store](https://chromewebstore.google.com/detail/lumod/ijmhfekdbmiknfijllefpdllgpggfnle) · 📜 Licence : [AGPL-3.0-or-later](LICENSE) ([en clair](NOTICE.md))

| Module | Ce qu'il fait |
|---|---|
| **Fiche appelant** (`caller-file`) | À chaque appel reçu par le softphone, ouvre la fiche du patient (ou la liste des dossiers du numéro : fratries, rendez-vous du jour, dossiers archivés) dans un onglet unique. Recherche par numéro, nom ou date de naissance, au fil de la frappe, aussi depuis le pop-up, avec le moteur rapide d'OrthoADVANCE. Patients du jour dans le pop-up. Parent / tuteur reconnu. Rappel VoIP facultatif. |
| **Appel rapide** (`quick-call`) | Bouton d'appel à côté de chaque numéro affiché dans OrthoADVANCE, raccourci Alt + Maj + P, derniers appels, collage propre des numéros, fautes de frappe repérées dans les e-mails. |
| **Copie du patient** (`patient-copy`) | Bouton Copier dans le bandeau du patient : nom, date de naissance, ou les deux (« EXEMPLE Alice - 09/01/1985 »). |
| **Vigilance clinique** (`clinical-alerts`) | Bandeau rouge, toujours visible, qui reprend les alertes cliniques déjà affichées par OrthoADVANCE. |
| **Raccourcis du dossier** (`file-shortcuts`) | Dans un dossier patient, Alt + 1 à 9 ouvre Secrétariat, Clinique, Rendez-vous, Règlements… ; Alt + 0 affiche la liste. |

**Confidentialité** : aucun serveur, aucune télémétrie, aucune donnée de patient enregistrée. Les seules requêtes vont vers l'OrthoADVANCE du cabinet, avec la session déjà ouverte (voir [PRIVACY.md](PRIVACY.md)).

Lumod est une extension **indépendante**, ni éditée ni approuvée par l'éditeur d'OrthoADVANCE. Elle réunit et remplace Appel rapide 2.0.1 et Fiche appelant 1.6.1.

Version : **4.0.0**, diffusée par le **Chrome Web Store** (fiche non répertoriée : visible avec le lien, gratuite ; identifiant `ijmhfekdbmiknfijllefpdllgpggfnle`). Auteur : Renaud Godefroid.

---

## 0. Installation et mises à jour (Chrome Web Store)

1. Ouvrez la [page de Lumod sur le Store](https://chromewebstore.google.com/detail/lumod/ijmhfekdbmiknfijllefpdllgpggfnle) sur **un** poste et cliquez sur « Ajouter à Chrome ». Avec le même compte Google connecté dans Chrome (synchronisation activée, « Extensions » cochées), Chrome l'installe aussi sur les autres postes.
2. Ouvrez Options › Général › **Configurer Lumod** : saisissez les adresses OrthoADVANCE, ou cliquez sur **Importer config.txt…** et choisissez un fichier de sauvegarde, puis **Enregistrer**. Une seule fois : les autres postes reçoivent les adresses et les réglages par la synchronisation Chrome.
3. Sur chaque poste qui utilise le rappel VoIP : Options › Fiche appelant › numéro de poste interne (il reste propre à chaque poste).
4. Mettez dans le softphone le lien `https://appelant.lumod/?phone=…` (section 4).
5. N'activez jamais deux versions de Lumod en même temps (un appel serait traité deux fois).

Mises à jour : automatiques, par le Store (Chrome vérifie toutes les quelques heures et au démarrage). Réglages et adresses sont conservés. Plus de lecteur réseau ni de config.txt à copier.

L'ancienne installation depuis un dossier (identifiant `lcjfkaimicgfcndimhhjogaigjkfcfok`, champ `key`, config.txt) n'est plus utilisée. La lecture de config.txt reste dans le code comme secours (section 3).

## 1. Tester une version avant publication

Chaque nouvelle version est d'abord testée sur un poste, depuis un dossier, avant d'être envoyée au Store.

1. `npm run package` crée dans `livraison/` (à côté du dossier `projet/`) :
   - `Lumod-<version>-chrome-web-store.zip` : le paquet à téléverser sur le Store (seul paquet de production : `manifest.json` à la racine, sans champ `key`, sans config.txt, fichiers cachés, tests ni outils) ;
   - `Lumod-<version>-test-local/` : le même contenu, en dossier.
   Puis `npm run check-store` vérifie le zip (section 9).
2. Sur le poste de test : `chrome://extensions` › **désactivez** Lumod (version du Store), activez le **mode développeur**, **Charger l'extension non empaquetée** › dossier `Lumod-<version>-test-local`.
3. La version de test a son propre identifiant (calculé par Chrome à partir du dossier) : ses réglages sont séparés de ceux de la version du Store. Saisissez les adresses (ou importez un fichier exporté depuis la version du Store) ; rechargez (F5) les onglets OrthoADVANCE.
4. Après le test : **retirez** la version de test et **réactivez** la version du Store.

## 3. Adresses du cabinet (options ou config.txt)

Les adresses du cabinet ne sont **jamais** dans le code de Lumod. Depuis 3.2.0, Lumod les lit dans cet ordre :

1. **Adresses enregistrées dans Chrome** (Options › « Configurer Lumod » ou Technique › « Modifier les adresses » › **Enregistrer**). Elles survivent aux mises à jour et, avec la synchronisation Chrome, sont recopiées sur tous les postes du même compte Google. **Importer config.txt…** reprend un fichier existant.
2. À défaut, **`config.txt`** à la racine du dossier (installation depuis un dossier). Ce fichier reste sur le poste ou le lecteur réseau ; il n'est ni livré, ni écrasé par une mise à jour, ni accessible aux pages web, ni envoyé.

Le format est le même dans les deux cas (texte « nom = adresse »). « Effacer les adresses enregistrées dans Chrome » rend la main à config.txt. Le paquet du Store ne contient pas de config.txt : en production, seules comptent les adresses enregistrées dans Chrome.

### Réglages synchronisés et réglages propres au poste

- Synchronisés par Chrome (même compte Google) : réglages de Lumod et des modules, adresses du cabinet.
- Propres à chaque poste (jamais synchronisés) : numéro de poste interne (rappel VoIP), mode débogage, historique d'Appel rapide.
- Au premier lancement de 3.2.0, les réglages d'une version précédente sont repris : s'ils n'existent pas encore dans la synchronisation, ils y sont copiés ; sinon, ceux déjà synchronisés sont gardés. Le numéro de poste reste sur le poste.
- Sans synchronisation Chrome (pas de compte connecté), tout fonctionne de la même façon, sur ce poste seulement.

### Format (config.txt et adresses enregistrées)

| Réglage | Obligatoire | Rôle |
|---|---|---|
| `oa_url` | oui | Serveur de l'application OrthoADVANCE (recherche des dossiers, rappel VoIP). La première adresse sert à la recherche. |
| `oa_front_url` | non | Front « classique » (fiches patient). Si absent : déduit de `oa_url` (`-app` → `-front1`). |
| `oa_front2_url` | non | Front « nouvelle version » (Pro2). Si absent : déduit de `oa_url` (`-app` → `-front2`). |
| `softphone_variable` | non | Variable que le softphone remplace par le numéro (ex. `$CALLINGNUMBER`) : sert à afficher le lien à copier dans le softphone. |
| `oa_callback_url` | non | Adresse du rappel VoIP, avec `{numero}` et `{poste}`. Si absente : déduite de `oa_url`. |

Règles : `nom = adresse`, une par ligne ; `#` = commentaire ; seulement `https://….orthoadvance.com` (sans chemin, paramètre ni port) ; plusieurs adresses séparées par des virgules ou sur des lignes répétées ; majuscules, guillemets et barre oblique finale tolérés. **Lumod n'agit que sur les hôtes écrits dans config.txt** : une autre page orthoadvance.com est ignorée par tous les modules.

**Si des adresses correctes sont disponibles, Lumod ne demande rien.** **S'il n'y en a pas** (première installation) **ou si elles contiennent une erreur**, l'écran « Configurer Lumod » apparaît dans Options › Général (et s'ouvre de lui-même à la première installation, après quelques secondes laissées à la synchronisation). Pour modifier les adresses plus tard : **Options › Technique › « Modifier les adresses »**. Un champ par réglage, vérifié pendant la frappe (message clair si l'adresse est fausse), puis **Enregistrer** : les adresses sont appliquées aussitôt, y compris dans les onglets OrthoADVANCE déjà ouverts, et recopiées sur les autres postes par la synchronisation Chrome. « Télécharger config.txt » et « Copier le texte » gardent une copie de sauvegarde.

Après une modification à la main de config.txt : Options › Technique › **Recharger la configuration** (appliqué aussi aux onglets déjà ouverts), ou ⟳ dans `chrome://extensions`. Les erreurs sont listées ligne par ligne, avec la valeur en cause.

## 4. Lien du softphone

Lien à renseigner dans le softphone : `https://appelant.lumod/?phone=$CALLINGNUMBER` (la variable dépend du softphone ; elle s'affiche dans Options › Fiche appelant si `softphone_variable` est réglé). L'ancien lien `https://fiche-appelant.test/?phone=…` fonctionne encore pendant la transition.

Ce domaine n'existe pas sur Internet : Lumod intercepte le lien dans Chrome et affiche sa propre page de recherche ; aucune requête ne part vers ce domaine.

### Onglet « fiche » et premier plan (Windows et Mac)

À chaque appel, Lumod réutilise le même onglet (réglable), le met au premier plan et ferme l'onglet ouvert par le softphone. Il n'ouvre jamais de nouvelle fenêtre.

Limites connues :
- Le système peut refuser qu'une application passe devant celle que vous utilisez (protection anti-vol du focus). Dans ce cas, l'onglet est sélectionné et **Chrome clignote dans la barre des tâches** (Windows) ou **rebondit dans le Dock** (Mac) ; un clic suffit.
- L'onglet du softphone peut apparaître une fraction de seconde avant d'être refermé.
- Si Chrome était fermé, il s'ouvre avec le lien : la recherche fonctionne normalement.
- Un autre profil Chrome que celui où Lumod est installé ne peut pas être utilisé.
- Si une fiche OrthoADVANCE a des modifications non enregistrées, Chrome demande « Quitter la page ? » ; si vous restez, l'appel s'affiche dans l'onglet ouvert par le softphone (rien n'est perdu).

### Options

- **Général** : interrupteur de Lumod ; écran de configuration seulement si les adresses manquent ou ont une erreur.
- **Une page par module** : uniquement les réglages d'utilisation.
- **Technique** : adresses en vigueur (et leur source) et « Modifier les adresses », outils de Fiche appelant (lien du softphone, test du rappel, test de la recherche, diagnostic), diagnostic anonymisé, mode débogage. Rien à toucher en temps normal.

### Appel rapide et numéros qui ne sont pas des téléphones

Aucun bouton d'appel sur un numéro d'entreprise (BCE/KBO écrit `0xxx.xxx.xxx`, ou précédé de BCE, KBO, TVA, « n° d'entreprise », « BE »), un NISS ou un numéro INAMI, y compris dans les PDF affichés dans OrthoADVANCE (formulaire harmonisé…).

## 5. Confidentialité (résumé)

Voir `PRIVACY.md` et la page « Confidentialité et mentions légales » de l'extension.

- Aucune donnée n'est envoyée à l'éditeur ni à un tiers ; les seules requêtes réseau vont vers OrthoADVANCE, avec la session déjà ouverte.
- Nom, date de naissance et alertes cliniques : lus à l'écran au moment du besoin, **jamais stockés, journalisés ni envoyés**.
- Le diagnostic de dépannage est anonymisé et va uniquement dans le presse-papiers.

## 6. Permissions demandées

| Permission | Pourquoi |
|---|---|
| `storage` | Réglages et adresses du cabinet (stockage de Chrome, synchronisé entre les postes du même compte Google), numéro de poste et derniers appels (sur le poste). |
| `scripting` | Ajouter les boutons et le bandeau dans les pages OrthoADVANCE des hôtes configurés, et seulement celles-là. |
| `declarativeNetRequest` | Rediriger le lien du softphone vers la page de recherche de Lumod, sans requête réseau. |
| `https://*.orthoadvance.com/*` | Rechercher les dossiers et agir dans les pages OrthoADVANCE (limité en pratique aux hôtes configurés). |
| `appelant.lumod`, `fiche-appelant.test` | Intercepter le lien du softphone (nouveau et ancien). |

Aucune permission « tabs », « cookies », « history » ni accès à tous les sites. Politique de sécurité stricte : aucun code ni ressource distante.

## 7. Architecture

```
extension/
  manifest.json, background.js        service worker (module)
  config.exemple.txt                   modèle commenté de config.txt
  core/                                socle : configuration, état, registre, interface, diagnostic
    config.js                          lecture et vérification de config.txt (source unique des hôtes)
    registry.js                        liste des modules
    runtime.js                         activation, scripts de page, icône, messages
    content/oa-page.js                 lecture du bandeau patient (classique, bêta, secours)
    ui/                                composants des pages (popup, options)
  modules/
    quick-call/                        Appel rapide
    caller-file/                       Fiche appelant (recherche, onglet fiche, rappel VoIP)
    patient-copy/                      Copie du patient (bouton Copier)
    clinical-alerts/                   Vigilance clinique
    file-shortcuts/                    Raccourcis du dossier (Alt + chiffre)
  pages/                               popup, options, mentions légales
  _locales/{fr,en,nl}/                 textes (générés depuis tools/i18n/)
tools/                                 outils de développement (non livrés)
tests/unit, tests/e2e                  tests (node:test, Playwright)
examples/hello-module/                 module d'exemple
```

### Ajouter un module

1. Créer `extension/modules/<id>/module.js` (déclaration : id, nom, icône, réglages, scripts de page, messages), sur le modèle de `examples/hello-module/` ; le contrat est décrit dans `core/module-contract.js`.
2. Ajouter **une ligne d'import** et son nom dans `core/registry.js`.
3. Ajouter ses textes dans `tools/i18n/<module>.mjs`, puis `npm run locales`.
4. S'il déclare un domaine de lien ou un raccourci : `npm run sync-manifest`.
5. Options, activation et import/export sont générés automatiquement ; le module apparaît dans le popup seulement s'il y fournit une carte d'action (`renderPopup`).

## 8. Logos

```
Logos/
  logo-*.png              fichiers fournis (référence)
  originaux/              copie intacte des PNG d'origine (jamais modifiée)
  svg/                    versions vectorielles : complète, « -petit » (16–32 px), « -mono » (couleur du texte, 14–16 px)
  apercus/                planches original / SVG à 16, 32, 48 et 128 px, fonds clair et sombre
```

- Géométrie : `tools/logo.mjs` (logo Lumod, bouton d'appel) et `tools/module-logos.mjs` (Fiche appelant, Copier, Vigilance clinique), mesurée au pixel sur les PNG d'origine. **`npm run logos`** régénère tout : icônes de l'extension (`icons/`, `modules/*/icon*.svg`, `modules/caller-file/copy-icon.js`), `Logos/svg/` et `Logos/apercus/`.
- **Remplacer un logo** : déposer le nouveau PNG dans `Logos/` (et une copie dans `Logos/originaux/`), adapter les mesures dans `tools/module-logos.mjs` (ou `tools/logo.mjs`), lancer `npm run logos` puis `npm test` (le test `logos` vérifie que les fichiers sont à jour, sans bitmap, à fond transparent).
- Icônes du manifeste : PNG 16/32/48/128 générés depuis le logo Lumod (`logo-source.png`).

Auteur des logos et de leurs versions vectorielles : Renaud Godefroid, © 2026, tous droits réservés. Seul le glyphe du combiné téléphonique provient de Material Symbols (Google, licence Apache 2.0). Depuis la 3.5.0, Lumod inclut aussi la base de numéros libphonenumber-js (licence MIT, `extension/vendor/`, recopiée par `node tools/vendor-phone.mjs`) et, depuis la 3.6.0, Mailcheck (licence MIT, recopié par `node tools/vendor-mailcheck.mjs`) : voir `THIRD_PARTY_NOTICES.md`.

## 9. Développement, tests et publication

```bash
npm install
npm test                 # tests unitaires puis de bout en bout (Chrome for Testing, faux OrthoADVANCE local)
npm run locales          # régénère _locales depuis tools/i18n (y reporter d'abord tout texte modifié)
npm run logos            # régénère logos et icônes
npm run package          # crée le zip du Store et le dossier de test dans livraison/, puis lance check-store
npm run check-store      # vérifie le zip avant envoi au Store
npm run store-images     # refait les captures et la vignette de la fiche du Store (données fictives)
```

`check-store` bloque si : manifeste invalide ou absent de la racine du zip ; champ `key` présent ; version non augmentée par rapport à `publiees/` ; permission ou hôte absent de `store/permissions-validees.json` ; code distant (script ou import venant d'Internet, `eval`, `new Function`) ou CSP modifiée ; texte manquant en fr, en ou nl ; config.txt, fichier caché, de test ou d'outil dans le zip ; nom de cabinet. Il affiche la taille du zip et, si la version existe déjà dans `publiees/`, les différences de contenu (hors dates). `--comparer` accepte une version déjà publiée, pour la régénérer et la comparer sans la republier.

Les tests de bout en bout ajoutent une clé de test au manifeste de leurs copies temporaires (identifiant fixe, voir `tests/e2e/test-key.mjs`) ; le paquet livré n'en a jamais.

Publication d'une version :
1. Branche `version/<version>`, version augmentée dans `extension/manifest.json`, CHANGELOG, README et PRIVACY à jour.
2. `npm test`, puis `npm run package` (check-store sans erreur), test sur un poste (section 1).
3. Si un écran montré sur la fiche du Store a changé : `npm run store-images`, relecture, puis `npm run store-images -- --remplacer` (voir `store/README.md`).
4. Envoi de `livraison/Lumod-<version>-chrome-web-store.zip` sur le tableau de bord du Store ; textes et images de la fiche dans `store/`.
5. Une fois publiée : zip archivé **sans modification** dans `publiees/<version>/` (dossier local, non publié dans le dépôt) avec ses notes de version, et tag git `v<version>`. En cas de problème, republier la dernière version saine sous un numéro plus élevé.

Les tests n'utilisent que des données fictives et des hôtes d'exemple ; un test d'audit vérifie qu'aucun nom de cabinet présent dans `config.txt` n'apparaît ailleurs dans le projet.

## 10. Auteur et licence

**Renaud Godefroid** — renaud.godefroid.pro@outlook.com — © 2026.

Lumod est un **logiciel libre** publié sous la licence **GNU Affero General Public License v3.0 ou ultérieure** (`AGPL-3.0-or-later`, texte dans [`LICENSE`](LICENSE), résumé en clair et conditions de l'article 7 dans [`NOTICE.md`](NOTICE.md)) :

- chacun peut l'utiliser, l'étudier, le modifier et le redistribuer ;
- toute version redistribuée ou utilisée à travers un réseau doit rester libre, sous la même licence, avec son code source et le nom de l'auteur ;
- le reprendre dans un logiciel fermé demande une licence commerciale de l'auteur.

Le nom « Lumod » et les logos ne sont pas couverts par la licence : voir [`TRADEMARKS.md`](TRADEMARKS.md). Contributions : [`CONTRIBUTING.md`](CONTRIBUTING.md). Sécurité : [`SECURITY.md`](SECURITY.md). Composants tiers (MIT, Apache 2.0) : [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

OrthoADVANCE est une marque de son titulaire ; Lumod n'a aucun lien avec son éditeur.
