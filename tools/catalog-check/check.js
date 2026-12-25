/* Lucro catalog check: does each card's issuer page still show the rates in catalog.json?

   node tools/catalog-check/check.js            check every card
   node tools/catalog-check/check.js amex_gold  check some cards (ids, comma separated)
   add --notify to show a Windows notification when it finishes (used by the weekly scheduled task)
   add --coverage to also run the missing-cards check (coverage.js); it runs by itself in the first week of each month

   It only reports. It never edits the catalog: a person (or Claude, asked by a person) reads the report,
   confirms each change on the issuer's page, and updates tools/build_catalog.py as CLAUDE.md describes.

   Being a good guest on bank websites, so nothing gets flagged:
   - It says who it is: the browser's own user agent plus "LucroCatalogCheck" and a link to our site.
     No disguises, no proxies, no CAPTCHA solving. If a site says no, we take no for an answer.
   - It follows each site's robots.txt and skips pages the site asks robots not to visit.
   - One page at a time per site, 30 to 60 seconds apart, about once a week. A person browsing reads more.
   - A site that blocks (403, 429, "access denied") is left alone for the rest of the run.
   - It runs from this computer, never from the app. The app itself never contacts a bank: it only opens
     bank pages in the phone's browser when someone taps a link.
   Cross-check protocol (CLAUDE.md): when the issuer page can't be read, or doesn't show a rate or the fee,
   it reads every review page listed for the card in alt-sources.json. The card only passes if review sites
   from 3 different owners all show the catalog's rates and fee, and no readable review site disagrees.
   Sites with one owner count once (Bankrate, The Points Guy and CreditCards.com are all Red Ventures). */
const fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '../..');
const HERE = __dirname, CACHE = path.join(HERE, '.cache'), SNAP = path.join(CACHE, 'snapshots'), REPORTS = path.join(HERE, 'reports');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const AGENT_TAG = 'LucroCatalogCheck/1.0 (+https://lucrorewards.com/support.html)';
const STALE_DAYS = 90, ROTATING_WARN_DAYS = 30, GAP_MS = [30000, 60000], LANES = 8;
/* Review sites: used for the 3-site cross-check, never as a card's source (CLAUDE.md) */
const REVIEW_HOSTS = /nerdwallet|upgradedpoints|awardwallet|onemileatatime|thepointsguy|bankrate|creditcards\.com|cnet\.com|creditkarma|wallethub|doctorofcredit|cnbc\.com|usnews|forbes\.com/;
const CROSS_NEEDED = 3;
/* Who owns each review site: sites with one owner often share data, so they count as one confirmation */
const OWNERS = [[/bankrate|thepointsguy|creditcards\.com|cnet\.com/, 'Red Ventures (Bankrate, The Points Guy)'], [/cnbc\.com/, 'CNBC Select'],
  [/wallethub/, 'WalletHub'], [/nerdwallet/, 'NerdWallet'], [/usnews/, 'U.S. News'], [/forbes\.com/, 'Forbes Advisor'],
  [/upgradedpoints/, 'Upgraded Points'], [/onemileatatime/, 'One Mile at a Time'], [/awardwallet/, 'AwardWallet'],
  [/creditkarma/, 'Credit Karma'], [/doctorofcredit/, 'Doctor of Credit']];
const ownerOf = url => { const h = new URL(url).host; const o = OWNERS.find(([re]) => re.test(h)); return o ? o[1] : h; };

const args = process.argv.slice(2), notify = args.includes('--notify');
const only = (args.find(a => !a.startsWith('--')) || '').split(',').filter(Boolean);
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, 'catalog.json'), 'utf8'));
const readJson = f => fs.existsSync(path.join(HERE, f)) ? JSON.parse(fs.readFileSync(path.join(HERE, f), 'utf8')) : {};
const alt = readJson('alt-sources.json');
/* known.json: misses a person has already confirmed are fine, e.g. a partner rate that lives on another page.
   { "card_id": { "rates": [2], "fee": true, "why": "Lyft 2% is on chase.com/lyft, not the card page", "checked": "2026-12-25" } } */
const known = readJson('known.json');
const today = new Date(), iso = today.toISOString().slice(0, 10);
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* One visit per site at a time, 30-60 s apart, however many cards (or lanes) want that site */
const hostLast = {}, hostChain = {};
function siteTurn(host) {
  const t = (hostChain[host] || Promise.resolve()).then(async () => {
    if (hostLast[host]) { const wait = hostLast[host] + GAP_MS[0] + Math.random() * (GAP_MS[1] - GAP_MS[0]) - Date.now(); if (wait > 0) await sleep(wait); }
    hostLast[host] = Date.now();
  });
  hostChain[host] = t.catch(() => {});
  return t;
}

/* ---------- robots.txt (group for * or our name; longest matching rule wins; Allow wins ties) ---------- */
const robotsCache = {};
async function robotsAllows(url) {
  const u = new URL(url);
  if (!(u.origin in robotsCache)) {
    let rules = [];
    try {
      const r = await fetch(u.origin + '/robots.txt', { headers: { 'User-Agent': AGENT_TAG }, signal: AbortSignal.timeout(15000) });
      if (r.ok) {
        let mine = false, inAgents = false;
        for (const raw of (await r.text()).split(/\r?\n/)) {
          const line = raw.replace(/#.*/, '').trim(), i = line.indexOf(':');
          if (i < 0) continue;
          const k = line.slice(0, i).trim().toLowerCase(), v = line.slice(i + 1).trim();
          if (k === 'user-agent') { const me = v === '*' || /lucro/i.test(v); mine = inAgents ? mine || me : me; inAgents = true; continue; }
          inAgents = false;
          if (mine && (k === 'allow' || k === 'disallow') && v) rules.push({ allow: k === 'allow', path: v });
        }
      }
    } catch { /* no robots.txt reachable: treat as allowed, like browsers and search engines do */ }
    robotsCache[u.origin] = rules;
  }
  const target = u.pathname + u.search;
  let best = null;
  for (const r of robotsCache[u.origin]) {
    const re = new RegExp('^' + r.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
    if (re.test(target) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}

/* ---------- what each card claims ---------- */
function claimedRates(p) {
  const out = new Set();
  if (p.base) out.add(p.base);
  (p.rules || []).forEach(r => r.rate && out.add(r.rate));
  if (p.rotating && p.rotating.rate) out.add(p.rotating.rate);
  /* other rate-bearing structures (category choices, tiers, intro rates) */
  (function walk(o, key) {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) return o.forEach(x => walk(x, key));
    for (const [k, v] of Object.entries(o)) {
      if (k === 'schedule' || k === 'source' || k === 'perks') continue;
      if ((k === 'rate' || k === 'top' || k === 'max') && typeof v === 'number' && v > 0 && v <= 30) out.add(v);
      else walk(v, k);
    }
  })(p);
  return [...out].sort((a, b) => b - a);
}
/* A rate counts as shown if the page has it as a percent or a multiplier: 5%, 5 %, 5x, 5X, 1.5% cash back,
   "4 Bonus Points per $1", "1 point per dollar", "4 AAdvantage® miles" (up to three words before point/mile) */
function rateOnPage(rate, text) {
  const n = String(rate).replace('.', '\\.');
  return new RegExp(`(^|[^0-9.$])${n}\\s?(%|percent|x\\b|×)|(^|[^0-9.$])${n}\\s+([^\\s\\d]+\\s+){0,3}?(points?|miles?|stars?)\\b`, 'i').test(text.replace(/\u00a0/g, ' '));
}
function feeOnPage(fee, text) {
  text = text.replace(/\u00a0/g, ' ');
  if (!fee) return /no (monthly or )?annual fees?|no fees|\$0 annual fee|annual fee:?\s*\$0|\$0\s*(intro\s*)?annual/i.test(text);
  return new RegExp(`\\$${fee}(?![0-9])`).test(text);
}
/* APR and fee-terms lines change without the rewards changing, so they're left out of the comparison */
const notTerms = l => !/\bAPR\b|variable|prime rate|cash advance|balance transfer|foreign transaction|penalty|late payment|either \$\d+ or|^\d+(\.\d+)?%\s*[-–]\s*\d+(\.\d+)?%$/i.test(l);
/* The rates and annual fees a set of lines mentions ("5%", "3x", "$95 annual fee"): what we compare week to week.
   Whole lines change too often (layout tests, late-loading sections) to be worth flagging. */
const tokensOf = lines => new Set(lines.flatMap(l => [
  ...[...l.matchAll(/(^|[^0-9.$,])(\d+(\.\d+)?)\s?(%|x\b|×)/gi)].map(m => m[2] + (m[4] === '%' ? '%' : 'x')),
  ...[...l.matchAll(/\$(\d[\d,]*)\s*(intro\s*)?annual fee/gi)].map(m => '$' + m[1].replace(/,/g, '') + ' annual fee')]));
/* The lines of a page that talk about rewards */
function rewardsLines(text) {
  return [...new Set(text.replace(/[\u200b-\u200d\ufeff]/g, '').split(/\n+/).map(l => l.replace(/\s+/g, ' ').trim())
    .filter(l => l.length > 6 && l.length < 300 && /(\d+(\.\d+)?\s?(%|x\b|X\b|×))|annual fee|cash back|points? (per|on)|miles (per|on)|quarter|activate/i.test(l))
    .filter(notTerms))].slice(0, 200);
}

/* ---------- browser ---------- */
const blockedHosts = new Set();
async function readPage(browser, url) {
  const host = new URL(url).host;
  if (blockedHosts.has(host)) return { state: 'skipped', note: 'site blocked us earlier in this run' };
  if (!(await robotsAllows(url))) return { state: 'robots', note: 'robots.txt asks robots not to visit this page' };
  await siteTurn(host);
  if (blockedHosts.has(host)) return { state: 'skipped', note: 'site blocked us earlier in this run' };
  const page = await browser.newPage();
  try {
    await page.setUserAgent((await browser.userAgent()) + ' ' + AGENT_TAG);
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(5000); // let the page draw its card details
    const status = res ? res.status() : 0;
    const text = await page.evaluate(() => (document.body ? document.body.innerText : ''));
    const blockWords = /access denied|captcha|are you a robot|unusual traffic|request unsuccessful|verify you are human|pardon our interruption|bot detection/i.exec(text);
    if ([401, 403, 429, 503].includes(status) || (blockWords && text.length < 4000)) {
      blockedHosts.add(host);
      return { state: 'blocked', note: `site said no (${status}${blockWords ? ', "' + blockWords[0] + '"' : ''})` };
    }
    if (status === 404 || status === 410) return { state: 'gone', note: `page not found (${status}); the card page may have moved` };
    if (status >= 400 || text.length < 800) return { state: 'error', note: `no usable page (${status}, ${text.length} characters)` };
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')]
      .map(a => [a.innerText.trim().replace(/\s+/g, ' ').slice(0, 140), a.href]));
    return { state: 'ok', text, links, finalUrl: page.url() };
  } catch (e) {
    if (/ERR_HTTP2_PROTOCOL_ERROR|ERR_CONNECTION_RESET|ERR_ABORTED/.test(e.message)) { blockedHosts.add(host); return { state: 'blocked', note: 'site closed the connection (bot protection)' }; }
    return { state: 'error', note: e.message.split('\n')[0].slice(0, 120) };
  } finally { await page.close().catch(() => {}); }
}

/* ---------- rotating calendars ---------- */
function quarterKey(d) { return `${d.getUTCFullYear()}-Q${Math.floor(d.getUTCMonth() / 3) + 1}`; }
function quarterStart(key) { const [y, q] = key.split('-Q').map(Number); return new Date(Date.UTC(y, (q - 1) * 3, 1)); }
function nextQuarterKey(d) { const s = quarterStart(quarterKey(d)); return quarterKey(new Date(Date.UTC(s.getUTCFullYear(), s.getUTCMonth() + 3, 1))); }

/* ---------- one card ---------- */
async function checkCard(browser, id, p) {
  const r = { id, name: `${(catalog.brands[p.brand] || {}).short || p.brand} ${p.name}`, url: p.source && p.source.url, flags: [], rates: claimedRates(p) };
  const checked = p.source && p.source.checked;
  const age = checked ? Math.round((today - new Date(checked)) / 864e5) : null;
  if (!r.url) r.flags.push('no source link');
  else if (REVIEW_HOSTS.test(new URL(r.url).host)) r.flags.push('source is a review site, not the issuer (CLAUDE.md rule)');
  if (age == null || age > STALE_DAYS) r.flags.push(`last checked ${checked || 'never'}${age != null ? ` (${age} days ago)` : ''}`);

  if (p.rotating && p.rotating.schedule) {
    const cur = quarterKey(today), next = nextQuarterKey(today), days = Math.round((quarterStart(next) - today) / 864e5);
    if (!p.rotating.schedule[cur]) r.flags.push(`rotating: no categories for this quarter (${cur})`);
    if (days <= ROTATING_WARN_DAYS && !p.rotating.schedule[next]) r.flags.push(`rotating: ${next} starts in ${days} days and isn't in the catalog yet`);
  }

  const k = known[id] || {};
  const isReview = u => REVIEW_HOSTS.test(new URL(u).host);
  const issuerUrl = r.url && !isReview(r.url) ? r.url : null;
  let toConfirm = { rates: r.rates, fee: true }; // what the review sites must confirm
  if (issuerUrl) {
    const got = await readPage(browser, issuerUrl);
    if (got.state !== 'ok') (r.tries = r.tries || []).push(`${new URL(issuerUrl).host}: ${got.note}`);
    else {
      r.via = 'issuer';
      r.missing = r.rates.filter(x => !rateOnPage(x, got.text) && !(k.rates || []).includes(x));
      r.feeShown = feeOnPage(p.fee || 0, got.text) || k.fee === true;
      toConfirm = { rates: r.missing, fee: !r.feeShown };
      snapshot(r, id, got);
    }
  }

  /* ---- 3-site cross-check: issuer page unreadable, or it doesn't show something ---- */
  if (!r.via || toConfirm.rates.length || toConfirm.fee) {
    const reviews = [...new Set([r.url, ...(alt[id] || [])].filter(u => u && isReview(u)))];
    r.cross = { need: toConfirm, sites: [] };
    for (const u of reviews) {
      const got = await readPage(browser, u), s = { host: new URL(u).host, owner: ownerOf(u), url: u };
      if (got.state !== 'ok') { s.state = got.state; s.note = got.note; }
      else {
        s.state = 'read';
        s.missing = toConfirm.rates.filter(x => !rateOnPage(x, got.text));
        s.feeOk = !toConfirm.fee || feeOnPage(p.fee || 0, got.text);
        s.agrees = !s.missing.length && s.feeOk;
      }
      r.cross.sites.push(s);
    }
    const agree = r.cross.sites.filter(s => s.agrees), disagree = r.cross.sites.filter(s => s.state === 'read' && !s.agrees);
    r.cross.owners = [...new Set(agree.map(s => s.owner))];
    r.cross.passed = r.cross.owners.length >= CROSS_NEEDED && !disagree.length;
    const what = [...toConfirm.rates.map(x => x + '%/x'), ...(toConfirm.fee ? [`the $${p.fee || 0} annual fee`] : [])].join(', ');
    if (!r.cross.passed) {
      r.flags.push(`${r.via ? `issuer page doesn't show ${what}` : 'issuer page could not be read'}; cross-check failed: ${r.cross.owners.length} of ${CROSS_NEEDED} independent review sites confirm${r.cross.owners.length ? ` (${r.cross.owners.join(', ')})` : ''}`);
      disagree.forEach(s => r.flags.push(`${s.host} doesn't show ${[...s.missing.map(x => x + '%/x'), ...(s.feeOk ? [] : [`the $${p.fee || 0} annual fee`])].join(', ')}`));
      if (reviews.length < CROSS_NEEDED) r.flags.push(`only ${reviews.length} review page${reviews.length === 1 ? '' : 's'} listed in alt-sources.json; add pages from ${CROSS_NEEDED} different owners`);
    } else r.cross.what = what;
  }
  if (r.via && ((r.added && r.added.length) || (r.removed && r.removed.length))) r.flags.push('rewards wording changed since the last check');
  r.level = r.flags.length ? 'look' : r.cross ? 'cross' : 'ok';
  return r;
}

/* Save the issuer page's rewards lines and compare with last week's */
function snapshot(r, id, got) {
  const lines = rewardsLines(got.text), file = path.join(SNAP, id + '.txt');
  if (fs.existsSync(file)) {
    const before = new Set(fs.readFileSync(file, 'utf8').split('\n').filter(notTerms)), after = new Set(lines);
    const tb = tokensOf([...before]), ta = tokensOf(lines);
    /* "lost" only if it's gone from the whole page, not just from its usual line (sections load late, layouts vary) */
    const stillOnPage = t => t.endsWith('annual fee') ? new RegExp(`\\$${t.slice(1, -11)}(?![0-9])`).test(got.text) : rateOnPage(parseFloat(t), got.text);
    const gained = [...ta].filter(t => !tb.has(t)), lost = [...tb].filter(t => !ta.has(t) && !stillOnPage(t));
    const mentions = (l, ts) => ts.some(t => tokensOf([l]).has(t));
    r.added = gained.length ? lines.filter(l => !before.has(l) && mentions(l, gained)) : [];
    r.removed = lost.length ? [...before].filter(l => l && !after.has(l) && mentions(l, lost)) : [];
    r.tokenChange = { gained, lost };
  } else r.firstLook = true;
  fs.writeFileSync(file, lines.join('\n'));
}

/* ---------- run ---------- */
module.exports = { robotsAllows, readPage, rateOnPage, feeOnPage, claimedRates };
if (require.main === module) (async () => {
  fs.mkdirSync(SNAP, { recursive: true }); fs.mkdirSync(REPORTS, { recursive: true });
  const cards = Object.entries(catalog.products).filter(([id]) => !only.length || only.includes(id));
  /* group by site so each site gets one page at a time; different sites run side by side */
  const bySite = {};
  for (const [id, p] of cards) { const h = p.source && p.source.url ? new URL(p.source.url).host : 'none'; (bySite[h] = bySite[h] || []).push([id, p]); }
  const queues = Object.values(bySite).sort((a, b) => b.length - a.length);
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const results = [];
  const started = Date.now();
  await Promise.all(Array.from({ length: LANES }, async () => {
    for (let q; (q = queues.shift());) {
      for (let i = 0; i < q.length; i++) {
        const [id, p] = q[i];
        const r = await checkCard(browser, id, p);
        results.push(r);
        console.log(`${r.level === 'look' ? '!' : r.level === 'cross' ? '3x' : 'ok'} ${r.id}${r.flags.length ? ': ' + r.flags.join('; ') : ''}`);
      }
    }
  }));
  /* monthly: which well-known cards are we missing? (first week of the month, or --coverage) */
  let cov = null;
  if (args.includes('--coverage') || (!only.length && today.getDate() <= 7)) {
    const { runCoverage, writeReport } = require('./coverage.js');
    cov = await runCoverage(browser, readPage); cov.file = writeReport(cov);
    console.log(`coverage: ${cov.major.length} major cards missing, ${cov.other.length} more seen once`);
  }
  await browser.close();

  /* ---------- report ---------- */
  results.sort((a, b) => b.flags.length - a.flags.length || a.id.localeCompare(b.id));
  const need = results.filter(r => r.level === 'look'), cross = results.filter(r => r.level === 'cross'), ok = results.filter(r => r.level === 'ok').length;
  const L = [`# Lucro catalog check, ${iso}`, '',
    `Catalog version ${catalog.version}. Checked ${results.length} cards in ${Math.round((Date.now() - started) / 60000)} min: **${ok} match the issuer page, ${cross.length} cross-checked on ${CROSS_NEEDED} independent review sites, ${need.length} need a look.**`, '',
    'Nothing has been changed. For each card below, open the issuer page in a normal browser, confirm the rates, and if something changed update `tools/build_catalog.py` (issuer URL + today\'s date in `source`), raise the catalog version, rebuild and run `npm run sync-catalog` in `mobile/`.', ''];
  for (const r of need) {
    L.push(`## ${r.name} (\`${r.id}\`)`, '', `Source: ${r.url || 'none'}`, '');
    r.flags.forEach(f => L.push(`- ${f}`));
    if (r.tries) r.tries.forEach(t => L.push(`- tried ${t}`));
    if (r.cross) r.cross.sites.forEach(x => L.push(`- ${x.owner} (${x.host}): ${x.state !== 'read' ? x.note : x.agrees ? 'agrees' : 'disagrees'}`));
    if (r.added && r.added.length) { L.push('', 'New wording on the page:'); r.added.slice(0, 15).forEach(x => L.push(`  + ${x}`)); }
    if (r.removed && r.removed.length) { L.push('', 'Wording no longer on the page:'); r.removed.slice(0, 15).forEach(x => L.push(`  - ${x}`)); }
    L.push(`- catalog rates: ${r.rates.join(', ')}`, '');
  }
  if (cross.length) {
    L.push('## Cross-checked on ' + CROSS_NEEDED + ' review sites', '', 'The issuer page could not be read or did not show everything, so review sites from ' + CROSS_NEEDED + ' different owners were read. All of them agree with the catalog. Open the issuer page by hand about once a quarter.', '');
    cross.forEach(r => L.push('- ' + r.name + ': ' + r.cross.what + ' confirmed by ' + r.cross.owners.join(', ')));
    L.push('');
  }
  L.push('## Match the issuer page', '', results.filter(r => r.level === 'ok').map(r => `${r.name}${r.firstLook ? ' (first look, saved for next time)' : ''}`).join(' · ') || 'none', '');
  if (cov) L.push('## Coverage (monthly)', '', `${cov.major.length} well-known cards that several review sites list aren't in the catalog yet, plus ${cov.other.length} seen on one site. See [coverage.md](coverage.md).`, '');
  const md = L.join('\n');
  fs.writeFileSync(path.join(REPORTS, `${iso}.md`), md);
  fs.writeFileSync(path.join(REPORTS, 'latest.md'), md);
  fs.writeFileSync(path.join(REPORTS, 'latest.json'), JSON.stringify({ date: iso, version: catalog.version, results }, null, 1));
  console.log(`\n${ok} match the issuer, ${cross.length} cross-checked, ${need.length} need a look. Report: ${path.join(REPORTS, 'latest.md')}`);

  if (notify && process.platform === 'win32') {
    const msg = (need.length ? `${need.length} of ${results.length} cards need a look` : `All ${results.length} cards look current`) + (cov && cov.major.length ? `; ${cov.major.length} major cards missing` : '');
    const report = path.join(REPORTS, 'latest.md').replace(/\\/g, '/');
    const ps = `[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
$x = New-Object Windows.Data.Xml.Dom.XmlDocument
$x.LoadXml('<toast activationType="protocol" launch="file:///${report}"><visual><binding template="ToastGeneric"><text>Lucro catalog check</text><text>${msg}. Click to open the report.</text></binding></visual></toast>')
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))`;
    require('child_process').spawnSync('powershell', ['-NoProfile', '-Command', ps], { stdio: 'ignore' });
  }
})().catch(e => { console.error(e); process.exit(1); });
