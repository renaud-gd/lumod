/*!
 * Lumod — textes du module « Appel rapide » (source des _locales ; outil de développement, non livré).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Repris d'Appel rapide 2.0.1 (fr/en/nl) quand le texte existait.
export default {
  mod_quickCall_call: ['Appeler', 'Call', 'Bellen'],
  mod_quickCall_callTo: ['Appeler $1', 'Call $1', 'Bel $1'],
  mod_quickCall_confirmTitle: ['Appeler $1 ?', 'Call $1?', '$1 bellen?'],
  mod_quickCall_copyFailed: ['Copie impossible', 'Could not copy', 'Kopiëren mislukt'],
  mod_quickCall_calling: ['Appel en cours…', 'Calling…', 'Bezig met bellen…'],
  mod_quickCall_emailCheck: ['Repérer les fautes de frappe dans les e-mails (ce poste uniquement)', 'Spot typos in e-mail addresses (this computer only)', 'Tikfouten in e-mailadressen opsporen (alleen deze computer)'],
  mod_quickCall_emailCheck_help: [
    'Pendant la saisie d\'une adresse dans une fiche d\'OrthoADVANCE, dès la première lettre après « @ » (« jean@g »), Lumod propose la suite (« jean@gmail.com ») sous le champ : Tab ou un clic pour l\'accepter. Une faute dans le domaine (« gmial.com ») est aussi repérée. Réglage propre à cet ordinateur, jamais recopié sur les autres postes. Rien n\'est enregistré ni envoyé.',
    'While you type an address in an OrthoADVANCE record, from the first letter after “@” (“jean@g”), Lumod suggests the rest (“jean@gmail.com”) below the field: Tab or a click accepts it. A typo in the domain (“gmial.com”) is spotted too. Setting for this computer only, never copied to other computers. Nothing is stored or sent.',
    'Tijdens het typen van een adres in een OrthoADVANCE-fiche, vanaf de eerste letter na “@” (“jean@g”), stelt Lumod de rest voor (“jean@gmail.com”) onder het veld: Tab of een klik aanvaardt het. Een tikfout in het domein (“gmial.com”) wordt ook opgespoord. Instelling alleen voor deze computer, nooit gekopieerd naar andere computers. Er wordt niets bewaard of verzonden.',
  ],
  mod_quickCall_emailSuggest: ['Vouliez-vous dire $1 ?', 'Did you mean $1?', 'Bedoelde u $1?'],
  mod_quickCall_emailComplete: ['Compléter l\'adresse (Tab)', 'Complete the address (Tab)', 'Adres aanvullen (Tab)'],
  mod_quickCall_emailKey: ['Tab', 'Tab', 'Tab'],
  mod_quickCall_emailFix: ['Corriger l\'adresse', 'Fix the address', 'Adres verbeteren'],
  mod_quickCall_emailIgnore: ['Garder l\'adresse telle quelle', 'Keep the address as typed', 'Adres behouden zoals getypt'],
  mod_quickCall_cleanPaste: ['Coller proprement les numéros', 'Paste numbers cleanly', 'Nummers netjes plakken'],
  mod_quickCall_cleanPaste_help: [
    'Un numéro collé dans un champ téléphone vide d\'OrthoADVANCE (Portable, Tél. Domicile, Tél. Travail…) est remis au bon format : « +32 470 12 34 56 » ou « 0470/12.34.56 » deviennent 0470123456. Rien n\'est enregistré : c\'est vous qui validez le formulaire.',
    'A number pasted into an empty OrthoADVANCE phone field (Portable, Tél. Domicile, Tél. Travail…) is put in the right format: "+32 470 12 34 56" or "0470/12.34.56" become 0470123456. Nothing is saved: you submit the form yourself.',
    'Een nummer dat in een leeg telefoonveld van OrthoADVANCE wordt geplakt (Portable, Tél. Domicile, Tél. Travail…) krijgt het juiste formaat: "+32 470 12 34 56" of "0470/12.34.56" wordt 0470123456. Er wordt niets opgeslagen: u bevestigt het formulier zelf.',
  ],
  mod_quickCall_copied: ['Copié : $1', 'Copied: $1', 'Gekopieerd: $1'],
  mod_quickCall_selectionNone: ['Sélectionnez d\'abord un numéro de téléphone.', 'Select a phone number first.', 'Selecteer eerst een telefoonnummer.'],
  mod_quickCall_selectionInvalid: ['La sélection n\'est pas un numéro de téléphone valide.', 'The selection is not a valid phone number.', 'De selectie is geen geldig telefoonnummer.'],
  mod_quickCall_incomplete: ['Numéro incomplet ?', 'Incomplete number?', 'Onvolledig nummer?'],

  mod_quickCall_protocol: ['Type de lien d\'appel', 'Call link type', 'Soort oproepkoppeling'],
  mod_quickCall_protocol_help: [
    'Lien utilisé pour lancer l\'appel. « tel: » convient à la plupart des applications de téléphonie.',
    'Link used to start the call. "tel:" suits most telephony applications.',
    'Koppeling waarmee de oproep wordt gestart. "tel:" past bij de meeste telefonietoepassingen.',
  ],
  mod_quickCall_protocol_tel: ['tel:', 'tel:', 'tel:'],
  mod_quickCall_protocol_callto: ['callto:', 'callto:', 'callto:'],
  mod_quickCall_size: ['Taille du bouton', 'Button size', 'Grootte van de knop'],
  mod_quickCall_size_help: [
    'Taille du bouton téléphone affiché à côté des numéros dans OrthoADVANCE.',
    'Size of the phone button shown next to numbers in OrthoADVANCE.',
    'Grootte van de telefoonknop naast de nummers in OrthoADVANCE.',
  ],
  mod_quickCall_size_small: ['Petit', 'Small', 'Klein'],
  mod_quickCall_size_normal: ['Normal', 'Normal', 'Normaal'],
  mod_quickCall_size_large: ['Grand', 'Large', 'Groot'],
  mod_quickCall_confirm: ['Confirmer avant l\'appel', 'Confirm before calling', 'Bevestigen vóór de oproep'],
  mod_quickCall_confirm_help: [
    'Affiche une petite bulle de confirmation près du bouton avant de lancer l\'appel.',
    'Shows a small confirmation bubble next to the button before calling.',
    'Toont een kleine bevestigingsballon bij de knop voordat er gebeld wordt.',
  ],
  mod_quickCall_history: ['Historique des appels', 'Call history', 'Oproepgeschiedenis'],
  mod_quickCall_history_help: [
    'Mémorise les 10 derniers numéros appelés, uniquement sur ce poste. Ils s\'affichent dans le menu de Lumod.',
    'Remembers the last 10 numbers called, on this computer only. They are shown in the Lumod menu.',
    'Onthoudt de laatste 10 gebelde nummers, enkel op deze computer. Ze verschijnen in het menu van Lumod.',
  ],
  mod_quickCall_flagIncomplete: ['Signaler les numéros incomplets', 'Flag incomplete numbers', 'Onvolledige nummers signaleren'],
  mod_quickCall_flagIncomplete_help: [
    'Affiche un point orange à côté des suites de chiffres qui ressemblent presque à un numéro de téléphone.',
    'Shows an orange dot next to digit sequences that almost look like a phone number.',
    'Toont een oranje punt naast reeksen cijfers die bijna op een telefoonnummer lijken.',
  ],

  mod_quickCall_historyTitle: ['Derniers appels', 'Recent calls', 'Laatste oproepen'],
  mod_quickCall_historyEmpty: ['Aucun appel récent.', 'No recent calls.', 'Geen recente oproepen.'],
  mod_quickCall_historyOff: ['Historique désactivé.', 'History is turned off.', 'Geschiedenis uitgeschakeld.'],
  mod_quickCall_historyClear: ['Effacer', 'Clear', 'Wissen'],
  mod_quickCall_historyHint: ['Clic : rappeler · Maj + clic : copier', 'Click: call again · Shift + click: copy', 'Klik: opnieuw bellen · Shift + klik: kopiëren'],
  mod_quickCall_historyCleared: ['Historique effacé', 'History cleared', 'Geschiedenis gewist'],
  mod_quickCall_historyClearTitle: ['Effacer l\'historique', 'Clear the history', 'Geschiedenis wissen'],
  mod_quickCall_historyClear_help: [
    'Supprime la liste des derniers numéros appelés sur ce poste.',
    'Deletes the list of recently called numbers on this computer.',
    'Verwijdert de lijst met laatst gebelde nummers op deze computer.',
  ],
  mod_quickCall_previewTitle: ['Aperçu', 'Preview', 'Voorbeeld'],
  mod_quickCall_previewText: [
    'Pour un rendez-vous, appelez le 0470 00 00 00 ou le 02 000 00 00.',
    'For an appointment, call 0470 00 00 00 or 02 000 00 00.',
    'Voor een afspraak, bel 0470 00 00 00 of 02 000 00 00.',
  ],
  mod_quickCall_previewHint: ['Clic : appeler · Maj + clic : copier le numéro · Ctrl + Maj + clic : copier avec l\'indicatif.', 'Click: call · Shift + click: copy the number · Ctrl + Shift + click: copy with the country code.', 'Klik: bellen · Shift + klik: het nummer kopiëren · Ctrl + Shift + klik: kopiëren met landcode.'],
  mod_quickCall_shortcut: ['Raccourci clavier', 'Keyboard shortcut', 'Sneltoets'],
  mod_quickCall_shortcut_help: [
    'Alt + Maj + P appelle le numéro sélectionné à la souris dans OrthoADVANCE.',
    'Alt + Shift + P calls the number selected with the mouse in OrthoADVANCE.',
    'Alt + Shift + P belt het met de muis geselecteerde nummer in OrthoADVANCE.',
  ],
  mod_quickCall_shortcutBtn: ['Modifier le raccourci', 'Change shortcut', 'Sneltoets wijzigen'],
};
