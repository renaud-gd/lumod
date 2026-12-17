/*!
 * Lumod — constantes centrales (nom, auteur, domaines, clés de stockage).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Le nom de l'extension n'est défini qu'ici et dans _locales (clé extName) ; un test vérifie qu'ils concordent.
export const APP_NAME = 'Lumod';

export const AUTHOR = Object.freeze({
  name: 'Renaud Godefroid',
  email: 'renaud.godefroid.pro@outlook.com',
  country: 'BE',
  copyright: '© 2026 Renaud Godefroid',
  /** 4.0.0 : logiciel libre. Le nom « Lumod » et les logos restent réservés (voir TRADEMARKS.md). */
  license: 'AGPL-3.0-or-later',
  source: 'https://github.com/renaud-gd/lumod',
  site: 'https://renaud-gd.github.io/lumod/',
});

/** Seul domaine tiers contacté : l'application OrthoADVANCE de l'utilisateur. */
export const OA_SUFFIX = '.orthoadvance.com';
export const OA_MATCH = 'https://*.orthoadvance.com/*';

export const CONFIG_FILE = 'config.txt';
export const CONFIG_EXAMPLE_FILE = 'config.exemple.txt';

/** Version du schéma des réglages (voir core/migrations.js ; le passage à la synchronisation est fait par core/storage.js). */
export const SCHEMA_VERSION = 2;

export const KEYS = Object.freeze({
  schema: 'schemaVersion',
  core: 'core',
  legacy: 'legacy',
  module: (id) => `mod.${id}`,
  /** Données propres à un module, hors réglages (ex. historique). */
  data: (id, name) => `${id}.${name}`,
  /** Cache de la configuration lue (chrome.storage.session, jamais local). */
  configCache: 'lumod.config',
  /** Adresses du cabinet enregistrées dans Chrome (chrome.storage.sync : texte au format de config.txt). */
  configText: 'lumod.configText',
  /** Valeurs propres à ce poste d'un réglage synchronisé (chrome.storage.local). */
  device: (key) => `device.${key}`,
  /** Marque : réglages déjà déplacés de chrome.storage.local vers chrome.storage.sync (3.2.0). */
  syncMoved: 'lumod.syncMoved',
});

/**
 * Réglages propres à chaque poste : jamais synchronisés entre les postes (même compte Google).
 * Clé de stockage → champs. Le numéro de poste interne et le mode débogage restent sur le poste.
 */
export const DEVICE_FIELDS = Object.freeze({
  core: Object.freeze(['debug', 'noticeSeen']),
  'mod.caller-file': Object.freeze(['internalNumber']),
  'mod.quick-call': Object.freeze(['emailCheck']), // 3.6.0 : choisi poste par poste, jamais synchronisé
});

/** Version lue dans le manifest (source unique). */
export const version = () => {
  try { return chrome.runtime.getManifest().version; } catch { return '0.0.0'; }
};
