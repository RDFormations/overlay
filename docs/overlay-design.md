# Overlay CS2 — directions, idées, Nightbot, JSON

Maquettes visuelles (canvas, 3 directions × 5 états + 12 idées) :
https://claude.ai/artifact/N5cFiU4dhKpiQPkBfPH8NR

Toutes les valeurs montrées sont **fictives (exemple)** : 18 420, 1 842 ELO, session 4-2, Leetify +4.6, crosshair, DPI, noms des joueurs. Aucune n'est la vraie config du streamer.

Le rating HLTV de l'ancienne maquette a été **retiré** : aucune source autorisée ne le fournit (Leetify public n'a pas de champ HLTV, Faceit non plus). On affiche le rating Leetify à la place.

### Règle de base : le HUD du vrai jeu reste à l'écran

L'overlay **ne remplace pas** le HUD CS2 et ne le recopie pas, même là où GSI donnerait de quoi le refaire (vie, armure, argent, munitions, score, timer, bombe). Le stream montre le jeu capturé tel quel. L'overlay ajoute seulement ce que le jeu n'affiche pas : CS rating, ELO, session, forme, Leetify, config, chat, cam.
- Dans les maquettes, le fond est la capture CS2 du streamer : tout ce qui est dessus (radar, équipes, score, vie, munitions…) est le vrai jeu, pas l'overlay.
- Aucun module ne s'affiche par-dessus ces zones (cadres rouges pointillés sur le canvas).
- Les maquettes ont maintenant pour fond **la capture réelle du streamer**. Les seules données GSI affichées sont celles que le HUD ne montre pas en permanence : K/D/A du streamer (visible seulement avec Tab en jeu), multi-kill de fin de round, et le compte détecté.
- GSI sert surtout à **décider quand** l'overlay change d'état (live, menu, fin de map, spectate), pas à afficher des infos du jeu en double.

---

## 1. Direction recommandée — A « Les côtés »

Calée sur la capture du HUD réel du streamer (Dust2, HUD CS2 actuel : argent, vie, emblème et munitions sur une seule barre en bas).

1. La barre du bas (y ≥ 992, toute la largeur) appartient au jeu. L'overlay n'y pose rien.
2. Cam 312×186 à gauche à mi-hauteur (x 24, y 600), sous le nom du lieu et au-dessus du chat radio CS2.
3. Stats en rail vitré de 248 px à droite (y 300), juste sous le FPS et le killfeed.
4. Chat Twitch à droite, 5 messages en bulles, arrêté à y 818, au-dessus de la liste d'armes.
5. Haut de l'écran libre : radar, bandeau des équipes, score, timer, killfeed.
6. Premier = accent bleu glacier `#9CC8FF`, Faceit = orange `#FF8A3D`. Seuls le libellé, les points et les coins de la cam changent.
7. Pendant un round, rien ne s'anime. Les changements attendent `round.phase = over` ou `freezetime`.
8. Menu : carte de pause en bas au centre (pas de HUD en menu), cam 416×248.
9. Fin de map : scoreboard 12 s au centre (x 560, y 300), quand l'API a renvoyé le match.
10. L'ancienne « Ligne basse » est abandonnée : sur le vrai HUD, elle tombait pile sur la vie et les munitions.

---

## 2. Les 3 directions — 5 états chacune

Zones du HUD réel (capture du streamer, 1920×1080), à laisser libres dans les trois directions :

| Zone | Rectangle approx. |
|---|---|
| Radar + nom du lieu | x 14–304, y 14–330 |
| Équipes (avatars), score, timer, joueurs vivants | x 624–1296, y 0–98 |
| FPS + killfeed | x 1444–1916, y 0–270 |
| Chat / radio CS2 (grandit vers le haut) | x 0–564, y 830–990 |
| Liste des armes | x 1776–1916, y 836–986 |
| Barre du bas : argent, vie, emblème, munitions, grenades | toute la largeur, y 992–1076 |
| Viseur | cercle de 160 px au centre |

Style commun (v2) : Geist (texte) et Geist Mono (chiffres, tabulaires). Verre « liquid glass » : reflet en haut (`linear-gradient(180deg, rgba(255,255,255,.10), rgba(255,255,255,.025) 42%)`) sur `rgba(10,12,16,.48)`, flou 18 px, liseré `rgba(255,255,255,.12)`, filet lumineux interne en haut, ombre douce. Petits libellés en capitales espacées (10,5 px, 62 % d'opacité), valeurs en mono à droite. Cam : bord vitré de 7 px **autour** du trou (rien sur le visage), coins à l'accent du mode, nom dans une pastille posée sur le bord haut. Rail : mode + compte, rating en 36 px, forme + bilan, lignes libellé/valeur, K/D/A dans une ligne à part avec un badge LIVE (fixe, ne clignote pas). Scoreboard : barre d'accent, map et score en 26 px, ligne du streamer surlignée. Entrée : 320 ms, montée de 10 px + fondu. Sortie : 200 ms. Désactivé avec `prefers-reduced-motion`.

### Style de l'application (v4, « Tactique brut ») — remplace v2 et v3

Les versions v2 et v3 (verre flou, Geist, petits libellés gris, bleu pastel) sont abandonnées : elles faisaient trop « généré ». L'application dans `app/` utilise ce style :
- **Blocs pleins** noir `#0d0d0e` à 90 %, sans flou ni arrondi. Les angles sont coupés à 45° (12 px) en haut à droite et en bas à gauche.
- **Une couleur forte par mode** : jaune acide `#e4ff1a` en Premier, orange `#ff5b1f` en Faceit. Les étiquettes sont en aplat de couleur, texte noir (`PREMIER` `MAIN`).
- **Barlow Condensed** 800 pour les chiffres et les titres, **Barlow** pour le chat. Licence OFL, fichiers inclus.
- **Bande « hazard »** rayée en haut du tableau de fin de map, de la carte menu et du toast.
- **Animations** : les modules entrent par un volet de gauche à droite (280 ms) et sortent en 200 ms. Le chiffre de kills flashe. Le toast « 3K » claque. Les lignes du tableau arrivent en cascade. Rien de tout ça avec `prefers-reduced-motion`.
- La cam ne change plus de taille au menu, sauf avec `overlay.html?bigcam=1`, parce que la webcam native de Streamlabs ne bouge pas toute seule.

### Identité (v3)

- **Chiffres en Geist Pixel** (famille Geist, licence OFL). Ce sont les gros chiffres : rating 38 px dans le rail, 72 px au menu, score du tableau et K/D/A. Le texte courant reste en Geist et les petites valeurs en Geist Mono. Pas de retour à la ligne dans un chiffre (`white-space: nowrap`).
- **Onglet d'accent** : un trait de 22 × 3 px en haut à gauche de chaque module. Il est bleu `#9CC8FF` en Premier et orange `#FF8A3D` en Faceit. Sur la cam, l'onglet fait 34 × 4 px, avec un coin à l'accent en bas à droite.
- **Coins asymétriques** : 3 px en haut à gauche (sous l'onglet), 16 px ailleurs. Les bulles du chat suivent la même règle (3 / 12 px).
- **Libellés indicatifs** : `// PREMIER`, `// FACEIT`, `// PREMIER · FIN DE MAP`.
- **Texte** : blanc chaud `#F3EFE7` au lieu du blanc pur.

### Transitions entre écrans (planche « Overlay animé », cliquable)

Tous les modules restent montés. On anime l'opacité et la transformation, jamais la mise en page en plein round. La courbe est `cubic-bezier(.2,.8,.2,1)` partout.

| Passage | Ce qui bouge | Durée |
|---|---|---|
| Live → fin de map | Le rail sort à droite (fondu + 28 px). Le jeu s'assombrit à 50 %. Le tableau monte de 18 px avec une échelle de .98 à 1, après 120 ms. La barre des 12 s se remplit. | 300 / 400 / 360 ms |
| Fin de map → menu | Le fond passe de la capture au fond sombre. La cam s'agrandit de 312×186 à 416×248. La carte menu monte de 24 px. Le chat se déplace. | 500 / 420 / 420 ms |
| Menu → live | Inverse : la carte et le tableau disparaissent, le rail revient, la cam reprend sa taille. | 300–420 ms |
| Premier ↔ Faceit | L'accent change de couleur (400 ms). Le contenu du rail est remplacé : flou 4 px → net, montée de 8 px, puis un filet d'accent se trace de gauche à droite. | 340 + 500 ms |
| Kill | Le chiffre de kills descend de 6 px et rebondit. Seul ce chiffre bouge pendant un round. | 280 ms |
| Fin de round (`round.phase = over`) | Toast « 3K » sous le rail : pop avec échelle de .94 à 1, retiré après 2,5 s. | 360 ms |
| Nouveau message chat | Les anciens messages montent de 34 px. Le nouveau entre depuis la droite (18 px, flou 3 px → net). Il reste 5 messages, avec une opacité de 55 %, 70 %, 85 % puis 100 %. | 280 ms |

Avec `prefers-reduced-motion`, aucune animation : les écrans changent directement.

La planche a une barre de test sous la scène. Elle comporte des boutons d'écran, « Fin de round : 3K », « +1 kill », une « Lecture auto » qui enchaîne les écrans toutes les 3,2 s, et un champ « Message test ». Tu tapes un message, choisis viewer, sub, vip ou mod, puis Entrée ou « Envoyer », et le message entre dans le chat de l'overlay. Cette barre sert à la maquette, elle n'apparaît pas sur le stream.


### Direction A — Les côtés (recommandée)

| État | Ce qui est à l'écran |
|---|---|
| **Premier en live** | Cam 312×186 à x 24 y 600, `RAYAN · Main` au-dessus. Rail à droite (x 1648, y 300, 248 px) : `PREMIER · MAIN`, `18 420 CS` (32 px), 10 points (W plein / L creux), `10 dern. 7-3`, `Leetify +4.6`, `Dernière Mirage 13-9`, `K/D/A live 14 / 9 / 3`. Chat w 396, bas à y 818. |
| **Faceit, session ouverte** | Rail : `FACEIT · LVL 8`, `1 842 ELO`, `Session 4-2`, `Depuis ouverture +52 ELO`, `K/D/A live`. Coins de la cam en orange. |
| **Faceit, session fermée** | Rail court : `1 842 ELO`, `Session fermée` à 55 %, `K/D/A live`. |
| **Menu** | Cam 416×248 en bas à gauche. Carte 960 px en bas au centre : rating 58 px, onglets Main / Smurf, 10 pastilles W/L, 5 dernières Premier, alerte de compte si besoin. Chat 460 px en bas à droite. |
| **Fin de map** | Rail masqué. Scoreboard 800 px à x 560 y 300 : `Mirage 13 – 9 · Victoire`, source, K/D/A/ADR/Leetify. Cam et chat restent. |

Ce qu'elle cache : un bloc de 248×240 à droite sous le killfeed, un 312×186 à gauche au milieu.
Ce qu'elle laisse libre : tout le HUD du jeu, le centre, le viseur.

### Direction B — Cam à droite

| État | Ce qui est à l'écran |
|---|---|
| **Premier en live** | Cam à droite (x 1584, y 300), rail stats juste dessous (y 516). Chat à gauche (x 24, y 372, w 380), sous le radar, arrêté avant le chat radio CS2. |
| **Faceit, session ouverte** | Même placement, rail Faceit. |
| **Faceit, session fermée** | Rail court, `Session fermée`. |
| **Menu** | Cam 416×248 en haut à droite, carte 460 px dessous, chat en bas à gauche. |
| **Fin de map (Faceit)** | Scoreboard 800 px au centre : K, D, A, K/D, HS %, MVP lus tels quels dans `player_stats`. |

Ce qu'elle cache : toute la colonne droite de y 300 à y 760, et la gauche de y 372 à ~560.
Ce qu'elle laisse libre : le HUD du jeu. Mais le chat passe souvent sur des murs clairs (bulles plus sombres nécessaires).

### Direction C — Colonne gauche

| État | Ce qui est à l'écran |
|---|---|
| **Premier en live** | Cam à x 24 y 352 (sous le nom du lieu). Bande vitrée collée dessous (y 548) : `PREMIER · MAIN 18 420`, points + `7-3` + `14/9/3`. Chat 4 messages, w 340, y 634 → ~818. |
| **Faceit, session ouverte** | Bande : `1 842 ELO`, `Session 4-2`, `+52`, `14/9/3`. |
| **Faceit, session fermée** | Bande : `1 842 ELO`, `Session fermée`, `14/9/3`. |
| **Menu** | Cam 416×248 en haut à gauche, chat dessous, carte 780 px à droite. |
| **Fin de map** | Scoreboard 800 px à x 384 y 352. |

Ce qu'elle cache : la colonne gauche de y 326 à y 818, souvent un angle de vue utile sur les maps à gauche.
Ce qu'elle laisse libre : tout le côté droit. Limite : seulement 4 messages de chat pour ne pas toucher le chat radio.

---

## 3. Idées overlay

Toutes ont une mini-maquette sur le canvas (planche « Idées »).

| Idée | Data | Source | Faisabilité |
|---|---|---|---|
| **Toast fin de round** « 3K · 2 HS », 2,5 s, sous le rail | `player.state.round_kills`, `round_killhs`, `round.phase` | GSI | Live, mais affiché seulement à `round.phase = over`, jamais pendant le round |
| **Alerte de compte** : pastille ambre « GSI voit Smurf · overlay sur Main » | `provider.steamid` vs `accounts[active].steam64` | GSI + état local | Live |
| **Courbe CS rating** des 10 dernières (en menu) | `recent_matches[].rank`, filtre `data_source = matchmaking` | Leetify v3 | Après game |
| **Mode spectate** : rail à 45 %, pastille « Mort · regarde Kyo » | `player.steamid ≠ provider.steamid`, `player.name` | GSI | Live |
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
| `!crosshair` | Viseur dessiné depuis les convars + valeurs, collé à la cam | 8 s | `cl_crosshair_*` (fichier local) | Live (fichier lu en local), à jour après `host_writeconfig` |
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
- `game = null` → le rail montre seulement le mode et le rating, pas de K/D/A.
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

## Transparence en plein round

`modules.liveFade` (défaut `true`) et `modules.liveOpacity` (défaut `0.5`, bornée 0.15–1) dans les réglages et dans `state.json`. L'overlay passe en mode `playing` quand l'écran est « live », que `roundPhase === "live"` et que `spectating` est faux. Le rail, les messages du chat et le cadre cam prennent alors l'opacité réglée, avec un fondu de 450 ms. Dans tous les autres cas, tout reste à 100 %.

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

---

## Régie automatique (maquette : planche « Régie » du canvas)

Le serveur local regarde **quelle fenêtre est au premier plan** sur l'écran principal et **quels processus tournent** (par exemple `cs2.exe`). Il choisit la scène et pilote OBS (obs-websocket) ou Streamlabs (Remote Control). La GSI de CS2 affine l'état en jeu : live, menu, fin de map.

| Ce qui se passe | Scène |
|---|---|
| `cs2.exe` au premier plan + GSI `playing` | Jeu + overlay |
| GSI `gameover` (+3 à 5 s) | Fin de map (même capture du jeu + scoreboard) |
| CS2 au menu (GSI `menu`) | Jeu + carte de pause |
| Une app **autorisée** passe devant (navigateur, Leetify, Spotify…) | Bureau : la fenêtre en grand, cam en petit |
| Une app **privée** passe devant (Discord, mails, gestionnaire de mots de passe, banque) | Écran « pause », rien de l'écran n'est montré |
| Aucune activité depuis N minutes | BRB |

Règles :
- **Liste blanche** : seules les apps listées sont montrées en grand. Toute app inconnue = écran privé.
- **Le streamer garde la main** : un changement de scène manuel met l'automatique en pause, jusqu'à ce qu'il le réactive.
- Anti-rebond : une fenêtre doit rester 1 à 2 s au premier plan avant de changer de scène (alt-tab rapide = rien).
- Avec OBS, une partie existe déjà sans code : « Commutateur automatique de scènes » intégré, ou le plugin Advanced Scene Switcher. Streamlabs n'a pas d'équivalent intégré, d'où l'app locale.

OBS **et** Streamlabs, chacun avec son interrupteur :
- « Piloter OBS » et « Piloter Streamlabs » se règlent séparément. Les deux peuvent être actifs en même temps (par exemple Streamlabs pour le live, OBS pour l'enregistrement). Chaque règle a une colonne de scène par logiciel, car les noms de scènes diffèrent.
- Logiciel coupé = la régie ne lui envoie plus rien. L'overlay (Browser Source) continue de marcher.

Tout est désactivable, à trois niveaux :
1. **Interrupteur général « Régie automatique »** en haut de `control.html`, plus un raccourci clavier (Ctrl+Alt+R, exemple). Coupée, les scènes ne changent qu'à la main.
2. **Pause 15 min**, qui repart toute seule.
3. **Chaque règle** a son propre interrupteur (par exemple BRB coupé par défaut).

En plus : un clic sur une scène à la main met l'automatique en pause. Un bandeau propose alors « Reprendre l'auto ».

---

## Idées interactives avec le chat (planche « Idées interactives avec le chat »)

Principe : **l'overlay lit le chat Twitch et compte lui-même** les votes, les défis et les questions. Nightbot n'a pas de mémoire entre deux messages et ne parle pas à l'overlay. Il sert seulement à expliquer les commandes. Règle commune : rien ne bouge pendant un round. Tout se joue au freezetime, à la fin du round, en fin de map ou au menu.

| Idée | Commande chat | Data / source | Fenêtre | Garde-fou |
|---|---|---|---|---|
| **Prono de map** | `!w` / `!l` | chat · `map.phase`, `round.phase`, scores + `player.team` (GSI) | du warmup à la fin du 1er freezetime ; résultat à `gameover` | 1 vote par pseudo, le dernier compte |
| **Prono de round** | `!0` `!1` `!2` `!3` | chat · `round.phase`, `player.state.round_kills` (GSI) | freezetime seulement ; réponse 3 s à `round.phase = over` | fermé dès que le round part |
| **Classement des pronos** | `!top` | état local (points de session) | menu ou fin de map | points internes, pas les points de chaîne Twitch |
| **Défi du chat** | `!defi <texte>` | chat · validation dans `control.html` · arme active `player.weapons[].state = active` (GSI) | proposé à tout moment, affiché après validation | seulement des défis d'une liste validée |
| **MVP du chat** | `!mvp <pseudo>` | chat · noms de `lastScoreboard` (Faceit ou Leetify) | 30 s après le scoreboard | pseudo absent du tableau = vote ignoré |
| **Pluie d'emotes** | (emotes dans le chat) | `round_kills ≥ 4` à `round.phase = over` (GSI) · emotes du chat | 3 s, fin du round | emotes seulement, jamais le texte |
| **Conseil de map** | `!map <nom>` | chat · ouverture dans `control.html` · map pool saisi à la main | au menu seulement | le veto reste au streamer |
| **Question au menu** | `!q <question>` | chat · file locale · choix d'un modo dans `control.html` · `activity = menu` | entre deux games | rien sans validation |

Attention : `!map` existe déjà dans le set de base (map en cours). Pour le conseil de map, utiliser `!vote <map>`, ou ne répondre à `!map <nom>` que quand le vote est ouvert.

Commandes Nightbot d'aide (statiques, à coller) :

```
!addcom -cd=30 !prono Prono de map : tape !w (victoire) ou !l (défaite). Ouvert jusqu'à la fin du 1er freezetime, résultat en fin de map.
!addcom -cd=30 !pronoround Pendant le freezetime, tape !0 !1 !2 ou !3 : combien de kills ce round ? Réponse à la fin du round.
!addcom -cd=30 !top Le classement des meilleurs pronos s'affiche entre deux games sur le stream.
!addcom -cd=60 !defi Propose un défi : !defi <ton idée>. Un modo valide ou pas. Pas de défi chelou.
!addcom -cd=60 !q Pose ta question : !q <question>. Elle passe entre deux games si un modo la valide.
```

Les commandes de vote elles-mêmes (`!w`, `!l`, `!0`…, `!mvp`, `!vote`) n'ont **pas besoin** d'exister dans Nightbot. L'overlay les lit directement dans le chat. Les créer dans Nightbot ferait répondre le bot à chaque vote et spammerait le chat.
