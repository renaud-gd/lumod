# Contribuer à Lumod

Merci de votre intérêt ! Les signalements de problèmes, idées et propositions de modifications sont
bienvenus.

## Signaler un problème

- Ouvrez un ticket (onglet **Issues**) en décrivant ce que vous faisiez, ce que vous attendiez et ce
  qui s'est passé, avec la version de Lumod (Options › À propos) et de Chrome.
- **N'envoyez jamais de données de patient** (nom, date de naissance, numéro, capture d'écran d'un
  dossier réel). Le diagnostic de Lumod (Options › Technique) est anonymisé : vous pouvez le joindre.
- Faille de sécurité : ne l'écrivez pas dans un ticket public, voir [`SECURITY.md`](SECURITY.md).

## Proposer une modification

1. Créez une branche à partir de `main`.
2. `npm install`, puis `npm test` (tests unitaires et de bout en bout, avec des données fictives
   uniquement). Tout texte affiché se modifie dans `tools/i18n/`, puis `npm run locales`
   (français, anglais et néerlandais).
3. Ouvrez une demande de fusion (pull request) qui explique le pourquoi du changement.

## Droits sur les contributions

Lumod est publié sous AGPL-3.0-or-later et son auteur peut aussi proposer des licences
commerciales (voir [`NOTICE.md`](NOTICE.md)). Pour que cela reste possible, **en proposant une
contribution, vous acceptez** :

- que votre contribution soit publiée sous la licence AGPL-3.0-or-later de Lumod ;
- d'accorder à Renaud Godefroid une licence mondiale, gratuite, perpétuelle et irrévocable de
  reproduire, modifier et distribuer votre contribution sous toute autre licence, y compris
  commerciale ;
- et vous confirmez que vous en êtes l'auteur ou que vous avez le droit de la proposer.

Vous restez propriétaire de votre contribution et votre nom figure dans l'historique du projet.
