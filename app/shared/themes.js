// Thèmes de l'overlay : mêmes éléments, mêmes places. Seuls couleurs, coins et effets changent (public/themes.css).
// colors : fond, accent Premier, accent Faceit, texte (pour la pastille du panneau).
export const THEMES = [
  { id: 'tactique', label: 'Tactique brut', note: 'Jaune acide, angles coupés', colors: ['#0d0d0e', '#e4ff1a', '#ff5b1f', '#f1eee6'] },
  { id: 'neon', label: 'Néon', note: 'Cyan et rose, lueurs', colors: ['#0a0716', '#25f4ee', '#ff3fa4', '#f4f0ff'] },
  { id: 'arctique', label: 'Arctique', note: 'Bleu glacé, coins ronds', colors: ['#0c1a2a', '#8fdcff', '#ffa45c', '#eef7ff'] },
  { id: 'desert', label: 'Désert', note: 'Sable et terre, sobre', colors: ['#221a12', '#f0b44c', '#ff7a4d', '#f7ead2'] },
  { id: 'retro', label: 'Rétro', note: 'Écran vert, lignes de balayage', colors: ['#04120a', '#5dff8f', '#ffb547', '#d6ffe2'] },
  { id: 'papier', label: 'Papier', note: 'Fond clair, encre rouge', colors: ['#f4f0e6', '#d92b1f', '#c24a00', '#17150f'] },
];
// Styles : mise en page, police et formes différentes (public/styles.css). Les thèmes ci-dessus vont avec « origine ».
export const STYLES = [
  { id: 'origine', label: "D'origine", note: 'Blocs pleins, angles coupés, six thèmes de couleur' },
  { id: 'antenne', label: 'Antenne', note: 'Habillage de chaîne sport : bandeaux bleu nuit, étiquettes blanches, nom sous la cam' },
  { id: 'epure', label: 'Épuré', note: 'Sans cadre : du texte fin posé sur le jeu, avec une ombre pour rester lisible' },
  { id: 'compact', label: 'Compact', note: 'Tes stats posées sur la cam, le côté droit du jeu reste libre' },
];
// Palettes de chaque style. La première est celle par défaut. Le style d'origine utilise THEMES.
// colors (pastille du panneau) : fond, couleur forte, couleur secondaire, texte. Les valeurs réelles sont dans public/palettes.css.
export const PALETTES = {
  origine: THEMES,
  antenne: [
    { id: 'nuit', label: 'Bleu nuit', note: 'Blanc et rouge', colors: ['#0d1d33', '#ffffff', '#dd3b4a', '#a9b8cc'] },
    { id: 'or', label: 'Noir et or', note: 'Sobre', colors: ['#141414', '#ffffff', '#d9a928', '#b5b2aa'] },
    { id: 'terrain', label: 'Vert terrain', note: 'Vert sombre et jaune', colors: ['#0c2a20', '#ffffff', '#f0c419', '#a5c4b6'] },
    { id: 'bordeaux', label: 'Bordeaux', note: 'Rouge sombre et crème', colors: ['#30101a', '#fff4e4', '#e9a15b', '#d3b0b4'] },
    { id: 'jour', label: 'Jour', note: 'Fond clair, texte bleu nuit', colors: ['#ffffff', '#14243a', '#dd3b4a', '#55657a'] },
  ],
  epure: [
    { id: 'blanc', label: 'Blanc', note: 'Une seule couleur', colors: ['#17191b', '#ffffff', '#c9ccce', '#ffffff'] },
    { id: 'ambre', label: 'Ambre', note: 'Chaud', colors: ['#1b1815', '#ffc46b', '#d3cbc0', '#ffffff'] },
    { id: 'menthe', label: 'Menthe', note: 'Vert doux', colors: ['#141a18', '#8fe3bf', '#c3cfca', '#ffffff'] },
    { id: 'ciel', label: 'Ciel', note: 'Bleu doux', colors: ['#14181d', '#9fd0ff', '#c4ccd4', '#ffffff'] },
    { id: 'corail', label: 'Corail', note: 'Rouge doux', colors: ['#1c1716', '#ff9d8a', '#d3c8c5', '#ffffff'] },
  ],
  compact: [
    { id: 'bleu', label: 'Graphite et bleu', note: 'Neutre', colors: ['#23272b', '#7ab8f0', '#ff8d4d', '#f4f5f6'] },
    { id: 'vert', label: 'Graphite et vert', note: 'Neutre', colors: ['#222826', '#7fd1a0', '#ff8d4d', '#f3f6f4'] },
    { id: 'jaune', label: 'Graphite et jaune', note: 'Contrasté', colors: ['#272622', '#f0c75e', '#ff8d4d', '#f6f5f1'] },
    { id: 'violet', label: 'Violet', note: 'Fond prune', colors: ['#29253a', '#bda8f7', '#ff8d4d', '#f5f3fa'] },
    { id: 'clair', label: 'Clair', note: 'Fond blanc, bleu franc', colors: ['#ffffff', '#1d63b0', '#b84a0c', '#1c2227'] },
  ],
};
export const paletteId = (style, x) => (PALETTES[style].some((p) => p.id === x) ? x : PALETTES[style][0].id);
export const styleId = (x) => (STYLES.some((t) => t.id === x) ? x : 'origine');
export const themeId = (x) => (THEMES.some((t) => t.id === x) ? x : 'tactique');
