<!--
  Lumod — journal des modifications.
  @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
  © 2026 Renaud Godefroid — licence AGPL-3.0-or-later (voir LICENSE).
-->

# Journal des modifications

## 4.0.0 — 17 décembre 2026

Version majeure : Lumod devient un **logiciel libre**, plus rapide, avec deux nouvelles fonctions.

### Lumod devient libre
- Code publié sur GitHub sous la licence **GNU AGPL-3.0-or-later** : chacun peut l'utiliser, l'étudier et l'améliorer, mais toute version redistribuée ou utilisée à travers un réseau doit rester libre, avec son code source et le nom de l'auteur. Le nom « Lumod » et les logos restent réservés (TRADEMARKS.md).
- Nouveau site : présentation, guide d'installation, confidentialité et mentions légales.
- Options › À propos et mentions légales : licence, liens vers le code source et le site.

### Recherche jusqu'à cinq fois plus rapide
- Fiche appelant et fenêtre de l'extension utilisent maintenant le moteur de recherche interne d'OrthoADVANCE (celui de sa barre de recherche) : environ 0,2 s au lieu d'environ 1 s, et une réponse quarante fois plus légère. Dossiers en cours et dossiers archivés sont interrogés ensemble.
- Mots dans le désordre, accents manquants, nom et date de naissance ensemble : trouvés directement par OrthoADVANCE.
- Si ce moteur n'est pas disponible (autre version d'OrthoADVANCE), Lumod repasse tout seul par la page de recherche, comme avant.
- La liste suit la frappe de plus près (pause réduite de 450 à 250 ms).
- État du dossier plus précis : « Dossier ouvert », « Dossier clos » ou « Archivé ».

### Windows et Mac
- **Raccourcis affichés selon l'ordinateur** : sur Mac, Lumod écrit « ⌘ Cmd » et « ⌥ Option » partout où Windows affiche « Ctrl » et « Alt » (aide des raccourcis du dossier, bulles d'aide, options, fenêtre de Lumod).
- Sur Mac, Ctrl + Maj + clic sur un bouton d'appel (qui ouvrirait normalement le menu contextuel) copie aussi le numéro avec l'indicatif.
- Textes neutres : quand le système empêche Chrome de passer devant, Chrome clignote dans la barre des tâches (Windows) ou rebondit dans le Dock (Mac).

### Appel rapide
- **Un seul bouton par numéro sur la fiche** : le numéro qui figure dans les coordonnées du patient n'a son bouton d'appel que là, et plus à chaque ligne de l'historique des appels ou des notes. Un autre numéro, différent, garde son bouton où qu'il soit.

### Fiche appelant
- **OrthoADVANCE pas connecté** : au lieu de « Réponse inattendue », la page de l'appelant dit clairement « Vous n'êtes pas connecté à OrthoADVANCE », propose « Se connecter » et permet quand même de **copier le numéro** (réglages de copie habituels, touche C). La recherche reprend d'elle-même au retour sur la page. Même message clair dans la fenêtre de Lumod et les patients du jour.
- **Parent ou tuteur au téléphone** : si le numéro ne correspond à aucun dossier de patient mais à une fiche de parent / tuteur, cette fiche est proposée (étiquette « Parent / tuteur ») au lieu de « Aucun dossier ».
- **Patients du jour** dans la fenêtre de l'extension : sous la recherche, la liste des patients attendus aujourd'hui avec l'heure du rendez-vous ; un clic ouvre le dossier. Rendez-vous passés en grisé, liste placée sur le prochain. Réglage « Afficher les patients du jour dans la fenêtre de Lumod » (activé par défaut). Seuls le nom, l'âge et l'heure sont lus, jamais les observations ; rien n'est conservé.

### Nouveau module : Raccourcis du dossier
- Dans un dossier patient : **Alt + 1** Secrétariat, **Alt + 2** Clinique, **Alt + 3** Rendez-vous, **Alt + 4** Règlements, **Alt + 5** Informations, **Alt + 6** Notes, **Alt + 7** Communications, **Alt + 8** Photos, **Alt + 9** Traitement ; **Alt + 0** affiche la liste.
- Sans effet pendant la saisie dans un champ. Aucun message ne s'affiche dans la page. Seule l'adresse de la page est lue.

### Fenêtre de Lumod plus simple
- Le curseur est déjà dans le champ de recherche à l'ouverture : on tape directement. Échap efface la saisie ; les flèches parcourent les dossiers trouvés puis les patients du jour.
- Plus compacte : le bandeau « Lumod est actif » n'apparaît plus que s'il y a quelque chose à faire ; « Derniers appels » seulement s'il y a des appels à rappeler.
- Tous les écrans : en-tête et liens du bas toujours visibles, même sur un petit écran ou avec le zoom de Chrome ; contraste renforcé de Windows respecté.
- Non connecté à OrthoADVANCE : message clair avec un lien « Se connecter ».
- Options › Confidentialité : lien vers la politique de confidentialité en ligne.

### Toutes les tailles d'écran
- Options, page de l'appelant et mentions légales vérifiées de l'écran étroit (fenêtre réduite, demi-écran) au très grand écran (2K, 4K).
- Écran étroit : plus rien ne déborde sur le côté ; dans la liste des dossiers, le nom prend toute la largeur et « Ouvrir » passe sous les rendez-vous ; le tableau des réglages devient une liste.
- Très grand écran : contenu centré et légèrement agrandi pour rester lisible.

### Une seule adresse à donner
- Configurer Lumod : **une seule adresse suffit**, celle de n'importe quelle page OrthoADVANCE du cabinet (ancienne ou nouvelle version), ou un clic sur « Détecter automatiquement » avec OrthoADVANCE ouvert dans un autre onglet. Lumod en déduit le serveur, l'interface classique et la nouvelle version, et fonctionne sur les trois.
- Les trois adresses sont remplies d'office et visibles dans « Réglages avancés (facultatifs) », où elles restent modifiables pour un cabinet aux adresses inhabituelles.

## 3.6.0 — 3 novembre 2026

### Fiche appelant
- Liste des dossiers : tous les rendez-vous à venir du patient sont affichés, plus seulement le prochain (date, heure et délai pour chacun). Le classement et la pastille « Probable » restent basés sur le prochain rendez-vous.
- Rendez-vous aujourd'hui bien visible : « Aujourd'hui · dans 20 min » (ou « il y a 10 min »), remis à jour chaque minute.
- Dossier ouvert depuis la fiche appelant (directement ou depuis la liste) avec un rendez-vous aujourd'hui : petit bandeau discret aux couleurs de Lumod sur la fiche d'OrthoADVANCE, « Rendez-vous aujourd'hui à 14:30 · dans 20 min ». Jamais quand le dossier est ouvert autrement ; retiré dès qu'on quitte le dossier. Réglage « Signaler un rendez-vous aujourd'hui sur la fiche » (activé par défaut).
- « Aucun dossier pour ce numéro » : nouvelle zone « Chercher par nom ou date de naissance » (touche R). « exemple », « chloé exemple », « 09/07/2010 » — ou la date sans « / » : « 09072010 », « 090710 » — ou nom et date ensemble. Les dossiers s'affichent **au fil de la frappe**, sous la zone, dès trois lettres ou une date complète (après une courte pause, pour ne pas envoyer une recherche par lettre ; la recherche dépassée par la frappe est abandonnée) ; Entrée ou « Chercher » cherche tout de suite. ↓ descend dans les dossiers trouvés, ↑ remonte dans la zone. Date impossible (« 31022004 ») : message clair. Dans les dossiers trouvés, les lettres cherchées sont mises en évidence (« **Dup**ont », date de naissance cherchée), sans tenir compte des accents ni des majuscules.
- Pop-up de l'extension : la zone « Chercher un dossier » accepte aussi un nom ou une date de naissance (avec ou sans « / »). Les dossiers s'affichent dessous au fil de la frappe (huit au plus, lettres cherchées en évidence, naissance et âge, rendez-vous du jour ou suivant) ; un clic ou Entrée ouvre le dossier dans un onglet ; ↓ / ↑ pour s'y déplacer. Un numéro de téléphone se cherche comme avant. Recherche manuelle : jamais de rappel VoIP ni de bandeau « rendez-vous aujourd'hui ». Mots dans le désordre ou accent manquant : retrouvés quand même. Recherche envoyée uniquement à OrthoADVANCE, comme celle du numéro.

### Appel rapide
- Nouveau réglage « Repérer les fautes de frappe dans les e-mails » (désactivé par défaut, **propre à chaque poste**, jamais synchronisé) : dès la première lettre après « @ » (« jean@g »), Lumod propose la suite (« jean@gmail.com ») sous le champ — Tab, → ou un clic pour l'accepter, Échap pour l'écarter ; une faute dans un domaine déjà tapé (« gmial.com ») est aussi repérée. Tout se passe dans la page, sans aucune requête. Bibliothèque libre Mailcheck 1.1.1 (licence MIT), incluse dans l'extension, avec les domaines courants en Belgique et en France (skynet.be, telenet.be, orange.fr…).

## 3.5.0 — 2 novembre 2026

### Numéros de tous les pays
- Lumod inclut la base de numéros libphonenumber-js (celle d'Android, licence MIT), sans rien télécharger : numéros de tous les pays bien écrits (`+212 6 12 34 56 78`, `+90 532 123 45 67`), fixe ou portable reconnu partout. Belgique et France gardent leur écriture habituelle.
- « Numéros copiés sans indicatif » : n'importe quel pays au choix (liste des pays dans Options › Général).
- « Créer un dossier » choisit le bon champ (fixe ou portable) aussi pour un numéro étranger.
- « Créer un dossier » et « Créer un correspondant » choisissent tout seuls le pays du numéro dans le champ téléphone (BE, FR, MA…) et inscrivent le numéro au format de ce pays (`0522123456` pour un fixe marocain). Pays absent de la liste du champ : numéro avec l'indicatif.

### Fiche appelant
- Numéro affiché sans indicatif s'il est du pays choisi (`0470 12 34 56`).
- Clavier : C copie le numéro (Maj + C : avec l'indicatif), N crée un dossier ; 1 à 9 ouvre un dossier de la liste (déjà présent).
- Le message de copie montre ce qui a été copié : « Copié : 0470 12 34 56 » (fiche appelant, boutons d'appel, historique).

### Appel rapide
- Nouveau réglage « Coller proprement les numéros » (désactivé par défaut) : un numéro collé dans un champ téléphone vide d'OrthoADVANCE est remis au bon format, et le pays du champ est choisi tout seul (`+212 6 12 34 56 78` → MA et `0612345678`). Rien n'est enregistré.

## 3.4.0 — 2 novembre 2026

### Copie des numéros
- « Copier le numéro » (fiche appelant) copie les numéros belges sans indicatif : `0470 12 34 56`. Maj + clic : avec l'indicatif (`+32 470 12 34 56`).
- Boutons d'appel des pages OrthoADVANCE : Maj + clic copie sans indicatif, Ctrl + Maj + clic avec l'indicatif.
- Les numéros étrangers gardent toujours leur indicatif. Nouveau réglage dans Options › Général : pays copié sans indicatif (Belgique par défaut, France, ou aucun).

### Fiche appelant sans dossier
- Nouveaux boutons « Créer un correspondant » et « Créer un contact », avec le numéro déjà inscrit.
- Le champ rempli dépend du numéro : patient → « Tél. Domicile » si fixe, sinon « Portable » ; correspondant → « Tél. Travail » si fixe, sinon « Portable » ; contact → « Tél. travail » (avec l'indicatif, comme le demande OrthoADVANCE).
- Aucune nouvelle permission ; aucune donnée en plus n'est lue ni enregistrée.

## 3.3.0 — 1er novembre 2026

### Fenêtre de l'extension
- Fenêtre entièrement refaite : en-tête, état de Lumod sur une ligne, recherche par numéro, derniers appels.
- Les modules ne sont plus listés dans cette fenêtre : ils se gèrent uniquement dans les options.

### Options
- Options › Général : liste des modules, avec leur rôle, leur état, leur interrupteur et l'accès à leurs réglages.
- Les messages ne demandent plus de copier ou de modifier config.txt : ils renvoient vers les options.
- Une adresse manquante n'est plus répétée une fois par module.
- Icônes du menu mieux alignées.

## 3.2.1 — 1er novembre 2026

### Copie du patient
- Le nom de famille vient maintenant en premier. Nom seul : « Exemple Alice ». Nom + date : « EXEMPLE Alice - 09/01/1985 ». La date seule ne change pas.
- Si le nom et le prénom ne peuvent pas être séparés avec certitude (nom de famille qui n'est pas en majuscules dans le bandeau du patient), le texte d'OrthoADVANCE est copié tel quel.

## 3.2.0 — 27 octobre 2026

### Prête pour le Chrome Web Store
- **Adresses du cabinet enregistrées dans Chrome** : Options › « Configurer Lumod » ou Technique › « Modifier les adresses » › **Enregistrer**. Elles survivent aux mises à jour (le Store remplace tout le dossier de l'extension) et sont recopiées sur les postes connectés au même compte Google. **Importer config.txt…** reprend un fichier existant ; **Effacer les adresses enregistrées dans Chrome** rend la main à config.txt.
- **config.txt reste pris en charge** pour l'installation depuis un dossier : il sert tant qu'aucune adresse n'est enregistrée dans Chrome. La source utilisée est affichée dans Options › Technique.
- **Réglages synchronisés** entre les postes du même compte Google (synchronisation Chrome). Restent propres à chaque poste : numéro de poste interne (rappel VoIP), mode débogage, historique d'Appel rapide.
- Reprise automatique des réglages des versions précédentes (sans écraser ceux déjà synchronisés par un autre poste ; le numéro de poste reste sur le poste).
- **Export / import** : le fichier contient aussi les adresses du cabinet ; il ne contient plus le numéro de poste interne, et un import ne remplace pas celui du poste.
- Première installation : Lumod attend quelques secondes l'arrivée des adresses synchronisées avant d'ouvrir l'écran de configuration.
- Deux paquets au code identique : Chrome Web Store (sans champ `key`) et installation depuis un dossier (identifiant inchangé).
- Confidentialité : PRIVACY.md et les textes de l'extension décrivent la synchronisation (aucune donnée de patient n'est enregistrée ni synchronisée).

## 3.1.2 — 27 octobre 2026

### Corrections
- **Vigilance clinique suit la page en direct** : le bandeau se met à jour quand OrthoADVANCE modifie le texte d'une alerte déjà affichée ou la masque sans la retirer de la page (auparavant, ces changements étaient ignorés jusqu'au changement suivant de la page). Même correction pour le bouton Copier.
- **Vigilance clinique plus légère** : hors fiche patient (agenda, listes…), le module s'arrête dès qu'il constate l'absence de bandeau patient, sans parcourir la page.
- **Fiche appelant, onglet réutilisé** :
  - l'onglet est désormais aussi réutilisé quand l'appel précédent s'est terminé sur la page de Lumod (choix entre plusieurs dossiers, aucun dossier, erreur). Chrome ne donnant pas l'adresse des pages de l'extension sans la permission « tabs », elle est lue avec `chrome.runtime.getContexts` ; aucune permission ajoutée ;
  - l'onglet du softphone n'est fermé qu'une fois l'appel réellement affiché dans l'onglet réutilisé. Si la page demande « Quitter la page ? » et que l'on répond « Rester », l'appel s'affiche dans un autre onglet de la même fenêtre : rien n'est perdu, ni l'appel ni la saisie en cours.
- **Confidentialité** : le numéro reçu n'est plus écrit dans la console du navigateur, sauf en mode débogage.
- Nettoyage : le bouton Copier écoute ses propres réglages (`mod.patient-copy`).

### Page de choix
- Prochain rendez-vous plus lisible : aujourd'hui et dans les 7 jours, le délai s'affiche en pastille (« Aujourd'hui », « Demain », « Dans 6 jours ») ; au-delà, inchangé. L'étiquette « RDV aujourd'hui », devenue redondante, est retirée.

## 3.1.1 — 27 octobre 2026

### Correctif
- Fiche appelant : plus d'erreur « Executing inline event handler violates the following Content Security Policy directive… » dans la page d'erreurs de l'extension à chaque appel. Les gestionnaires d'événements inline (`onclick="…"`, etc.) de la page de résultats OrthoADVANCE sont retirés avant son analyse (`stripInlineHandlers`, `modules/caller-file/oa.js`). Rien n'y était exécuté ; seuls les attributs à l'intérieur des balises sont retirés, le texte et les résultats restent identiques. Aucun autre changement.

## 3.1.0 — 26 octobre 2026

### Adresses OrthoADVANCE (config.txt)
- Trois réglages d'hôtes : `oa_url` (application), `oa_front_url` (front classique) et `oa_front2_url` (front bêta, facultatif). Plusieurs adresses par réglage, séparées par des virgules ou sur des lignes répétées ; majuscules, guillemets et barre oblique finale tolérés. Ancien format 3.0.0 (`oa_front_url_1`, …) toujours accepté.
- Vérification ligne par ligne avec messages clairs (valeur fautive citée). Si `oa_front_url` manque, elle est déduite de `oa_url` (-app → -front1).
- **Tous les modules n'agissent plus que sur les hôtes écrits dans config.txt** (source unique). « Recharger la configuration » s'applique aussi aux onglets OrthoADVANCE déjà ouverts.
- Liste des hôtes avec leur état (valide, invalide, déduit, ignoré) dans les options, le popup et le diagnostic.
- **config.txt présent : rien n'est demandé** (comme en 3.0.0). **Absent ou en erreur** : écran « Configurer Lumod » dans Options › Général, ouvert de lui-même à la première installation.
- **Modifier les adresses sans ouvrir config.txt** (Options › Technique › « Modifier les adresses ») : Lumod vérifie que le fichier choisi est bien son config.txt avant d'écrire ; un champ par réglage, vérifié pendant la frappe ; **Enregistrer dans config.txt** passe par la fenêtre d'enregistrement de Windows (fichier choisi une fois, puis simple confirmation). Commentaires, autres lignes et fins de ligne conservés ; Lumod relit le fichier aussitôt et vérifie que c'est bien celui qu'il utilise. Fichier créé depuis le modèle s'il n'existe pas. Sinon : téléchargement ou copie du texte.

### Options plus simples
- Nouvelle section **Technique** : adresses du cabinet, outils de Fiche appelant (lien du softphone, tests, diagnostic), diagnostic anonymisé, mode débogage. Général et les pages des modules ne gardent que les réglages d'utilisation. Le popup n'affiche plus rien de technique (seulement un avertissement « Configurer » en cas de problème).

### Appel rapide
- **Plus de bouton sur les numéros d'entreprise** (BCE/KBO `0xxx.xxx.xxx`, TVA « BE… », libellés BCE, KBO, TVA, n° d'entreprise), NISS et INAMI, y compris dans les PDF affichés dans OrthoADVANCE où le libellé est un morceau de texte séparé. Un libellé de téléphone (Tél., GSM, Fax…) ou un autre nombre entre le libellé et le numéro rend le numéro à nouveau appelable.
- **Aspect natif dans OrthoADVANCE bêta** : plus de bouton à côté du bouton « Appeler » d'OrthoADVANCE (lien réduit à une icône) ; un numéro écrit dans un lien d'appel reçoit son bouton juste après le lien, jamais à l'intérieur.

### Nouveau module : Copie du patient
- **Bouton Copier** (auparavant dans Fiche appelant) dans le bandeau du patient (OrthoADVANCE classique et bêta) et sur chaque ligne de la page de choix : clic = « Prénom NOM », Maj + clic = date de naissance JJ/MM/AAAA, Ctrl (Cmd) + Maj + clic = « Prénom NOM - JJ/MM/AAAA » ; mêmes raccourcis au clavier (Entrée). Actions réglables. Rien n'est stocké ni journalisé.
- Réglages repris automatiquement depuis Fiche appelant (schéma de stockage v2) ; un fichier de réglages exporté avant est converti à l'import.

### Fiche appelant
- **Un seul onglet « fiche » réutilisé à chaque appel**, mis au premier plan aussitôt (environ 0,1 s mesuré entre l'appel du softphone et l'onglet affiché), onglet du softphone refermé, jamais de nouvelle fenêtre. Modifications non enregistrées protégées : si OrthoADVANCE demande « Quitter la page ? » et que vous restez, l'appel s'ouvre dans un nouvel onglet. Réglages « À chaque appel » (réutiliser / nouvel onglet) et « Mettre l'onglet au premier plan ».

### Nouveau module : Vigilance clinique
- Bandeau rouge « Vigilance clinique » d'aspect natif (police d'OrthoADVANCE, **hauteur fixe de 44 px** comme la ligne dessous, étiquettes rectangulaires ; alertes en trop regroupées dans « +N » avec la liste au survol), juste sous le bandeau du patient, qui reprend **toutes** les alertes cliniques déjà affichées par OrthoADVANCE (classique et bêta). **Sans alerte, ou si la zone ne peut pas être lue avec certitude, rien n'est affiché.**
- Suit la page en direct (alerte ajoutée ou retirée, changement de patient), sans doublon ; les alertes d'origine ne sont jamais modifiées ; un clic sur une alerte agit comme le clic d'origine.
- Réglages : bandeau collant, taille du texte, animation (aucune, 10 s à l'ouverture, continue ; arrêtée au survol et si le système demande moins d'animations), vues Clinique, Clinique bêta et Secrétariat (cette dernière désactivée par défaut). Contrastes AA. Toujours clair, comme OrthoADVANCE.

### Dépannage
- **Bouton « Copier un diagnostic de la page »** (Options › Technique › Dépannage) : structure du bandeau et des alertes seulement, chaque lettre remplacée par A/a et chaque chiffre par 9, adresse réduite au type d'hôte. Copié dans le presse-papiers, rien n'est envoyé.

### Logos
- Logos **Fiche appelant**, **Copier** et **Vigilance clinique** redessinés en vectoriel (mesurés sur les PNG fournis, fond transparent, aucune image intégrée), avec versions simplifiées pour les petites tailles et versions monochromes (couleur du texte) pour 14–16 px. Le bouton Copier utilise le logo Copier (icône de repli intégrée). Originaux conservés intacts dans `Logos/originaux/`.

### Confidentialité
- Mentions complétées : nom, date de naissance et alertes jamais stockés, journalisés ni envoyés ; diagnostic anonymisé, presse-papiers uniquement.

## 3.0.0 — version de test du 26 octobre 2026

Fusion d'**Appel rapide 2.0.1** et de **Fiche appelant 1.6.1** en une seule extension modulaire : **Lumod**.

### Fusion et architecture
- Une seule extension, deux modules : « Appel rapide » (`quick-call`) et « Fiche appelant » (`caller-file`). Interrupteur général et un interrupteur par module (dans les options). Un module éteint n'a aucun effet.
- Même identifiant que Fiche appelant (`lcjfkaimicgfcndimhhjogaigjkfcfok`, champ `key` inchangé) : mise à jour par simple remplacement des fichiers puis ⟳.
- Migration automatique des réglages de Fiche appelant ; import des fichiers de réglages d'Appel rapide (convertis).
- Normalisation des numéros fusionnée en un seul fichier (`core/phone.js`), vérifiée contre les deux versions d'origine sur plus de 11 000 cas.

### Appel rapide
- **Ne fonctionne plus que dans OrthoADVANCE** (`https://*.orthoadvance.com/*`, toutes les frames). Plus aucun script sur les autres sites ; liste des « sites désactivés » et exclusion monday.com supprimées.
- **Nouvelle icône du bouton d'appel** d'après `logo-appel.png` (disque bleu-turquoise, combiné blanc, pastille verte reliée) : dessin vectoriel net, version simplifiée sous 22 px (pastille agrandie, combiné épaissi). Couleurs toujours celles du logo, jamais adaptées à la page. États : normal, survol (disque plus clair), désactivé (gris), appel en cours (disque vert menthe pendant 30 s au maximum). Comportement inchangé (tel:/callto:, confirmation, taille réglable, Maj + clic pour copier).
- Ne dépend pas de `config.txt`.

### Logos
- **Logo Lumod et logo du bouton d'appel redessinés en vectoriel**, mesurés au pixel sur les fichiers fournis (disque, étincelle, combiné, pastille) : fond transparent, contour blanc de la pastille uniquement là où elle entame le disque (aucun carré ni halo sur fond foncé). Versions simplifiées pour 16 et 32 px, versions grisée et notification, version blanche pour fond foncé. Toutes les tailles sont vérifiées automatiquement (coins transparents).

### Fiche appelant
- **Page de résultat remise en page** : numéro de l'appelant en grand, une ligne par dossier (nom et prénom sur une ligne, date de naissance et âge dessous, prochain RDV en date courte avec le délai « après-demain », étiquettes alignées, bouton « Ouvrir »), affichage adapté aux fenêtres étroites.
- **Dates de RDV écrites en toutes lettres par OrthoADVANCE** (« Mercredi 28 Octobre 2026 à 10:15 ») désormais reconnues : la pastille « Probable », l'étiquette « RDV aujourd'hui » et le tri par RDV le plus proche fonctionnent avec les vraies données (l'ancienne version ne lisait que « 28/10/2026 »).
- **Nouveau lien officiel : `https://appelant.lumod/?phone=XXXXXX`** (chemin quelconque accepté).
- **Ancien lien `https://fiche-appelant.test/?phone=…` conservé pendant la transition**, même comportement. Pour le retirer : supprimer la ligne `LEGACY_HOSTS` dans `modules/caller-file/module.js`, puis `npm run sync-manifest`.
- Si Lumod ou le module est éteint, le lien ouvre une page explicative avec « Réactiver » (aucune recherche).
- Adresse du rappel VoIP réglable dans `config.txt` (repères `{numero}` et `{poste}`).

### Configuration locale
- Les adresses OrthoADVANCE ne sont plus dans le code : fichier `config.txt` à la racine (modèle commenté : `config.exemple.txt`), jamais livré ni écrasé. Plusieurs adresses « front » possibles, variable du softphone, adresse du rappel VoIP.
- Bandeau d'aide clair si le fichier manque ou est invalide (clés et lignes en cause) ; bouton « Recharger la configuration ».

### Interface
- Popup : interrupteur général, recherche par numéro de téléphone en premier, derniers appels, état de chaque module (activation uniquement dans les options).
- Options générées à partir des modules : Général (configuration), un onglet par module, Apparence, Confidentialité, Import/Export, À propos.
- Textes complets en français, anglais et néerlandais.
