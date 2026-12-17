<!--
  Lumod — composants tiers.
  @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
  © 2026 Renaud Godefroid — licence AGPL-3.0-or-later (voir LICENSE).
-->

# Composants tiers

Lumod embarque deux bibliothèques tierces, recopiées sans modification dans l'extension (`extension/vendor/`), et ne charge aucune ressource distante.

## libphonenumber-js 1.13.15 — numéros de téléphone de tous les pays (depuis Lumod 3.5.0)

- Utilisé dans : mise en forme des numéros, forme nationale, numéro fixe ou portable (`extension/vendor/libphonenumber-max.js`, recopié par `tools/vendor-phone.mjs`).
- Auteur : @catamphetamine — https://gitlab.com/catamphetamine/libphonenumber-js
- Licence : MIT. Les métadonnées proviennent de libphonenumber de Google LLC (licence Apache 2.0).

Copyright (c) 2016 @catamphetamine. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the 'Software'), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED 'AS IS', WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Mailcheck 1.1.1 — faute de frappe dans les adresses e-mail (depuis Lumod 3.6.0)

- Utilisé dans : réglage « Repérer les fautes de frappe dans les e-mails » d'Appel rapide, désactivé par défaut (`extension/vendor/mailcheck.js`, recopié par `tools/vendor-mailcheck.mjs`).
- Auteurs : Derrick Ko et les contributeurs de Mailcheck — https://github.com/mailcheck/mailcheck
- Licence : MIT.

Copyright © 2012 Received Inc, http://kicksend.com. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## Material Symbols — glyphe du combiné téléphonique

- Utilisé dans : icône du bouton d'appel (Appel rapide) et logo Appel (`Logos/svg/logo-appel*.svg`), retracé et adapté.
- Auteur : Google LLC.
- Licence : Apache License, version 2.0 — https://www.apache.org/licenses/LICENSE-2.0

Copyright Google LLC. Licensed under the Apache License, Version 2.0 (the "License"); you may not use this file except in compliance with the License. Unless required by applicable law or agreed to in writing, software distributed under the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied. See the License for the specific language governing permissions and limitations under the License.

## Outils de développement (non livrés dans l'extension)

- Playwright (Apache 2.0) et Chrome for Testing : tests automatisés uniquement.
