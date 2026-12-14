/* Finding a card to add: nicknames people actually use, every word of the query matched anywhere (so "amex plat"
   finds the Platinum Card), names without the bank inside a bank's own list, and a bank's cards split into
   Personal / Business / Student & secured with the well-known ones first. Search help only: no rates here. */
import { brandOf } from './engine';
import type { Ctx } from './engine';
import type { Product } from './types';

/* Common nicknames and abbreviations, by product id */
const ALIASES: Record<string, string> = {
  chase_sapphire_preferred: 'csp', chase_sapphire_reserve: 'csr', chase_freedom_unlimited: 'cfu', chase_freedom_flex: 'cff',
  chase_ink_cash: 'cic', chase_ink_unlimited: 'ciu', chase_ink_preferred: 'cip', chase_prime_visa: 'amazon prime', chase_amazon_visa: 'amazon',
  amex_blue_cash_preferred: 'bcp', amex_blue_cash_everyday: 'bce', amex_platinum: 'plat', amex_gold: 'amex gold',
  amex_blue_business_plus: 'bbp', amex_blue_business_cash: 'bbc',
  capone_venture_x: 'vx', capone_venture_x_business: 'vx business', capone_quicksilver: 'qs', capone_savor: 'savorone',
  citi_double_cash: 'dc', citi_custom_cash: 'ccc', citi_costco: 'costco', citi_aadvantage_platinum: 'american airlines aa',
  citi_aadvantage_executive: 'american airlines aa', citi_aadvantage_globe: 'american airlines aa', barclays_aviator_red: 'american airlines aa',
  discover_it_cash_back: 'discover it', boa_customized_cash: 'ccr', usbank_cash_plus: 'cash plus', usbank_altitude_go: 'alt go',
};

/* Well-known cards first within each group (otherwise A–Z) */
const POPULAR = [
  'chase_sapphire_preferred', 'chase_freedom_unlimited', 'chase_freedom_flex', 'chase_sapphire_reserve', 'chase_ink_cash', 'chase_ink_unlimited', 'chase_ink_preferred',
  'amex_gold', 'amex_platinum', 'amex_blue_cash_preferred', 'amex_blue_cash_everyday', 'amex_blue_business_plus',
  'capone_venture_x', 'capone_savor', 'capone_quicksilver', 'capone_venture',
  'citi_double_cash', 'citi_custom_cash', 'citi_costco', 'citi_strata_premier',
  'discover_it_cash_back', 'discover_it_miles', 'wells_active_cash', 'wells_autograph', 'boa_customized_cash', 'boa_unlimited_cash', 'usbank_cash_plus',
];

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9+ ]+/g, ' ');

/* Every word of the query appears somewhere in the bank, card name, short name or nicknames */
export function cardMatches(ctx: Ctx, id: string, p: Product, q: string) {
  const words = clean(q).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const b = brandOf(ctx, p.brand), hay = clean([b.name, b.short, p.name, p.short, ALIASES[id] || ''].join(' '));
  return words.every(w => hay.includes(w));
}

/* "Quicksilver Secured" under Capital One; Discover's "it Cash Back" keeps its bank ("Discover it Cash Back") */
export function nameInBank(ctx: Ctx, p: Product) {
  return /^[a-z]/.test(p.name) ? `${brandOf(ctx, p.brand).name} ${p.name}` : p.name;
}

export type CardGroup = 'Personal' | 'Business' | 'Student & secured';
export const groupOf = (p: Product): CardGroup => p.business ? 'Business' : /\b(student|secured)/i.test(p.name) ? 'Student & secured' : 'Personal';
const ORDER: CardGroup[] = ['Personal', 'Business', 'Student & secured'];
const pop = (id: string) => { const i = POPULAR.indexOf(id); return i < 0 ? POPULAR.length : i; };

/* Groups in order, empty ones dropped; within a group: `first` sorts ahead (e.g. not yet in your wallet), then popular, then A–Z */
export function groupCards(items: [string, Product][], first: (id: string, p: Product) => number = () => 0) {
  return ORDER.map(g => [g, items.filter(([, p]) => groupOf(p) === g)
    .sort((a, b) => first(a[0], a[1]) - first(b[0], b[1]) || pop(a[0]) - pop(b[0]) || a[1].name.localeCompare(b[1].name))] as const)
    .filter(([, list]) => list.length);
}
