# overlay

Overlay CS2 pour Twitch, avec :

- l'overlay ;
- une page **Live** à garder ouverte pendant le stream, et des pages de réglages à part ;
- une régie qui pilote OBS et Streamlabs ;
- un relais pour Nightbot ;
- des jeux du chat.

Le HUD de CS2 reste à l'écran : l'overlay ajoute seulement le rating, l'ELO, la cam, le chat et les jeux du chat.

**➜ [Guide d'installation simple](INSTALLATION.md)** : 6 étapes, du téléchargement au premier test.

![Démo de l'overlay](docs/demo.gif)

Vidéo complète : [`docs/demo.mp4`](docs/demo.mp4) (45 s). Démo jouable dans le navigateur : https://claude.ai/artifact/Tg8gaUCpM3wbn939Ar6RWn

Toutes les valeurs à l'écran sont **fictives (exemple)** : 18 420, 1 842 ELO, pseudos, scores. Le fond est une capture de CS2 avec son HUD d'origine.

## Captures

Toutes les valeurs sont **fictives (exemple)**. Le fond est une capture de CS2 avec son HUD d'origine, que l'overlay ne recrée jamais.

### En jeu

| | |
|---|---|
| ![Premier en live](docs/screenshots/01-premier-live.jpg) **Premier en live** : rail sous le killfeed, cam à gauche, chat au-dessus des armes. Pendant que tu joues, tout passe en semi-transparent. | ![Pronos du chat](docs/screenshots/02-freezetime-pronos.jpg) **Freezetime** : le chat vote `!w` / `!l` pour la map et `!0`…`!3` pour le round. |
| ![!crosshair](docs/screenshots/03-crosshair.jpg) **`!crosshair`** : viseur dessiné depuis ta config CS2, affiché 8 s. | ![Round à 3 kills](docs/screenshots/04-round-3k.jpg) **Fin de round** : toast 3K et résultat du prono de round. |
| ![Spectate](docs/screenshots/05-spectate.jpg) **Mort** : rail estompé, « regarde Kyo ». Le K/D/A reste le tien. | ![Faceit](docs/screenshots/06-faceit-live.jpg) **Faceit** : ELO, session ouverte, ELO gagné depuis l'ouverture. |
| ![Mauvais compte](docs/screenshots/07-mauvais-compte.jpg) **Mauvais compte** : CS2 tourne sur un autre compte que celui affiché. | ![Fin de map](docs/screenshots/08-fin-de-map.jpg) **Fin de map** : tableau 12 s, ta ligne en jaune. |
| ![MVP du chat](docs/screenshots/09-mvp-du-chat.jpg) **Avec le tableau** : résultat du prono de map et points gagnés, pendant que le chat vote `!mvp`. | ![Menu](docs/screenshots/10-menu.jpg) **Menu** : rating en grand, forme, dernières maps, question du chat validée. |

### Autres scènes

| | |
|---|---|
| ![Scène Bureau](docs/screenshots/12-scene-bureau.jpg) **Bureau** : overlay léger sur la capture d'écran (cam, badge du rating, chat). | ![Scène Privé](docs/screenshots/13-scene-prive.jpg) **Privé** : écran opaque, rien de ton écran ne passe. Le cadre a un trou pour ta webcam ; dans cette démo, il laisse voir la capture du fond. |
| ![Scène BRB](docs/screenshots/14-scene-brb.jpg) **BRB** : « Je reviens », chrono « parti depuis », stats et chat. | ![Scène Prélive](docs/screenshots/25-scene-prelive.jpg) **Prélive** : compte à rebours avant le live, tes stats et le chat. |
| ![Scène Fin](docs/screenshots/26-scene-fin.jpg) **Fin** : résumé des games du live, prochain live, merci aux viewers qui ont parlé. | |

### L'application

Quatre pages, avec le même menu en haut :

| Page | Quand | Ce qu'on y fait |
|---|---|---|
| **Live** (`live.html`) | pendant le stream | chat, événements, scènes, questions et défis, vote de map, délai |
| **Réglages** (`control.html`) | entre deux lives | thème, modules, textes, régie, clips, jeux, points, Nightbot, comptes |
| **Configuration** (`setup.html`) | à l'installation | Twitch, CS2, clés, Streamlabs, OBS, Cloudflare, mises à jour |
| **Nouveautés** (`nouveautes.html`) | après une mise à jour | ce qui a changé depuis ta version d'avant |

![Page Live](docs/screenshots/29-live.jpg)

**Live** : le chat au milieu, les événements à droite, les actions rapides à gauche.

![Page Réglages](docs/screenshots/11-control.jpg)

**Réglages** : un sujet à la fois, avec le menu à gauche. Chaque changement est enregistré tout de suite.

| | |
|---|---|
| ![Page Configuration](docs/screenshots/15-configuration.jpg) **Configuration** (`setup.html`) : tout se règle ici, étape par étape, sans ouvrir un fichier. | ![Scènes Streamlabs](docs/screenshots/17-scenes-streamlabs.jpg) **Scènes Streamlabs** : sauvegarde, puis nouvelle collection, compléter ou écraser. |

| <img src="docs/screenshots/18-points.jpg" alt="Points de prono dans les réglages" width="360"> | **Points de prono** : le barème se règle dans **Réglages → Points**, avec le classement complet. Tu peux chercher un pseudo, ajuster ses points ou le retirer. |
|---|---|

<img src="docs/screenshots/20-delai.jpg" alt="Délai du stream dans la page Live" width="360">

**Délai** : ajouter ou retirer le délai du stream, depuis la page Live.

<img src="docs/screenshots/16-chat.jpg" alt="Chat en direct, page seule" width="300">

**Chat en direct en page seule** (`chat.html`) : pour un deuxième écran, ou comme dock dans OBS.

## Installer sur Windows (10 minutes)

Il faut : Windows 10 ou 11, CS2 sur Steam, et Streamlabs Desktop ou OBS.

**1. Télécharger**
Sur cette page GitHub : bouton vert **Code** → **Download ZIP**. Fais un clic droit sur le ZIP → **Extraire tout**, vers un dossier qui ne bougera plus, par exemple `Documents\overlay`.

**2. Installer**
Double-clique **`Installer.bat`**. Si Windows affiche « Windows a protégé votre ordinateur », clique **Informations complémentaires** → **Exécuter quand même**.
L'installateur ne pose aucune question. Il fait tout seul :
- il installe Node.js s'il manque (Windows peut demander une autorisation : accepte) ;
- il trouve Steam, CS2 et tes réglages CS2, puis pose le fichier de liaison GSI dans CS2 ;
- il crée le raccourci **Overlay CS2** sur le Bureau ;
- il lance l'overlay et ouvre la page **Configuration**.

**3. Configurer, dans la page Configuration** (`http://127.0.0.1:4177/setup.html`)
Remplis de haut en bas, puis clique **Enregistrer** : l'appli redémarre toute seule en 2 secondes.

| Étape | Ce que tu fais | Boutons de la page |
|---|---|---|
| 1. Twitch | ta chaîne, le nom affiché sur la cam, la connexion pour les clips (facultatif) | **Connecter mon compte Twitch** |
| 2. CS2 | rien si l'installateur a tout trouvé | **Détecter automatiquement**, **Écrire le fichier GSI dans CS2** |
| 3. Faceit / Leetify | colle tes clés API | **Obtenir une clé Faceit**, **Ouvrir Leetify** |
| 4. Streamlabs | colle le jeton, puis crée les scènes (voir plus bas) | **Sauvegarder puis créer les scènes**, **Restaurer** |
| 5. OBS | seulement si tu utilises OBS | — |
| 6. Nightbot | adresse fixe ou temporaire (voir plus bas) | **Ouvrir Cloudflare**, **Installer cloudflared**, **Ouvrir Nightbot** |
| 7. Système | démarrage avec Windows, mises à jour, ports | **Mettre à jour maintenant**, **Recréer le raccourci** |

Tout se règle depuis cette page : tu n'as jamais besoin d'ouvrir un fichier. Les clés et mots de passe restent dans `app\config.json`, sur ton PC. La page ne les réaffiche jamais : elle indique seulement « rempli » ou « vide ».

**4. Dans Réglages → Comptes et CS2** (`http://127.0.0.1:4177/control.html#comptes`)
- **Comptes** : pour chaque compte, le Steam64 (l'installateur affiche le tien) et le pseudo Faceit.
- **Souris, écran et viseur** : DPI et format d'écran.
- Dans CS2, tape une fois `host_writeconfig` dans la console : `!crosshair`, `!sens` et `!res` pourront lire tes réglages.

### Pendant le stream : la page Live

`http://127.0.0.1:4177/live.html` s'ouvre toute seule au lancement quand ta chaîne est réglée. C'est la seule page à garder ouverte en live.

**Événements** : subs, abonnements offerts, raids, bits, récompenses de la chaîne avec un message, séries de lives et premiers messages. L'appli y ajoute le début et la fin de tes games. Clique **Vu** quand tu as remercié la personne : le compteur dans l'onglet du navigateur indique combien il en reste. La liste repart de zéro à chaque nouveau live.
**Les dons n'y sont pas** : Twitch ne les envoie pas dans le chat. Les follows y sont si ton compte Twitch est connecté.

**Actions** : changer de scène, reprendre la régie auto, compte à rebours du Prélive, afficher un module, mode Premier ou Faceit, session, délai, questions et défis à valider, vote de map.

**Connexions** : l'état de Cloudflare, du chat Twitch, d'OBS, de Streamlabs et de Spotify, avec un bouton **Relancer** pour chacun. **Tout relancer** les relance d'un coup, sans toucher à ton live. **Redémarrer l'appli** relance l'overlay entier : il disparaît environ 3 secondes.

**Chat en direct**, au milieu. On y voit :
- l'heure, le rôle (modo, VIP, sub) et les emotes de chaque message, et « 1er message » pour un nouveau viewer ;
- les questions et défis, et les messages qui te mentionnent, mis en évidence ;
- les messages supprimés par un modo, barrés.

Tu peux filtrer les messages et envoyer un message test. Le bouton **Répondre** ouvre le chat Twitch, car l'appli le lit sans se connecter à ton compte. La même vue existe en page seule, `http://127.0.0.1:4177/chat.html` : pour un deuxième écran, ou comme dock dans OBS (Docks → Docks de navigateur personnalisés).

Ensuite, lance simplement **Overlay CS2** depuis le Bureau. Une fenêtre noire s'ouvre : laisse-la ouverte, tu peux la réduire. La fermer arrête l'overlay.
Pour voir l'overlay sans jouer, double-clique **`Demo.bat`**. Toutes les valeurs sont alors fictives (exemple).

### Paramétrer les scènes

L'overlay a **un écran par scène**. Chaque scène de Streamlabs ou OBS reçoit une source **Navigateur** 1920 × 1080 avec sa propre adresse :

| Scène | Adresse de la source Navigateur | Ce qu'on voit | Sources, de bas en haut | Webcam |
|---|---|---|---|---|
| **Jeu** | `http://127.0.0.1:4177/overlay.html?scene=jeu` | rail de stats, K/D/A, chat, pronos, tableau de fin de map. Le HUD de CS2 reste visible. | Capture CS2 (capture de jeu) → overlay → webcam | x 24, y 600, 312 × 186 |
| **Fin de map** | `…/overlay.html?scene=finmap` | la même chose que Jeu (mêmes sources, partagées) | Capture CS2 → overlay → webcam | x 24, y 600, 312 × 186 |
| **Bureau** | `…/overlay.html?scene=bureau` | cadre cam, petit badge du rating, chat en bas à droite. Ni rail ni K/D/A. | Capture de l'écran principal → overlay → webcam | x 24, y 600, 312 × 186 |
| **Privé** | `…/overlay.html?scene=prive` | écran **opaque** « Écran masqué » avec stats, pronos et chat. Rien de ton écran ne passe. | overlay → webcam (**aucune capture d'écran**) | x 96, y 400, 640 × 360 |
| **BRB** | `…/overlay.html?scene=brb` | écran **opaque** « Je reviens », avec un chrono « parti depuis », les stats et le chat | overlay seul | aucune |
| **Prélive** | `…/overlay.html?scene=prelive` | écran **opaque** « Ça commence bientôt », compte à rebours, stats et chat | overlay seul | aucune |
| **Fin** | `…/overlay.html?scene=fin` | écran **opaque** « Merci d'avoir regardé », résumé du live, prochain live, générique des viewers | overlay seul | aucune |
| **Navigateur** | `…/overlay.html?scene=web` | la fenêtre de ton navigateur, rien d'autre | Capture de la fenêtre du navigateur → overlay | aucune |
| **Full cam** | `…/overlay.html?scene=cam` | ta webcam en grand et le chat, rien d'autre | webcam → overlay (**la webcam est dessous**) | x 0, y 0, 1920 × 1080 |

Captures de ces écrans : voir [Captures](#captures), en haut de page.

Les titres des écrans Privé, BRB, Prélive et Fin se changent dans **Réglages → Écrans**. Sur la source BRB, coche **« Actualiser le navigateur quand la scène devient active »** : c'est ce qui remet le chrono à zéro. Le script ci-dessous la règle tout seul.

#### Animation entre les scènes

L'overlay couvre l'écran, la scène change dessous, puis il découvre la nouvelle, aux couleurs du thème. **Réglages → Style** → **Animation entre les scènes** : Bandes, Volets ou Aucune.

![Animation entre les scènes](docs/screenshots/27-transition.jpg)

- Dans OBS ou Streamlabs, mets la transition sur **Coupure** (Cut).
- **Vers Privé**, la scène change tout de suite et l'animation vient après : ton écran n'attend jamais.
- **Change de scène avec la régie ou les boutons de la page Live.** Si tu changes dans OBS ou Streamlabs, l'appli n'est pas prévenue avant : pas d'animation.

**Installe la source d'animation, une seule fois.** Sans elle, l'animation est jouée par deux scènes différentes et saute au moment du changement. Avec elle, une seule source couvre tout, webcam comprise, et ne se découvre qu'une fois la nouvelle scène chargée.
- **Streamlabs** : Configuration → étape 4 → **Ajouter seulement l'animation fluide**. Une source « Overlay CS2 · Animation » est posée tout en haut des scènes de l'overlay. Rien d'autre ne change. Les autres choix de cette étape l'ajoutent aussi.
- **OBS** : dans une scène, ajoute une source **Navigateur** avec `http://127.0.0.1:4177/transition.html`, en 1920 × 1080. Copie-la, puis dans chaque autre scène : clic droit → **Coller (référence)**. Mets-la tout en haut. Décoche « Éteindre la source quand elle n'est pas visible ».
- **Réglages → Style** dit si la source est bien détectée.

#### Prélive et Fin

- **Prélive** : lance la scène avec le bouton **Prélive** de la page Live, ou dans ton logiciel de stream. Le compte à rebours (10 minutes par défaut) part tout seul. Durée : **Réglages → Écrans**. **+ 5 min** et **Retirer** : page Live.
- **Fin** : bouton **Fin**. L'écran montre les games finies pendant ce live, une fois analysées par Leetify, et remercie les viewers qui ont écrit (sans les bots ni les bannis).
- **Début du live** : c'est l'affichage de Prélive. Sans Prélive, c'est le lancement de l'appli.
- **Régie automatique** : elle ne lance jamais ces deux écrans, et elle attend tant que tu y es. Quand le live démarre, clique **Reprendre l'auto**.
- Si tu changes de scène dans OBS ou Streamlabs, l'appli ne le voit que si **Piloter** est coché. Sinon, utilise **Lancer le compte à rebours**.

Tu as déjà les autres scènes ? Page Configuration → étape 4 → **Compléter mes scènes, sans écraser** ajoute celles qui manquent.

#### Navigateur et Full cam

- Lance-les avec les boutons **Navigateur** et **Full cam** de la page Live ou du téléphone. L'auto attend tant que tu y es.
- **Navigateur** ne capture que la fenêtre du navigateur, jamais l'écran entier. Mais tout ce qui est dans cette fenêtre se voit : onglets, favoris, adresse. Choisis ton navigateur à l'étape 4 avant de créer la scène.
- Mauvaise fenêtre, ou image trop petite ? Dans Streamlabs, double-clique la source **Navigateur web** pour choisir la fenêtre, puis clic droit → **Transformer** → **Ajuster à l'écran**.
- Le chat peut aussi s'afficher sur Navigateur : **Réglages → Écrans**.
- Les alertes et les récompenses attendent que tu quittes ces deux scènes, si la régie pilote ton logiciel de stream.

#### Automatiquement dans Streamlabs (conseillé)

D'abord la connexion, dans la page Configuration, étape 4 :
1. **Adresse** et **port** : garde `127.0.0.1` et `59650` si Streamlabs est sur le même PC. Sinon, recopie ceux affichés dans Streamlabs. Tu peux coller l'adresse complète, elle est découpée toute seule.
2. **Jeton** : Streamlabs → Paramètres → Contrôle à distance.
3. **Tester la connexion** dit si c'est l'adresse, le port ou le jeton qui coince. Puis **Enregistrer** en bas de page.

![Connexion à Streamlabs](docs/screenshots/21-connexion-streamlabs.jpg)

##### Pourquoi Streamlabs affiche 192.168

- `127.0.0.1` veut dire « ce PC ». Cette adresse ne marche que depuis le PC lui-même et ne change jamais.
- `192.168.…` est l'adresse de ce même PC **sur ton réseau**, donnée par ta box. Les connexions tierces servent aussi à un téléphone ou à un autre PC, qui ont besoin de cette adresse-là.

Overlay et Streamlabs sur le même PC : mets `127.0.0.1`. Si ça ne répond pas, mets l'adresse affichée dans Streamlabs. Elle peut changer quand la box ou le PC redémarre : il faut alors la recopier.

Streamlabs peut afficher plusieurs adresses à la suite (IPv4 et IPv6) : elles désignent toutes ton PC. Tu peux coller toute la liste, l'appli garde celle en `192.168…`.

L'IPv6 est accepté : `::1` (ce PC) ou `[2001:db8::20]:59650` (exemple). Une adresse en `fe80::…%12` ne l'est pas.

Chaque action sur Streamlabs **redemande l'adresse, le port et le jeton**, dans la page comme dans `Configurer-Streamlabs.bat`. Ce qui est déjà enregistré est proposé : il suffit de valider. La connexion est testée d'abord : si elle échoue, rien n'est modifié ; si elle marche, elle est enregistrée. Le jeton ne s'affiche jamais à l'écran.

Ensuite, à la même étape (ou avec **`Configurer-Streamlabs.bat`**), choisis ce qu'il faut faire de tes scènes actuelles :

| Choix | Ce qui se passe | Tes scènes actuelles |
|---|---|---|
| **Nouvelle collection de scènes** (conseillé) | crée une collection « Overlay CS2 » avec les 9 scènes complètes : capture, overlay et webcam (recopiée avec ses réglages) | **intactes** : tu repasses sur ta collection depuis le menu des collections de scènes de Streamlabs |
| **Compléter, sans écraser** | dans ta collection actuelle, crée les scènes qui manquent ; celles qui existent reçoivent seulement l'overlay, au-dessus | rien n'est supprimé ni déplacé |
| **Ajouter seulement l'animation fluide** | dans ta collection actuelle, pose la source d'animation en haut des scènes de l'overlay | rien d'autre ne change |
| **Séparer le son par application** | dans ta collection actuelle, ajoute une piste pour CS2, Discord, Spotify et le navigateur ([détails](#son-par-scène)) | « Audio du bureau » est coupé ; rien n'est supprimé |
| **Écraser** | dans ta collection actuelle, refait les 9 scènes de l'overlay de zéro (confirmation demandée) | les 9 scènes sont remplacées ; tes autres scènes ne sont pas touchées |

- **Sauvegarde automatique** : avant chaque action, tes scènes sont sauvegardées dans `app\data\backups\`. Si la sauvegarde échoue, rien n'est modifié. Le bouton **Sauvegarder seulement** en fait une à la demande.
- **Restaurer** : ferme complètement Streamlabs, clique **Restaurer** sur une sauvegarde dans la page Configuration, puis rouvre Streamlabs. L'état d'avant la restauration est lui-même sauvegardé.
- **Noms des scènes** : ce sont ceux du tableau **Réglages → Régie automatique**. Si tu les y changes, le script suit.
- **Ensuite** : dans **Réglages → Régie automatique**, coche **Piloter** à côté de Streamlabs et **Régie active** pour que les scènes changent toutes seules (CS2 → Jeu, Discord → Privé…).

#### À la main (OBS, ou si tu préfères)

Pour chaque scène du tableau ci-dessus :
1. Ajoute une source **Navigateur** avec l'adresse de la scène, en 1920 × 1080, au-dessus des captures.
2. Place ta webcam aux coordonnées indiquées : clic droit → Transformer → Modifier la transformation.

**Réglages → Écrans** a un bouton **Copier** pour chaque adresse, et un **Aperçu** de chaque écran.

### Son par scène

Pour Streamlabs, avec **Piloter** coché à côté de Streamlabs dans **Réglages → Régie automatique**.

![Pistes audio et son par scène](docs/screenshots/40-son.jpg)

- **Voir et régler les pistes** : carte **Son** de la page Live, page **Son** du téléphone, ou **Réglages → Son**. Chaque piste a un bouton Couper / Remettre et son volume.
- **Son par scène** : à chaque changement de scène, par l'appli ou à la main dans Streamlabs, les pistes se règlent **toutes seules**. Réglage de départ, à changer dans le tableau :

  | Scène | Ce qui est coupé |
  |---|---|
  | Jeu, Fin de map, Bureau | rien |
  | Privé | Discord |
  | Navigateur, Full cam | CS2 |
  | Prélive, Fin | CS2 et Discord |
  | BRB | **tout**, micro compris |

  Pour couper CS2 ou Discord seuls, il faut d'abord les séparer (plus bas). BRB marche sans ça.
- En quittant une scène, l'appli remet seulement ce qu'elle a coupé. Un micro que tu coupes toi-même reste coupé.
- **Séparer CS2 et Discord** : Configuration → étape 4 → **Séparer le son par application**, hors live, une fois les scènes créées. L'appli ajoute quatre pistes (CS2, Discord, Spotify, navigateur), puis coupe « Audio du bureau », sinon tout s'entendrait en double.
  - Un programme sans piste ne s'entend plus sur le stream. Il faut lui ajouter une source **Application Audio Capture** dans Streamlabs.
  - Les sons d'alerte de l'overlay partent sur le stream, mais plus dans ton casque.
  - Avant le live, vérifie que chaque piste bouge dans le mixeur de Streamlabs. Pour revenir en arrière : remets « Audio du bureau » et coupe les quatre pistes.
- **Limites de Streamlabs** : il ne donne pas les niveaux en direct à l'appli, et ne la laisse pas choisir les pistes d'enregistrement 1 à 6.

### Points de prono

Chaque bon prono rapporte des points au viewer. L'overlay lit les votes directement dans le chat : rien à créer dans Nightbot pour voter.

| Prono | Dans le chat | Quand | Points par défaut |
|---|---|---|---|
| Map | `!w` ou `!l` | du warmup à la fin du 1er freezetime | **3** si juste |
| Round | `!0`, `!1`, `!2` ou `!3` (3 = 3 kills ou plus) | pendant le freezetime | **1** si juste |
| Série | — | tous les **3** bons pronos d'affilée (map ou round) | **+2** de bonus |
| Participation | — | à chaque prono, juste ou pas | **0** (désactivé) |

**Une saison par mois** : le classement repart de zéro au début du mois, jamais pendant un live. L'ancien est copié avant. Le podium du mois s'affiche sur l'écran de **Fin**. Pour garder les points toute l'année, décoche **Repartir de zéro chaque mois**.

Un prono raté remet la série à zéro. Tout se règle dans **Réglages → Points**. Mettre 0 désactive une ligne.

- **À l'écran** : après chaque résultat, l'overlay affiche les points gagnés et le nombre de séries bonus. Le top 3 passe au menu de CS2, en BRB et entre deux games. `!top` dans le chat l'affiche aussi.
- **Dans le chat** : `!points` donne au viewer ses points, son rang, ses pronos justes et sa série. `!points pseudo` donne ceux d'un autre viewer. `!top` donne le top 5. Les réponses viennent de Nightbot : copie les deux commandes dans **Réglages → Commandes Nightbot**.
- **Le classement** : cherche un pseudo, puis **+1**, **−1** ou **Retirer**. **Donner** ajoute des points à n'importe qui ; un nombre négatif en retire. Les points ne descendent jamais sous 0.
- **Sauvegarde** : les points sont dans `app/data/settings.json`. Une mise à jour ne touche jamais ce fichier. **Remettre les points à zéro** demande une confirmation et copie d'abord le classement dans `app\data\backups\reglages\`.

### Récap de fin de game

![Récap de fin de game](docs/screenshots/30-recap.jpg)

Dès que la map finit, l'appli affiche ton récap pendant 20 secondes, **sans attendre Leetify** : K/D/A, headshots, kills de chaque round, multi-kills, rounds survécus, côté CT et côté T, arme en main sur tes kills. Pour le revoir : page Live, **Récap de la game**. Dans le chat : `!recap`.

- Tout vient de CS2, et seulement de **tes** stats : CS2 n'envoie ni les autres joueurs, ni les dégâts. Le tableau complet des dix joueurs arrive donc avec Leetify ou Faceit. L'appli le cherche toutes les 30 secondes, puis moins souvent, pendant 3 heures, et l'affiche quand tu n'es plus en game.
- Si l'appli est lancée en pleine game, elle n'affiche que ce qu'elle a vu.
- `!last` donne ce récap tant que Leetify n'a pas analysé la game.

### Main et smurf

Remplis le Steam64 de chaque compte dans **Réglages → Comptes et CS2**.
- **Changement automatique** : dès que CS2 est ouvert sur ton smurf, l'overlay montre les stats du smurf. Un choix fait à la main sur la page Live est gardé jusqu'au prochain changement de compte.
- **Stats regroupées** : le premier compte de la liste (ton main) compte aussi les games du smurf dans sa forme, sa moyenne Leetify et ses dernières games. Son rang et ses notes de profil restent les siens.
- Les deux options se coupent au même endroit.

### Alertes de follow, sub, raid et bits, nombre de viewers

![Alerte de follow](docs/screenshots/31-follow.jpg)

- **Réglages → Alertes**, carte **Follow** : textes, couleur, place, durée, son, et bouton **Tester l'alerte**. Par défaut elle attend la fin du round. Les follows arrivent aussi dans les événements de la page Live, en 10 secondes environ.
- Carte **Sub, réabonnement et cadeau** : mêmes réglages, à part. `{detail}` écrit ce que le viewer a fait, par exemple « se réabonne : 7 mois ». Les subs viennent du chat : pas besoin de connecter ton compte. Un lot de 5 abonnements offerts fait une seule alerte, et un sub passe avant les follows.
- Cartes **Raid** et **Bits** : mêmes réglages, avec un minimum de viewers ou de bits. Pas besoin de compte connecté. Si plusieurs alertes attendent, l'ordre est raid, sub, bits, follow.
- Carte **Présenter la chaîne d'un raideur** : juste après un raid, l'overlay montre la photo, le nom, la dernière catégorie et l'adresse de la chaîne. À la main : page **Live** → **Présenter une chaîne**. Sans compte Twitch connecté : le nom et l'adresse seulement.
- Si Streamlabs affiche déjà ces alertes, coupe-les d'un des deux côtés.
- **Nombre de viewers** : sur le cadre de la cam et sur la page Live, quand tu es en live. Pour le cacher de l'overlay : **Réglages → À l'écran**.
- Pour les follows et les viewers, il faut le compte Twitch connecté dans Configuration → Twitch. **Si tu l'avais déjà connecté pour les clips, reconnecte-le une fois** : l'appli a besoin d'un droit en plus.

### Page Live sur téléphone

![Page Live sur téléphone](docs/screenshots/38-telephone.jpg)

Change de scène sans quitter le jeu, et garde sous les yeux le chat, les viewers, le score, les événements et les demandes à valider.

1. **Configuration → 8. Téléphone → Activer.** Si Windows demande une autorisation pour Node.js, coche **Réseaux privés**.
2. Sur ton téléphone, connecté à la même box, tape l'adresse affichée (`http://…:4179`).
3. Clique **Voir le code** sur le PC et tape-le sur le téléphone. Il est demandé une fois tous les 30 jours.

- Page **Son** : coupe une piste audio de Streamlabs, remets-la ou change son volume ([détails](#son-par-scène)).
- Coupée au départ. Elle ne marche que sur ton réseau, jamais depuis Internet, et le tunnel Cloudflare n'y mène pas.
- Depuis le téléphone, on ne peut toucher ni aux réglages, ni aux clés, ni à la configuration. 5 codes faux bloquent l'appareil 5 minutes.
- Quelqu'un a vu le code ? **Changer le code** déconnecte tous les téléphones. Le mode streamer cache le code et l'adresse.
- La page n'est pas chiffrée : ne l'active pas sur un Wi-Fi public.

### Récompenses en points de chaîne

![Message en grand](docs/screenshots/37-recompense.jpg)

**Réglages → Points de chaîne**. Trois récompenses, coupées au départ : **Message en grand**, **Emote géante**, **Musique Spotify**. L'appli les crée sur ta chaîne et ne touche pas aux tiennes.

- **Il faut** une chaîne affiliée ou partenaire, et le compte Twitch connecté. **Si tu l'avais déjà connecté, reconnecte-le une fois** : l'appli a besoin d'un droit en plus.
- Rien ne passe pendant un round. Les messages attendent ton accord sur la page Live (réglable). Un message avec un lien l'attend toujours.
- Une demande refusée, ratée ou trop vieille rend les points au viewer.
- **Musique** : le viewer colle un lien Spotify ou écrit un titre, et le morceau se met dans ta file d'attente. Il faut Spotify Premium et la connexion de **Configuration → 9. Spotify**. Attention aux droits d'auteur dans tes rediffusions.

### Duels de pronos

`!duel Kyo w 10` : je défie Kyo, je mise 10 points de prono sur la victoire, Kyo a la défaite. Kyo répond `!accepte` ou `!refuse` dans les 2 minutes. Le duel se joue sur la prochaine map : le perdant donne sa mise au gagnant, une égalité rend tout. Mises dans **Réglages → Jeux du chat**. `!duels` donne la liste, une fois les commandes renvoyées à Nightbot.

### Badges de fidélité

Deux badges à côté du pseudo, dans le chat de l'overlay : **10 pronos justes** et **présent à 5 lives**. Nombres réglables dans **Réglages → Badges**. Un live compte quand le viewer écrit dans le chat, une fois par jour.

### Moments de jeu

![Fiche de map](docs/screenshots/39-fiche-map.jpg)

- **Fiche de la map** au début de la game : tes victoires, tes défaites et ta note Leetify moyenne sur cette map, d'après tes 30 dernières games.
- **Série en cours** : une animation après la game, à partir de 3 victoires d'affilée.
- **Records du live** : ta game avec le plus de kills et ton plus gros round, sur l'écran de Fin.

Tout se coupe dans **Réglages → À l'écran**. Pas de compteur de clutchs : Leetify donne une note de clutch, pas un nombre, et rien ne confirme ce chiffre chez Faceit.

### Objectifs à l'écran

![Objectif sous la cam](docs/screenshots/35-objectif.jpg)

Une barre sous ta cam pour tes **subs**, tes **follows** ou ton **rang Premier**. **Réglages → Objectifs** : coche ceux que tu veux, mets le nombre à atteindre. **Faire partir la barre d'ici** démarre la barre au nombre actuel. Avec plusieurs objectifs, ils passent chacun leur tour.

- **Affichage**, au choix pour chaque objectif : **En plus, sous le bandeau**, ou **À tour de rôle avec les bandeaux** (Discord et les tiens). À tour de rôle, il suit le rythme réglé dans **Bandeau et musique**.
- Subs et follows : compte Twitch connecté. Les subs demandent une chaîne affiliée ou partenaire.
- Rang Premier : il vient de Leetify, donc il change quand Leetify a lu ta game.
- Si le nombre n'est pas connu, l'objectif reste caché.

### Prédictions Twitch

Au début de chaque map, l'appli ouvre une prédiction en points de chaîne, puis donne le résultat à Twitch à la fin. **Réglages → Prédictions Twitch** : coupées au départ.

- **Il faut** une chaîne affiliée ou partenaire, et le compte Twitch connecté. **Si tu l'avais déjà connecté, reconnecte-le une fois** : l'appli a besoin d'un droit en plus.
- **Quand** : seulement en live, en Premier, Compétitif, Faceit et Wingman.
- **Égalité, ou game quittée depuis 15 minutes** : tout le monde récupère ses points.
- **Abandon avant la fin** : l'appli te demande le résultat sur la page Live. Tu peux aussi y terminer ou annuler à tout moment.
- Les pronos `!w` / `!l` continuent à côté, avec leurs propres points.

### Kills du round à ta mort

Quand tu meurs, l'overlay montre pendant 5 secondes combien de kills tu as faits dans ce round. Le nombre reste ensuite dans le bandeau « Mort » tant que tu regardes un coéquipier. Rien en Deathmatch ni à l'échauffement. Pour le couper : **Réglages → À l'écran**.

### Liens Steam et Faceit

`!steam` et `!faceit` donnent le lien de tes profils. Ils utilisent le premier compte de **Réglages → Comptes et CS2** (ton main), jamais celui du smurf. Renvoie les commandes à Nightbot une fois pour les ajouter : **Réglages → Commandes Nightbot**.

### Playlist YouTube

Page Live → **Playlist YouTube** : colle le lien, clique **Donner au chat**. `!playlist` donne le nom et le lien. Windows ne dit pas quelle playlist est ouverte, il faut donc coller le lien.

Pour afficher aussi la vidéo en cours (titre et chaîne) : **Réglages → Bandeau et musique → YouTube (navigateur)**. Coupé par défaut, car Windows ne dit pas de quel site vient la vidéo : le titre de toute vidéo lue dans ton navigateur peut alors s'afficher.

### Clips Twitch automatiques

Quand tu fais **3, 4 ou 5 kills dans le même round**, l'appli crée un clip Twitch toute seule. Le titre se fait tout seul aussi : « 4K sur Mirage », « ACE sur Dust2 ».

- **Un seul clip par action** : à la fin du round, à ta mort, ou après 8 secondes sans nouveau kill.
- **Durée** : de 15 à 60 secondes (le maximum de Twitch), selon le temps entre tes kills.
- **Où les voir** : page **Live**, dans les événements, avec **Voir** et **Couper**. Le lien « Couper » marche 24 heures.
- **Réglages → Clips** : activer ou couper, choisir 3, 4 ou 5 kills, faire un clip de test.
- Page Live, bouton **Clipper** : un clip des 30 dernières secondes, quand tu veux.
- Avec un délai du stream, le clip attend le même temps que la vidéo.
- Rien pendant l'échauffement ni en Deathmatch. Il faut être en live, et que les clips soient autorisés sur ta chaîne.

**Une seule fois, connecte ton compte** : Configuration → Twitch. La page te guide : tu crées une application gratuite sur la console Twitch (type de client **Public**), tu colles son ID client, puis tu valides un code sur twitch.tv. L'appli ne voit jamais ton mot de passe et reçoit seulement le droit de créer des clips et de voir tes follows. Les jetons restent dans `app\config.json`. Après 30 jours environ sans lancer l'appli, il peut falloir se reconnecter.

### Délai du stream

Pour éviter qu'un adversaire regarde ton live. Page Live, carte **Délai** : choisis une durée (15 s à 5 min, ou un nombre jusqu'à 900 s), **Ajouter le délai**, puis **Retirer le délai** quand tu veux.

| Logiciel | Ce que fait le bouton |
|---|---|
| **OBS** (activé dans la régie) | Règle le « Retard du flux » tout seul. OBS ne l'applique qu'au démarrage d'un live. Si tu es déjà en live, la page Live propose **Couper et relancer le live** et demande confirmation : les viewers voient une coupure. |
| **Streamlabs** | L'appli ne peut pas régler le délai. La page Live t'indique quoi mettre dans **Paramètres → Avancé → Délai du stream**. Clique quand même le bouton, pour que Nightbot et les votes suivent. |

Tant qu'un délai est actif, Nightbot répond avec les données que les viewers voient, pas celles du direct. Les votes `!w` / `!l`, `!mvp` et `!vote` restent ouverts plus longtemps. Le prono de round est en pause : le round serait déjà fini quand les viewers le voient commencer.

### Styles d'affichage

Huit styles, dans **Réglages → Style**. Le changement est immédiat, rien à refaire dans OBS ou Streamlabs : la cam et les scènes restent à la même place.

| Style | Ce qui change |
|---|---|
| **D'origine** (par défaut) | blocs pleins, angles coupés, six thèmes de couleur |
| **Antenne** | habillage de chaîne sport : bandeaux bleu nuit, étiquettes blanches, nom sous la cam, une case par game au menu |
| **Épuré** | sans cadre : du texte fin sur un léger dégradé sombre, points pour la forme |
| **Compact** | tes stats posées sur la cam, le côté droit du jeu reste libre, pseudo au-dessus de chaque message |
| **Street** | très grosse typo, grands aplats de couleur, écrans de pause en pleine couleur |
| **Filaire** | traits fins, étiquettes posées sur le trait, fond presque transparent |
| **Bulles** | tout en pastilles arrondies, chat en bulles, nom centré sous la cam |
| **Athlé** | police haute et tranche verticale avec le nom de la file, comme un maillot |

![Les huit styles](docs/screenshots/32-styles.jpg)

### Économie de GPU

**Réglages → Style → Économie de GPU**, active d'office. En jeu et sur le Bureau, l'overlay est redessiné seulement quand une info change : le bandeau et la musique ne bougent plus en continu.

Pour alléger aussi Streamlabs, une fois et hors live : **Configuration → 4. Streamlabs → Économiser la carte graphique**. Les sources de l'overlay passent à 30 images/s et celles des scènes cachées sont déchargées. Une sauvegarde est faite avant. L'overlay met un instant à apparaître au changement de scène, sous l'animation.

Dans **OBS**, à la main : propriétés de chaque source Navigateur de l'overlay → **Utiliser une fréquence d'images personnalisée** → 30. Pour toutes sauf Jeu, coche **Éteindre la source lorsqu'elle n'est pas visible**.

### Couleurs de chaque style

Juste en dessous du choix du style. Chaque style a ses palettes, et l'appli retient ton choix pour chacun :

- **D'origine** : Tactique brut, Néon, Arctique, Désert, Rétro, Papier
- **Antenne** : Bleu nuit, Noir et or, Vert terrain, Bordeaux, Jour (fond clair)
- **Épuré** : Blanc, Ambre, Menthe, Ciel, Corail
- **Compact** : Graphite et bleu, Graphite et vert, Graphite et jaune, Violet, Clair
- **Street** : Blanc et orange, Blanc et jaune, Blanc et vert, Blanc et bleu, Noir et rouge
- **Filaire** : Blanc, Jaune, Cyan, Vert, Orange
- **Bulles** : Pêche, Menthe, Ciel, Rose, Crème (fond clair)
- **Athlé** : Marine et or, Noir et rouge, Vert et blanc, Violet et ciel, Blanc et bleu (fond clair)

**Mes couleurs**, dernière case de la liste : tu choisis le fond, le texte, la couleur principale, la couleur Faceit et celle des défaites. L'overlay change en direct. L'appli calcule les teintes intermédiaires et te prévient si le texte se lit mal. Chaque style garde ses propres couleurs.

![Mes couleurs](docs/screenshots/34-mes-couleurs.jpg)

![Les palettes des nouveaux styles](docs/screenshots/33-palettes.jpg)

Les six thèmes du style d'origine :

![Les six thèmes](docs/screenshots/19-themes.jpg)

### Nightbot : mettre les commandes en ligne

Nightbot tourne sur Internet. Il ne peut pas lire ton PC directement : il lui faut une adresse publique. L'appli s'en occupe avec un tunnel Cloudflare (gratuit), qu'elle lance et arrête toute seule. **Le tunnel n'expose que le port 4178, qui ne sert que les réponses texte de Nightbot.** Les pages de l'appli, l'overlay, tes clés et tes fichiers restent invisibles depuis Internet.

Tout se règle dans la page Configuration, étape 6. Chaque étape a son bouton vers Cloudflare.
- **Adresse fixe (conseillé)** : il faut un nom de domaine géré par Cloudflare.
  1. Crée un tunnel dans **Cloudflare Zero Trust** → **Réseaux** → **Tunnels**.
  2. Colle la commande affichée (seul le token `eyJ…` est gardé).
  3. Côté Cloudflare, ouvre le tunnel → onglet **Routes** → **Add route** → **Published application** (l'ancien « Nom d'hôte public ») : `nightbot.ton-domaine.fr` → `http://127.0.0.1:4178`, puis écris cette adresse dans la page.
- **Adresse temporaire** : sans compte, pour tester. L'adresse change à chaque lancement.
- **Ça ne répond plus ?** Page Live → **Connexions** → **Relancer** à côté de Cloudflare. Avec une adresse temporaire, l'adresse change : recopie les commandes dans Nightbot (inutile si ton compte Nightbot est connecté).
- **cloudflared** : le bouton **Installer cloudflared** l'installe avec winget.

Ensuite, dans **Réglages → Commandes Nightbot** : l'état du tunnel s'affiche, et **Tester depuis Internet** vérifie que Nightbot pourra joindre l'appli.

**Le plus simple : connecte ton compte Nightbot.** Configuration → Nightbot → **Ton compte Nightbot** te guide (une seule fois). Ensuite, **Envoyer toutes les commandes** les ajoute d'un coup.
- L'appli ajoute ce qui manque et corrige l'adresse de ses commandes. Elle ne supprime rien, et ne touche pas à une commande du même nom que tu as écrite toi-même.
- Avec une adresse temporaire, les commandes suivent toutes seules quand l'adresse change.
- Si Nightbot n'est pas sur ta chaîne, un bouton le fait venir. Rends-le modérateur avec `/mod nightbot`.
- Droits demandés : tes commandes et la présence de Nightbot sur ta chaîne, rien d'autre. Les jetons restent dans `app\config.json`.

Sans connexion, deux façons d'ajouter chaque commande à la main :
- **Pour le chat** : colle-la dans ton chat Twitch, une par message. Nightbot doit être sur ta chaîne et modérateur.
- **Pour nightbot.tv** : sur [nightbot.tv/commands/custom](https://nightbot.tv/commands/custom), clique **Add Command**, écris le nom (`!rank`) et colle le reste dans « Message ».

 Ne crée pas `!w`, `!l`, `!0`…`!3`, `!mvp` ni `!vote` dans Nightbot : l'overlay les lit directement dans le chat.

### Fiche de la dernière game

![Fiche de la dernière game](docs/screenshots/23-fiche-game.jpg)

Elle reste 15 secondes à l'écran. En Premier, elle s'affiche toute seule après le tableau de fin de map. Sinon : commande `!fiche` dans le chat (hors game) ou bouton **Fiche de la game** de la page Live (hors round en cours).

- **Aim** : placement du viseur, temps de réaction, précision, tête, spray, contre-strafe.
- **Utility** : dégâts par HE, durée des flashs, utility perdue à la mort, grenades lancées.
- **Les barres** comparent la game à tes moyennes Leetify : à droite `▲` c'est mieux que d'habitude, à gauche `▼` moins bien.
- **Notes du profil** : Leetify donne ses notes Aim, Positioning et Utility pour le profil, pas pour un match. Elles sont donc affichées à part.

Il faut que Leetify ait analysé la game. Le bouton **Actualiser les stats** (page **Live**, ou ton téléphone) vérifie tout de suite. Leetify ne permet pas de lancer ou d'accélérer l'analyse : si la game n'est pas encore sur leetify.com, l'appli ne peut pas l'avoir. Pour couper l'affichage automatique : **Réglages → À l'écran**.

### Musique Spotify

![Spotify au-dessus de la cam](docs/screenshots/28-spotify.jpg)

Le titre, l'artiste et la pochette de ce que tu écoutes, au-dessus de la cam. **Rien à connecter** : ni compte, ni clé. L'appli lit la session multimédia de Windows, et seulement celle de Spotify.

- Il faut **l'application Spotify** sur le PC du stream. Le site web et le téléphone ne sont pas lus.
- En pause, le module se cache. **Réglages → Bandeau et musique** : tout le morceau, ou quelques secondes à chaque nouveau titre.
- `!song` dans le chat donne le titre (commande à ajouter dans Nightbot, comme les autres).
- Si Windows ne donne pas la session, l'appli lit le titre de la fenêtre Spotify : titre et artiste, sans pochette.

### Bandeaux sous la cam

![Bandeau sous la cam](docs/screenshots/24-bandeau-discord.jpg)

Des bandeaux animés juste sous la cam, qui tournent : Discord, Insta, horaires, code promo… Jusqu'à 8. Tout est dans **Réglages → Bandeau et musique**.

- **Ajouter un bandeau** : un texte du haut, puis soit une commande (« Tape !insta dans le chat »), soit une simple ligne de texte.
- **Bandeaux automatiques** : dernier follow, dernier sub et série de victoires, à tour de rôle avec les tiens. Ils se coupent dans la même page.
- **La rotation** : un bandeau à chaque passage (toutes les 5 minutes au départ, pendant 20 secondes), puis le suivant. En « Tout le temps », ils s'enchaînent. Sur les scènes Prélive et Fin, ils s'enchaînent toujours.
- **La réponse de Nightbot** : écris-la dans le bandeau, puis **Réglages → Commandes Nightbot → Envoyer toutes les commandes**. Sans compte connecté : **Copier pour le chat**, et colle dans ton chat Twitch. Pas besoin de Cloudflare pour la copie.

### Durée des messages du chat

**Réglages → À l'écran** → **Les messages du chat restent à l'écran** : toujours (par défaut), ou de 5 secondes à 5 minutes. Seul l'overlay change : le chat de la page Live garde tout.

### Modération du chat

Un message supprimé par Nightbot ou un modo disparaît aussitôt de l'overlay, comme tous ceux d'un viewer exclu ou banni. Sa question ou son défi disparaît aussi.

Le **tout premier message** d'un viewer sur ta chaîne attend 3 secondes avant de s'afficher : si Nightbot le supprime, les viewers ne le voient jamais dans l'overlay. Durée réglable dans **Réglages → À l'écran** (0 à 10 secondes). Les modos, VIP et subs passent tout de suite, et la page Live montre chaque message sans attendre.

### Mode streamer

Pour montrer une de ces pages en live, clique **Mode streamer** en haut de la page. Le réglage vaut pour les trois pages et reste actif au prochain lancement.

![Page Configuration en mode streamer](docs/screenshots/22-mode-streamer.jpg)

- **Caché** : adresses, ports, clés, comptes (nom, Steam64, pseudo Faceit), dossiers, listes d'applis, fenêtre au premier plan, journal, commandes Nightbot. Dans les messages, les adresses et chemins sont remplacés par `•••••`.
- **Toujours lisible** : boutons, délai, scènes, thèmes, jeux du chat, points, chat.
- **Tout marche normalement** : tu peux écrire dans un champ caché, et les boutons **Copier** copient la vraie valeur.
- **Pas couvert** : la fenêtre noire de l'overlay, les fichiers `.bat`, Streamlabs lui-même et la page `state.json`. Ne les montre pas en live.

### Mettre à jour

Quand une nouvelle version est poussée sur `main`, un **bandeau jaune** apparaît en haut de la page (vérification au lancement, puis toutes les 2 heures). Clique **Mettre à jour** : l'appli télécharge, installe et redémarre toute seule. Les sources Navigateur de Streamlabs et OBS se rechargent aussi.

| Autre façon | Quand s'en servir |
|---|---|
| **Au lancement** : Configuration, étape 7, coche « Mettre à jour tout seul à chaque lancement », puis **Enregistrer** | pour ne plus y penser. Jamais pendant le live ; sans Internet, l'appli démarre normalement. |
| **`Mettre-a-jour.bat`** | overlay fermé, ou page qui ne s'affiche plus |
| Configuration, étape 7 : **Mettre à jour maintenant** | pour vérifier et installer tout de suite |

**Après la mise à jour, la page Nouveautés te montre ce qui a changé.** Elle prend tout depuis la version que tu avais, même si tu as sauté plusieurs mises à jour, avec en haut ce qu'il reste à faire de ton côté. Tant que tu ne l'as pas ouverte, un bandeau te le rappelle. Tu la retrouves dans le menu du haut.

![Page Nouveautés](docs/screenshots/36-nouveautes.jpg)

Évite de mettre à jour en plein live : l'overlay disparaît quelques secondes. Si un fichier ne peut pas être remplacé, la version d'avant est remise en place.

**Ta configuration n'est jamais écrasée.**
- **Fichiers protégés** : la mise à jour ne touche ni à `app\config.json` (clés, jetons, tunnel), ni à `app\data\` (comptes, règles de la régie, jeux du chat, points, sauvegardes de scènes).
- **Rien n'est supprimé** : un fichier que tu as ajouté reste en place.
- **Copie avant** : ta configuration et chaque fichier remplacé sont copiés d'abord dans `app\data\backups\maj-…`.
- **Nouveaux réglages** : ils arrivent avec leur valeur par défaut, sans changer les tiens.
- **Installer.bat** : le relancer ne remplace rien non plus. Il complète `config.json` et garde le mot de passe GSI et les dossiers déjà choisis. L'ancien `config.json` est copié avant.
- **Fichier abîmé** (coupé, mal édité au Bloc-notes) : l'appli ne l'écrase jamais.
  - Un `config.json` illisible n'est pas réécrit : la page Configuration et Installer.bat refusent d'enregistrer et disent quoi faire.
  - Un `settings.json` illisible est mis de côté. La page Live affiche un bandeau rouge avec l'emplacement de la copie.
- **Copies automatiques** dans `app\data\backups\reglages\` (les 20 dernières de chaque sorte) :
  - `settings-….json` : tes réglages (comptes, régie, jeux du chat, points), copiés à chaque lancement ;
  - `config-….json` : `config.json`, copié avant chaque changement fait dans la page Configuration ou par Installer.bat ;
  - `points-….json` : le classement, copié avant chaque remise à zéro, à la main ou en début de mois.
  - Pour revenir en arrière : ferme l'appli, copie le fichier voulu à la place de `app\data\settings.json` (ou `app\config.json`) en enlevant la date du nom, puis relance.

À la main, ça marche aussi. Télécharge le ZIP et copie son contenu par-dessus le dossier, en choisissant « Remplacer ». `config.json` et `data\` ne sont pas dans le ZIP, ils sont donc conservés.

### Désinstaller

1. Supprime le dossier.
2. Supprime le raccourci du Bureau. Supprime aussi celui du démarrage, s'il existe : touche Windows + R → `shell:startup`.
3. Supprime `gamestate_integration_overlay.cfg` dans `…\Counter-Strike Global Offensive\game\csgo\cfg\`.
4. Pour Streamlabs, supprime la collection « Overlay CS2 » depuis son menu des collections de scènes.

### Si ça ne marche pas

| Problème | Solution |
|---|---|
| « Le port 4177 est déjà pris » | L'overlay tourne déjà dans une autre fenêtre. Ferme-la, ou utilise celle-là. |
| L'overlay ne bouge pas en jeu | Relance CS2 après l'installation. Le fichier GSI n'est lu qu'au démarrage de CS2. Dans la page Configuration, étape 2, l'état doit afficher « CS2 connecté ». |
| La source Navigateur reste vide | La fenêtre noire de l'overlay doit être ouverte, et l'adresse exactement celle du tableau des scènes. |
| « Streamlabs injoignable » | Streamlabs doit être ouvert, et le jeton collé à l'étape 4. Vérifie l'**adresse** et le **port** au même endroit (`127.0.0.1` et `59650` par défaut), puis clique **Tester la connexion**. Si tu l'as régénéré dans Streamlabs, recolle-le. |
| « Reached the limit of calls » ou « trop de demandes » | Mets l'overlay à jour, puis ferme et rouvre Streamlabs. |
| Nightbot répond une erreur | Regarde l'état du tunnel à l'étape 6 et clique « Tester depuis Internet ». En adresse temporaire, l'adresse a peut-être changé. |
| « Windows a protégé votre ordinateur » | **Informations complémentaires** → **Exécuter quand même**. Les scripts sont lisibles dans le dossier. |

## Essayer

Sous Windows : double-clique `Demo.bat`. Sur un autre système : `cd app` puis `npm run demo`, et ouvre http://127.0.0.1:4177/live.html. Le bandeau « Démo » fait défiler tous les états.

Pour régénérer les captures et la vidéo : `node tools/record-demo.cjs demo-out`, pendant que la démo tourne.

- Réglages en détail (régie, jeux du chat, fichiers) : [`app/README.md`](app/README.md)
- Spécification (données, commandes Nightbot, JSON) : [`docs/overlay-design.md`](docs/overlay-design.md)
