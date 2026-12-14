/// <reference types="jest" />
/** @jest-environment node */
import catalogJson from '../../../assets/catalog.json';
import { makeClock } from '../dates';
import type { Ctx } from '../engine';
import type { AppState, Catalog } from '../types';
import { cardMatches, groupCards, nameInBank } from '../card-search';

const catalog = catalogJson as unknown as Catalog;
const ctx: Ctx = { catalog, clock: makeClock(new Date('2026-12-13T12:00:00')),
  state: { wallet: [], people: [], recents: [], usage: {}, reports: [], favs: [], profile: { name: '', theme: 'system' } } as unknown as AppState };
const find = (q: string) => Object.entries(catalog.products).filter(([id, p]) => cardMatches(ctx, id, p, q)).map(([id]) => id);

test('search: nicknames, every word anywhere, punctuation ignored', () => {
  expect(find('csp')).toEqual(['chase_sapphire_preferred']);
  expect(find('bcp')).toEqual(['amex_blue_cash_preferred']);
  expect(find('amex plat')).toContain('amex_platinum');
  expect(find('venture x')).toEqual(expect.arrayContaining(['capone_venture_x', 'capone_venture_x_business']));
  expect(find('us bank cash+')).toEqual(['usbank_cash_plus']);
  expect(find('capital one secured')).toEqual(['capone_quicksilver_secured']);
});

test('names inside a bank drop the bank, except Discover it', () => {
  expect(nameInBank(ctx, catalog.products.capone_quicksilver_secured)).toBe('Quicksilver Secured');
  expect(nameInBank(ctx, catalog.products.discover_it_cash_back)).toBe('Discover it Cash Back');
});

test('groups: Personal, Business, Student & secured; popular first', () => {
  const capone = Object.entries(catalog.products).filter(([, p]) => p.brand === 'capone');
  const g = groupCards(capone);
  expect(g.map(([name]) => name)).toEqual(['Personal', 'Business', 'Student & secured']);
  expect(g[0][1][0][0]).toBe('capone_venture_x');
  expect(g[2][1].map(([id]) => id)).toEqual(expect.arrayContaining(['capone_quicksilver_secured', 'capone_savor_student']));
});
