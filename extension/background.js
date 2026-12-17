/*!
 * Lumod — service worker : charge le socle et les modules, rien d'autre.
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
import { createRuntime } from './core/runtime.js';

createRuntime().start();
