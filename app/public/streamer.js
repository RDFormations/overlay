// Mode streamer : on peut montrer les pages Live, Réglages ou Configuration en live.
//  - champs, adresses, comptes, journal : couverts par la classe « streamer » de <html> (voir streamer.css) ;
//  - messages (tests, erreurs) : ils restent lisibles, sans IP, adresse, chemin ni Steam64.
// La page démarre masquée : rien n'apparaît avant de savoir si le mode est coupé.
let on = true;
const texts = new Map(); // élément -> texte complet

const RULES = [
  /\b(?:wss?|https?):\/\/[^\s»"')]+/gi,
  /\b[a-z]:[\\/][^\n»"]*/gi, // C:\Users\Prénom\…
  /(?<![\w.:])\/(?:home|users|root|tmp|mnt|var|opt)\/[^\n»"]*/gi,
  /\[[0-9a-f:.]*:[0-9a-f:.]*\](?::\d+)?/gi,
  /(?<![\w:])(?:[0-9a-f]{0,4}:){3,7}[0-9a-f]{0,4}(?:%\w+)?(?![\w:])/gi,
  /(?<![\w:])(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)?::(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4})*)?(?:%\w+)?(?![\w:])/gi,
  /\b(?!127\.0\.0\.1\b)\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, // 127.0.0.1 est la même pour tout le monde
  /\b7656\d{13}\b/g,
  /\b(?:[a-z0-9-]+\.)+(?:trycloudflare\.com|fr|com|net|org|tv|io|gg|dev|app|xyz|me|eu|be|ch|ca|local|lan)\b(?::\d+)?/gi,
];
export const redact = (t) => RULES.reduce((s, r) => s.replace(r, '•••••'), String(t ?? ''));

export function setText(el, text) {
  texts.set(el, String(text ?? ''));
  el.textContent = on ? redact(text) : text;
}
export const streamerOn = () => on;

function apply(v) {
  on = v;
  document.documentElement.classList.toggle('streamer', v);
  for (const [el, t] of texts) el.textContent = v ? redact(t) : t;
  // pas de liste d'anciennes saisies proposée par le navigateur
  if (v) for (const i of document.querySelectorAll('input:not([type=checkbox]):not([type=radio])')) i.autocomplete = 'off';
}

// Bouton dans l'en-tête. Renvoie la fonction à appeler avec chaque état reçu.
export function mountStreamer(api) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'streamerBtn';
  b.title = 'Cache les adresses, clés, comptes et chemins pour montrer cette page en live';
  document.querySelector('header .links').before(b);
  const draw = () => { b.textContent = on ? 'Mode streamer : activé' : 'Mode streamer'; b.setAttribute('aria-pressed', String(on)); };
  b.onclick = async () => {
    const next = !on;
    if (!next && !confirm('Couper le mode streamer ?\n\nTes adresses, comptes et chemins seront visibles à l’écran.')) return;
    if (next) { apply(true); draw(); } // on cache tout de suite, sans attendre le serveur
    try { await api('settings', { streamerMode: next }); apply(next); } catch { b.textContent = 'Échec : réessaie'; return; }
    draw();
  };
  apply(true);
  draw();
  return (s) => { if (!!s.streamerMode !== on) { apply(!!s.streamerMode); draw(); } };
}
