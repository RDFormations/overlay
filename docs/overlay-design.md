# Overlay CS2 — directions, idées, Nightbot, JSON

Maquettes visuelles (canvas, 3 directions × 5 états + 12 idées) :
https://claude.ai/artifact/N5cFiU4dhKpiQPkBfPH8NR

Toutes les valeurs montrées sont **fictives (exemple)** : 18 420, 1 842 ELO, session 4-2, Leetify +4.6, crosshair, DPI, noms des joueurs. Aucune n'est la vraie config du streamer.

Le rating HLTV de l'ancienne maquette a été **retiré** : aucune source autorisée ne le fournit (Leetify public n'a pas de champ HLTV, Faceit non plus). On affiche le rating Leetify à la place.

### Règle de base : le HUD du vrai jeu reste à l'écran

L'overlay **ne remplace pas** le HUD CS2 et ne le recopie pas, même là où GSI donnerait de quoi le refaire (vie, armure, argent, munitions, score, timer, bombe). Le stream montre le jeu capturé tel quel. L'overlay ajoute seulement ce que le jeu n'affiche pas : CS rating, ELO, session, forme, Leetify, config, chat, cam.
- Dans les maquettes, le radar, le score, le killfeed, la vie et les munitions en gris sont **le vrai jeu**, dessiné en simplifié pour l'aperçu. Ce ne sont pas des modules de l'overlay.
- Aucun module ne s'affiche par-dessus ces zones (cadres rouges pointillés sur le canvas).
- Les seules données GSI affichées sont celles que le HUD ne montre pas en permanence : K/D/A du streamer (visible seulement avec Tab en jeu), multi-kill de fin de round, et le compte détecté.
- GSI sert surtout à **décider quand** l'overlay change d'état (live, menu, fin de map, spectate), pas à afficher des infos du jeu en double.

---

## 1. Direction recommandée — A « Ligne basse »

1. Une seule ligne en verre (38 px de haut), centrée en bas, entre vie/armure et argent/munitions. C'est la seule bande de l'écran que CS2 laisse vide pendant un round.
2. Cam 312×186 en bas à gauche (y 782), nom + compte au-dessus du cadre, jamais sur le visage.
3. Chat en bas à droite, 5 messages en bulles, au-dessus des munitions et sous le killfeed.
4. Haut de l'écran : rien. Radar, score et killfeed restent entièrement libres.
5. Premier = accent bleu glacier `#9CC8FF`, Faceit = orange `#FF8A3D`. Seuls le libellé, les points et les coins de la cam changent de couleur.
6. Pendant un round : la ligne ne bouge pas, rien ne s'anime. Les changements attendent `round.phase = over` ou `freezetime`.
7. Joueur mort (spectate) : la ligne passe à 45 % d'opacité, parce que CS2 met son panneau spectate en bas au centre.
8. Menu : la ligne devient une carte de pause (960 px, y 690), avec la cam plus grande (416×248).
9. Fin de map : scoreboard 12 s au centre bas, depuis Faceit ou Leetify. Seulement quand l'API a renvoyé le match.
10. Pourquoi A plutôt que B : B (proche de la maquette actuelle) reste sur un mur clair à droite, il lui faut un fond plus opaque. A est sur le sol, plus sombre, et cache moins.

---

## 2. Les 3 directions — 5 états chacune

Repères HUD CS2 (1920×1080) gardés libres dans les trois directions : radar 10–322 × 10–322, score 760–1160 × 4–80, killfeed x ≥ 1490 / y 66–276, vie x ≤ 430 / y ≥ 1000, argent+munitions x ≥ 1530 / y ≥ 952, viseur cercle de 160 px au centre.

Style commun : Geist (texte) et Geist Mono (chiffres, tabulaires), texte blanc, ombre `0 1px 2px rgba(0,0,0,.85), 0 0 12px rgba(0,0,0,.35)`, verre `rgba(14,16,20,.32)` + flou 14 px + liseré `rgba(255,255,255,.09)`. Entrée : 320 ms, montée de 10 px + fondu. Sortie : 200 ms, fondu. Désactivé avec `prefers-reduced-motion`.

### Direction A — Ligne basse (recommandée)

| État | Ce qui est à l'écran |
|---|---|
| **Premier en live** | Ligne centrée, bas 20 px, ~750×38 : `PREMIER · MAIN` (11 px, bleu) · `18 420 CS` (19 px mono) · 10 points de forme (7 px, W plein / L creux) · `10 dern. 7-3` · `Leetify +4.6` · séparateur · `K/D/A 14 / 9 / 3` (GSI). Cam 312×186 à x 24 y 782, nom au-dessus. Chat x 1500, w 396, bas à y 930. |
| **Faceit, session ouverte** | Même ligne : `FACEIT · LVL 8` (orange) · `1 842 ELO` · `Session 4-2` · `Depuis ouverture +52 ELO` · `K/D/A`. Coins de la cam en orange. |
| **Faceit, session fermée** | `FACEIT · LVL 8` · `1 842 ELO` · `Session fermée` à 55 % d'opacité · `K/D/A`. Pas de W-L affiché. |
| **Menu / entre deux games** | Pas de HUD. Cam 416×248 à x 24 y 744. Carte 960 px à x 480 y 690 : à gauche `PREMIER` + onglets `Main` / `Smurf`, `18 420` en 58 px, 10 pastilles W/L avec la lettre dedans, `10 dern. 7-3 · Leetify moy. +4.6`, pastille ambre « GSI voit le compte Smurf · overlay sur Main » si le compte ne correspond pas. À droite : 5 dernières Premier (résultat, map, score, Leetify). Chat en 17 px. |
| **Fin de map** | Ligne masquée. Scoreboard 900 px à x 510 y 540 : `PREMIER · FIN DE MAP` · `Mirage 13 – 9` · `Victoire`, source à droite (« Leetify · match traité »). 2 tableaux de 5 lignes : K, D, A, ADR, Leetify. Ligne du streamer en bleu. Barre de progression 2 px pour les 12 s. |

Ce qu'elle cache : une bande de 38 px en bas au centre (le panneau spectate de CS2 quand on est mort, d'où l'atténuation), la zone bas-gauche au-dessus de la vie (cam) et la zone bas-droite au-dessus des munitions (chat).
Ce qu'elle laisse libre : tout le haut, tout le milieu, le viseur, les côtés.

### Direction B — Rail droit

| État | Ce qui est à l'écran |
|---|---|
| **Premier en live** | Rail en verre 248 px, x 1648, y 296 (20 px sous le killfeed), aligné à droite : `PREMIER · MAIN`, `18 420` (32 px), 10 points, filet, `10 dern. 7-3`, `Leetify +4.6`, `Dernière Mirage 13-9`, `K/D/A live 14 / 9 / 3`. Chat w 336 en dessous, bas à y 930. Cam en bas à gauche. |
| **Faceit, session ouverte** | Rail : `FACEIT · LVL 8`, `1 842 ELO`, `Session 4-2`, `Depuis ouverture +52 ELO`, `K/D/A live`. |
| **Faceit, session fermée** | Rail réduit : `1 842 ELO`, `Session fermée` (atténué), `K/D/A live`. Plus court de 2 lignes. |
| **Menu** | Le rail devient une carte 460 px en haut à droite (x 1420, y 130) avec la même structure que A, empilée. Chat 460 px en bas à droite. Cam 416×248 en bas à gauche. |
| **Fin de map (Faceit)** | Scoreboard 700 px à droite (y 296) à la place du rail : K, D, A, K/D, HS %, MVP, lus tels quels depuis `player_stats` Faceit. Chat réduit à 3 messages. |

Ce qu'elle cache : un bloc de 248×230 à droite à mi-hauteur, souvent un mur ou un angle. Elle déborde vite dans le killfeed si celui-ci a 6 lignes ou plus.
Ce qu'elle laisse libre : le bas au centre (panneau spectate), la gauche, le centre.

### Direction C — Colonne gauche

| État | Ce qui est à l'écran |
|---|---|
| **Premier en live** | Cam 312×186 à x 24 y 350 (sous le radar). Bande verre collée dessous (y 548, 312×~66) : `PREMIER · MAIN` + `18 420`, puis points + `10 dern. 7-3` + `14/9/3`. Chat w 340 à y 640. |
| **Faceit, session ouverte** | Bande : `FACEIT · LVL 8` `1 842 ELO`, puis `Session 4-2` `+52` `14/9/3`. |
| **Faceit, session fermée** | Bande : `1 842 ELO`, `Session fermée`, `14/9/3`. |
| **Menu** | Cam 416×248 en haut à gauche (x 40 y 130), chat dessous, carte 780 px à droite de la cam. |
| **Fin de map** | Scoreboard 800 px à x 384 y 350, à droite de la cam. |

Ce qu'elle cache : toute la colonne gauche de y 326 à y 930, **y compris le chat texte et les messages radio de CS2**, qui s'affichent en bas à gauche. À déplacer dans les réglages HUD de CS2, ou à garder hors des parties en équipe.
Ce qu'elle laisse libre : tout le côté droit et le bas au centre. Bon choix si le streamer joue avec une cam forte et veut la remonter près des yeux du viewer.

---

## 3. Idées overlay

Toutes ont une mini-maquette sur le canvas (planche « Idées »).

| Idée | Data | Source | Faisabilité |
|---|---|---|---|
| **Toast fin de round** « 3K · 2 HS », 2,5 s, au-dessus de la ligne | `player.state.round_kills`, `round_killhs`, `round.phase` | GSI | Live, mais affiché seulement à `round.phase = over`, jamais pendant le round |
| **Alerte de compte** : pastille ambre « GSI voit Smurf · overlay sur Main » | `provider.steamid` vs `accounts[active].steam64` | GSI + état local | Live |
| **Courbe CS rating** des 10 dernières (en menu) | `recent_matches[].rank`, filtre `data_source = matchmaking` | Leetify v3 | Après game |
| **Mode spectate** : ligne à 45 %, pastille « Mort · regarde Kyo » | `player.steamid ≠ provider.steamid`, `player.name` | GSI | Live |
| **État vide propre** : « Leetify n'a pas encore traité la game » au lieu d'un scoreboard vide | absence du match dans `/v3/profile/matches` | Leetify v3 | Après game |

## 4. Idées Nightbot (en plus du set de base)

| Commande | Texte à coller | Exemple de réponse | Source | Faisabilité |
|---|---|---|---|---|
| `!aim` | `!addcom -cd=20 !aim $(urlfetch https://PUBLIC_HOST/nightbot/aim)` | `Leetify · aim 72.4 · positioning 61.0 · utility 55.2 (échelle Leetify, pas des %)` | `/v3/profile` → `rating.*` | Après game |
| `!edpi` | `!addcom -cd=20 !edpi $(urlfetch https://PUBLIC_HOST/nightbot/edpi)` | `800 DPI × 1.10 = 880 eDPI. DPI saisi à la main, sens lue dans la config.` | `manual.dpi` × `sensitivity` | Manuel |
| `!mapstats` | `!addcom -cd=20 !mapstats $(urlfetch https://PUBLIC_HOST/nightbot/mapstats?map=$(querystring))` | `Mirage en Premier · 6 dernières · 4-2 · Leetify moy. +3.1` | `/v3/profile/matches` filtré par `map_name` | Après game |
| `!winrate` | `!addcom -cd=30 !winrate $(urlfetch https://PUBLIC_HOST/nightbot/winrate)` | `58 % de wins sur 420 matchs suivis par Leetify (Premier + Faceit mélangés).` | `/v3/profile` → `winrate`, `total_matches` | Après game |

## 5. Idées mixtes overlay + chat

Déclencheur conseillé : l'overlay lit déjà le chat Twitch (source 6). Il repère le message `!crosshair` (etc.) et affiche le module. Pas besoin que Nightbot parle à l'overlay. Cooldown local dans l'overlay = celui de Nightbot, pour qu'un spam ne relance pas le module. Rien ne s'affiche si `round.phase = live` : le module attend `freezetime` ou `over`, ou est ignoré.

| Commande | Module | Durée | Data | Faisabilité |
|---|---|---|---|---|
| `!crosshair` | Viseur dessiné depuis les convars + valeurs, au-dessus de la cam | 8 s | `cl_crosshair_*` (fichier local) | Live (fichier lu en local), à jour après `host_writeconfig` |
| `!form` | 10 pastilles W/L en grand + `7-3 · Leetify moy.` | 8 s | `recent_matches[].outcome` | Après game |
| `!scoreboard` | Scoreboard complet | 12 s | Faceit `/matches/{id}/stats` ou Leetify `/v3/profile/matches` | Après game uniquement. En live : réponse chat, rien à l'écran |
| `!session` | Carte « Session Faceit 4 – 2 · +52 ELO · ouverte depuis 18:00 » | 8 s | `faceitSession` local + `faceit_elo` | Seulement si la session est ouverte |
| `!last` | Carte dernière game : map, score, K/D/A, ADR, Leetify | 8 s | Leetify `/v3/profile/matches` ou Faceit `/matches/{id}/stats` | Après game |

---

## E. Set de commandes Nightbot

**À savoir avant de coller :**
- `PUBLIC_HOST` = une URL HTTPS publique qui relaie l'état du serveur local (Nightbot est dans le cloud, il ne voit pas `127.0.0.1:4177`). Le serveur local pousse l'état vers ce relais, le relais répond en texte brut.
- Toutes les routes `/nightbot/*` répondent en `text/plain`, moins de 400 caractères, en français, et **jamais** une erreur technique ou du JSON brut. Les phrases « data manquante » ci-dessous sont celles que le relais doit renvoyer.
- `-cd=N` = cooldown en secondes. `$(querystring)` = ce que le viewer tape après la commande, encodé pour l'URL.
- Les commandes de config peuvent aussi être du texte fixe (version « statique »), à mettre à jour avec `!editcom` quand la config change.

### Config

**!crosshair**
```
!addcom -cd=15 !crosshair $(urlfetch https://PUBLIC_HOST/nightbot/crosshair)
```
- Réponse (exemple, si aucun code n'a été collé) : `Static Cross · length 8 · gap 4 · épaisseur 2 · vert 0 255 0 · pas de dot. Console : cl_crosshairstyle 4; cl_crosshair_length 8; cl_crosshair_thickness 2; cl_crosshair_gap 4; cl_crosshairdot 0; cl_crosshair_t 0; cl_crosshaircolor_r 0; cl_crosshaircolor_g 255; cl_crosshaircolor_b 0; cl_crosshair_drawoutline 0`
- Réponse (exemple, si le streamer a collé son code CS…) : `Code à importer : CSxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx · Static Cross, length 8, gap 4, vert.`
- Source : `cs2_user_convars_0_slot0.vcfg` (nouveaux noms `cl_crosshair_*`) + code collé à la main. Le fichier ne contient pas de code de partage.
- Data manquante : `Config pas encore lue. Le streamer doit taper host_writeconfig, on revient vite.`
- Statique : `!addcom -cd=15 !crosshair Static Cross · length 8 · gap 4 · … (à recopier depuis le panneau)`

**!res**
```
!addcom -cd=15 !res $(urlfetch https://PUBLIC_HOST/nightbot/res)
```
- Réponse (exemple) : `1280x960 · 240 Hz · 4:3 stretched · plein écran`
- Source : `cs2_video.txt` (`defaultres`, `defaultresheight`, `refreshrate_numerator / denominator`, `fullscreen`). « stretched / native » = `manual.aspectLabel`.
- Data manquante : `Résolution pas encore lue. Ça arrive.` — si seul le libellé manque : `1280x960 · 240 Hz` sans « stretched ».

**!sens**
```
!addcom -cd=15 !sens $(urlfetch https://PUBLIC_HOST/nightbot/sens)
```
- Réponse (exemple) : `Sens 1.10 · zoom 1.00 · 800 DPI → 880 eDPI`
- Source : `sensitivity`, `zoom_sensitivity_ratio` (fichier) + `manual.dpi`.
- Data manquante : DPI absent → `Sens 1.10 · zoom 1.00. DPI pas renseigné, donc pas d'eDPI.` Fichier absent → `Sens pas encore lue.`

**!dpi**
```
!addcom -cd=15 !dpi $(urlfetch https://PUBLIC_HOST/nightbot/dpi)
```
- Réponse (exemple) : `800 DPI (saisi par le streamer, CS2 ne le stocke pas).`
- Source : `manual.dpi` uniquement.
- Data manquante : `Le DPI n'est pas renseigné. CS2 ne le connaît pas, faut que le streamer le note.`

**!viewmodel**
```
!addcom -cd=15 !viewmodel $(urlfetch https://PUBLIC_HOST/nightbot/viewmodel)
```
- Réponse (exemple) : `viewmodel_fov 68; viewmodel_offset_x 2.5; viewmodel_offset_y 0; viewmodel_offset_z -1.5; viewmodel_presetpos 0`
- Source : fichier convars.
- Data manquante : `Viewmodel pas encore lu.`

**!config**
```
!addcom -cd=30 !config $(urlfetch https://PUBLIC_HOST/nightbot/config)
```
- Réponse (exemple) : `1280x960 4:3 stretched · 240 Hz · sens 1.10 · 800 DPI · fov 68 · crosshair Static Cross vert. Détails : !crosshair !res !sens !viewmodel`
- Source : fichiers locaux + saisies manuelles.
- Data manquante : on retire les morceaux absents. Tout absent → `Config pas encore lue. Essaie !crosshair dans 2 min.`

### Rank et stats

**!rank** (sans argument = compte actif ; `!rank smurf` = ce compte)
```
!addcom -cd=10 !rank $(urlfetch https://PUBLIC_HOST/nightbot/rank?acc=$(querystring))
```
- Réponse (exemple) : `Premier Main · 18 420 · 7-3 sur 10 · Leetify +4.6`
- En queue Faceit : `Faceit · lvl 8 · 1 842 ELO. Premier Main : 18 420.`
- Source : Leetify `/v3/profile?steam64_id=` (`ranks.premier`, `recent_matches`) pour le compte demandé ; Faceit `/players/{id}` si queue = faceit.
- Data manquante : compte inconnu → `Compte inconnu. Dispo : main, smurf.` Profil privé → `Profil Leetify privé sur ce compte, pas de rank à montrer.` Pas de rating → `Pas encore de CS rating cette saison sur ce compte.`

**!elo**
```
!addcom -cd=10 !elo $(urlfetch https://PUBLIC_HOST/nightbot/elo)
```
- Réponse (exemple) : `Faceit · 1 842 ELO · lvl 8 · EU`
- Source : Faceit `/players/{player_id}` → `games.cs2.faceit_elo`, `skill_level`, `region`.
- Data manquante : pas de compte Faceit lié au compte actif → `Pas de Faceit sur ce compte.` API muette → `Faceit répond pas, retente dans une minute.`

**!hltv**
```
!addcom -cd=30 !hltv Pas de rating HLTV ici : Leetify et Faceit ne le donnent pas. Le rating Leetify, lui, est dans !leetify
```
- Commande **statique** volontairement. Aucune source autorisée ne fournit un HLTV 2.0.

**!leetify**
```
!addcom -cd=15 !leetify $(urlfetch https://PUBLIC_HOST/nightbot/leetify?acc=$(querystring))
```
- Réponse (exemple) : `Leetify Main · moy. +4.6 sur 10 Premier · aim 72.4 · positioning 61.0 · utility 55.2`
- Source : Leetify `/v3/profile` (moyenne de `recent_matches[].leetify_rating` filtrés matchmaking, `rating.aim/positioning/utility` sans conversion).
- Data manquante : `Leetify n'a rien sur ce compte pour l'instant (profil privé ou pas de matchs).`

**!last**
```
!addcom -cd=15 !last $(urlfetch https://PUBLIC_HOST/nightbot/last)
```
- Réponse (exemple) : `Dernière Premier : Mirage 13-9 W · 22/14/4 · ADR 97 · Leetify +4.6`
- Source : queue premier → Leetify `/v3/profile/matches` (ADR = `total_damage / rounds_count`) ; queue faceit → Faceit `/history` + `/matches/{id}/stats`.
- Data manquante : `Pas encore de game récente analysée. Leetify met quelques minutes après la fin.`

**!form**
```
!addcom -cd=15 !form $(urlfetch https://PUBLIC_HOST/nightbot/form?acc=$(querystring))
```
- Réponse (exemple) : `10 dernières Premier Main : W W L W W W L W L W (7-3)`
- Source : Leetify `recent_matches[].outcome`, `data_source = matchmaking`.
- Data manquante : moins de 10 matchs → on affiche ce qu'on a : `4 dernières : W L W W (3-1)`. Zéro → `Pas assez de games Premier pour une forme.`

**!session**
```
!addcom -cd=10 !session $(urlfetch https://PUBLIC_HOST/nightbot/session)
```
- Réponse (exemple, ouverte) : `Session Faceit · 4-2 · +52 ELO depuis 18:00`
- Réponse (fermée) : `Pas de session Faceit ouverte. On joue pour le fun là.`
- Source : `faceitSession` (état local) + `faceit_elo` actuel. Le delta exige `startElo` noté à l'ouverture.
- Data manquante : `startElo` absent → `Session Faceit · 4-2` sans delta.

**!map**
```
!addcom -cd=10 !map $(urlfetch https://PUBLIC_HOST/nightbot/map)
```
- Réponse (exemple, live) : `Mirage · 7-5 · round 13 · on est CT`
- Réponse (menu) : `Pas en game. Dernière : Mirage 13-9.`
- Source : GSI `map.name`, `team_ct.score`, `team_t.score`, `map.round` (+1 pour le round en cours), `player.team`.
- Data manquante : GSI silencieux depuis plus de 60 s → `CS2 est fermé ou en pause, pas de map.`

**!kda**
```
!addcom -cd=10 !kda $(urlfetch https://PUBLIC_HOST/nightbot/kda)
```
- Réponse (exemple, live) : `RAYAN · 14/9/3 · 2 MVP sur la map`
- Source : GSI `player.match_stats`, **seulement quand `player.steamid = provider.steamid`**. Mort / en spectate : on sert la dernière valeur connue du streamer, jamais celle du mate.
- Data manquante : `Pas en game, pas de K/D/A. Tape !last pour la dernière.`

**!scoreboard**
```
!addcom -cd=30 !scoreboard $(urlfetch https://PUBLIC_HOST/nightbot/scoreboard)
```
- Réponse (exemple, après game) : `Mirage 13-9 W · RAYAN 22/14/4 · Kyo 18/15/6 · Nadir 15/16/3 · Lou 12/15/8 · Sami 9/16/5 | zeta 19/17/2 · Mkx 17/16/5 · Orel 14/18/4 · Pab 11/17/6 · Dune 8/19/3`
- Pendant le live : `Le tableau arrive en fin de map. En attendant : !kda`
- Source : Faceit `/matches/{id}/stats` ou Leetify `/v3/profile/matches`.
- Data manquante (game finie, API pas prête) : `Game finie, le tableau arrive dans quelques minutes.`

### Comptes et queue

**!main**
```
!addcom -cd=15 !main $(urlfetch https://PUBLIC_HOST/nightbot/rank?acc=main)
```
- Réponse (exemple) : `Premier Main · 18 420 · 7-3 sur 10 · Leetify +4.6`
- Info seulement. Le changement de compte se fait dans `control.html`, pas depuis le chat.

**!smurf**
```
!addcom -cd=15 !smurf $(urlfetch https://PUBLIC_HOST/nightbot/rank?acc=smurf)
```
- Réponse (exemple) : `Premier Smurf · 15 900 · 6-4 sur 10 · Leetify +1.2`
- Data manquante : `Le smurf n'a pas de rating visible (profil privé ou pas de Premier).`

**!queue**
```
!addcom -cd=10 !queue $(urlfetch https://PUBLIC_HOST/nightbot/queue)
```
- Réponse (exemple) : `On est en Premier sur le Main.` / `On est en Faceit, session ouverte (4-2).`
- Source : état local `queue`, `activeAccountId`, `faceitSession.open`.
- Si GSI ne correspond pas au compte affiché : `On est en Premier sur le Main… mais CS2 est sur le Smurf, le streamer va corriger.`

---

## 6. JSON normalisé — `GET http://127.0.0.1:4177/state.json`

Annotations : **live** = GSI, mis à jour pendant la game. **après game** = API Faceit / Leetify, rafraîchi à `gameover` et en menu. **manuel** = saisi dans `control.html`. **local** = fichier CS2 lu sur le disque, ou calculé par le serveur. Les commentaires `//` sont de la documentation, pas du JSON.

```jsonc
{
  "updatedAt": "2026-12-21T18:42:10Z",                // local
  "queue": "premier",                                  // manuel : premier | faceit
  "activeAccount": {
    "id": "main", "label": "Main",                     // manuel
    "steam64": "7656119XXXXXXXXXX",                    // manuel
    "faceitNickname": "Rayan"                          // manuel, null si aucun
  },
  "accounts": [ { "id": "main", "label": "Main" }, { "id": "smurf", "label": "Smurf" } ], // manuel
  "accountCheck": {
    "gsiSteamid": "7656119XXXXXXXXXX",                 // live : provider.steamid
    "matchesActive": true                              // local : gsiSteamid == activeAccount.steam64
  },

  "game": {                                            // live, null si GSI muet > 60 s
    "activity": "playing",                             // live : player.activity
    "map": "de_mirage",                                // live : map.name
    "mapPhase": "live",                                // live : warmup | live | intermission | gameover
    "roundPhase": "live",                              // live : freezetime | live | over
    "roundsPlayed": 12,                                // live : map.round
    "score": { "ct": 7, "t": 5 },                      // live
    "playerTeam": "CT",                                // live, valeur du streamer uniquement
    "bomb": null,                                      // live : planted | exploded | defused | null
    "spectating": false,                               // live : player.steamid != provider.steamid
    "spectatedName": null,                             // live : player.name si spectating
    "me": {                                            // live, figé quand spectating = true
      "kills": 14, "deaths": 9, "assists": 3, "mvps": 2, "score": 32,
      "roundKills": 2, "roundKillsHs": 1,
      "health": 87, "armor": 100, "money": 4200
    }
  },

  "premier": {                                         // après game, compte actif
    "rating": 18420,                                   // Leetify ranks.premier
    "form": ["W","W","L","W","W","W","L","W","L","W"], // recent_matches[].outcome, matchmaking, 10 max
    "wins": 7, "losses": 3,                            // local : compté sur form
    "leetifyAvg": 4.6,                                 // local : moyenne recent_matches[].leetify_rating
    "privacy": "public",                               // Leetify privacy_mode
    "lastMatch": {                                     // /v3/profile/matches, matchmaking
      "id": "uuid", "finishedAt": "2026-12-20T21:14:00Z",
      "map": "de_mirage", "score": [13, 9], "outcome": "win",
      "me": { "kills": 22, "deaths": 14, "assists": 4, "adr": 97.3, "leetifyRating": 4.6 } // adr = local
    },
    "ratings": { "aim": 72.4, "positioning": 61.0, "utility": 55.2 } // Leetify rating.*, échelle d'origine
  },

  "faceit": {                                          // après game
    "elo": 1842, "level": 8, "region": "EU",           // Faceit /players/{id}
    "session": {
      "open": true,                                    // manuel
      "startedAt": "2026-12-21T18:00:00Z",             // manuel
      "startElo": 1790,                                // local : ELO lu à l'ouverture
      "wins": 4, "losses": 2,                          // local : comptés sur /history depuis startedAt
      "eloDelta": 52                                   // local : elo - startElo
    }
  },

  "lastScoreboard": {                                  // après game, null pendant le live
    "source": "leetify",                               // leetify | faceit
    "map": "de_mirage", "score": [13, 9], "won": true,
    "columns": ["K","D","A","ADR","Leetify"],          // faceit : K, D, A, K/D, HS %, MVP (clés présentes seulement)
    "teams": [
      { "score": 13, "players": [ { "name": "RAYAN", "isMe": true, "values": [22,14,4,97,4.6] } ] },
      { "score": 9,  "players": [ { "name": "zeta",  "isMe": false, "values": [19,17,2,88,1.9] } ] }
    ],
    "readyAt": "2026-12-21T18:45:30Z"                  // local : quand l'API a renvoyé le match
  },

  "config": {                                          // local : fichiers CS2
    "readAt": "2026-12-21T17:55:00Z",
    "crosshair": {
      "style": 4, "styleName": "Static Cross",
      "length": 8, "thickness": 2, "gap": 4,
      "dot": false, "tStyle": false,
      "color": [0, 255, 0, 255],
      "outline": 0, "recoil": false,
      "shareCode": null                                // manuel : code CS… collé par le streamer
    },
    "sensitivity": 1.10, "zoomRatio": 1.00,
    "viewmodel": { "fov": 68, "x": 2.5, "y": 0, "z": -1.5, "preset": 0 },
    "video": { "width": 1280, "height": 960, "hz": 240, "fullscreen": true }
  },
  "manual": {
    "dpi": 800,                                        // manuel, null si non saisi
    "edpi": 880,                                       // local : dpi × sensitivity, null si dpi null
    "aspectLabel": "4:3 stretched",                    // manuel
    "monitor": "1920x1080"                             // manuel
  },

  "chat": [                                            // live : chat Twitch, pas CS2
    { "displayName": "Kyo", "color": "#8EB6E8", "role": "sub", "text": "la moyenne monte" }
  ],
  "trigger": { "module": "crosshair", "until": "2026-12-21T18:42:18Z" }, // local : module mixte affiché 8 s
  "modules": { "chat": true, "cam": true, "stats": true }                 // manuel
}
```

États vides côté overlay :
- `game = null` → la ligne montre seulement le mode et le rating, pas de K/D/A.
- `premier.privacy = private` ou `form` vide → « Profil Leetify privé » en gris, pas de points.
- `faceit.session.open = false` → « Session fermée », jamais « 0-0 ».
- `lastScoreboard = null` à `gameover` → pas de tableau, petite ligne « tableau dans quelques minutes » 4 s.
- `config.readAt` vieux de plus de 24 h → le panneau propose `host_writeconfig`.

---

## Changer de scène Streamlabs à la fin d'une game

**Oui, c'est faisable**, mais pas avec Streamlabs seul : Streamlabs Desktop ne lit pas GSI. C'est le serveur local qui le fait.

Comment ça marche :
1. CS2 envoie `map.phase = gameover` au serveur local (GSI).
2. Le serveur local appelle l'**API Remote Control de Streamlabs Desktop** (WebSocket local, activée dans Paramètres → Contrôle à distance, avec un jeton), et rend active la scène « Fin de map ».
3. Au retour en jeu (`map.phase = warmup` ou `live` sur une nouvelle map) ou au retour menu (`player.activity = menu` pendant quelques secondes), il remet la scène de jeu.

Points à respecter :
- **La scène « Fin de map » doit contenir la même capture du jeu**, sinon on perd l'écran de fin et le vrai HUD, ce qui va contre la règle du dessus. En pratique : une copie de la scène de jeu (mêmes sources), avec seulement le scoreboard en plus ou une cam plus grande.
- **Délai** : attendre 3 à 5 s après `gameover` avant de changer, pour laisser voir le dernier round et l'écran MVP.
- **Le streamer garde la main** : si le streamer a changé de scène lui-même (BRB, pause…), le serveur ne touche à rien. On ne bascule que si la scène active est la scène de jeu.
- Interrupteur on/off dans `control.html`.
- `gameover` arrive aussi en fin de warmup ou quand on quitte une partie : ne basculer que si `map.round > 0` et que le score a bougé.

**Alternative plus simple, que je recommande au départ** : ne pas changer de scène du tout. L'overlay est une seule Browser Source qui passe d'elle-même de l'état « live » à l'état « fin de map » (scoreboard 12 s) puis « menu ». Aucun risque de casser la scène, aucun jeton Streamlabs à gérer. On ajoute la bascule de scène plus tard, seulement si un vrai changement de mise en page est voulu (par exemple une cam plein écran entre deux games).

---

## 7. Impossible avec ces sources

- Rating **HLTV** : aucune source autorisée ne le donne.
- **Killfeed** complet, victimes, arme du kill : GSI joueur ne les donne pas.
- **K/D/A des mates ou des adversaires en live** : un seul joueur à la fois, et seulement le mate spectaté après la mort.
- **Timer de bombe** précis, `phase_countdowns`, grenades, `allplayers` : réservés à l'observateur / GOTV.
- **Scoreboard en live** : seulement après la game, via Faceit ou Leetify.
- **CS rating en direct** pendant la game : il vient de Leetify, mis à jour après traitement.
- **DPI** lu automatiquement : absent des fichiers CS2.
- **Stretched / native** sûr à 100 % depuis `cs2_video.txt` seul : reste manuel.
- **Code de partage crosshair** (`CS…`) généré depuis les fichiers : seulement s'il est collé à la main.
- **Nightbot qui appelle `127.0.0.1`** : impossible, il faut le relais HTTPS public.
- **Nightbot qui affiche un module** directement : c'est l'overlay qui lit le chat et réagit.
- **Ordre W/L de la session Faceit** si on ne garde que les compteurs : il faut lire `/history` depuis `startedAt`.
