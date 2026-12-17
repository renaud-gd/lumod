<!--
  Lumod — politique de confidentialité.
  @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
  © 2026 Renaud Godefroid — licence AGPL-3.0-or-later (voir LICENSE).
-->

# Confidentialité — Lumod 4.0.0

Lumod fonctionne uniquement dans le navigateur Chrome du poste. Il inclut deux bibliothèques libres (licence MIT) qui fonctionnent dans Lumod sans rien télécharger ni envoyer : la base de numéros de téléphone libphonenumber-js (depuis la 3.5.0) et Mailcheck, qui repère les fautes de frappe dans les adresses e-mail (depuis la 3.6.0). Il n'a ni serveur, ni compte propre, ni télémétrie, ni publicité. Lumod n'est ni édité, ni approuvé par OrthoADVANCE : c'est une extension indépendante, compatible avec OrthoADVANCE.

## Ce que Lumod lit

- **Pages OrthoADVANCE des adresses configurées par le cabinet**, et seulement celles-là :
  - numéros de téléphone affichés (pour placer le bouton d'appel) ;
  - nom et date de naissance du patient dans le bandeau, **au moment d'un clic sur Copier** ;
  - alertes cliniques déjà affichées par OrthoADVANCE (bandeau Vigilance clinique). Seules les étiquettes d'alerte sont reprises ; aucun texte libre n'est analysé.
- **Résultats de recherche OrthoADVANCE** quand le softphone ou la recherche manuelle demande un numéro, ou quand l'utilisateur cherche un nom ou une date de naissance dans Lumod (page de l'appelant ou pop-up). Le texte cherché reste dans la page ; il n'est ni conservé ni journalisé.
- **Patients du jour** (4.0.0), à l'ouverture de la fenêtre de Lumod si ce réglage est activé (activé par défaut) : nom affiché, âge et heure du rendez-vous des patients attendus aujourd'hui, lus dans OrthoADVANCE. Les observations et commentaires du rendez-vous ne sont jamais lus. La liste n'est ni conservée, ni journalisée, ni envoyée.
- **Numéro collé dans un champ téléphone d'OrthoADVANCE**, seulement si « Coller proprement les numéros » est activé (désactivé par défaut) : le texte collé est remis en forme dans le champ, au moment du collage. Il n'est ni conservé, ni journalisé, ni envoyé.
- **Adresse e-mail tapée dans une fiche d'OrthoADVANCE**, seulement si « Repérer les fautes de frappe dans les e-mails » est activé sur ce poste (désactivé par défaut) : pendant la saisie, dès la première lettre après « @ », Lumod compare le domaine à une liste de domaines courants, dans la page, et propose sous le champ la fin du domaine (« jean@g » → « jean@gmail.com ») ou une correction (« gmial.com » → « gmail.com »). L'adresse n'est ni conservée, ni journalisée, ni envoyée.
- **Adresses du cabinet** : enregistrées dans Chrome, ou à défaut le fichier config.txt du dossier de l'extension (installation depuis un dossier).

## Ce que Lumod conserve

Dans le stockage de Chrome :

- **Réglages de Lumod et adresses OrthoADVANCE du cabinet.** Si la synchronisation Chrome est activée, Chrome les recopie sur les postes connectés au même compte Google (stockage synchronisé de Chrome, `chrome.storage.sync`). Ils ne contiennent aucune donnée de patient.
- **Sur ce poste uniquement** (jamais synchronisés) : numéro de poste interne (rappel VoIP), mode débogage, réglage « Repérer les fautes de frappe dans les e-mails », derniers numéros appelés avec Appel rapide (effaçables à tout moment ; historique désactivable).
- **Pendant la session** : identifiant technique de l'onglet « fiche » et liste des hôtes validés (aucun contenu de page).

Lumod **ne conserve jamais** le nom, la date de naissance ni les alertes cliniques d'un patient : ni dans le stockage, ni dans la synchronisation, ni dans les journaux (même en mode débogage), ni dans les fichiers exportés. Le numéro de l'appelant n'est écrit dans la console du navigateur qu'en mode débogage.

## Ce que Lumod envoie

- Uniquement des requêtes vers OrthoADVANCE (recherche d'un numéro ; depuis la 3.6.0, recherche par nom ou date de naissance tapés par l'utilisateur sur la page de l'appelant ou dans le pop-up ; rappel VoIP si activé), avec la session déjà ouverte de l'utilisateur.
- Rien à l'auteur, rien à un tiers. La synchronisation des réglages et des adresses est assurée par Chrome lui-même, avec le compte Google de l'utilisateur ; Lumod n'y ajoute aucun service.

## Fichier exporté

« Exporter mes réglages » crée un fichier contenant les réglages communs et les adresses du cabinet. Il ne contient ni historique, ni numéro de poste interne, ni aucune donnée de patient.

## Diagnostic de dépannage

Créé uniquement par un clic sur « Copier un diagnostic de la page ». Il décrit la **structure** de la page (balises, classes), chaque lettre étant remplacée par A ou a et chaque chiffre par 9 ; l'adresse est réduite au type d'hôte (application, front1, front2). Le texte va **uniquement dans le presse-papiers** : c'est vous qui décidez de le transmettre.

## Contact

Renaud Godefroid — renaud.godefroid.pro@outlook.com.
© 2026 Renaud Godefroid — logiciel libre, licence AGPL-3.0-or-later.
