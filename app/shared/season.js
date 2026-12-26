// Saisons des points de prono : un mois chacune. Identifiant « 2026-12 », en heure locale du PC.
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const seasonId = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
export const isSeason = (id) => /^\d{4}-(0[1-9]|1[0-2])$/.test(id || '');
export const monthName = (id) => (isSeason(id) ? MONTHS[Number(id.slice(5)) - 1] : '');
export const ofMonth = (id) => { const m = monthName(id); return m && (/^[aeiouéèâ]/.test(m) ? `d’${m}` : `de ${m}`); };
