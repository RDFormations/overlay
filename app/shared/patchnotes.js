// Nouveautés, de la plus récente à la plus ancienne. Page : /nouveautes.html
// À chaque mise à jour qui change quelque chose pour le streamer, ajouter une entrée EN HAUT :
//   at    : l'heure d'écriture (UTC). Elle doit être après le commit précédent et avant celui-ci.
//   todo  : ce que le streamer doit faire, s'il y a quelque chose à faire
//   items : [titre, explication, lien « où le régler » (facultatif)]
export const NOTES = [
  {
    at: '2026-12-31T21:08:59Z', title: 'Pistes audio sur le téléphone',
    items: [['Page Son', 'Sur ton téléphone, coupe une piste ou change son volume sans quitter le jeu.', '/setup.html#telephone']],
  },
  {
    at: '2026-12-31T21:06:55Z', title: 'Scènes Navigateur et Full cam, son par scène',
    todo: [
      ['Crée les deux scènes', 'Streamlabs ouvert : étape 4, choisis ton navigateur, puis « Compléter mes scènes, sans écraser ». Une sauvegarde est faite avant.', '/setup.html#streamlabs'],
      ['Sépare CS2 et Discord', 'Ensuite, hors live : même étape, « Séparer le son par application ». « Audio du bureau » est coupé pour ne pas doubler le son.', '/setup.html#streamlabs'],
    ],
    items: [
      ['Scène Navigateur', 'Montre seulement la fenêtre de ton navigateur. Le chat y est en option.', '/control.html#textes'],
      ['Scène Full cam', 'Ta webcam en grand, avec le chat et rien d’autre.', '/live.html'],
      ['Le son suit la scène', 'Les pistes se règlent toutes seules à chaque changement de scène. BRB : aucun son, micro compris. Tu choisis les pistes de chaque scène dans un tableau.', '/control.html#son'],
      ['Pistes audio dans l’appli', 'Vois chaque piste de Streamlabs, coupe-la ou change son volume depuis la page Live.', '/live.html'],
    ],
  },
  {
    at: '2026-12-29T16:13:24Z', title: 'Stats Leetify plus rapides',
    items: [
      ['Bouton « Actualiser les stats »', 'Sur la page Live et sur ton téléphone. Il dit si ta game est arrivée, ou si Leetify ne l’a pas encore.', '/live.html'],
      ['Vérification toutes les 30 secondes', 'Après une game, l’appli regarde bien plus souvent si Leetify ou Faceit a fini. Avant, elle pouvait attendre jusqu’à 15 minutes de trop.'],
    ],
  },
  {
    at: '2026-12-26T15:08:42Z', title: 'Économie de GPU',
    todo: [
      ['Allège Streamlabs', 'Hors live, Streamlabs ouvert : étape 4, choisis « Économiser la carte graphique ». Une sauvegarde est faite avant.', '/setup.html#streamlabs'],
    ],
    items: [
      ['Overlay plus léger en jeu', 'Le bandeau et la musique ne bougent plus en continu : l’overlay est redessiné seulement quand une info change. Actif d’office, tu peux le couper.', '/control.html#theme'],
    ],
  },
  {
    at: '2026-12-26T06:41:49Z', title: 'Téléphone, points de chaîne, duels, badges et moments de jeu',
    todo: [
      ['Active la page sur ton téléphone', 'Elle est coupée au départ. La page te donne l’adresse et le code.', '/setup.html#telephone'],
      ['Reconnecte ton compte Twitch', 'Seulement si tu veux les récompenses en points de chaîne : l’appli a besoin d’un droit en plus.', '/setup.html#twitch'],
      ['Connecte Spotify', 'Seulement pour la récompense « Choisir une musique ». Il faut Spotify Premium.', '/setup.html#spotify'],
      ['Renvoie les commandes à Nightbot', 'Pour avoir !duels, la liste des duels en cours.', '/control.html#nightbot'],
    ],
    items: [
      ['Page Live sur téléphone', 'Change de scène, lis le chat, vois tes viewers et valide les demandes sans quitter le jeu. Sur ton réseau, avec un code.', '/setup.html#telephone'],
      ['Récompenses en points de chaîne', 'Message en grand, emote géante ou musique Spotify. Coupées au départ. Chaîne affiliée ou partenaire seulement.', '/control.html#recompenses'],
      ['Duel de pronos', 'Deux viewers misent leurs points de prono l’un contre l’autre sur la prochaine map, avec !duel.', '/control.html#jeux'],
      ['Badges de fidélité', '10 pronos justes, présent à 5 lives : un badge à côté du pseudo dans le chat de l’overlay.', '/control.html#badges'],
      ['Chaîne d’un raideur', 'Après un raid, l’overlay présente la chaîne qui arrive. Aussi à la main, depuis la page Live.', '/control.html#alertes'],
      ['Dernier follow, dernier sub et série en bandeau', 'À tour de rôle avec Discord et tes autres bandeaux.', '/control.html#habillage'],
      ['Moments de jeu', 'Fiche de la map au début de la game, animation de série, et records du live sur l’écran de Fin.', '/control.html#ecran'],
    ],
  },
  {
    at: '2026-12-26T06:18:56Z', title: 'Objectifs à tour de rôle avec les bandeaux',
    items: [
      ['Affichage des objectifs', 'Pour chaque objectif, choisis : en plus sous le bandeau, ou à tour de rôle avec Discord et tes autres bandeaux.', '/control.html#objectifs'],
    ],
  },
  {
    at: '2026-12-26T06:14:00Z', title: 'Animations fluides, objectifs, raids, saisons et prédictions',
    todo: [
      ['Installe l’animation fluide', 'Streamlabs ouvert : étape 4, choisis « Ajouter seulement l’animation fluide ». Une sauvegarde est faite avant.', '/setup.html#streamlabs'],
      ['Reconnecte ton compte Twitch', 'Seulement si tu veux le compteur de subs ou les prédictions : l’appli a besoin de deux droits en plus.', '/setup.html#twitch'],
    ],
    items: [
      ['Changement de scène plus propre', 'L’écran se couvre, reste couvert pendant que Streamlabs change et charge la scène, puis se découvre. L’animation n’est plus coupée en deux.', '/control.html#theme'],
      ['Fin des blocages', 'Avec toutes les scènes ouvertes, une limite du navigateur pouvait bloquer les pochettes de musique et l’écran BRB. C’est corrigé.'],
      ['Objectifs à l’écran', 'Une barre sous ta cam pour tes subs, tes follows ou ton rang Premier.', '/control.html#objectifs'],
      ['Alertes de raid et de bits', 'Mêmes réglages que les follows et les subs, avec un minimum de viewers ou de bits.', '/control.html#alertes'],
      ['Points de prono par saison', 'Le classement repart de zéro chaque mois, jamais pendant un live. Le podium passe sur l’écran de Fin.', '/control.html#points'],
      ['Prédictions Twitch', 'Une prédiction en points de chaîne à chaque map, terminée toute seule. Coupées au départ. Chaîne affiliée ou partenaire seulement.', '/control.html#predictions'],
      ['Cette page', 'Après une mise à jour, tu vois tout ce qui a changé depuis ta version d’avant.'],
    ],
  },
  {
    at: '2026-12-26T06:02:38Z', title: 'Quatre styles de plus et tes propres couleurs',
    items: [
      ['Styles Street, Filaire, Bulles et Athlé', 'En plus des quatre premiers. Celui que tu avais reste en place.', '/control.html#theme'],
      ['Mes couleurs', 'Dans chaque style, choisis toi-même le fond, le texte et les couleurs.', '/control.html#theme'],
      ['Alertes de sub', 'Subs, réabonnements et cadeaux à l’écran.', '/control.html#alertes'],
      ['Kills avant de mourir', 'À ta mort, l’overlay affiche tes kills du round.', '/control.html#ecran'],
      ['!steam et !faceit', 'Nightbot donne tes liens. Renvoie les commandes à Nightbot pour les avoir.', '/control.html#nightbot'],
    ],
  },
  {
    at: '2026-12-26T05:50:31Z', title: 'Nouveaux styles et modération du chat',
    items: [
      ['Styles Antenne, Épuré et Compact', 'D’autres mises en page, pas seulement d’autres couleurs. Chacun a ses palettes.', '/control.html#theme'],
      ['Messages supprimés', 'Un message retiré par Nightbot ou un modo disparaît aussi de l’overlay.'],
      ['Premier message retardé', 'Le tout premier message d’un viewer attend quelques secondes, le temps de le modérer.', '/control.html#ecran'],
    ],
  },
  {
    at: '2026-12-26T05:42:06Z', title: 'Récap de fin de game et alertes de follow',
    items: [
      ['Récap de la game', 'Dès la fin de la map, avant même que Leetify ait fini.', '/control.html#ecran'],
      ['Alertes de follow et nombre de viewers', 'Avec ton compte Twitch connecté.', '/control.html#alertes'],
      ['Main et smurf', 'L’overlay suit le compte ouvert dans CS2, et le main peut compter les games du smurf.', '/control.html#comptes'],
      ['!playlist', 'Nightbot donne la playlist YouTube que tu écoutes.', '/live.html#plBox'],
      ['Musique du navigateur', 'YouTube peut s’afficher comme Spotify.', '/control.html#habillage'],
    ],
  },
  {
    at: '2026-12-24T21:07:50Z', title: 'Bandeaux perso et tunnel plus clair',
    items: [
      ['Tes propres bandeaux', 'Jusqu’à 8 bandeaux sous la cam, à tour de rôle.', '/control.html#habillage'],
      ['Tunnel Cloudflare', 'Le jeton est vérifié quand tu le colles, et l’appli dit la vraie raison d’une panne.', '/setup.html#nightbot'],
    ],
  },
  {
    at: '2026-12-23T19:29:08Z', title: 'Nightbot en un clic',
    items: [
      ['Connexion Nightbot', 'L’appli envoie toutes les commandes elle-même.', '/setup.html#nbAccount'],
      ['Relancer une connexion', 'Cloudflare, chat, Streamlabs : un bouton sur la page Live.', '/live.html#linkBox'],
    ],
  },
  {
    at: '2026-12-23T01:05:56Z', title: 'Page Live et clips automatiques',
    items: [
      ['Trois pages séparées', 'Live pendant le stream, Réglages entre deux lives, Configuration pour installer.', '/live.html'],
      ['Clips automatiques', 'Un clip Twitch à 3, 4 ou 5 kills dans le round.', '/control.html#clips'],
    ],
  },
  {
    at: '2026-12-22T18:57:33Z', title: 'Prélive, Fin et musique',
    items: [
      ['Scènes Prélive et Fin', 'Compte à rebours avant le live, résumé et remerciements à la fin.', '/control.html#textes'],
      ['Animations entre les scènes', 'Bandes ou volets, aux couleurs de ton style.', '/control.html#theme'],
      ['Spotify', 'Titre, artiste et pochette au-dessus de la cam, et la commande !song.', '/control.html#habillage'],
      ['Bandeau Discord', 'Un bandeau animé sous la cam.', '/control.html#habillage'],
      ['Fiche de la dernière game', 'Visée et grenades en détail.', '/control.html#ecran'],
    ],
  },
  {
    at: '2026-12-22T15:56:24Z', title: 'Mode streamer, mises à jour en un clic, points de prono',
    items: [
      ['Mode streamer', 'Cache toutes les valeurs des pages de réglage si tu les montres en live.', '/setup.html'],
      ['Mise à jour facile', 'Depuis le bandeau, au lancement, ou avec le fichier .bat. Ta configuration est gardée.', '/setup.html'],
      ['Points de prono', 'Barème, séries, classement, !points et !top.', '/control.html#points'],
      ['Délai du stream', 'Se met et s’enlève depuis la page Live.', '/live.html#delayBox'],
    ],
  },
  {
    at: '2026-12-21T20:49:28Z', title: 'Première version',
    items: [
      ['L’overlay', 'Stats Premier et Faceit, chat, pronos, tableau de fin de map, un écran par scène.'],
      ['Régie automatique', 'La scène change toute seule selon ce que tu fais.', '/control.html#regie'],
      ['Scènes Streamlabs', 'Créées pour toi, avec sauvegarde avant.', '/setup.html#streamlabs'],
    ],
  },
];
export const notesSince = (date) => NOTES.filter((n) => Date.parse(n.at) > Date.parse(date));
