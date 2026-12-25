/* Lucro coverage check: which well-known cards does the catalog not carry yet?

   node tools/catalog-check/coverage.js     (check.js also runs it in the first week of each month)

   It reads the card-list pages in coverage-sources.json (Bankrate/TPG, CNBC Select, WalletHub), collects the
   cards they link to, and lists the ones that match nothing in catalog.json. A card listed by more than one
   owner counts as "major". Same manners as check.js: honest user agent, robots.txt, 30-60 s between pages
   per site. It only reports (reports/coverage.md). A person still checks each card on the issuer page
   (or the 3-site cross-check) before it's added, as CLAUDE.md describes. */
const fs = require('fs'), path = require('path');

const HERE = __dirname, ROOT = path.resolve(HERE, '../..'), REPORTS = path.join(HERE, 'reports');
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const sources = JSON.parse(fs.readFileSync(path.join(HERE, 'coverage-sources.json'), 'utf8'));

/* Links that point at one card's review page, by site */
const REVIEW_LINK = /bankrate\.com\/(finance\/)?credit-cards\/reviews\/[^/?#]+|thepointsguy\.com\/credit-cards\/reviews\/[^/?#]+|cnbc\.com\/select\/[^/?#]+-review\b|wallethub\.com\/d\/[^/?#]+-\d+c\b/i;
const NOT_A_NAME = /review|learn more|apply|read more|see (details|rates)|terms|rates & fees|our take|details|^\d|^$/i;
const NOT_A_CARD = /checking|savings|bank account|\bloan\b|credit account|\breview a\b/i;
const STOP = new Set(['credit', 'card', 'cards', 'the', 'from', 'review', 'reviews', 'visa', 'signature', 'mastercard', 'world', 'elite',
  'infinite', 'cash', 'rewards', 'back', 'cashback', 'and', 'no', 'annual', 'fee', 'for', 'a', 'my', 'is', 'it', 'worth', 'new', 'card®', 'by', 'with', 'open']);
const SYN = [[/american express/g, 'amex'], [/bank of america|bofa/g, 'boa'], [/capital one/g, 'capone'], [/u\.?s\.? bank/g, 'usbank'],
  [/wells fargo/g, 'wells'], [/navy federal( credit union)?/g, 'navyfederal'], [/\bpnc bank\b/g, 'pnc'], [/\+/g, ' plus ']];

function tokens(name) {
  let s = name.toLowerCase().replace(/[®™℠*]/g, ' ').replace(/&/g, ' and ');
  for (const [re, to] of SYN) s = s.replace(re, to);
  return [...new Set(s.replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(t => t && !STOP.has(t)))];
}
function nameFromLink(text, href) {
  if (text && text.length < 90 && !NOT_A_NAME.test(text) && /\p{L}/u.test(text)) return text;
  const slug = href.replace(/[?#].*$/, '').replace(/\/$/, '').split('/').pop();
  return slug.replace(/-\d+c$/, '').replace(/-review$/, '').replace(/-/g, ' ');
}
/* Every way the catalog names a card: "Amex Gold Card", "American Express Gold Card", its short name */
const known = Object.values(catalog.products).flatMap(p => {
  const b = catalog.brands[p.brand] || {};
  return [`${b.name || ''} ${p.name}`, `${b.short || ''} ${p.name}`, p.short || '', p.name].map(tokens).filter(t => t.length);
});
const covered = t => known.some(k => (k.length === t.length && k.every(x => t.includes(x))) || t.every(x => k.includes(x)));

async function runCoverage(browser, readPage) {
  const seen = {}, unread = [];
  await Promise.all(Object.entries(sources).filter(([o]) => !o.startsWith('_')).map(async ([owner, urls]) => {
    for (const url of urls) {
      const got = await readPage(browser, url);
      if (got.state !== 'ok') { unread.push(`${url}: ${got.note}`); continue; }
      for (const [text, href] of got.links || []) {
        if (!REVIEW_LINK.test(href)) continue;
        const name = nameFromLink(text, href), t = tokens(name);
        if (t.length < 2 || covered(t) || NOT_A_CARD.test(name)) continue;
        const key = [...t].sort().join(' ');
        const e = seen[key] = seen[key] || { name, owners: new Set(), urls: new Set() };
        if (text && !NOT_A_NAME.test(text) && text.length < e.name.length + 30 && /[A-Z]/.test(text)) e.name = text;
        e.owners.add(owner); e.urls.add(href.replace(/[?#].*$/, ''));
      }
    }
  }));
  const all = Object.values(seen).sort((a, b) => b.owners.size - a.owners.size || a.name.localeCompare(b.name));
  return { major: all.filter(e => e.owners.size > 1), other: all.filter(e => e.owners.size === 1), unread };
}

function writeReport(res) {
  fs.mkdirSync(REPORTS, { recursive: true });
  const iso = new Date().toISOString().slice(0, 10);
  const line = e => `- **${e.name}** (${[...e.owners].join(', ')}): ${[...e.urls].slice(0, 2).join(' ')}`;
  const L = [`# Lucro coverage check, ${iso}`, '',
    `Catalog version ${catalog.version}, ${Object.keys(catalog.products).length} cards. Cards that well-known review sites list but Lucro doesn't carry.`,
    'These are leads, not facts: check each one on the issuer page (or the 3-site cross-check in CLAUDE.md) before adding it. ' +
    'Some will be cards we left out on purpose (closed, no rewards, a name variant): add those names to `coverage-ignore.json`.', '',
    `## Listed by more than one owner (${res.major.length})`, '', ...(res.major.length ? res.major.map(line) : ['none']), '',
    `## Listed by one owner (${res.other.length})`, '', ...(res.other.length ? res.other.map(line) : ['none']), ''];
  if (res.unread.length) L.push('## Pages that could not be read', '', ...res.unread.map(u => `- ${u}`), '');
  fs.writeFileSync(path.join(REPORTS, 'coverage.md'), L.join('\n'));
  fs.writeFileSync(path.join(REPORTS, 'coverage.json'), JSON.stringify({ date: iso, ...res }, (k, v) => v instanceof Set ? [...v] : v, 1));
  return path.join(REPORTS, 'coverage.md');
}

/* Names a person has decided not to add (closed cards, no-rewards cards, duplicates), so they stop showing up */
const ignorePath = path.join(HERE, 'coverage-ignore.json');
const ignored = fs.existsSync(ignorePath) ? JSON.parse(fs.readFileSync(ignorePath, 'utf8')).cards || [] : [];
const ignoredTok = ignored.map(n => tokens(n));
known.push(...ignoredTok);

module.exports = { runCoverage, writeReport, tokens };
if (require.main === module) (async () => {
  const { readPage } = require('./check.js');
  const puppeteer = require('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new' });
  const res = await runCoverage(browser, readPage);
  await browser.close();
  console.log(`${res.major.length} major cards missing, ${res.other.length} more seen once, ${res.unread.length} pages unread. Report: ${writeReport(res)}`);
})().catch(e => { console.error(e); process.exit(1); });
