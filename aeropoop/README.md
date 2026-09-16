# AéroCaCa 💩

Application web mobile (PWA) qui te permet d'enregistrer, pour chaque aéroport du monde, que tu y as fait caca.

## Fonctionnalités

- **Ajouter** : recherche un aéroport (nom, ville, pays ou code IATA parmi ~200 aéroports internationaux), note la qualité de la mission (1 à 5 💩), la date et un commentaire optionnel.
- **Historique** : liste de tous tes dépôts, filtrable, avec suppression.
- **Stats** : nombre total de dépôts, aéroports/pays/continents conquis, rang mondial humoristique, top des aéroports les plus visités.
- **Aéroports** : liste complète des aéroports avec un badge indiquant le nombre de dépôts effectués.

## Techs

- HTML / CSS / JavaScript vanilla, aucune dépendance.
- Stockage local (`localStorage`) : toutes les données restent sur l'appareil.
- PWA installable ("Ajouter à l'écran d'accueil") avec fonctionnement hors-ligne via un service worker.

## Utiliser l'app

Ouvre `index.html` via un serveur HTTP local (nécessaire pour que le service worker fonctionne), par exemple :

```bash
cd aeropoop
python3 -m http.server 8080
```

Puis ouvre `http://localhost:8080` sur ton téléphone (même réseau Wi-Fi) ou déploie le dossier sur n'importe quel hébergeur statique (GitHub Pages, Netlify, Vercel...). Sur mobile, utilise "Ajouter à l'écran d'accueil" pour l'installer comme une vraie appli.
