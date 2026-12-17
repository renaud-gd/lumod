/*!
 * Lumod — registre des modules.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Ajouter un module = ajouter son dossier dans modules/ + UNE ligne d'import et son nom dans MODULES
// (puis « npm run sync-manifest » s'il déclare un domaine de lien ou un raccourci clavier).
import quickCall from '../modules/quick-call/module.js';
import callerFile from '../modules/caller-file/module.js';
import patientCopy from '../modules/patient-copy/module.js';
import clinicalAlerts from '../modules/clinical-alerts/module.js';
import fileShortcuts from '../modules/file-shortcuts/module.js';

export const MODULES = Object.freeze([quickCall, callerFile, patientCopy, clinicalAlerts, fileShortcuts]);
