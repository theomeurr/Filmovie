# Filmovie

Application web (PWA) pour suivre une collection de DVD, Blu-ray et 4K : films uniques et coffrets,
liste d'envies, détails d'édition, notes et statistiques. Présentée en liste de fiches.

## Lancer en local

```bash
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000. Aucune compilation ni dépendance à installer.

## Mettre en ligne

GitHub Pages : dans le dépôt, *Settings → Pages → Build and deployment*, choisir
*Deploy from a branch*, la branche par défaut et le dossier `/ (root)`, puis *Save*.
L'app est alors servie sur https://theomeurr.github.io/Filmovie/. Chaque push sur cette branche
la met à jour.

- iPhone : Safari → Partager → « Sur l'écran d'accueil »
- Android : Chrome → menu → « Installer l'application »

## App iPhone

Le projet Xcode est dans `ios/App/App.xcodeproj` (Capacitor 8, sans Node à installer). À chaque
compilation, il recopie les fichiers web de la racine : une seule version du code pour le site et l'app.
Le scanner et le partage de la sauvegarde sont natifs (`ios/App/App/*.swift`, appelés par `js/native.js`).

Dans Xcode : *Signing & Capabilities* → choisir son équipe, puis un simulateur ou son iPhone, puis ▶.
Le simulateur n'a pas de caméra : le scan se teste sur un vrai iPhone.

## Affiches

Dans les réglages (⚙), coller une clé API gratuite de [TMDB](https://www.themoviedb.org/settings/api).
Sans clé, les fiches se saisissent à la main avec une photo de la jaquette.

## Données

Tout reste sur l'appareil (IndexedDB). Penser à exporter une sauvegarde depuis les réglages.

## Code-barres

Un code inconnu ouvre directement l'ajout : on tape le titre, on choisit l'affiche et le format.
Un code connu renvoie à la fiche. Le film n'est pas identifié à partir du code seul.

Après une modification des fichiers, changer `VERSION` dans `sw.js`.

This product uses the TMDB API but is not endorsed or certified by TMDB.
