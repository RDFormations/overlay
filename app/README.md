# Overlay CS2 + régie OBS / Streamlabs + relais Nightbot

Une seule appli locale (Node.js, aucune dépendance à installer) qui fait :

- **l'overlay** (Browser Source 1920×1080, fond transparent) : cadre cam, rail Premier ou Faceit, K/D/A, toast de fin de round, tableau de fin de map, carte menu, chat Twitch, pronos et votes du chat ;
- **le panneau `control.html`** : mode, compte, session Faceit, saisies manuelles, modération des questions et défis, message test ;
- **la régie** : change la scène dans OBS et/ou Streamlabs selon la fenêtre au premier plan et l'état de CS2. Tout est coupable ;
- **le relais Nightbot** : `/nightbot/*` en texte brut, sur un port à part qu'on expose en HTTPS.

Sources utilisées, et seulement elles : GSI de CS2, API Faceit Data v4, API publique Leetify v3, fichiers de config CS2 sur le disque, saisies du streamer, chat Twitch (lecture seule, anonyme). Pas de lecture mémoire, pas d'OCR, pas de HUD recréé : le vrai HUD de CS2 reste à l'écran.

## Essayer tout de suite (sans CS2, sans clé)

```
cd app
npm run demo
```

Ouvre http://127.0.0.1:4177/control.html. Le bandeau « Démo » enchaîne les états : Premier, Faceit, freezetime, kill, round à 3 kills, spectate, mauvais compte, fin de map, menu. L'aperçu sur une capture : http://127.0.0.1:4177/preview.html (mets ta capture 1920×1080 dans `public/preview-bg.jpg`). En démo, toutes les valeurs sont **fictives (exemple)**.

## Installation

**Sous Windows, utilise `Installer.bat` à la racine du projet : voir le [README principal](../README.md#installer-sur-windows-10-minutes).** Il fait les étapes ci-dessous tout seul. Ce qui suit, c'est l'installation à la main.

1. **Node.js 22 ou plus** (nodejs.org). Rien d'autre à installer.
2. Copie `config.example.json` en `config.json` et remplis-le :
   - `gsiToken` : une phrase au hasard, la même que dans le fichier GSI ;
   - `faceitApiKey` : clé « Server side » sur developers.faceit.com ;
   - `leetifyApiKey` : clé de l'API publique Leetify ;
   - `twitchChannel` : ton pseudo Twitch, en minuscules ;
   - `streamerName` : le nom affiché sur le cadre cam ;
   - `cs2CfgDir` : `C:/Program Files (x86)/Steam/userdata/<ton id>/730/local/cfg` ;
   - `obs.password` et `streamlabs.token` : seulement si tu actives la régie (plus bas).
   `config.json` reste sur ton PC. Il n'est jamais envoyé à l'overlay, au chat ou à Nightbot.
3. **GSI** : copie `cs2/gamestate_integration_overlay.cfg` dans
   `Steam/steamapps/common/Counter-Strike Global Offensive/game/csgo/cfg/`, mets le même token que `gsiToken`, relance CS2.
4. Lance `npm start` dans le dossier `app`.
5. Dans `control.html` → **Comptes** : nom, Steam64 (17 chiffres) et pseudo Faceit de chaque compte.
6. Dans `control.html` → **Saisies manuelles** : DPI, « 4:3 stretched » ou « 16:9 native », code crosshair si tu veux le partager.
7. Dans CS2, tape `host_writeconfig` une fois dans la console : ça écrit tes réglages sur le disque pour !crosshair, !sens, !res.

### Dans Streamlabs ou OBS

- Source **Navigateur** : `http://127.0.0.1:4177/overlay.html`, 1920×1080, au-dessus de la capture du jeu.
- **Webcam** : place-la sous le trou du cadre, x 24, y 600, 312×186.
- Pour une cam plus grande au menu, crée une scène menu avec une 2ᵉ source navigateur `overlay.html?bigcam=1` et la webcam en x 24, y 712, 448×252. Sinon, le cadre ne bouge pas.

## Transparence pendant que tu joues

Quand un round est en cours et que tu es en vie, le rail de stats, le chat et le cadre cam passent en semi-transparent pour laisser voir le jeu. Ils redeviennent pleins au freezetime, en fin de round, à ta mort (spectate), en fin de map et au menu. Dans le panneau : case « Transparence pendant que je joue » et curseur d'opacité (15 à 100 %, 50 % par défaut). Le HUD de CS2 n'est jamais touché.

## Régie (OBS et/ou Streamlabs)

Crée les scènes que tu veux. Par défaut, les noms sont `Jeu`, `Fin de map` (copie de `Jeu` : même capture du jeu), `Bureau` (fenêtre en grand), `Privé` et `BRB`. Tu changes ces noms dans le tableau des règles : une colonne par logiciel, et une case vide veut dire « ne touche pas à ce logiciel ».

- **OBS** : Outils → Paramètres du serveur WebSocket → activer, mot de passe → `obs.password`.
- **Streamlabs Desktop** : Paramètres → Contrôle à distance → afficher les détails → copier le jeton → `streamlabs.token`.

Dans `control.html` :

- **Régie automatique** : interrupteur général. Ctrl+Alt+R marche quand la page a le focus.
- **Pause 15 min** : l'auto repart toute seule après.
- **Piloter OBS / Piloter Streamlabs** : chaque logiciel se coupe séparément, les deux peuvent marcher ensemble.
- **Chaque règle** a son interrupteur. BRB est coupé par défaut.
- **Reprise en main** : si tu changes de scène toi-même, ou si tu cliques une scène dans le panneau, l'auto se met en pause. Le bouton « Reprendre l'auto » la relance.
- **Choix des apps** : seules les apps de la liste « montrées en grand » passent en scène Bureau. Toute app inconnue va en Privé. OBS et Streamlabs sont ignorés : passer dessus ne change rien.
- **Anti-rebond** : chaque règle a un délai. Un alt-tab rapide ne change pas la scène.

La détection de la fenêtre au premier plan marche **sous Windows seulement**. Elle passe par un PowerShell lancé en tâche de fond, sans module natif. Le champ « Simuler une fenêtre » sert à tester sans changer de fenêtre.

## Nightbot

Nightbot tourne dans le cloud et ne voit pas ton PC. Le port **4178** ne sert que `/nightbot/*`, rien d'autre : c'est lui qu'on expose en HTTPS.

L'appli lance elle-même le tunnel Cloudflare si `config.json` contient `"tunnel": { "mode": "fixe", "token": "…", "url": "https://nightbot.ton-domaine.fr" }` ou `"mode": "rapide"`. `Installer.bat` remplit tout ça : voir le [README principal](../README.md#nightbot--mettre-les-commandes-en-ligne). À la main, avec Cloudflare Tunnel :

- test rapide, avec une adresse qui change à chaque lancement : `cloudflared tunnel --url http://127.0.0.1:4178` ;
- adresse fixe : un tunnel nommé sur ton domaine, voir la doc Cloudflare « Create a locally-managed tunnel ».

Colle ensuite l'adresse dans `control.html` → **Commandes Nightbot**. Le bouton « Copier » de chaque commande donne le `!addcom` prêt à coller dans ton chat. Les votes (`!w`, `!l`, `!0`…`!3`, `!mvp`, `!vote`) ne doivent **pas** être créés dans Nightbot : l'overlay les lit directement dans le chat.

## Jeux du chat

| Commande | Quand | Ce qui se passe |
|---|---|---|
| `!w` / `!l` | warmup → fin du 1er freezetime | prono de map, résultat en fin de map, +1 point si juste |
| `!0` `!1` `!2` `!3` | freezetime | prono de kills du round, réponse à la fin du round |
| `!mvp pseudo` | 30 s après le tableau | vote MVP parmi les joueurs du tableau |
| `!vote map` | quand tu l'ouvres dans le panneau | conseil de map sur ton map pool |
| `!q question` / `!defi idée` | n'importe quand | file d'attente, rien ne s'affiche sans validation dans le panneau |
| `!crosshair` `!form` `!last` `!session` `!top` `!scoreboard` | hors round live | module 8 s (tableau : 12 s), avec un cooldown |
| `!duel pseudo w` ou `l` + mise | avant la prochaine map | l'autre répond `!accepte` ou `!refuse`, le perdant donne sa mise |
| 4K / ace | fin du round | pluie des emotes postées dans le chat |

Rien ne s'affiche pendant un round live, sauf le chiffre de kills.

## Fichiers

```
src/server.js        HTTP 4177 (overlay, control, GSI, SSE) + 4178 (Nightbot)
src/hub.js           relie tout et construit state.json
src/gsi.js           état du streamer depuis GSI
src/leetify.js       API Leetify v3 → Premier, scoreboard
src/faceit.js        API Faceit v4 → ELO, session, scoreboard
src/cs2config.js     lecture des fichiers cfg de CS2
src/twitch.js        chat Twitch en lecture seule
src/chatgames.js     pronos, votes, questions, défis, modules à la demande
src/regie/*          fenêtre au premier plan, OBS, Streamlabs, règles
src/rewards.js       récompenses en points de chaîne (création, demandes, remboursement)
src/spotify-api.js   compte Spotify (PKCE) : recherche et file d'attente
src/duels.js         duels de pronos
src/loyalty.js       badges de fidélité
src/moments.js       fiche de map, série, records du live
src/phone.js         page Live sur téléphone : port 4179, réseau local, code d'accès, actions limitées
shared/options.js    réglages simples : type, valeur de départ, limites
src/tunnel.js        lance cloudflared pour mettre le port Nightbot en ligne
src/main.js          point d'entrée : relance le serveur après « Enregistrer »
src/setup.js         page Configuration : config.json sans renvoyer les secrets, détection CS2
src/regie/streamlabs-setup.js   crée les scènes Streamlabs (nouvelle / compléter / écraser)
src/regie/streamlabs-backup.js  sauvegarde et restauration des scènes Streamlabs
public/setup.*       page Configuration
public/chatpanel.*   chat en direct (onglet du panneau, chat.html)
src/update.js        mise à jour depuis GitHub sans toucher config.json ni data/
src/system.js        démarrage avec Windows, raccourci Bureau
tools/windows/       script d'installation Windows (lancé par Installer.bat)
shared/nightbot.js   réponses Nightbot (< 400 caractères)
public/*             overlay.html, control.html, preview.html, polices Barlow (OFL)
data/settings.json   tes réglages (créé tout seul, pas versionné)
```

Tests : `npm test`.

## À vérifier en vrai

Cette appli a été testée en démo et avec des tests automatiques. Il reste à essayer chez toi, sur ton PC, avec tes clés :

- les récompenses Twitch, la file d'attente Spotify et la page sur un vrai téléphone (testées avec de fausses réponses, ou dans un navigateur sur le même PC) ;
- les appels réels à Faceit et Leetify ;
- le pilotage de Streamlabs Desktop ;
- le pilotage d'OBS ;
- la détection de fenêtre sous Windows ;
- `Installer.bat` sur un vrai Windows (testé : syntaxe PowerShell et écriture de config.json, pas le registre Steam ni winget) ;
- le tunnel Cloudflare réel (testé avec un faux cloudflared qui imite sa sortie) ;
- la création des scènes dans un vrai Streamlabs : testée avec un faux Streamlabs qui imite l'API (noms de méthodes et réglages des sources à confirmer sur ta version, en particulier la création de collection et la capture de jeu `cs2.exe`) ;
- la restauration d'une sauvegarde Streamlabs sur un vrai Windows (`%APPDATA%\slobs-client\SceneCollections`).
