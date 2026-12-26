# Installer l'overlay

Pour Windows, avec Streamlabs Desktop. Fais les étapes dans l'ordre, hors live.

## 1. Télécharger

1. Télécharge [le ZIP de l'overlay](https://github.com/RDFormations/overlay/archive/refs/heads/main.zip).
2. Clic droit sur le ZIP → **Extraire tout**.
3. Choisis un dossier que tu ne déplaceras plus, par exemple `Documents\overlay`.

## 2. Installer

1. Ferme CS2.
2. Double-clique **`Installer.bat`** dans le dossier extrait.
3. Si Windows bloque le fichier : **Informations complémentaires** → **Exécuter quand même**.
4. Si Windows demande une autorisation pour installer Node.js : accepte.

À la fin, note le **Steam64** affiché dans la fenêtre : il sert à l'étape 5. La page **Configuration** s'ouvre dans ton navigateur.

Une fenêtre noire reste ouverte : c'est l'overlay. Tu peux la réduire, mais **ne la ferme pas**.

## 3. Mettre ta chaîne Twitch

Dans la page **Configuration** :

1. Étape 1 : écris le nom de ta chaîne.
2. Étape 3 : colle tes clés Faceit et Leetify. Les boutons de la page t'emmènent au bon endroit. Tu peux le faire plus tard.
3. Clique **Enregistrer** en bas. L'appli redémarre toute seule.

## 4. Créer les scènes dans Streamlabs

1. Ouvre Streamlabs Desktop, puis **Paramètres** → **Contrôle à distance** → **Afficher les détails**. Garde cette fenêtre sous les yeux.
2. Dans la page Configuration, étape 4, laisse **Nouvelle collection de scènes** et clique **Sauvegarder puis créer les scènes**.
3. Recopie l'**adresse**, le **port** et le **jeton**, puis clique **Continuer**. Si Streamlabs est sur ce PC, écris `127.0.0.1` même s'il affiche une adresse en `192.168…` ([pourquoi](README.md#pourquoi-streamlabs-affiche-192168)). Le port est `59650` par défaut.

![La connexion à Streamlabs dans la page Configuration](docs/screenshots/21-connexion-streamlabs.jpg)

Tes scènes actuelles ne sont pas touchées : les 7 nouvelles arrivent dans une collection à part, « Overlay CS2 ».

4. Dans Streamlabs, mets la transition entre les scènes sur **Coupure** : l'overlay joue sa propre animation.

## 5. Régler l'overlay

Ouvre **Réglages** (en haut de la page), puis dans le menu à gauche :

1. **Comptes et CS2** : colle ton Steam64 et ton pseudo Faceit, puis **Enregistrer les comptes**.
2. **Régie automatique** : coche **Piloter** à côté de Streamlabs, puis **Régie active**. Les scènes changent alors toutes seules.
3. **Thème** : choisis celui que tu veux.

## 6. Vérifier

- [ ] Lance CS2 : sur la page **Live**, **CS2** (en haut) passe au vert.
- [ ] Écris un message dans ton chat Twitch : il apparaît sur l'overlay.
- [ ] Passe de CS2 à Chrome : Streamlabs affiche la scène **Bureau**.
- [ ] Ouvre Discord sur ton écran principal : Streamlabs affiche la scène **Privé**.

C'est prêt. Les prochaines fois, double-clique **Overlay CS2** sur ton Bureau avant de lancer ton live. La page **Live** s'ouvre : c'est la seule à garder ouverte pendant le stream.

## Si ça bloque

| Problème | Solution |
|---|---|
| CS2 reste rouge | Ferme CS2 et relance-le. |
| « Rien ne répond » | Ouvre Streamlabs, puis vérifie l'adresse et le port. |
| « Vérifie le jeton » | Recopie le jeton depuis Streamlabs. |
| L'overlay est vide dans Streamlabs | Relance **Overlay CS2** : la fenêtre noire doit rester ouverte. |
| « Reached the limit of calls » ou « trop de demandes » | Mets l'overlay à jour, puis ferme et rouvre Streamlabs. |
| La webcam manque | Ajoute-la dans la scène. Sa position est dans le [tableau des scènes](README.md#paramétrer-les-scènes). |
| Tu veux tes anciennes scènes | Dans Streamlabs, reprends ton ancienne collection de scènes. |

## Pour aller plus loin

- **Commandes Nightbot** (`!rank`, `!points`…) : [Nightbot](README.md#nightbot--mettre-les-commandes-en-ligne)
- **OBS** au lieu de Streamlabs : [Paramétrer les scènes](README.md#paramétrer-les-scènes)
- **Clips automatiques à 3, 4 ou 5 kills** : [Clips Twitch](README.md#clips-twitch-automatiques)
- **Retarder le live** : [Délai du stream](README.md#délai-du-stream)
- **Mettre à jour** : clique **Mettre à jour** quand le bandeau jaune apparaît en haut de la page, ou double-clique `Mettre-a-jour.bat`. Tes réglages sont gardés.
