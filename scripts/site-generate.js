#!/usr/bin/env node
/*
 * Ververst de gegenereerde pagina's van de site, zonder zip-bestanden en zonder handwerk:
 *   products/ (alle productpagina's + archief + index)
 *   journal/ (alle Journal-artikelen + overzicht, uit journal-data.html)
 *   collections/, clubs/, national-teams/, sold-football-shirts/
 *   sitemap.xml
 *   products.xml (Google Merchant feed)
 *   pinterest.xml (productfeed voor Pinterest, zelfde items met UTM-doorverwijzing)
 *
 * Het gebruikt de ECHTE generators uit admin.html (dezelfde knoppen die jij nu indrukt),
 * in een headless browser. Er is dus geen tweede kopie van de logica die uit de pas kan lopen.
 * De generators krijgen de shirts uit Supabase (publieke leessleutel, dezelfde als in index.html).
 *
 *   node scripts/site-generate.js              schrijft de bestanden
 *   node scripts/site-generate.js --dry        alleen tellen en melden, niets schrijven
 *   node scripts/site-generate.js --fixture f.json   test zonder netwerk
 *
 * Veiligheid: bij een fout of een verdacht klein resultaat wordt er NIETS geschreven.
 * Er worden nooit bestanden verwijderd; verouderde pagina's worden een doorverwijzing (scripts/lib/moved-stubs.js).
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const { planStubs } = require('./lib/moved-stubs');
const DB_HOST = process.env.SS_DB_HOST || 'https://hzwmjbsfmdkmaoikezoc.supabase.co';
// Publieke "anon"-sleutel (alleen lezen). Dezelfde staat ook in index.html. Geen geheim.
const DB_KEY = process.env.SS_DB_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imh6d21qYnNmbWRrbWFvaWtlem9jIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc1NTczNDIsImV4cCI6MjA5MzEzMzM0Mn0.5-ToRrtP3bhkN_qmSMmLM5YXQgE5kWoE0wVpsksqIMs';

const argv = process.argv.slice(2);
const DRY = argv.includes('--dry');
const fxIdx = argv.indexOf('--fixture');

async function sb(table, query) {
  const res = await fetch(DB_HOST + '/rest/v1/' + table + query, {
    headers: { apikey: DB_KEY, Authorization: 'Bearer ' + DB_KEY }
  });
  if (!res.ok) throw new Error(table + ': HTTP ' + res.status);
  return res.json();
}

// Vervangt JSZip in de pagina door een recorder: de generators denken dat ze een zip maken,
// wij vangen de bestanden op.
const JSZIP_STUB = `
  window.__captured = [];
  window.JSZip = function (prefix, store) {
    this._p = prefix || ''; this._s = store || {};
  };
  window.JSZip.prototype.folder = function (n) { return new window.JSZip(this._p + n + '/', this._s); };
  window.JSZip.prototype.file = function (n, c) { this._s[this._p + n] = c; return this; };
  window.JSZip.prototype.generateAsync = function () { window.__captured.push(this._s); return Promise.resolve(new Blob([])); };
`;

// Pinterest leest hetzelfde RSS/g:-formaat als Google Merchant. Verschil: elk item krijgt een
// g:ads_redirect met UTM-tags, zodat bezoek van Pinterest in GA4 herkenbaar is, terwijl g:link
// de schone productpagina blijft. Verkochte shirts, concepten en shirts zonder foto of prijs
// zitten al niet in de feed (zie buildMerchantFeed in admin.html).
function pinterestFeed(xml) {
  return xml
    .replace('<description>Vintage and match worn football shirts</description>',
             '<description>Vintage and match worn football shirts: one of one, original, checked.</description>')
    .replace(/(<g:link>)([^<]+)(<\/g:link>)/g, (m, a, url, c) =>
      a + url + c + '\n      <g:ads_redirect>' + url + '?utm_source=pinterest&amp;utm_medium=feed&amp;utm_campaign=shirt-catalog</g:ads_redirect>');
}

function sameIgnoringLastmod(a, b) {
  const n = s => s.replace(/<lastmod>[^<]*<\/lastmod>/g, '').trim();
  return n(a) === n(b);
}

async function main() {
  let shirts, archive;
  if (fxIdx > -1) {
    const d = JSON.parse(fs.readFileSync(argv[fxIdx + 1], 'utf8'));
    shirts = d.shirts; archive = d.archive || [];
  } else {
    shirts = await sb('shirts', '?select=*&order=created_at.desc&limit=2000');
    try { archive = await sb('my_collection', '?select=*&order=created_at.desc&limit=2000'); }
    catch (e) { archive = []; console.warn('Archief niet geladen:', e.message); }
  }
  // Sommige shirts hebben in de database nog de tijdelijke tekst "uploading..." in hun fotolijst
  // (een upload die nooit is afgerond). Dat is geen geldige URL: Google keurt dan de hele sitemap
  // af ("Ongeldige URL") en de productpagina krijgt een kapotte afbeelding. Alleen echte
  // http(s)-adressen gaan door naar de generators.
  let droppedImages = 0;
  const cleanImages = list => (list || []).forEach(s => {
    if (!s || !Array.isArray(s.images)) return;
    const ok = s.images.filter(u => typeof u === 'string' && /^https?:\/\//i.test(u.trim()));
    droppedImages += s.images.length - ok.length;
    s.images = ok;
  });
  cleanImages(shirts); cleanImages(archive);
  if (droppedImages) console.log('Let op: ' + droppedImages + ' ongeldige foto-verwijzing(en) overgeslagen (bijv. "uploading..."). Sla die shirts opnieuw op in de admin.');
  const live = shirts.filter(s => s && s.id && !s.is_draft);
  if (live.length < 5) throw new Error('Slechts ' + live.length + ' shirts ontvangen. Dat lijkt fout. Niets geschreven.');
  console.log('Shirts: ' + shirts.length + ' (' + live.length + ' gepubliceerd), archief: ' + archive.length);

  const { chromium } = require('playwright');
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push('pageerror: ' + e.message));
  page.on('console', m => { const t = m.text(); if (/failed/i.test(t) && m.type() === 'error' && !/Failed to load resource/.test(t)) problems.push(t); });
  // admin.html mag geen netwerk gebruiken tijdens het genereren (geen fonts, geen inlog, geen Supabase)
  await page.route(/^(?!file:)/, r => r.abort());
  await page.addInitScript(JSZIP_STUB);
  await page.goto('file://' + path.join(ROOT, 'admin.html'), { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof buildProductPagesZip === 'function' && typeof ssBuildCollections === 'function'
    && typeof generateSitemapRun === 'function' && typeof buildMerchantFeed === 'function', null, { timeout: 30000 });

  // Eigen introteksten per club (content/club-intros.json). Ontbreekt een club, dan gebruikt de generator de standaardtekst.
  let clubIntros = {};
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', 'club-intros.json'), 'utf8'));
    Object.keys(raw).filter((k) => !k.startsWith('_') && typeof raw[k] === 'string' && raw[k].trim()).forEach((k) => { clubIntros[k] = raw[k].trim(); });
  } catch (e) { /* geen bestand: standaardteksten */ }
  if (Object.keys(clubIntros).length) console.log('Eigen clubteksten: ' + Object.keys(clubIntros).length);

  // Journal: de bron is journal-data.html in de repo. De foto's die in de admin onder Site Photos > Journal
  // zijn gekozen staan in Supabase (tabel site_images, alleen lezen met de publieke sleutel).
  const journalSource = fs.readFileSync(path.join(ROOT, 'journal-data.html'), 'utf8');
  let journalImages = [];
  try { journalImages = fxIdx > -1 ? (JSON.parse(fs.readFileSync(argv[fxIdx + 1], 'utf8')).journalImages || []) : await sb('site_images', '?select=slug,urls&slug=like.journal-*'); }
  catch (e) { console.warn('Journalfoto\'s niet geladen (' + e.message + '); Journal wordt overgeslagen om geen foto\'s kwijt te raken.'); journalImages = null; }
  if (journalImages) {
    await page.evaluate(({ src, imgs }) => {
      const realFetch = window.fetch.bind(window);
      window.fetch = function (u, o) {
        u = String(u);
        if (/\/journal-data\.html(\?|$)/.test(u)) return Promise.resolve(new Response(src, { status: 200 }));
        if (u.indexOf('/rest/v1/site_images') !== -1 && u.indexOf('journal-') !== -1) {
          return Promise.resolve(new Response(JSON.stringify(imgs), { status: 200, headers: { 'content-type': 'application/json' } }));
        }
        return realFetch(u, o);
      };
    }, { src: journalSource, imgs: journalImages });
    await page.waitForFunction(() => typeof ssBuildJournal === 'function', null, { timeout: 30000 });
  }

  const out = await page.evaluate(async ({ shirts, archive, clubIntros, withJournal }) => {
    window.SS_CLUB_INTROS = clubIntros;
    allShirts = shirts; allArchive = archive;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const result = {};
    window.__captured = [];
    buildProductPagesZip();            await wait(800); result.products = window.__captured.splice(0);
    ssBuildCollections();              await wait(800); result.collections = window.__captured.splice(0);
    generateSitemapRun();              result.sitemap = document.getElementById('sitemap-output').value;
    buildMerchantFeed();               result.feed = _merchantFeedXml;
    if (withJournal) { ssBuildJournal(); await wait(3000); result.journal = window.__captured.splice(0); }
    return result;
  }, { shirts, archive, clubIntros, withJournal: !!journalImages });
  await browser.close();

  const files = {};
  [].concat(out.products, out.collections, out.journal || []).forEach(store => Object.keys(store).forEach(p => { files[p] = store[p]; }));
  const journalPages = Object.keys(files).filter(p => /^journal\/[^/]+\/index\.html$/.test(p)).length;
  if (journalImages) {
    const expected = (journalSource.match(/<div data-id="/g) || []).length;
    if (journalPages < expected) throw new Error('Journal: ' + journalPages + ' pagina\'s voor ' + expected + ' artikelen. Niets geschreven.');
    if (!files['journal/index.html']) throw new Error('Journal-overzicht ontbreekt. Niets geschreven.');
    console.log('Journal: ' + expected + ' artikelen, ' + journalPages + " pagina's");
  }
  files['sitemap.xml'] = out.sitemap;
  files['products.xml'] = out.feed;
  files['pinterest.xml'] = pinterestFeed(out.feed);

  const productPages = Object.keys(files).filter(p => /^products\/[^/]+\.html$/.test(p) && p !== 'products/index.html').length;
  const urls = (out.sitemap.match(/<loc>/g) || []).length;
  const items = (out.feed.match(/<item>/g) || []).length;
  console.log('Gegenereerd: ' + productPages + " productpagina's, " + urls + " sitemap-URL's, " + items + ' producten in de feed, ' + Object.keys(files).length + ' bestanden');
  if (problems.length) console.warn('Meldingen uit de generator:\n  ' + problems.slice(0, 10).join('\n  '));

  // Controle op onzinresultaat
  if (productPages < live.length * 0.9) throw new Error('Maar ' + productPages + " productpagina's voor " + live.length + ' shirts. Niets geschreven.');
  if (!urls || !items) throw new Error('Lege sitemap of feed. Niets geschreven.');
  if (/undefined|\[object Object\]|NaN/.test(out.feed)) throw new Error('Feed bevat "undefined" of "NaN". Niets geschreven.');

  let changed = 0, same = 0, created = 0;
  Object.keys(files).sort().forEach(rel => {
    if (rel.includes('..')) return;
    const abs = path.join(ROOT, rel);
    const content = String(files[rel]);
    const existed = fs.existsSync(abs);
    const old = existed ? fs.readFileSync(abs, 'utf8') : null;
    if (existed && (old === content || (rel === 'sitemap.xml' && sameIgnoringLastmod(old, content)))) { same++; return; }
    if (existed) changed++; else created++;
    if (!DRY) { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, content); }
  });
  // Verouderde pagina's (oude naam, verwijderd shirt, oude kopie in clubs/clubs/) worden een
  // doorverwijzing naar de actuele pagina in plaats van door te blijven staan met oude foto's.
  const stubs = planStubs(ROOT, files);
  Object.keys(stubs).forEach(rel => { if (!DRY) fs.writeFileSync(path.join(ROOT, rel), stubs[rel]); });
  if (Object.keys(stubs).length) console.log((DRY ? '[dry run] ' : '') + Object.keys(stubs).length + ' verouderde pagina(\'s) vervangen door een doorverwijzing');
  console.log((DRY ? '[dry run] ' : '') + 'Nieuw: ' + created + ', gewijzigd: ' + changed + ', ongewijzigd: ' + same);
}

main().catch(e => { console.error('FOUT:', e.message); process.exit(1); });
