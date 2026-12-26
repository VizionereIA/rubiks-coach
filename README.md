# Rubik's Coach

Appli web hors ligne pour apprendre à résoudre le Rubik's cube 3x3.

- Lecture des 6 faces en direct par la caméra, sans prendre de photo
- Aide quand on bloque : indice, pas à pas avec la méthode débutant en 7 étapes, ou solution rapide (algorithme de Kociemba)
- Entraînement : mélanges guidés par niveau, à défaire puis refaire
- Fonctionne sans réseau une fois installée sur l'écran d'accueil

Aucune donnée ne quitte le téléphone. Aucun compte, aucune publicité.

## Installer sur iPhone

1. Ouvrir l'adresse de l'appli dans Safari
2. Bouton Partager, puis « Sur l'écran d'accueil »
3. Ouvrir l'appli une fois avec du réseau, jusqu'au message « Prête à fonctionner hors ligne »

## Technique

HTML, CSS et JavaScript sans étape de compilation. La solution rapide utilise la bibliothèque [cubejs](https://github.com/ldez/cubejs) (licence MIT, voir `js/cubejs-LICENSE.txt`).
