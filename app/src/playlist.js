// Playlist YouTube donnée par !playlist. Le streamer colle le lien : Windows ne dit pas quelle playlist est ouverte.
export function parsePlaylist(text) {
  const raw = String(text || '').trim();
  let u;
  try { u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { throw new Error('Ce n’est pas un lien YouTube'); }
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, '');
  if (!['youtube.com', 'music.youtube.com', 'youtu.be'].includes(host)) throw new Error('Ce n’est pas un lien YouTube');
  const list = u.searchParams.get('list') || '';
  if (!list) throw new Error('Ce lien ouvre une vidéo, pas une playlist. Ouvre la playlist sur YouTube, puis copie son lien');
  if (/^(WL|LL|LM)$/.test(list)) throw new Error('« À regarder plus tard » et « J’aime » sont privées : les viewers ne pourraient pas l’ouvrir');
  if (!/^[\w-]{10,80}$/.test(list)) throw new Error('Lien de playlist incomplet : recopie-le depuis YouTube');
  const site = host === 'music.youtube.com' ? 'https://music.youtube.com' : 'https://www.youtube.com';
  // Un mix (RD…) n'a pas de page à lui : il s'ouvre à partir d'une vidéo
  if (list.startsWith('RD') && !/^RDCLAK/.test(list)) {
    const v = u.searchParams.get('v') || (host === 'youtu.be' ? u.pathname.slice(1) : '');
    if (!/^[\w-]{11}$/.test(v)) throw new Error('Lien de mix incomplet : recopie-le depuis YouTube');
    return `${site}/watch?v=${v}&list=${list}`;
  }
  return `${site}/playlist?list=${list}`;
}
// Nom de la playlist, sans clé. '' si YouTube ne le donne pas : le lien suffit.
export async function playlistTitle(url, fetchFn = fetch) {
  try {
    const r = await fetchFn(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url.replace('music.youtube', 'www.youtube'))}`, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return '';
    return String((await r.json()).title || '').replace(/\s+/g, ' ').trim().slice(0, 100);
  } catch { return ''; }
}
