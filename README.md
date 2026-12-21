# overlay

Overlay CS2 pour Twitch, avec :

- l'overlay ;
- un panneau pour le streamer ;
- une régie qui pilote OBS et Streamlabs ;
- un relais pour Nightbot ;
- des jeux du chat.

Le HUD de CS2 reste à l'écran : l'overlay ajoute seulement le rating, l'ELO, la cam, le chat et les jeux du chat.

![Démo de l'overlay](docs/demo.gif)

Vidéo complète : [`docs/demo.mp4`](docs/demo.mp4) (48 s). Démo jouable dans le navigateur : https://claude.ai/artifact/Tg8gaUCpM3wbn939Ar6RWn

Toutes les valeurs à l'écran sont **fictives (exemple)** : 18 420, 1 842 ELO, pseudos, scores. Le fond est une capture de CS2 avec son HUD d'origine.

## Captures

| | |
|---|---|
| ![Premier en live](docs/screenshots/01-premier-live.jpg) **Premier en live** : rail sous le killfeed, cam à gauche, chat au-dessus des armes. | ![Pronos du chat](docs/screenshots/02-freezetime-pronos.jpg) **Freezetime** : le chat vote `!w` / `!l` pour la map. |
| ![!crosshair](docs/screenshots/03-crosshair.jpg) **`!crosshair`** : viseur dessiné depuis la config CS2, affiché 8 s. | ![Round à 3 kills](docs/screenshots/04-round-3k.jpg) **Fin de round** : toast 3K et résultat du prono de round. |
| ![Spectate](docs/screenshots/05-spectate.jpg) **Mort** : rail estompé, « regarde Kyo ». Le K/D/A reste celui du streamer. | ![Faceit](docs/screenshots/06-faceit-live.jpg) **Faceit** : ELO, session ouverte et ELO gagné depuis l'ouverture. |
| ![Mauvais compte](docs/screenshots/07-mauvais-compte.jpg) **Mauvais compte** : CS2 tourne sur un autre compte que celui affiché. | ![Fin de map](docs/screenshots/08-fin-de-map.jpg) **Fin de map** : tableau 12 s, la ligne du streamer en jaune. |
| ![MVP du chat](docs/screenshots/09-mvp-du-chat.jpg) **Après le tableau** : résultat du prono de map, puis vote `!mvp`. | ![Menu](docs/screenshots/10-menu.jpg) **Menu** : rating en grand, forme, dernières maps, question du chat validée. |

![Panneau control.html](docs/screenshots/11-control.jpg)

**`control.html`** : mode, compte, session Faceit, régie OBS et Streamlabs, règles de scènes, jeux du chat, commandes Nightbot à copier.

## Essayer

```
cd app
npm run demo
```

Ouvre ensuite http://127.0.0.1:4177/control.html : le bandeau « Démo » fait défiler tous les états.

Pour régénérer les captures et la vidéo : `node tools/record-demo.cjs demo-out`, pendant que la démo tourne.

- Installation et réglages : [`app/README.md`](app/README.md)
- Spécification (données, commandes Nightbot, JSON) : [`docs/overlay-design.md`](docs/overlay-design.md)
