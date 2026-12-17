/*!
 * Lumod — clé publique de test (tests de bout en bout uniquement, jamais dans le paquet livré).
 * @author Renaud Godefroid <renaud.godefroid.pro@outlook.com>
 * @copyright © 2026 Renaud Godefroid
 * @license AGPL-3.0-or-later
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */
// Clé de l'ancienne installation depuis un dossier (identifiant lcjfkaimicgfcndimhhjogaigjkfcfok), qui était
// aussi celle de Fiche appelant 1.6.1. Le paquet du Chrome Web Store n'a pas de champ « key » (le Store
// attribue son propre identifiant). Les tests l'ajoutent seulement dans leurs copies temporaires, pour que
// l'identifiant reste fixe (sans clé, Chrome le calcule à partir du chemin du dossier) et pour rejouer la
// mise à jour depuis Fiche appelant 1.6.1 et Lumod 3.1.0, qui ont cette même clé.
export const TEST_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqaOkmLyfCvbD/DUsYxjXa2/oCOuFxZTHquGHPlH0HKtufK8YEibOQ3i/7xNLaC/1mJHKnuDnXUXGcIc7GVR+KtK7TOpH2wzCriFBcUcAQUUwXCoJBHHW9XNX/B/oDSQ95EhsV8kdr8QXBje4lbezci9WsfknI4lURZz1FlsSykvkzV3M5DcAtfYstg2P2+fG3YfnYC4LWevvBEft7WgCQv6bofv4gTSwqC1OOXbqprisMQw2CEgtF/q9kEa3lAOO40zIUkwG7PJA5OjdCo2NsqztAKNGG1ezyp5aooxAT8uQAkFWH/rFelOJbiYmZav0bv5WQ7aOv0NNUHedqbMo8QIDAQAB';
export const TEST_ID = 'lcjfkaimicgfcndimhhjogaigjkfcfok';
