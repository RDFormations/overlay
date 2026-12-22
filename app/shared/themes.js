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
export const themeId = (x) => (THEMES.some((t) => t.id === x) ? x : 'tactique');
