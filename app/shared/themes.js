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
  { id: 'street', label: 'Street', note: 'Très grosse typo, grands aplats de couleur, esprit streetwear' },
  { id: 'filaire', label: 'Filaire', note: 'Traits fins, étiquettes posées sur le trait' },
  { id: 'bulles', label: 'Bulles', note: 'Tout en pastilles arrondies, chat en bulles' },
  { id: 'athle', label: 'Athlé', note: 'Police haute et tranche verticale, comme un maillot' },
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
  street: [
    { id: 'orange', label: 'Blanc et orange', note: 'Contrasté', colors: ['#ffffff', '#ff5a24', '#0c0c0c', '#e6e6e3'] },
    { id: 'jaune', label: 'Blanc et jaune', note: 'Vif', colors: ['#ffffff', '#ffd500', '#0c0c0c', '#e6e6e3'] },
    { id: 'vert', label: 'Blanc et vert', note: 'Vif', colors: ['#ffffff', '#2fd47a', '#0c0c0c', '#e6e6e3'] },
    { id: 'bleu', label: 'Blanc et bleu', note: 'Franc', colors: ['#ffffff', '#1f4fe0', '#0c0c0c', '#e6e6e3'] },
    { id: 'noir', label: 'Noir et rouge', note: 'Fond noir', colors: ['#111111', '#e3261b', '#f6f6f4', '#2b2b2b'] },
  ],
  filaire: [
    { id: 'blanc', label: 'Blanc', note: 'Une seule couleur', colors: ['#0e1113', '#ffffff', '#b9c1c6', '#30373b'] },
    { id: 'jaune', label: 'Jaune', note: 'Vif', colors: ['#0e1113', '#ffe14d', '#ffffff', '#b9c1c6'] },
    { id: 'cyan', label: 'Cyan', note: 'Froid', colors: ['#0e1113', '#6fe3ee', '#ffffff', '#b9c1c6'] },
    { id: 'vert', label: 'Vert', note: 'Vif', colors: ['#0e1113', '#7fe896', '#ffffff', '#b9c1c6'] },
    { id: 'orange', label: 'Orange', note: 'Chaud', colors: ['#0e1113', '#ffa257', '#ffffff', '#b9c1c6'] },
  ],
  bulles: [
    { id: 'peche', label: 'Pêche', note: 'Chaud et doux', colors: ['#26232c', '#ffb27a', '#3b3743', '#fdf8f4'] },
    { id: 'menthe', label: 'Menthe', note: 'Frais', colors: ['#1d2a29', '#8ee0bd', '#30413f', '#f3fbf8'] },
    { id: 'ciel', label: 'Ciel', note: 'Bleu doux', colors: ['#1e2737', '#93c9ff', '#324056', '#f4f8fd'] },
    { id: 'rose', label: 'Rose', note: 'Doux', colors: ['#30222b', '#ff9fc0', '#493642', '#fdf5f9'] },
    { id: 'creme', label: 'Crème', note: 'Fond clair', colors: ['#fffaf2', '#a8480f', '#eee3d3', '#33271f'] },
  ],
  athle: [
    { id: 'marine', label: 'Marine et or', note: 'Classique', colors: ['#0f1f3d', '#f4b93a', '#a9c4e0', '#ffffff'] },
    { id: 'rouge', label: 'Noir et rouge', note: 'Agressif', colors: ['#17171a', '#ff5247', '#bcbcc4', '#ffffff'] },
    { id: 'vert', label: 'Vert et blanc', note: 'Terrain', colors: ['#0d3324', '#ffffff', '#a9cdbb', '#1c5039'] },
    { id: 'violet', label: 'Violet et ciel', note: 'Franc', colors: ['#2b1750', '#7fd6f5', '#c7b7e4', '#ffffff'] },
    { id: 'blanc', label: 'Blanc et bleu', note: 'Fond clair', colors: ['#ffffff', '#1b4fa8', '#dce5f1', '#10233f'] },
  ],
};
export const paletteId = (style, x) => (PALETTES[style].some((p) => p.id === x) ? x : PALETTES[style][0].id);
export const styleId = (x) => (STYLES.some((t) => t.id === x) ? x : 'origine');
export const themeId = (x) => (THEMES.some((t) => t.id === x) ? x : 'tactique');

// ---------- « Mes couleurs » : cinq couleurs choisies par le streamer, le reste est calculé ----------
const START = {
  origine: ['#0d0d0e', '#f1eee6', '#e4ff1a', '#ff5b1f', '#ff4b4b'],
  antenne: ['#0d1d33', '#ffffff', '#dd3b4a', '#ff6a13', '#dd3b4a'],
  epure: ['#17191b', '#ffffff', '#ffc46b', '#ff9d8a', '#ff8f85'],
  compact: ['#23272b', '#f4f5f6', '#7ab8f0', '#ff8d4d', '#e8706b'],
  street: ['#ffffff', '#0c0c0c', '#ff5a24', '#ffd500', '#c5270f'],
  filaire: ['#0e1113', '#ffffff', '#ffe14d', '#ffa257', '#ff7d73'],
  bulles: ['#26232c', '#fdf8f4', '#ffb27a', '#ff9fc0', '#ef7f7f'],
  athle: ['#0f1f3d', '#ffffff', '#f4b93a', '#ff8d4d', '#f0776c'],
};
const KEYS = ['bg', 'text', 'accent', 'faceit', 'loss'];
export function customColors(style, c = {}) {
  return Object.fromEntries(KEYS.map((k, i) => [k, /^#[0-9a-f]{6}$/i.test(c?.[k]) ? c[k].toLowerCase() : START[style][i]]));
}
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => `#${rgb(a).map((x, i) => Math.round(x + (rgb(b)[i] - x) * t).toString(16).padStart(2, '0')).join('')}`;
const lum = (h) => rgb(h).map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const inkOn = (c) => (contrast(c, '#111111') >= contrast(c, '#ffffff') ? '#111111' : '#ffffff');
const alpha = (h, a) => `rgba(${rgb(h).join(', ')}, ${a})`;
export const isLight = (h) => lum(h) > 0.35;
// Antenne et Street : la couleur principale sert d'aplat, le texte garde sa couleur
const FLAT = ['antenne', 'street'];
export function customVars(style, colors) {
  const { bg, text, accent, faceit, loss } = customColors(style, colors);
  const flat = FLAT.includes(style);
  const acc = flat ? text : accent;
  const v = {
    '--ink': bg, '--ink2': mix(bg, text, 0.15), '--panel': { origine: alpha(bg, 0.9), epure: alpha(bg, 0.92), filaire: alpha(bg, 0.82) }[style] || bg,
    '--paper': text, '--dim': mix(text, bg, 0.25), '--acc': acc, '--acc-faceit': flat ? text : faceit, '--acc-ink': flat ? bg : inkOn(accent),
    '--loss': loss, '--page': style === 'antenne' ? bg : isLight(bg) ? mix(bg, text, 0.07) : mix(bg, '#000000', 0.25), '--soft': mix(bg, text, 0.06), '--grid': alpha(text, 0.03),
  };
  if (style !== 'antenne') v['--win'] = acc;
  if (style === 'filaire') v['--solid'] = alpha(bg, 0.95);
  // Épuré : voile et ombres de la couleur du fond, plus épais si le fond est clair
  if (style === 'epure') Object.assign(v, { '--ink2': alpha(text, 0.14), '--veil': alpha(bg, isLight(bg) ? 0.85 : 0.62), '--sh': rgb(bg).join(', '), '--ln': rgb(text).join(', ') });
  if (flat) Object.assign(v, { '--key': accent, '--keyink': inkOn(accent), '--key-faceit': faceit, '--keyink-faceit': inkOn(faceit) });
  return v;
}
export function colorWarnings(style, colors) {
  const c = customColors(style, colors);
  const out = [];
  if (contrast(c.text, c.bg) < 4.5) out.push('Le texte se lit mal sur ce fond.');
  if (!FLAT.includes(style)) for (const [k, n] of [['accent', 'La couleur principale'], ['faceit', 'La couleur Faceit']]) if (contrast(c[k], c.bg) < 3) out.push(`${n} se voit mal sur ce fond.`);
  return out;
}
