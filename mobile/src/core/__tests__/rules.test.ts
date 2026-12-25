/// <reference types="jest" />
/** @jest-environment node */
/* Store-specific catalog rules, e.g. Costco gas counts as gas for some cards but not others. */
import catalogJson from '../../../assets/catalog.json';
import { catById } from '../cats';
import { makeClock } from '../dates';
import { type Ctx, evalCard, normalize } from '../engine';
import type { AppState, Catalog, WalletCard } from '../types';

const catalog = catalogJson as unknown as Catalog;
const card = (product: string, extra: Partial<WalletCard> = {}) => ({ ...normalize({ id: 'w', product } as WalletCard), ...extra });
const ctx: Ctx = { catalog, clock: makeClock(new Date('2026-10-13T12:00:00')),
  state: { wallet: [], people: [], recents: [], usage: {}, reports: [], favs: [], profile: { name: '', theme: 'system' } } as AppState };
const rate = (w: WalletCard, cat: string) => evalCard(ctx, w, catById(cat)!)?.rate;

test('Wells Autograph: 3x at gas stations, 1x at Costco gas', () => {
  expect(rate(card('wells_autograph'), 'gas')).toBe(3);
  expect(rate(card('wells_autograph'), 'costco_gas')).toBe(1);
});

test('US Bank Cash+ 2% gas pick leaves out Costco gas; Chase still counts it as gas', () => {
  const sel = { two: { opts: ['gas'], quarter: '2026-Q4' } };
  expect(rate(card('usbank_cash_plus', { sel }), 'gas')).toBe(2);
  expect(rate(card('usbank_cash_plus', { sel }), 'costco_gas')).toBe(1);
  expect(rate(card('chase_sapphire_preferred'), 'costco_gas')).toBe(3);
});

test('no-rewards cards earn 0 everywhere', () => {
  expect(rate(card('citi_diamond_preferred'), 'grocery')).toBe(0);
  expect(rate(card('wells_reflect'), 'other')).toBe(0);
});

test('issuer-checked corrections: Rewards+ gas, Aeroplan travel/gas, Shield Travel Center only', () => {
  expect(rate(card('citi_rewards_plus'), 'gas')).toBe(2);
  expect(rate(card('citi_rewards_plus'), 'costco_gas')).toBeUndefined(); // Mastercard: Costco takes only Visa
  expect(rate(card('chase_aeroplan'), 'gas')).toBe(2.6);       // 2x at 1.3¢
  expect(rate(card('chase_aeroplan'), 'travel')).toBe(3.9);    // 3x at 1.3¢
  expect(rate(card('usbank_shield'), 'travel')).toBe(0);       // 4% only when booked in the Travel Center
  expect(catalog.products.chase_aeroplan.fee).toBe(195);
});

test('AAA Daily Advantage: 5% grocery, 3% gas, clubs, streaming & pharmacy; Travel Advantage: 5% gas, not Costco gas', () => {
  const d = card('aaa_daily_advantage'), t = card('aaa_travel_advantage');
  expect(rate(d, 'grocery')).toBe(5);
  expect(rate(d, 'gas')).toBe(3);
  expect(rate(d, 'costco_gas')).toBe(3);
  expect(rate(d, 'costco')).toBe(3);
  expect(rate(d, 'streaming')).toBe(3);
  expect(rate(d, 'drugstore')).toBe(3);
  expect(rate(d, 'dining')).toBe(1);
  expect(rate(t, 'gas')).toBe(5);
  expect(rate(t, 'costco_gas')).toBe(1);
  expect(rate(t, 'dining')).toBe(3);
  expect(rate(t, 'grocery')).toBe(3);
  expect(evalCard(ctx, d, catById('grocery')!)?.cap?.per).toBe('year');
});

test('Batch 5 cards rank as their issuer pages say', () => {
  expect(rate(card('chase_instacart'), 'grocery')).toBe(1);            // 5% only on Instacart itself
  expect(rate(card('chase_doordash'), 'grocery')).toBe(2);
  expect(rate(card('chase_southwest_premier'), 'grocery')).toBe(2.6);  // 2x at 1.3¢
  expect(rate(card('amex_marriott_business'), 'gas')).toBeCloseTo(2.8); // 4x at 0.7¢
  expect(rate(card('amex_graphite_business'), 'other')).toBe(2);
  expect(rate(card('chase_ihg_premier'), 'dining')).toBe(2.5);          // 5x at 0.5¢
  expect(rate(card('gemini_credit_card'), 'gas')).toBe(4);
  expect(rate(card('upgrade_onecard_essentials'), 'utilities')).toBe(3);
  const gold = card('amex_business_gold', { sel: { top2: { opts: ['dining', 'gas'] } } });
  expect(rate(gold, 'dining')).toBe(4);
  expect(rate(gold, 'gas')).toBe(4);
  expect(rate(gold, 'costco_gas')).toBeUndefined();           // Costco takes only Visa
  expect(rate(gold, 'transit')).toBe(1);
});
