#!/usr/bin/env node
// Imite la sortie de cloudflared pour les tests (rapide ou fixe).
const fixe = process.argv.includes('run');
if (fixe && process.env.TUNNEL_TOKEN !== 'bon-token') { console.error('ERR failed to parse token'); process.exit(1); }
if (!fixe) console.error('INF |  https://abc-def-ghi.trycloudflare.com  |');
console.error('INF Registered tunnel connection connIndex=0');
setInterval(() => {}, 1000);
