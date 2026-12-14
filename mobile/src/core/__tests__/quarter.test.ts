/// <reference types="jest" />
/** @jest-environment node */
import catalogJson from '../../../assets/catalog.json';
import { makeClock } from '../dates';
import { type Ctx, normalize } from '../engine';
import type { AppState, Catalog, WalletCard } from '../types';
import { catById } from '../cats';
import { daysUntil, inbox, unread } from '../inbox';
import { rank } from '../engine';
import { bestFor, capBonuses, capShort, cappedHere, capsFor, earnCats, quickPicks, pastBonuses, quarterRows, rateTiers, walletTip } from '../wallet';

const catalog = catalogJson as unknown as Catalog;
const card = (id: string, product: string, extra: Partial<WalletCard> = {}) => ({ ...normalize({ id, product } as WalletCard), ...extra });
const ctxAt = (when: string, wallet: WalletCard[]): Ctx => ({
  catalog, clock: makeClock(new Date(when)),
  state: { wallet, people: [], recents: [], usage: {}, reports: [], favs: [], profile: { name: '', theme: 'system' } } as AppState,
});
const states = (ctx: Ctx) => quarterRows(ctx).map(r => [r.w.id, r.q, r.state]);

test('rotating card: activate until done, then on; missed after a retroactive deadline', () => {
  expect(states(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_flex')]))).toEqual([['w1', '2026-Q4', 'activate']]);
  expect(quarterRows(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_flex')]))[0].due).toBe('Activate by Dec 14');
  expect(states(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_flex', { activated: ['2026-Q4'] })]))).toEqual([['w1', '2026-Q4', 'on']]);
  expect(states(ctxAt('2026-12-20T12:00:00', [card('w1', 'chase_freedom_flex')]))[0][2]).toBe('missed');
});

test('past bonuses: earlier quarters this year, plus this quarter once activation closed; newest first', () => {
  const past = (when: string, extra: Partial<WalletCard> = {}) => pastBonuses(ctxAt(when, [card('w1', 'chase_freedom_flex', extra)])).map(x => [x.q, x.status]);
  expect(past('2026-10-04T12:00:00', { activated: ['2026-Q2'] })).toEqual([['2026-Q3', 'ended'], ['2026-Q2', 'activated'], ['2026-Q1', 'ended']]);
  /* Dec 20: the Dec 14 deadline passed without activating, so Q4 joins the past list */
  expect(past('2026-12-20T12:00:00')[0]).toEqual(['2026-Q4', 'missed']);
  expect(past('2026-12-20T12:00:00', { activated: ['2026-Q4'] })[0]).toEqual(['2026-Q3', 'ended']);
  /* New year: last year's quarters drop off; Discover (activate before you spend) never shows as missed */
  expect(past('2027-01-05T12:00:00')).toEqual([]);
  expect(pastBonuses(ctxAt('2026-12-20T12:00:00', [card('w2', 'discover_it_cash_back')])).map(x => x.status)).not.toContain('missed');
});

test('caps: a marked bonus is greyed with its post-cap rate, ranks on that rate, and leaves other bonuses alone', () => {
  const when = '2026-10-04T12:00:00', grocery = catById('grocery')!, streaming = catById('streaming')!;
  const bcp = card('w1', 'amex_blue_cash_preferred'), gold = card('w2', 'amex_gold');
  const sup = capBonuses(ctxAt(when, [bcp]), bcp).find(b => b.label === 'U.S. supermarkets')!;
  expect([sup.rate, sup.after, sup.until]).toEqual([6, 1, undefined]);
  expect(capShort(sup)).toBe('6% supermarkets');
  const capped = { ...bcp, capped: { [sup.key]: '2026-12-31' } }, ctx = ctxAt(when, [capped, gold]);
  expect(capsFor(ctx, capped).map(b => [b.label, b.until])).toEqual([['U.S. supermarkets', '2026-12-31']]);
  expect(cappedHere(ctx, capped, grocery)?.key).toBe(sup.key);
  expect(cappedHere(ctx, capped, streaming)).toBeNull(); // streaming 6% isn't capped
  /* Never the top pick on its capped 6%: Amex Gold's 4x wins grocery; BCP still wins streaming */
  expect(rank(ctx, grocery)[0].w.id).toBe('w2');
  expect(rank(ctx, streaming)[0].w.id).toBe('w1');
  /* The mark lapses after its date */
  expect(capsFor(ctxAt('2027-01-02T12:00:00', [capped]), capped)).toEqual([]);
});

test('earnCats: only categories some card earns extra in; a flat-rate wallet has none', () => {
  const when = '2026-10-04T12:00:00';
  expect(earnCats(ctxAt(when, []))).toEqual([]);
  expect(earnCats(ctxAt(when, [card('w1', 'citi_double_cash')]))).toEqual([]);
  const ids = earnCats(ctxAt(when, [card('w1', 'citi_double_cash'), card('w2', 'amex_gold')])).map(c => c.id);
  expect(ids).toEqual(expect.arrayContaining(['dining', 'grocery']));
  expect(ids).not.toContain('gas');
});

test('quickPicks: favorites, then most used, then popular defaults; no duplicates, capped', () => {
  const base = ctxAt('2026-10-04T12:00:00', []);
  expect(quickPicks(base).map(x => x.c)).toEqual(['grocery', 'dining', 'gas', 'fast_food']);
  const ctx = { ...base, state: { ...base.state, favs: ['c:drugstore', 's:costco'], usage: { gas: 9, streaming: 4, drugstore: 2 } } };
  const p = quickPicks(ctx);
  expect(p.map(x => x.s ? 's:' + x.s : x.c)).toEqual(['drugstore', 's:costco', 'gas', 'streaming']);
  expect(quickPicks(ctx, 3).length).toBe(3);
  /* Recent stores join the shortcuts by name; popular pads the row of 4 out to 8 */
  const rec = { ...base, state: { ...base.state, recents: [{ c: 'fitness', s: 'lafitness' }, { c: 'grocery' }] } };
  const r = quickPicks(rec).map(x => x.s ? 's:' + x.s : x.c);
  expect(r.slice(0, 2)).toEqual(['s:lafitness', 'grocery']);
  expect(r.length % 4).toBe(0);
});

test('inbox: soonest due first, undated to-dos next, caps last; unread until seen', () => {
  const flex = card('w1', 'chase_freedom_flex'), disc = card('w2', 'discover_it_cash_back');
  const bcp = { ...card('w3', 'amex_blue_cash_preferred'), capped: { r0: '2026-12-31' } };
  const ctx = ctxAt('2026-12-05T12:00:00', [disc, flex, bcp]);
  const list = inbox(ctx);
  expect(list.map(n => [n.w.id, n.kind])).toEqual([['w1', 'activate'], ['w2', 'activate'], ['w3', 'cap']]); // Flex due Dec 14, Discover Dec 31
  expect(daysUntil(ctx, list[0].due!)).toEqual({ n: 9, label: '9 days' });
  expect(list[2].resets!.toDateString()).toBe(new Date(2027, 0, 1).toDateString());
  expect(unread(ctx)).toBe(3);
  expect(unread({ ...ctx, state: { ...ctx.state, seen: [list[0].id, list[2].id] } })).toBe(1);
});

test('cards without quarterly bonuses and deactivated cards get no row', () => {
  expect(quarterRows(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_unlimited'), card('w2', 'chase_freedom_flex', { inactive: '2026-09-01' })]))).toEqual([]);
});

test('quarterly picks: choose when empty, confirm when left from an earlier quarter, set when saved', () => {
  const p = Object.entries(catalog.products).find(([, x]) => (x.choice || []).some(s => s.period === 'quarter'))!;
  const slots = p[1].choice!.filter(s => s.period === 'quarter');
  const sel = (quarter: string) => Object.fromEntries(slots.map(s => [s.id, { opts: s.options.slice(0, s.pick).map(o => o.id), quarter }]));
  expect(states(ctxAt('2026-10-04T12:00:00', [card('w1', p[0])]))[0][2]).toBe('pick');
  expect(states(ctxAt('2026-10-04T12:00:00', [card('w1', p[0], { sel: sel('2026-Q3') })]))[0][2]).toBe('confirm');
  expect(states(ctxAt('2026-10-04T12:00:00', [card('w1', p[0], { sel: sel('2026-Q4') })]))[0][2]).toBe('on');
});

test('tip names a card that beats the everyday rate, and the seed changes which one', () => {
  const ctx = ctxAt('2026-10-04T12:00:00', [card('w1', 'amex_gold'), card('w2', 'chase_freedom_unlimited')]);
  const a = walletTip(ctx, 0), b = walletTip(ctx, 0.999);
  expect(a && b).toBeTruthy();
  expect(a!.catId).not.toBe(b!.catId);
  expect(walletTip(ctxAt('2026-10-04T12:00:00', []), 0.5)).toBeNull();
});

test('wallet pills: same rate shares one pill, a new pill only when the rate changes', () => {
  const h = (rate: string, label: string) => ({ rate, label });
  expect(rateTiers([h('3%', 'grocery'), h('3%', 'gas')])).toEqual([{ rate: '3%', label: 'grocery & gas' }]);
  expect(rateTiers([h('6%', 'grocery'), h('6%', 'streaming'), h('3%', 'gas'), h('3%', 'transit')]))
    .toEqual([{ rate: '6%', label: 'grocery & streaming' }, { rate: '3%', label: 'gas' }]);
  expect(rateTiers([h('5%', 'a'), h('5%', 'b'), h('5%', 'c'), h('2%', 'd')])).toEqual([{ rate: '5%', label: 'a & b' }, { rate: '2%', label: 'd' }]);
  expect(rateTiers([h('4%', 'dining'), h('2%', 'gas'), h('1%', 'x')], 1)).toEqual([{ rate: '4%', label: 'dining' }]);
});

test('Amex Gold shows 4% grocery & dining as one pill', () => {
  const ctx = ctxAt('2026-10-04T12:00:00', [card('w1', 'amex_gold')]);
  expect(bestFor(ctx, ctx.state.wallet[0])[0]).toEqual({ rate: '4%', label: 'grocery & dining' });
});
