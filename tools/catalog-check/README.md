# Catalog check

Every week this checks that the rates in `catalog.json` still match each card's issuer page, and writes a
report of anything that needs a person to look at it. It never changes the catalog itself.

## Run it
```
cd tools/catalog-check
npm install                     # once (puppeteer-core; uses the Chrome already on this computer)
node check.js                   # every card, about 25 minutes
node check.js amex_gold,chase_freedom_flex
```
Report: `reports/latest.md` (and `latest.json`). Both stay on this computer (git-ignored).

## Weekly schedule (Windows)
`powershell -ExecutionPolicy Bypass -File tools\catalog-check\schedule.ps1` adds a Task Scheduler job for
Mondays at 9:00 that runs the check and shows a notification you can click to open the report.
Add `-Remove` to take it off. It catches up the next time you sign in if the computer was off.

## What it flags
- **Rate not on the page**: a catalog rate (5%, 3x…) or the annual fee doesn't appear on the issuer page.
- **Wording changed**: the page's rewards lines differ from last week's (shown as + / - lines).
- **Rotating calendar missing**: this quarter, or next quarter within 30 days of it starting, isn't in the catalog.
- **Stale**: the card's `source.checked` date is over 90 days old.
- **Review-site source**: the card's `source.url` isn't the issuer (against the CLAUDE.md rule).
- **Cross-check failed**: the issuer page couldn't confirm something, and fewer than 3 independent review sites
  agree (or one disagrees). The report shows each site's answer. Check it by hand.

## Staying welcome on bank websites
- It identifies itself honestly (Chrome's user agent plus `LucroCatalogCheck` and our support URL). No disguises,
  proxies or CAPTCHA solving. If a site refuses, the check accepts that and falls back.
- It follows each site's robots.txt.
- One page at a time per site, 30–60 seconds apart, once a week, and a site that blocks is left alone for the rest of the run.
- It runs from this computer, not the cloud, and never from the app. The app doesn't contact banks at all;
  it only opens bank pages in the phone's browser when someone taps a link. Nothing here affects the App Store.

## Cross-check protocol (`alt-sources.json`)
When the issuer page can't be read (Bank of America, Synchrony, USAA and others refuse automated visits), or it
doesn't show a rate or the fee, the check reads every review page listed for that card in `alt-sources.json`.
The card passes only when:
- sites from **3 different owners** show the catalog's rates and fee, and
- no review site it could read disagrees.

Sites with one owner count once, because they often share data: Bankrate, The Points Guy, CreditCards.com and CNET
are all Red Ventures. The usual three are **Bankrate (or TPG), CNBC Select and WalletHub**, which accept polite
automated visits. NerdWallet, U.S. News and Forbes Advisor block them (you can still read them by hand).
Passing cards are listed under "Cross-checked on 3 review sites". Anything short of 3 agreeing owners is flagged,
with each site's result, so you can see who disagreed. To add a card, list 3 pages, one per owner.

## Coverage check: cards we don't carry (`coverage.js`)
In the first week of each month the weekly run also reads the card-list pages in `coverage-sources.json`
(Bankrate/TPG, CNBC Select, WalletHub), collects every card they link to, and lists the ones that match nothing in
the catalog: `reports/coverage.md`. A card listed by more than one owner is under "Listed by more than one owner".
Run it any time with `node coverage.js` (about 5 minutes), or add `--coverage` to `check.js`.

It's a list of leads, not facts. Before a card is added it's checked on the issuer page (or the 3-site cross-check).
Old names of cards we carry, closed cards and no-rewards cards go in `coverage-ignore.json` so they stop showing up.
If a list page moves, the report says so; swap in the site's current page.

## After a report
For each flagged card: open the issuer page in a normal browser, confirm rates, caps, exclusions and fee.
If something changed, update `tools/build_catalog.py` (issuer URL and today's date in `source`), raise
`"version"`, rebuild `catalog.json`, run `npm run sync-catalog` in `mobile/`, and push. Phones pick up the
new catalog by themselves. You can also ask Claude Code to "review the catalog check report".
