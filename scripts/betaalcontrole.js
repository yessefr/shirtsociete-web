#!/usr/bin/env node
/**
 * Dagelijkse betaalcontrole. Doet GEEN betaling en maakt geen order: alleen verzoeken die een
 * foutmelding horen te geven (lege winkelmand, ontbrekend betaal-id), zodat blijkt dat de
 * betaalfuncties draaien. Controleert ook de bedankpagina en de Merchant-feed.
 *
 * Gebruik: node scripts/betaalcontrole.js        (exitcode 1 bij een fout)
 */
const SITE = process.env.BETAAL_SITE || 'https://shirtsociete.com';
const FN = process.env.BETAAL_FN || 'https://shirtsociete.netlify.app/api';

async function call(url, opts) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(url, Object.assign({ signal: ctl.signal, redirect: 'follow' }, opts || {}));
    return { status: res.status, text: await res.text() };
  } finally { clearTimeout(t); }
}

const checks = [
  ['Voorpagina bereikbaar', async () => {
    const r = await call(SITE + '/'); if (r.status !== 200) return 'status ' + r.status;
    if (!/create-payment/.test(r.text)) return 'de afrekencode (create-payment) staat niet meer in de pagina';
  }],
  ['Bedankpagina bereikbaar', async () => {
    const r = await call(SITE + '/bedankt.html?ref=CONTROLE'); if (r.status !== 200) return 'status ' + r.status;
    if (!/Thank you/.test(r.text)) return 'tekst "Thank you" ontbreekt';
  }],
  ['Betaalfunctie draait (lege winkelmand geeft 400)', async () => {
    const r = await call(FN + '/create-payment', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [] }) });
    if (r.status !== 400 || !/Cart is empty/.test(r.text)) return 'verwacht 400 "Cart is empty", kreeg ' + r.status + ' ' + r.text.slice(0, 120);
  }],
  ['Mollie-webhook draait (zonder betaal-id geeft 400)', async () => {
    const r = await call(FN + '/mollie-webhook', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: '' });
    if (r.status !== 400) return 'verwacht 400, kreeg ' + r.status + ' ' + r.text.slice(0, 120);
  }],
  ['Merchant-feed (products.xml) heeft shirts', async () => {
    const r = await call(SITE + '/products.xml'); if (r.status !== 200) return 'status ' + r.status;
    const n = (r.text.match(/<item>/g) || []).length;
    if (n < 30) return 'maar ' + n + ' producten in de feed (verwacht minstens 30)';
  }],
];

(async () => {
  let failed = 0; const lines = [];
  for (const [name, fn] of checks) {
    let msg;
    try { msg = await fn(); } catch (e) { msg = 'geen antwoord (' + (e.name === 'AbortError' ? 'time-out' : e.message) + ')'; }
    if (msg) { failed++; lines.push('FOUT  ' + name + ': ' + msg); } else lines.push('OK    ' + name);
  }
  console.log(lines.join('\n'));
  console.log('\n' + (failed ? failed + ' controle(s) mislukt' : 'Alles in orde'));
  process.exit(failed ? 1 : 0);
})();
