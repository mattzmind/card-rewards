/// <reference types="jest" />
/** @jest-environment node */
import catalogJson from '../../../assets/catalog.json';
import { makeClock } from '../dates';
import { type Ctx, normalize } from '../engine';
import { reminderPlan } from '../reminders';
import type { AppState, Catalog, WalletCard } from '../types';

const catalog = catalogJson as unknown as Catalog;
const card = (id: string, product: string, extra: Partial<WalletCard> = {}) => ({ ...normalize({ id, product } as WalletCard), ...extra });
const ctxAt = (when: string, wallet: WalletCard[]): Ctx => ({
  catalog, clock: makeClock(new Date(when)),
  state: { wallet, people: [], recents: [], usage: {}, reports: [], favs: [], profile: { name: '', theme: 'system' } } as AppState,
});
const ids = (ctx: Ctx) => reminderPlan(ctx).map(r => r.id);

test('Freedom Flex (activate by the 14th): nudges early in the quarter, then a week and a day before the deadline', () => {
  const plan = reminderPlan(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_flex')]));
  expect(plan.map(r => [r.id, r.date.toDateString()])).toEqual([
    ['act7:w1:2026-Q4', new Date(2026, 9, 8).toDateString()],
    ['act14:w1:2026-Q4', new Date(2026, 9, 15).toDateString()],
    ['act30:w1:2026-Q4', new Date(2026, 9, 31).toDateString()],
    ['due7:w1:2026-Q4', new Date(2026, 11, 7).toDateString()],
    ['due1:w1:2026-Q4', new Date(2026, 11, 13).toDateString()],
    /* next quarter, once the catalog has its categories: a heads-up when activation opens, then the same deadline nudges */
    ['open:w1:2027-Q1', new Date(2026, 11, 15).toDateString()],
    ['due7:w1:2027-Q1', new Date(2027, 2, 7).toDateString()],
    ['due1:w1:2027-Q1', new Date(2027, 2, 13).toDateString()],
  ]);
  expect(plan[0].date.getHours()).toBe(10);
  expect(plan[3].body).toMatch(/by Dec 14/);
});

test('no reminders once activated, dismissed, or deactivated', () => {
  const q4 = (ctx: Ctx) => ids(ctx).filter(id => id.endsWith('2026-Q4'));
  expect(q4(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_flex', { activated: ['2026-Q4'] })]))).toEqual([]);
  expect(q4(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_flex', { dismissed: ['act:2026-Q4'] })]))).toEqual([]);
  expect(ids(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_flex', { activated: ['2026-Q4', '2027-Q1'] })]))).toEqual([]);
  expect(ids(ctxAt('2026-10-04T12:00:00', [card('w1', 'chase_freedom_flex', { inactive: '2026-09-01' })]))).toEqual([]);
});

test('past dates are never scheduled', () => {
  const plan = reminderPlan(ctxAt('2026-12-10T12:00:00', [card('w1', 'chase_freedom_flex')]));
  expect(plan.map(r => r.id)).toEqual(['due1:w1:2026-Q4', 'open:w1:2027-Q1', 'due7:w1:2027-Q1', 'due1:w1:2027-Q1']);
  expect(ids(ctxAt('2026-12-20T12:00:00', [card('w1', 'chase_freedom_flex')]))).toEqual(['due7:w1:2027-Q1', 'due1:w1:2027-Q1']);
});

test('Discover (activate before you spend, no retro deadline) reminds before quarter end', () => {
  const plan = reminderPlan(ctxAt('2026-10-04T12:00:00', [card('w2', 'discover_it_cash_back', { activated: ['2026-Q4'] })]));
  const q4 = (p: typeof plan) => p.filter(r => r.id.endsWith(':2026-Q4'));
  expect(q4(plan)).toEqual([]);
  expect(plan[0]).toMatchObject({ id: 'open:w2:2027-Q1', title: 'Activate your Q1 2027 bonus' }); // next quarter: on the day it opens
  const off = reminderPlan(ctxAt('2026-11-20T12:00:00', [card('w2', 'discover_it_cash_back')]));
  expect(q4(off).map(r => r.date.toDateString())).toEqual([new Date(2026, 11, 24).toDateString(), new Date(2026, 11, 30).toDateString()]);
});

test('quarterly picks: 15 and 3 days before quarter end and on day one, until confirmed for next quarter', () => {
  const sel = { five: { opts: ['fast_food', 'phone'], quarter: '2026-Q4' }, two: { opts: ['gas'], quarter: '2026-Q4' } };
  const plan = reminderPlan(ctxAt('2026-10-04T12:00:00', [card('w3', 'usbank_cash_plus', { sel })]));
  expect(plan.map(r => [r.id, r.date.toDateString()])).toEqual([
    ['picks:w3:2027-Q1', new Date(2026, 11, 16).toDateString()],
    ['picks3:w3:2027-Q1', new Date(2026, 11, 28).toDateString()],
    ['picks0:w3:2027-Q1', new Date(2027, 0, 1).toDateString()],
  ]);
  const confirmed = { five: { ...sel.five, quarter: '2027-Q1' }, two: { ...sel.two, quarter: '2027-Q1' } };
  expect(ids(ctxAt('2026-10-04T12:00:00', [card('w3', 'usbank_cash_plus', { sel: confirmed })]))).toEqual([]);
});

test('quarterly picks missing this quarter (the missed-Q4 case): nudges on fixed days, not every app open', () => {
  const lastQ = { five: { opts: ['fast_food', 'phone'], quarter: '2026-Q3' }, two: { opts: ['gas'], quarter: '2026-Q3' } };
  for (const sel of [undefined, lastQ]) {
    const plan = reminderPlan(ctxAt('2026-10-10T12:00:00', [card('w3', 'usbank_cash_plus', sel ? { sel } : {})]));
    expect(plan.slice(0, 2).map(r => [r.id, r.date.toDateString()])).toEqual([
      ['pick14:w3:2026-Q4', new Date(2026, 9, 15).toDateString()],
      ['pick30:w3:2026-Q4', new Date(2026, 9, 31).toDateString()],
    ]);
    expect(plan[0].body).toMatch(/earns 1% on everything until you choose/);
  }
});

test('sorted by date, capped, unique ids', () => {
  const wallet = Object.keys(catalog.products).map((p, i) => card('w' + i, p));
  const plan = reminderPlan(ctxAt('2026-10-04T12:00:00', wallet), 5);
  expect(plan.length).toBeLessThanOrEqual(5);
  expect(plan.map(r => +r.date)).toEqual([...plan.map(r => +r.date)].sort((a, b) => a - b));
  const all = reminderPlan(ctxAt('2026-10-04T12:00:00', wallet), 999);
  expect(new Set(all.map(r => r.id)).size).toBe(all.length);
});

test('a kind turned off in Notification settings drops only those reminders', () => {
  const wallet = [card('w1', 'chase_freedom_flex'), card('w3', 'usbank_cash_plus')];
  const withNotify = (notify: AppState['profile']['notify']) => {
    const ctx = ctxAt('2026-10-04T12:00:00', wallet);
    return reminderPlan({ ...ctx, state: { ...ctx.state, profile: { ...ctx.state.profile, notify } } });
  };
  const all = withNotify(undefined);
  expect(new Set(all.map(r => r.kind))).toEqual(new Set(['bonus', 'picks']));
  expect(all.filter(r => r.kind === 'bonus').every(r => r.cardId === 'w1')).toBe(true);
  expect(withNotify({ bonus: false }).map(r => r.id)).toEqual(all.filter(r => r.kind === 'picks').map(r => r.id));
  expect(withNotify({ picks: false }).map(r => r.id)).toEqual(all.filter(r => r.kind === 'bonus').map(r => r.id));
  expect(withNotify({ bonus: false, picks: false })).toEqual([]);
});
