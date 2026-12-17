/*!
 * Lumod — textes du socle (source des fichiers _locales ; outil de développement, non livré).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Chaque entrée : clé → [français, anglais, néerlandais]. « npm run locales » régénère _locales/*/messages.json.
// $1, $2… : valeurs insérées par le code (chrome.i18n).
export default {
  extName: ['Lumod', 'Lumod', 'Lumod'],
  extDescription: [
    'Fiche de l\'appelant, appel en un clic, copie du patient et vigilance clinique pour OrthoADVANCE. Tout reste dans Chrome.',
    'Caller record, one-click calling, patient copy and clinical alerts for OrthoADVANCE. Everything stays in Chrome.',
    'Bellerfiche, bellen met één klik, patiënt kopiëren en klinische waakzaamheid voor OrthoADVANCE. Alles blijft in Chrome.',
  ],
  action_title_off: ['Lumod est désactivé', 'Lumod is turned off', 'Lumod is uitgeschakeld'],
  action_title_notice: ['Lumod : configuration à compléter', 'Lumod: configuration needed', 'Lumod: configuratie aan te vullen'],

  core_enabled: ['Activer Lumod', 'Turn on Lumod', 'Lumod inschakelen'],
  core_enabled_help: [
    'Éteint, Lumod n\'a plus aucun effet : aucun bouton, aucune recherche.',
    'When off, Lumod has no effect at all: no buttons, no searches.',
    'Uitgeschakeld heeft Lumod geen enkel effect: geen knoppen, geen opzoekingen.',
  ],
  core_theme: ['Thème', 'Theme', 'Thema'],
  core_theme_help: [
    'Apparence des pages de Lumod. « Automatique » suit le réglage de votre ordinateur.',
    'Look of Lumod\'s pages. "Automatic" follows your computer\'s setting.',
    'Uiterlijk van de pagina\'s van Lumod. "Automatisch" volgt de instelling van uw computer.',
  ],
  core_theme_auto: ['Automatique', 'Automatic', 'Automatisch'],
  core_theme_light: ['Clair', 'Light', 'Licht'],
  core_theme_dark: ['Foncé', 'Dark', 'Donker'],
  core_copyNational: ['Numéros copiés sans indicatif', 'Numbers copied without country code', 'Nummers gekopieerd zonder landcode'],
  core_copyNational_help: [
    'Les numéros de ce pays sont copiés sans indicatif (0470 12 34 56). Pour copier avec l\'indicatif : Maj + clic sur « Copier le numéro », Ctrl + Maj + clic sur un bouton d\'appel. Les numéros étrangers gardent toujours leur indicatif.',
    'Numbers from this country are copied without the country code (0470 12 34 56). To copy with the code: Shift + click on “Copy the number”, Ctrl + Shift + click on a call button. Foreign numbers always keep their code.',
    'Nummers uit dit land worden gekopieerd zonder landcode (0470 12 34 56). Met landcode kopiëren: Shift + klik op “Nummer kopiëren”, Ctrl + Shift + klik op een belknop. Buitenlandse nummers houden altijd hun landcode.',
  ],
  core_copyNational_frequent: ['Pays voisins', 'Neighbouring countries', 'Buurlanden'],
  core_copyNational_others: ['Tous les pays', 'All countries', 'Alle landen'],
  core_copyNational_none: ['Aucun (toujours l\'indicatif)', 'None (always the code)', 'Geen (altijd de landcode)'],
  core_debug: ['Mode débogage', 'Debug mode', 'Foutopsporingsmodus'],
  core_debug_help: [
    'Écrit des informations de diagnostic dans la console du navigateur (F12). À laisser éteint en temps normal.',
    'Writes diagnostic information to the browser console (F12). Leave off in normal use.',
    'Schrijft diagnose-informatie naar de browserconsole (F12). Normaal uitgeschakeld laten.',
  ],

  cfg_oa_url: [
    'Application OrthoADVANCE du cabinet (recherche des patients, rappel VoIP) ; plusieurs adresses possibles, la première sert à la recherche.',
    'The practice\'s OrthoADVANCE application (patient search, VoIP callback); several addresses allowed, the first is used for searches.',
    'OrthoADVANCE-toepassing van de praktijk (patiënten zoeken, VoIP-terugbelverzoek); meerdere adressen mogelijk, het eerste dient voor het zoeken.',
  ],
  cfg_oa_front_url: [
    'Interface web classique OrthoADVANCE (« front1 », « Créer un dossier ») ; plusieurs adresses possibles.',
    'Classic OrthoADVANCE web interface ("front1", "Create a record"); several addresses allowed.',
    'Klassieke OrthoADVANCE-webinterface ("front1", "Dossier aanmaken"); meerdere adressen mogelijk.',
  ],
  cfg_oa_front2_url: [
    'Nouvelle interface web OrthoADVANCE (bêta, « front2 ») ; facultative, plusieurs adresses possibles.',
    'New OrthoADVANCE web interface (beta, "front2"); optional, several addresses allowed.',
    'Nieuwe OrthoADVANCE-webinterface (bèta, "front2"); optioneel, meerdere adressen mogelijk.',
  ],
  cfg_oa_callback_url: [
    'Adresse de la requête de rappel VoIP envoyée à OrthoADVANCE, avec {numero} et {poste}.',
    'Address of the VoIP callback request sent to OrthoADVANCE, with {numero} and {poste}.',
    'Adres van het VoIP-terugbelverzoek naar OrthoADVANCE, met {numero} en {poste}.',
  ],
  cfg_softphone_variable: [
    'Variable que le softphone remplace par le numéro de l\'appelant dans le lien.',
    'Variable the softphone replaces with the caller\'s number in the link.',
    'Variabele die de softphone in de link vervangt door het nummer van de beller.',
  ],

  mod_quickCall_name: ['Appel rapide', 'Quick call', 'Snel bellen'],
  mod_quickCall_desc: [
    'Ajoute un bouton téléphone à côté des numéros dans OrthoADVANCE.',
    'Adds a phone button next to numbers in OrthoADVANCE.',
    'Voegt een telefoonknop toe naast de nummers in OrthoADVANCE.',
  ],
  mod_quickCall_cmd: ['Appeler le numéro sélectionné', 'Call the selected number', 'Het geselecteerde nummer bellen'],
  mod_callerFile_name: ['Fiche appelant', 'Caller record', 'Fiche van de beller'],
  mod_callerFile_desc: [
    'Ouvre la fiche du patient qui appelle, directement depuis le softphone.',
    'Opens the record of the calling patient, straight from the softphone.',
    'Opent de fiche van de bellende patiënt, rechtstreeks vanuit de softphone.',
  ],
};
