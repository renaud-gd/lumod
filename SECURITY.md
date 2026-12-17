# Sécurité

Lumod fonctionne dans des cabinets qui manipulent des données de santé : toute faille est prise au
sérieux.

## Signaler une faille

Écrivez à **renaud.godefroid.pro@outlook.com** (objet : « Lumod — sécurité »), ou utilisez
**Security › Report a vulnerability** sur GitHub (signalement privé). N'ouvrez pas de ticket public.
Décrivez la faille, la version de Lumod concernée et, si possible, comment la reproduire, **sans
données de patient réelles**. Vous recevrez une réponse sous 7 jours.

## Versions suivies

Seule la dernière version publiée sur le Chrome Web Store reçoit des correctifs.

## Principes de Lumod

- Aucun serveur, aucune télémétrie : les seules requêtes vont vers l'OrthoADVANCE du cabinet, avec la
  session déjà ouverte.
- Aucune donnée de patient n'est stockée, synchronisée ni journalisée.
- Aucun code distant : politique de sécurité stricte (`script-src 'self'`), vérifiée à chaque paquet
  par `npm run check-store`.
