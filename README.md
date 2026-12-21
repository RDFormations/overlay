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

## Installer sur Windows (10 minutes)

Il faut : Windows 10 ou 11, CS2 sur Steam, Streamlabs Desktop ou OBS.

**1. Télécharger**
Sur cette page GitHub : bouton vert **Code** → **Download ZIP**. Fais un clic droit sur le ZIP → **Extraire tout**, vers un dossier qui ne bougera plus, par exemple `Documents\overlay`.

**2. Installer**
Dans ce dossier, double-clique **`Installer.bat`**. Si Windows affiche « Windows a protégé votre ordinateur », clique **Informations complémentaires** → **Exécuter quand même**.
Le script fait tout seul :
- il installe Node.js s'il manque (Windows peut demander une autorisation : accepte) ;
- il trouve Steam, CS2 et le dossier de tes réglages CS2 ;
- il pose le fichier de liaison GSI dans CS2, avec un mot de passe généré au hasard ;
- il te pose quelques questions. Toutes sont facultatives : Entrée pour passer.
  - ta chaîne Twitch, le nom affiché sur la cam ;
  - tes clés Faceit et Leetify ;
  - le mot de passe OBS ou le jeton Streamlabs ;
  - le mode Nightbot (voir plus bas) ;
- il crée le raccourci **Overlay CS2** sur le Bureau, et propose le lancement au démarrage de Windows.

Pour changer une réponse plus tard, relance `Installer.bat` : il garde tout ce que tu ne retapes pas.

**3. Lancer**
Double-clique **Overlay CS2** sur le Bureau. Une fenêtre noire s'ouvre : laisse-la ouverte, tu peux la réduire. La fermer arrête l'overlay. Le panneau de contrôle s'ouvre dans ton navigateur.
Si CS2 était ouvert pendant l'installation, relance-le une fois.

**4. Ajouter l'overlay au stream**
Dans Streamlabs ou OBS, ajoute une source **Navigateur** :
- URL : `http://127.0.0.1:4177/overlay.html` ;
- taille : 1920 × 1080 ;
- place-la **au-dessus** de la capture du jeu.

Place ta webcam sous le cadre : x 24, y 600, taille 312 × 186.

**5. Dans le panneau** (`http://127.0.0.1:4177/control.html`)
- **Comptes** : pour chaque compte, le Steam64 (l'installateur affiche le tien à la fin) et le pseudo Faceit.
- **Saisies manuelles** : DPI et format d'écran.
- Dans CS2, tape une fois `host_writeconfig` dans la console : `!crosshair`, `!sens` et `!res` pourront lire tes réglages.

Pour voir l'overlay sans jouer, double-clique **`Demo.bat`**. Toutes les valeurs sont alors fictives (exemple).

### Nightbot : mettre les commandes en ligne

Nightbot tourne sur Internet. Il ne peut pas lire ton PC directement : il lui faut une adresse publique. L'appli s'en occupe avec un tunnel Cloudflare (gratuit), qu'elle lance et arrête toute seule. **Le tunnel n'expose que le port 4178, qui ne sert que les réponses texte de Nightbot.** Le panneau, l'overlay, tes clés et tes fichiers restent invisibles depuis Internet.

**Option 1 : adresse fixe (recommandée).** Il faut un nom de domaine géré par Cloudflare : un compte Cloudflare gratuit, avec le DNS du domaine chez Cloudflare.
1. Sur dash.cloudflare.com, va dans **Zero Trust** → **Réseaux** → **Tunnels**. Selon la version du site, c'est parfois **Connecteurs**. Clique **Créer un tunnel** → **Cloudflared** et nomme-le, par exemple `overlay`.
2. Cloudflare affiche une commande d'installation qui contient un long token commençant par `eyJ`. **Copie-la, mais ne la lance pas.**
3. Dans **Nom d'hôte public** (Public hostname) :
   - sous-domaine : `nightbot` ;
   - domaine : le tien ;
   - service : **HTTP**, URL `127.0.0.1:4178`.

   Enregistre.
4. Relance `Installer.bat`, choisis **1** au moment de Nightbot, colle la commande copiée, puis tape l'adresse, par exemple `nightbot.ton-domaine.fr`. L'installateur ajoute `cloudflared` s'il manque.

**Option 2 : adresse temporaire (pour tester).** Choisis **2** dans `Installer.bat`. Il ne faut ni compte ni domaine. En revanche, l'adresse (`…trycloudflare.com`) change à chaque lancement, et il faudra alors recoller les commandes dans Nightbot.

**Ensuite, dans les deux cas :**
- Lance l'overlay. Dans le panneau, la section **Commandes Nightbot** affiche « Tunnel en ligne » et remplit l'adresse toute seule.
- Le bouton **Tester depuis Internet** vérifie que Nightbot pourra joindre le relais.
- Nightbot doit être modérateur de ta chaîne. Clique **Copier** sur chaque commande, puis colle-la dans ton chat Twitch : c'est un `!addcom` tout prêt. À faire une seule fois si l'adresse est fixe.
- Ne crée pas `!w`, `!l`, `!0`…`!3`, `!mvp` ni `!vote` dans Nightbot : l'overlay les lit directement dans le chat.

### Mettre à jour

1. Ferme la fenêtre de l'overlay.
2. Télécharge le nouveau ZIP et copie son contenu **par-dessus** l'ancien dossier, en choisissant « Remplacer ». Tes réglages (`app\config.json` et `app\data\`) ne sont pas dans le ZIP : ils sont conservés.
3. Relance **Overlay CS2**.

### Désinstaller

1. Supprime le dossier.
2. Supprime le raccourci du Bureau. Supprime aussi celui du démarrage, s'il existe : touche Windows + R → `shell:startup`.
3. Supprime `gamestate_integration_overlay.cfg` dans `…\Counter-Strike Global Offensive\game\csgo\cfg\`.

### Si ça ne marche pas

| Problème | Solution |
|---|---|
| « Le port 4177 est déjà pris » | L'overlay tourne déjà dans une autre fenêtre. Ferme-la, ou utilise celle-là. |
| L'overlay ne bouge pas en jeu | Relance CS2 après l'installation. Le fichier GSI n'est lu qu'au démarrage de CS2. |
| La source Navigateur reste vide | Vérifie que la fenêtre noire de l'overlay est ouverte et que l'URL est exactement `http://127.0.0.1:4177/overlay.html`. |
| Nightbot répond une erreur | Dans le panneau, regarde l'état du tunnel et clique « Tester depuis Internet ». En adresse temporaire, l'adresse a peut-être changé. |
| « Windows a protégé votre ordinateur » | **Informations complémentaires** → **Exécuter quand même**. Les scripts sont lisibles dans le dossier. |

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

Sous Windows : double-clique `Demo.bat`. Sur un autre système : `cd app` puis `npm run demo`, et ouvre http://127.0.0.1:4177/control.html. Le bandeau « Démo » fait défiler tous les états.

Pour régénérer les captures et la vidéo : `node tools/record-demo.cjs demo-out`, pendant que la démo tourne.

- Réglages en détail (régie, jeux du chat, fichiers) : [`app/README.md`](app/README.md)
- Spécification (données, commandes Nightbot, JSON) : [`docs/overlay-design.md`](docs/overlay-design.md)
