#!/usr/bin/env node
// Imite la sortie de cloudflared pour les tests (rapide ou fixe).
const fixe = process.argv.includes('run');
const tok = fixe && JSON.parse(Buffer.from(process.env.TUNNEL_TOKEN || 'e30=', 'base64').toString());
if (fixe && tok.a === 'refus') { console.error('Provided Tunnel token is not valid.'); process.exit(255); }
if (fixe && tok.a === 'panne') { console.error(`2026-01-01T00:00:00Z ERR dial tcp 203.0.113.7:7844 failed ${process.env.TUNNEL_TOKEN}`); process.exit(1); }
if (!fixe) console.error('INF |  https://abc-def-ghi.trycloudflare.com  |');
console.error('INF Registered tunnel connection connIndex=0');
setInterval(() => {}, 1000);
