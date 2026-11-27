# Bomber Game

Clone de Bomberman jouable au clavier (et au tactile), 100 % front : HTML5 canvas + JavaScript vanilla (modules ES6).
Aucune dépendance, aucun backend, aucun asset externe : tous les sprites sont dessinés par code.

## Lancer le jeu

Les modules ES6 sont bloqués par les navigateurs en `file://`, il faut donc un petit serveur local.

**Option 1 — Python (recommandé)**
```
cd bomber-game
python serve.py
```
puis ouvrir <http://localhost:8000> (page d'accueil = landing ; le jeu est sur <http://localhost:8000/game.html>). Port au choix : `python serve.py 8080`).
`serve.py` est préférable à `python -m http.server`, qui sert parfois les `.js` en `text/plain` sous Windows.

**Option 2 — XAMPP** : démarrer Apache, puis ouvrir <http://localhost/bomber-game/>.

**Option 3 — Node** : `npx serve .`

## Landing page

La landing est la **page d'accueil** (`index.html` à la racine). Le bouton **JOUER** mène au jeu (`game.html`).
La landing présente les héros (animés, brillance selon la rareté), les coffres avec leurs probabilités, un aperçu et le formulaire.
Fichiers : `index.html` (racine), `landing/landing.css`, `landing/landing.js` (réutilise la palette et les sprites du jeu).

### Landing « gaming premium »
- **Hero** : accroche courte (« Pose des bombes. Domine l'arène. »), un seul gros bouton **JOUER** (accent néon), et à droite une **borne** qui montre le **vrai jeu** joué par des **bots** en boucle (`landing/demo.js`) : ils fuient les explosions, posent des bombes là où c'est utile, ramassent les power-ups, enchaînent les niveaux (un décor différent à chaque fois) puis recommencent. Sans son. Le halo de la borne prend la couleur du décor en cours.
- **Pourquoi jouer** : 3 points forts visuels (power-ups, héros, défis) — plus de tableaux de stats. **Héros** : carrousel (flèches, glisser, ou défilement au doigt) avec rareté lisible et phrase d'accroche au survol. **Appel final**, puis **formulaire compact** et pied de page.
- **Typographie** (polices libres Google Fonts, SIL OFL) : *Bebas Neue* pour les titres, *Inter* pour le texte, *Press Start 2P* seulement pour le logo et les badges. Sans connexion, polices de secours.
- **Animations** : apparitions courtes au scroll, survols soignés (boutons, cartes), inclinaison légère de la borne à la souris, explosion plein écran au clic sur **JOUER** (puis ouverture de `game.html`).
- **Son** (`landing/sound.js`, généré par code) : musique d'ambiance douce + petits sons ; ne démarre qu'après la première interaction ; bouton 🔊/🔇 mémorisé.
- **Légèreté** : démo à 30 images/s et moins de particules sur appareil lent ou mobile (détection automatique), animations arrêtées hors écran. Avec « réduire les animations » : démo en image fixe, pas d'explosion ni de mouvement.
- Fichiers : `index.html`, `landing/landing.css`, `landing/landing.js`, `landing/demo.js`, `landing/fx.js`, `landing/sound.js`.

### Images de fond de la landing
Quatre illustrations (dans `assets/`, versions optimisées : ~580 Ko au total au lieu de ~9 Mo) :
- `hero-bg.jpg` : fond du **hero**, calé à droite, avec parallaxe lent au scroll et un voile sombre à gauche pour la lisibilité du texte ;
- `page-bg.jpg` : **fond de page** fixe, très discret (opacité ~16 %, voile sombre) ;
- `gameplay.jpg` : illustration encadrée dans « Pourquoi jouer » (`<img loading="lazy">`) ;
- `cta-bg.jpg` : fond de l'**appel final**, avec voile sombre centré sur le texte.
Versions légères `hero-bg-sm.jpg` et `cta-bg-sm.jpg` sur mobile. Le fond de page et l'appel final ne se chargent qu'après le chargement de la page / à l'approche de la section. Si une image ne charge pas, un dégradé sombre prend le relais. Les originaux (`*.jpg.jpg`) restent dans `assets/` mais sont ignorés par git (`.gitignore`).

### Où vont les données du formulaire
Le mode se règle dans `FORM_CONFIG.mode` en haut de `landing/landing.js` :

| Mode | Où sont les données | Installation |
|---|---|---|
| `'local'` (défaut) | `localStorage` du navigateur du visiteur, clé `bomber-game.contacts.v1` (visible dans DevTools > Application). **Local à ce navigateur** : toi seul ne les verras pas depuis un autre poste | aucune |
| `'formspree'` | Reçues par email / tableau de bord Formspree | créer un formulaire gratuit sur formspree.io, coller l'URL dans `formspreeUrl` |
| `'php'` | Table MySQL `contacts` (id, pseudo, email, message, created_at) | XAMPP : importer `landing/schema.sql` dans phpMyAdmin, mettre `mode: 'php'`, ouvrir `http://localhost/bomber-game/`. Le code est dans `landing/contact.php` (PDO, requêtes préparées) |

Pour lire les données du mode local : console du navigateur, `JSON.parse(localStorage.getItem('bomber-game.contacts.v1'))`.

## En ligne : Supabase, dashboard admin, mise en ligne

### Mise en place (une seule fois)
1. **Créer les tables** : ouvre ton projet Supabase → **SQL Editor** → *New query* → colle tout le contenu de `supabase/schema.sql` → **Run**. Le script peut être relancé sans danger.
2. **Identifiants** : ils sont dans un seul fichier, `config.js` (URL Supabase, clé publishable, code admin). Change `ADMIN_CODE` avant de partager le site.
3. Lance le jeu (`python serve.py`) : le badge en haut à droite du menu doit afficher **En ligne**.

### Ce qui est enregistré dans Supabase
| Action dans le jeu | Table |
|---|---|
| Inscription / connexion (pseudo + email) | `joueurs` |
| Fin de partie (score, niveau, durée) | `scores` |
| Classement top 10 (écran CLASSEMENT) | lu dans `scores` |
| Pièces, héros équipé, stats, préférences | `profils` |
| Héros débloqués | `joueur_heros` |
| Catalogue des héros (+ stats en JSON) | `heros` |

Le `localStorage` sert de cache : si Supabase est injoignable, le jeu **continue en mode hors-ligne** (badge rouge + message), garde tout en local et renvoie les données dès que la connexion revient. Le classement affiche alors les scores locaux.

### Dashboard admin
Ouvre `dashboard.html` (lien « Dashboard admin » en bas du menu) et entre le code `ADMIN_CODE`. Un tableau par table, des compteurs, **MODIFIER** (édition inline), **SUPPRIMER** (avec confirmation), **+ AJOUTER**. Chaque action écrit dans Supabase puis recharge le tableau ; l'affichage se met à jour tout seul (Realtime, sinon toutes les 15 s). Supprimer un joueur supprime aussi ses scores, son profil et ses héros. Les colonnes JSON (`stats`, `preferences`) s'éditent en JSON.

### Mettre le site en ligne gratuitement (Netlify)
1. Crée un compte gratuit sur <https://app.netlify.com> (tu peux te connecter avec Google ou GitHub).
2. Ouvre <https://app.netlify.com/drop>.
3. **Glisse-dépose le dossier `bomber-game`** (le dossier lui-même, celui qui contient `index.html` = la landing) dans la zone indiquée.
4. Au bout de quelques secondes Netlify affiche un lien public du type `https://nom-aleatoire.netlify.app`. Envoie-le à ton prof : le jeu est sur `/`, le dashboard sur `/dashboard.html`.
5. (Optionnel) *Site configuration → Change site name* pour un lien plus lisible. Pour mettre à jour : *Deploys → Drag and drop* le dossier de nouveau.

Le site en ligne parle au **même** Supabase que ton ordinateur (l'adresse est dans `config.js`, aucun `localhost`) : un joueur créé par ton prof, ses scores, ses pièces apparaissent donc dans ton dashboard. Les fichiers PHP (`api/`, `landing/contact.php`) ne sont pas exécutés par Netlify ; ils ne servent à rien en ligne.

### Sécurité : à savoir
- La clé *publishable* est faite pour être publique, mais **RLS est désactivé** (démo) : toute personne qui ouvre le code du site peut lire, modifier ou supprimer les tables, **emails compris**. Ne fais pas jouer de vraies personnes avec leur vraie adresse, et vois en bas de `supabase/schema.sql` comment activer RLS.
- Le code admin est écrit dans `config.js`, donc lisible par n'importe quel visiteur : c'est une barrière de démonstration, pas une protection.
- Il n'y a pas de mot de passe : un joueur se connecte avec pseudo + email.

## Maps, missions et challenges

### Thèmes visuels des maps
5 décors qui se succèdent niveau après niveau : **Forêt → Donjon → Glace → Usine → Volcan** (puis on recommence). Chaque thème a sa palette (`js/themes.js`), ses textures (`assets/tiles.js`) et ses particules d'ambiance (`js/ambience.js`) : lucioles, poussière, flocons, étincelles, braises.
Le sol, les murs et les blocs existent en plusieurs variantes (fissures, mousse, rivets, neige...) choisies par position pour ne pas se répéter. Pour rester lisible : sol sombre et peu saturé, murs durs froids, blocs destructibles chauds et fissurés, particules petites et **dessinées sous** les bombes, flammes et personnages.

### Missions (menu → MISSIONS)
- **Campagne** (10 missions, dans l'ordre : la suivante démarre quand la précédente est terminée) : détruire des blocs, tuer 10 ennemis sans mourir, finir un niveau en moins de 60 s, ouvrir 3 coffres, finir un niveau avec un héros légendaire...
- **Défis du jour** : 3 missions tirées au sort chaque jour (même tirage toute la journée), renouvelées à minuit.
- Chaque mission a un titre, une description, un objectif chiffré, une barre de progression et une récompense (pièces et/ou héros). La progression est suivie automatiquement pendant les parties ; un message s'affiche à l'accomplissement, puis tu cliques sur **RÉCLAMER**. Un héros déjà possédé est converti en pièces. Un badge rouge sur le bouton du menu indique les récompenses à réclamer.
- Stockage : profil local (`localStorage`) **et** table `joueur_missions` dans Supabase ; sans connexion, tout reste en local et se synchronise plus tard (fusion sans perte : plus grande progression, « réclamée » si l'un des deux l'est).
- Le catalogue est dans `js/missions-data.js` ; ajouter une mission = ajouter une ligne dans `MISSIONS`.

### Challenges (menu → CHALLENGES)
Les règles s'affichent avant le lancement. Chaque challenge a sa map, son décor, ses vies et sa récompense.

| Challenge | Règle | Récompense bonus |
|---|---|---|
| **Time Attack** | Tout tuer et atteindre la sortie en 100 s, 1 seule vie | 60 + 2 par seconde restante |
| **Survie** | Vagues d'ennemis de plus en plus nombreuses dans une arène, 1 vie, pas de sortie | 20 par vague + 1 par 20 s tenues |
| **Labyrinthe** | Map 21×17 dense (couloirs, murs durs, blocs), sortie très cachée, 7 min | 150 + 1 par 5 s restantes |
| **Boss** | Monstre à 8 PV (6 en facile, 10 en difficile) : poursuite, arrêt clignotant puis **charge**, plus rapide quand il est blessé | 250 + 1 par 3 s restantes |
| **Map piégée** | Téléporteurs (paires), boue (vitesse ÷ 2), plaques qui clignotent puis explosent | 120 + 1 par 5 s restantes |

À la fin, un écran de résultat montre le score et les pièces gagnées (pièces de score + bonus du défi). Les scores des challenges sont enregistrés dans `scores` avec leur `mode` mais **n'apparaissent pas** dans le classement classique. Le meilleur résultat de chaque challenge est affiché dans la fenêtre CHALLENGES.

### Base de données : SQL à exécuter
Dans Supabase → SQL Editor, exécute **`supabase/update_missions_challenges.sql`** (rejouable, ne supprime rien) : il ajoute la colonne `scores.mode` et les tables `missions` (catalogue, pré-rempli) et `joueur_missions`, RLS désactivé comme le reste. Pour une installation neuve, `supabase/schema.sql` contient déjà tout.
Tant que ce script n'est pas exécuté, le jeu fonctionne quand même : missions en local, scores enregistrés sans `mode`. Le dashboard affiche les deux nouvelles tables.

### Fichiers ajoutés
`js/themes.js`, `js/mapstyle.js`, `js/ambience.js`, `assets/tiles.js` (décor) · `js/challenges.js`, `js/challenges-ui.js` (modes) · `js/missions-data.js`, `js/missions.js`, `js/missions-ui.js` (missions).

## Héros, pièces et coffres (style fantasy)

Tout est **virtuel** : pas de cryptomonnaie, pas de NFT, aucun argent réel. Il faut être connecté (voir plus bas) pour gagner des pièces et posséder des héros.

### Gagner des pièces
À la fin de chaque partie (game over ou « Quitter » depuis la pause), tu gagnes :
**1 pièce par 50 points de score + 3 par ennemi éliminé + 40 par niveau terminé.** Le HUD affiche les pièces gagnées pendant la partie en cours (+N).

### Ouvrir des coffres
Menu → **HÉROS & COFFRES** → onglet **COFFRES**.

| Coffre | Prix | Commun | Rare | Épique | Légendaire |
|---|---|---|---|---|---|
| Bronze | 100 | 70 % | 25 % | 5 % | 0 % |
| Argent | 300 | 35 % | 45 % | 17 % | 3 % |
| Or | 800 | 10 % | 40 % | 35 % | 15 % |

L'ouverture est animée (le coffre tremble, s'illumine, s'ouvre, le héros jaillit avec un effet propre à sa rareté). Un **doublon** est converti en pièces (commun 30, rare 80, épique 200, légendaire 500). Le résultat est enregistré avant l'animation : fermer la fenêtre ne fait rien perdre.

### Les 11 héros
Chaque héros change **vraiment** le jeu : bombes de départ, portée de départ, vitesse et **points de vie** (1 à 3 coups encaissés par vie avant de la perdre, avec 1,4 s d'invincibilité entre deux coups). Plus la rareté est haute, meilleures sont les stats.

| Rareté | Héros |
|---|---|
| Commun | Recrue (offerte), Éclaireur, Mineur, Novice |
| Rare | Chevalier, Pyromane, Rôdeuse |
| Épique | Mage, Lame d'ombre |
| Légendaire | Dragon, Roi des Flammes |

Choisis ton héros dans le menu (flèches ‹ › à côté de JOUER) ou dans **COLLECTION** (les héros non débloqués sont grisés). Ton pseudo s'affiche au-dessus du héros ; les héros rares ont une aura colorée en jeu. Les stats et le catalogue sont dans `js/heroes.js` (une seule source, partagée avec la landing).

### Stockage
Tout est dans le `localStorage`, lié au profil connecté : pièces, héros possédés, héros équipé, stats (dans `bomber-game.profiles.v1`). **Réinitialiser les stats ne retire ni pièces ni héros.**

### MySQL (préparé, désactivé)
`api/joueurs.sql` contient les tables `joueurs` (avec pièces et héros équipé), `heros` (catalogue pré-rempli) et `joueur_heros`. `api/joueurs.php` contient, en commentaire, les actions `open_chest` (transaction, verrou anti double-dépense) et `set_hero`. Activation : voir l'en-tête de `api/joueurs.php` et le bas de `js/profile.js`.

## Compte joueur et profil

Depuis le menu : **SE CONNECTER** (pseudo + email ; si le pseudo n'existe pas, le profil est créé). Une fois connecté, **MON PROFIL** apparaît dans le menu, dans le menu pause et dans le HUD (bouton au nom du joueur : il met la partie en pause).

| Section | Contenu |
|---|---|
| Identité | pseudo (2-15 car., affiché au-dessus du personnage), email, pays, bio (120 car.) ; le héros équipé se choisit dans « Héros & coffres » |
| Préférences | touches (flèches / ZQSD / les deux), effets sonores, musique, volume, difficulté par défaut, thème (sombre / clair / néon) |
| Statistiques (lecture seule) | meilleur score, parties jouées, niveau max, ennemis éliminés, date d'inscription. Mises à jour à la fin de chaque partie |
| Compte | enregistrer, réinitialiser les stats, se déconnecter, supprimer le profil (avec confirmation) |

- Les modifications de pseudo, couleur, touches, son, thème s'appliquent dès l'enregistrement. La **difficulté** s'applique à la partie suivante : facile = 4 vies, ennemis plus lents, plus de temps ; difficile = 2 vies, ennemis plus rapides, moins de temps.
- Connecté, ton score est enregistré automatiquement au classement sous ton pseudo à la fin de la partie.
- **Stockage** : Supabase (voir plus haut) avec le `localStorage` du navigateur comme cache (`bomber-game.profiles.v1`, `bomber-game.session.v1`). Il n'y a pas de mot de passe.
- Le son (effets et musique) est synthétisé par code ; il démarre après le premier clic ou la première touche (règle des navigateurs).
- **Version MySQL préparée mais désactivée** : `api/joueurs.sql` (table `joueurs`) et `api/joueurs.php` (code commenté). Les instructions d'activation sont en tête de `api/joueurs.php` et en bas de `js/profile.js`.
- Fichiers Supabase : `config.js`, `js/supabase-client.js`, `js/cloud.js`, `js/dashboard.js`, `dashboard.html`, `supabase/schema.sql`.
- Nouveaux fichiers : `js/profile.js` (données), `js/profile-ui.js` (interface), `js/audio.js` (sons), `js/heroes.js` (héros, coffres, économie), `js/chests.js` (achat et tirage), `js/chest-anim.js` (animation), `js/heroes-ui.js` (collection et coffres).

## Contrôles

| Action | Touches |
|---|---|
| Se déplacer | Flèches ou **Z Q S D** (W A S D aussi) ; réglable dans le profil |
| Poser une bombe | **Espace** |
| Détonateur à distance | **E** |
| Pause | **P** ou **Échap** |
| Valider dans les menus | **Entrée** |

Sur mobile / tactile : croix directionnelle, bouton **BOMBE**, bouton **E** (détonateur) et **II** (pause) s'affichent automatiquement.

## Règles

- Grille 15×13 : murs incassables (bordure + damier) et blocs destructibles.
- Une bombe explose en croix après ~2,5 s, détruit les blocs et tue joueur et ennemis. Les bombes touchées explosent en chaîne.
- Objectif : tuer **tous les ennemis**, puis rejoindre la **sortie** cachée sous un bloc.
- 3 vies, score, chrono par niveau (une mort si le temps est écoulé). Les niveaux deviennent plus durs (plus de blocs, plus d'ennemis, plus rapides, moins de temps).
- Game over → saisie du pseudo → score enregistré dans `localStorage` → classement top 10.

## Power-ups (~15 % des blocs détruits)

| Icône | Nom | Effet |
|---|---|---|
| Bombe rouge | Bombe + | +1 bombe posable simultanément (max 8) |
| Flamme orange | Flamme + | +1 case de portée (max 8) |
| Chevron cyan | Vitesse + | Déplacement plus rapide |
| Télécommande violette | Détonateur | Les bombes attendent ; **E** les fait exploser (mèche de sécurité de 12 s). Perdu à la mort |
| Flèche verte | Traverse-bombes | Permet de marcher à travers les bombes. Perdu à la mort |
| Bouclier bleu | Bouclier | Invincibilité 8 s (bulle visible) |

Un power-up au sol peut être détruit par une explosion. L'état des power-ups est visible dans le HUD (les puces s'allument quand l'effet est actif).

## Ennemis

| Ennemi | Comportement | Points |
|---|---|---|
| Ballon rose | Lent, errance aléatoire | 100 |
| Chasseur rouge | Rapide, poursuit le joueur par BFS | 300 |
| Fantôme violet | Traverse les blocs destructibles, se rapproche du joueur | 500 |

## Structure

```
game.html             le jeu : page, HUD et écrans (menu, aide, classement, pause, game over)
serve.py              mini-serveur local
css/style.css         styles (couleurs injectées depuis la palette JS)
assets/sprites.js     sprites pixel-art générés par code (canvas)
js/constants.js       dimensions, états, réglages d'équilibrage et PALETTE (seule source de couleurs)
js/main.js            point d'entrée, boucle requestAnimationFrame, HUD, écrans
js/game.js            machine à états (MENU, INTRO, PLAYING, PAUSE, LEVEL_CLEAR, GAME_OVER) et règles
js/render.js          rendu canvas (effets : screen shake, flash, particules)
js/map.js             génération de niveau + déplacement avec collisions
js/player.js          joueur et statistiques
js/bomb.js            bombes, flammes, calcul de la croix d'explosion
js/enemy.js           ennemis et IA (aléatoire, BFS, traverseur)
js/powerup.js         définition et effets des power-ups
js/input.js           clavier + tactile
js/score.js           classement localStorage (clé `bomber-game.leaderboard.v1`)
```

Pour réinitialiser le classement : `localStorage.removeItem('bomber-game.leaderboard.v1')` dans la console du navigateur.
