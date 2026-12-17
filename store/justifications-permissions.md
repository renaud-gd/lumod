# Onglet « Confidentialité » — textes à saisir (3.6.0)

> Textes à coller tels quels dans le tableau de bord (chaque champ : 1 000 caractères au plus).

## Objectif unique

Accélérer le traitement des appels téléphoniques dans OrthoADVANCE : afficher la fiche du patient qui appelle (ou la retrouver par nom ou date de naissance), appeler un numéro en un clic, copier l'identité du patient, mettre en évidence ses alertes cliniques et son rendez-vous du jour déjà affichés par OrthoADVANCE, et éviter les fautes de saisie des numéros et des e-mails.

## storage

Enregistrer les réglages de l'extension et les adresses OrthoADVANCE du cabinet (synchronisés entre les postes par Chrome), ainsi que, sur l'ordinateur seulement, le numéro de poste, l'historique des appels, le mode débogage et le réglage de l'aide à la saisie des e-mails. Aucune donnée de patient n'est enregistrée.

## declarativeNetRequest

Quand le logiciel de téléphonie ouvre le lien https://appelant.lumod/?phone=…, afficher la page de recherche de l'extension à la place, sans qu'aucune requête ne parte vers ce domaine (qui n'existe pas).

## scripting

Agir uniquement dans les pages OrthoADVANCE des adresses configurées par l'utilisateur : ajouter le bouton d'appel, le bouton Copier et le bandeau des alertes cliniques ; inscrire le numéro de l'appelant dans les formulaires de création (dossier, correspondant, contact) ; afficher un petit rappel du rendez-vous du jour sur une fiche ouverte depuis la page de l'appelant ; proposer la fin ou la correction d'une adresse e-mail pendant la saisie (option désactivée par défaut, sans aucune requête).

## Autorisation d'accès à l'hôte

https://*.orthoadvance.com/* : rechercher le dossier du patient qui appelle (par son numéro, ou par nom ou date de naissance tapés dans la page de l'appelant ou le pop-up de l'extension) avec la session OrthoADVANCE déjà ouverte de l'utilisateur, et ajouter le bouton d'appel, le bouton Copier et le bandeau des alertes cliniques dans ses pages. Chaque cabinet a son propre sous-domaine d'orthoadvance.com : l'extension n'agit que sur ceux que l'utilisateur a configurés dans les options.
appelant.lumod et fiche-appelant.test (http et https) : intercepter le lien ouvert par le logiciel de téléphonie à chaque appel entrant et afficher à la place la page de recherche de l'extension (fiche-appelant.test est l'ancien lien, encore configuré dans certains logiciels). Ces domaines n'existent pas sur Internet : aucune requête ne leur est envoyée.

## Code distant

Non, je n'utilise pas de code distant.
