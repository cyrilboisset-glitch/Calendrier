# Calendrier congés 2026–2035

Calendrier de congés (cycle matin / après-midi), en page web et en appli Android.
Charte couleur reprise de GOATout (noir chaud, or, cuivre ; thème clair crème).

- `www/index.html` : l'appli (fonctionne aussi seule dans un navigateur).
- `android/` : appli Android (WebView) qui embarque `www/`.
- `.github/workflows/apk.yml` : compile l'APK à chaque modification et le publie dans **Releases**.
- `reference/` : la version 1 d'origine (HTML).
- `tests/regles.test.cjs` : tests des règles (`node tests/regles.test.cjs`, Playwright).

## Installer l'APK
1. Sur le téléphone, ouvrir la page **Releases** du dépôt et télécharger `calendrier-conges.apk`.
2. L'ouvrir et autoriser « installer des applis inconnues » pour le navigateur si Android le demande.

## Jours restants
La barre du haut (toujours visible) affiche le total des jours restants de l'année choisie, puis le reste de chaque type (CPP, CP5, CSUP…). Un reste négatif est en rouge. Toucher ce résumé ouvre le détail des soldes.

## Demi-poste
Quantité **Demi-poste** → choisir **Début de poste** ou **Fin de poste**. Sur le calendrier, le demi-poste est en vert comme un congé ; la moitié haute de la case est remplie pour un début de poste, la moitié basse pour une fin (mention « Début » / « Fin »).

## Arrêt maladie
- Sélectionner le jour ou la période (début puis fin), puis **🤒 Arrêt maladie** : les jours passent en rouge. Tous les jours comptent, repos compris.
- Si des congés étaient posés sur ces jours, l'appli propose de les retirer pour les recréditer.
- **Retirer l'arrêt maladie** (même fenêtre) enlève l'arrêt des jours sélectionnés.
- Dans la barre du haut, toujours visibles : **Sans arrêt depuis N j** (jours écoulés depuis le dernier jour d'arrêt ; « En arrêt · jour N » pendant un arrêt) et **Arrêt AAAA : N j** (jours d'arrêt de l'année choisie).

## Widget (appli Android)
Ajouter : appui long sur l'écran d'accueil → **Widgets** → **Congés**. Le widget occupe 4 colonnes sur 2 lignes.
- Ligne 1 : congés, fériés chômés et arrêts des 4 prochaines semaines, avec le bouton **micro**.
- Ligne 2 : rendez-vous des 4 prochaines semaines, avec le bouton **Mise à jour**.
- Toucher le texte ouvre l'appli. Après une installation, ouvrir l'appli une fois pour remplir le widget.

## Dictée
Le micro (appli ou widget) comprend les rendez-vous (« rendez-vous dentiste mardi à 14 h 30 ») et les congés (« congé CPP du 3 au 7 février », « demi-poste CSUP fin de poste le 12 janvier », « arrêt maladie demain »). La saisie est pré-remplie ; rien n'est enregistré avant validation.

## Mise à jour sans perte
Bouton **Mise à jour** (widget, ou section « Sauvegarde et mise à jour ») : l'appli écrit d'abord la copie de secours puis ouvre la page de la dernière version. Installer l'APK **par-dessus** l'appli, sans la désinstaller.

## Sauvegarde automatique
- Chaque modification est enregistrée automatiquement dans l'appli (plus besoin d'appuyer sur **Sauvegarder**).
- L'appli Android écrit en plus une **copie de secours** dans `Téléchargements/Calendrier congés/calendrier_conges_sauvegarde_auto.json`, quelques secondes après chaque modification et dès qu'on quitte l'appli. Ce fichier reste sur le téléphone même si l'appli est désinstallée.
- **Choisir le dossier** : section **Sauvegarde** du panneau (appli Android) → **Choisir le dossier de sauvegarde** (sélecteur de dossier d'Android ; le choix est gardé). **Revenir au dossier par défaut** remet `Téléchargements/Calendrier congés`. La section indique le dossier et l'heure de la dernière copie.
- Pour la reprendre (réinstallation, nouveau téléphone après avoir copié le fichier) : bouton **Importer** → dossier de sauvegarde.
- Un calendrier vide (après **Reset** par exemple) n'écrase jamais la copie de secours.
- Android 8 et 9 : l'appli demande une fois l'autorisation d'accéder aux fichiers.

## Reprendre les données de la version 1
1. Dans l'ancienne page HTML : bouton **Exporter** → fichier `.json`.
2. Dans l'appli : bouton **Importer** → choisir ce fichier.

## Règles
- Cycle : semaine du 29/12/2025 = matin (lun-jeu), semaine suivante = après-midi (lun-ven) ; 1er janvier et 31 décembre en repos.
- Soldes de départ : CPP 19, CP5 4, CSUP 4,5, CFE 0,5, CFR 1, CAN 3, CETC 5,03 (2026).
- CET : en fin d'année, les restes de CSUP, CFE, CFR, CAN et CETC sont versés au CETC de l'année suivante (CPP, CP5 et RECUP n'alimentent pas le CET). Recalculé à chaque modification.
- Fractionnement : 1 CFR dès janvier ; un 2e au 1er novembre si au moins 4,5 CPP sont posés entre le 1er janvier et le 30 avril. Il ne peut pas être posé avant novembre.
- Fériés : 2 chômés maximum ; « + RECUP » sur un férié travaillé donne 1 RECUP, à poser un jour seul, après le férié, dans la même année.
- Un seul congé par an sur un jour férié, obligatoirement un CPP (pas sur un férié marqué « + RECUP » ou « Chômé »).

La clé de signature (`android/app/calendrier.keystore`) est dans le dépôt pour que chaque mise à jour s'installe par-dessus la précédente.
