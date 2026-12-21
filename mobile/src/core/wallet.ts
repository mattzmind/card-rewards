/* Wallet list logic: sort, group, filter, top rate and "best for" (port of src/wallet.js, minus the DOM). */
import { CATS, POPULAR_CATS, catById } from './cats';
import { isoToDate, qDeadline, qLabel, qStart, shortDate } from './dates';
import { type Ctx, activeWallet, brandOf, capPeriod, dn, evalCard, fmtRate, netLabel, netOf, productOf, rank, selLabels, selOpts, tasksFor, visibleCats } from './engine';
import type { Category, Store, WalletCard, WalletFilter, WalletView } from './types';

export const FILTER_DEFAULT: WalletFilter = { person: 'all', earns: 'all', type: 'all', bank: 'all', network: 'all', fee: 'all', status: 'all' };
export const VIEW_DEFAULT: WalletView = { sort: 'rewards', order: 'desc', group: 'none', f: { ...FILTER_DEFAULT }, showRate: true, showLast4: true };
export const SORTS: Record<WalletView['sort'], string> = { custom: 'My order', rewards: 'Highest rewards', name: 'Name A–Z', bank: 'Bank', added: 'Recently added' };
/* Sorts offered in the Sort sheet. "My order" (custom, drag to reorder) is off for now but still works. */
export const SORT_CHOICES = (Object.keys(SORTS) as WalletView['sort'][]).filter(k => k !== 'custom');
export const GROUPS: Record<WalletView['group'], string> = { none: 'No groups', person: 'Person', bank: 'Bank', type: 'Reward type' };
/* Each sort's natural direction: A–Z, highest first, newest first */
export const SORT_NATURAL: Record<WalletView['sort'], 'asc' | 'desc'> = { custom: 'asc', rewards: 'desc', name: 'asc', bank: 'asc', added: 'desc' };
const TYPE_LABEL: Record<string, string> = { cash: 'Cash back', points: 'Points', miles: 'Miles' };

/* Saved per phone; fill in anything missing */
export function viewOf(ctx: Ctx): WalletView {
  const v = { ...VIEW_DEFAULT, ...(ctx.state.view || {}) } as WalletView;
  v.f = { ...FILTER_DEFAULT, ...(v.f || {}) };
  if (v.sort === 'custom') { v.sort = 'rewards'; v.order = 'desc'; } // "My order" is hidden, so older saved views fall back to the default
  v.showRate = true; v.showLast4 = true; // always on while the Sort sheet's toggles are hidden
  return v;
}

/* Best rate a card can earn anywhere, counted in cents per dollar (points valued at their ¢ estimate) */
export function topRate(ctx: Ctx, w: WalletCard) {
  const p = productOf(ctx, w.product); if (!p) return 0;
  const mult = p.type === 'cash' ? 1 : (p.cpp || 1);
  const rates = [p.base || 0, ...(p.rules || []).filter(r => !r.cond).map(r => r.rate), ...(p.choice || []).map(s => s.rate)];
  if (p.rotating) rates.push(p.rotating.rate); if (p.auto) rates.push(p.auto.rate);
  return Math.round(Math.max(...rates) * mult * 100) / 100;
}
const addedAt = (w: WalletCard) => (w as { added?: number }).added || (+(String(w.id).match(/^w(\d{12,})/) || [])[1] || 0);

/* earns more than its everyday rate at this category (promos that boost everything don't count) */
export function earnsExtra(ctx: Ctx, w: WalletCard, catId: string) {
  const p = productOf(ctx, w.product), c = catById(catId); if (!p || !c) return false;
  const e = evalCard(ctx, w, c, null); if (!e) return false;
  const mult = p.type === 'cash' ? 1 : (p.cpp || 1), promo = e.extras.reduce((t, x) => t + x.extra, 0) * mult;
  return e.rate - promo > (p.base || 0) * mult + 0.001;
}

/* Earn: the categories where at least one active card earns more than its everyday rate */
export function earnCats(ctx: Ctx) {
  const ws = activeWallet(ctx);
  return visibleCats(ctx).filter(c => c.id !== 'other' && ws.some(w => earnsExtra(ctx, w, c.id)));
}

/* Earn "Quick picks": starred favorites first, then the categories looked up most, topped up with the popular
   defaults, so common places are one tap away even before anything is starred. */
export interface QuickPick { c: string; s?: string; label: string }
export function quickPicks(ctx: Ctx, max = 8): QuickPick[] {
  const vid = new Set(visibleCats(ctx).map(x => x.id)), stores = ctx.catalog.stores || [], out: QuickPick[] = [];
  const has = (c: string, s?: string) => out.some(x => x.c === c && (x.s || '') === (s || ''));
  const add = (c: string, s?: string, label?: string) => { if (out.length < max && vid.has(c) && !has(c, s)) out.push({ c, s, label: label || catById(c)!.label }); };
  ctx.state.favs.forEach(k => {
    const id = k.slice(2);
    if (k[0] === 's') { const st = stores.find(x => x.id === id); if (st && catById(st.cat)) add(st.cat, st.id, st.name); }
    else if (catById(id)) add(id);
  });
  Object.entries(ctx.state.usage).filter(([id, n]) => n > 0 && catById(id) && id !== 'other').sort((a, b) => b[1] - a[1]).forEach(([id]) => add(id));
  /* Recent lookups (stores by name) come next, so there's no separate Recent section */
  ctx.state.recents.forEach(x => {
    const st = x.s ? stores.find(s => s.id === x.s) : null;
    if (x.s && !st) return;
    if (catById(x.c)) add(x.c, st?.id, st?.name);
  });
  /* Popular defaults only fill out a row of 4, so the shortcuts never end on a half-empty row */
  POPULAR_CATS.forEach(id => { if (out.length < 4 || out.length % 4) add(id); });
  return out;
}

export function walletFiltered(ctx: Ctx, list: WalletCard[], f: WalletFilter = viewOf(ctx).f) {
  const { TODAY } = ctx.clock;
  return list.filter(w => {
    const p = productOf(ctx, w.product);
    if (f.person !== 'all' && w.owner !== f.person) return false;
    if (f.earns !== 'all' && !earnsExtra(ctx, w, f.earns)) return false;
    if (f.type !== 'all' && (p?.type || 'cash') !== f.type) return false;
    if (f.bank !== 'all' && p?.brand !== f.bank) return false;
    if (f.network !== 'all' && netOf(ctx, w) !== f.network) return false;
    if (f.fee === 'none' && p && (p.fee || 0) > 0) return false;
    if (f.fee === 'paid' && !(p && (p.fee || 0) > 0)) return false;
    if (f.status === 'setup' && !(!w.inactive && tasksFor(ctx, w).length)) return false;
    if (f.status === 'pinned' && !w.pinned) return false;
    if (f.status === 'intro' && !(w.introApr && w.introApr >= TODAY)) return false;
    return true;
  });
}
export const activeFilterCount = (f: WalletFilter) => (Object.keys(FILTER_DEFAULT) as (keyof WalletFilter)[]).filter(k => f[k] !== FILTER_DEFAULT[k]).length;

export function walletSorted(ctx: Ctx, list: WalletCard[], v: WalletView = viewOf(ctx)) {
  const s = v.sort, idx = new Map(ctx.state.wallet.map((w, i) => [w.id, i])), a = [...list];
  const bank = (w: WalletCard) => { const p = productOf(ctx, w.product); return p ? brandOf(ctx, p.brand).name : '~'; };
  if (s === 'rewards') a.sort((x, y) => topRate(ctx, x) - topRate(ctx, y) || idx.get(x.id)! - idx.get(y.id)!);
  else if (s === 'name') a.sort((x, y) => dn(ctx, x).localeCompare(dn(ctx, y)));
  else if (s === 'bank') a.sort((x, y) => bank(x).localeCompare(bank(y)) || dn(ctx, x).localeCompare(dn(ctx, y)));
  else if (s === 'added') a.sort((x, y) => addedAt(x) - addedAt(y) || idx.get(x.id)! - idx.get(y.id)!);
  else { a.sort((x, y) => idx.get(x.id)! - idx.get(y.id)!); return a; }
  return v.order === 'desc' ? a.reverse() : a;
}

export interface Group { key: string; title: string; items: WalletCard[] }
export function walletGroups(ctx: Ctx, list: WalletCard[], v: WalletView = viewOf(ctx), multiPeople = false): Group[] {
  const g = v.group;
  if (g === 'none' || (g === 'person' && !multiPeople)) return [{ key: 'all', title: '', items: list }];
  const map = new Map<string, Group>(), add = (k: string, t: string, w: WalletCard) => { if (!map.has(k)) map.set(k, { key: k, title: t, items: [] }); map.get(k)!.items.push(w); };
  if (g === 'person') {
    ctx.state.people.forEach(pp => map.set(pp.id, { key: pp.id, title: `${pp.name}'s cards`, items: [] }));
    list.forEach(w => (w.owner && map.has(w.owner) ? map.get(w.owner)!.items.push(w) : add('none', 'Unassigned', w)));
  } else if (g === 'bank') {
    walletSorted(ctx, list, v).forEach(w => { const p = productOf(ctx, w.product), k = p ? p.brand : 'other'; add(k, p ? brandOf(ctx, k).name : 'Other', w); });
    return [...map.values()].sort((a, b) => a.title.localeCompare(b.title)).map(x => ({ ...x, items: walletSorted(ctx, x.items, v) }));
  } else if (g === 'type') {
    ['cash', 'points', 'miles'].forEach(t => map.set(t, { key: t, title: TYPE_LABEL[t], items: [] }));
    list.forEach(w => { const t = productOf(ctx, w.product)?.type || 'cash'; (map.get(t) || map.get('cash'))!.items.push(w); });
  }
  return [...map.values()].filter(x => x.items.length);
}

/* What a card is best for: one pill per rate, categories at the same rate share it, e.g. "6% grocery & streaming",
   "3% gas". At most 2 pills (1 next to an activation pill) and 3 categories, 2 per pill. */
export interface BestPill { rate: string; label: string; warn?: boolean }
export const MAX_TIERS = 2, MAX_PER_TIER = 2, MAX_LABELS = 3;
export function rateTiers(hits: { rate: string; label: string }[], maxTiers = MAX_TIERS) {
  const tiers: { rate: string; labels: string[] }[] = [];
  let n = 0;
  for (const h of hits) {
    if (n >= MAX_LABELS) break;
    const last = tiers[tiers.length - 1];
    if (last && last.rate === h.rate) { if (last.labels.length < MAX_PER_TIER) { last.labels.push(h.label); n++; } }
    else if (tiers.length < maxTiers) { tiers.push({ rate: h.rate, labels: [h.label] }); n++; }
    else break;
  }
  return tiers.map(t => ({ rate: t.rate, label: t.labels.join(' & ') }));
}
export function bestFor(ctx: Ctx, w: WalletCard): BestPill[] {
  const { QK } = ctx.clock;
  const p = productOf(ctx, w.product); if (!p) return [];
  const mult = p.type === 'cash' ? 1 : (p.cpp || 1);
  const hits = visibleCats(ctx).filter(c => c.id !== 'other').map(c => { const e = evalCard(ctx, w, c, null); return e ? { c, r: e.rate - e.extras.reduce((t, x) => t + x.extra, 0) * mult } : null; })
    .filter((x): x is { c: (typeof CATS)[number]; r: number } => !!x && x.r > (p.base || 0) * mult + 0.001)
    .sort((a, b) => b.r - a.r || (a.c.parent ? 1 : 0) - (b.c.parent ? 1 : 0));
  const seen = new Set<string>(), top: typeof hits = [];
  for (const h of hits) { const k = h.r + '|' + (h.c.parent || h.c.id); if (seen.has(k)) continue; seen.add(k); top.push(h); }
  const q = p.rotating && p.rotating.schedule[QK];
  const pend: BestPill[] = q && !w.activated.includes(QK) ? [{ rate: fmtRate(p.rotating!.rate) + '%', label: q.label.split(/,| &/)[0].toLowerCase() + ' · activate', warn: true }] : [];
  if (!top.length) return [...pend, { rate: fmtRate((p.base || 0) * mult) + '%', label: 'everywhere' }];
  return [...pend, ...rateTiers(top.map(h => ({ rate: fmtRate(Math.round(h.r * 100) / 100) + '%', label: h.c.label.toLowerCase() })), pend.length ? 1 : MAX_TIERS)];
}

/* Wallet's stacked rates: the card's whole story, one line per rate, highest first, every bonus category at that rate,
   then the everyday rate on "everything else". An unactivated quarterly bonus leads, flagged. (bestFor stays the short
   version and must keep matching the web app.) */
export function earnList(ctx: Ctx, w: WalletCard): BestPill[] {
  const { QK } = ctx.clock;
  const p = productOf(ctx, w.product); if (!p) return [];
  const mult = p.type === 'cash' ? 1 : (p.cpp || 1), base = (p.base || 0) * mult;
  const hits = visibleCats(ctx).filter(c => c.id !== 'other').map(c => { const e = evalCard(ctx, w, c, null); return e ? { c, r: Math.round((e.rate - e.extras.reduce((t, x) => t + x.extra, 0) * mult) * 100) / 100 } : null; })
    .filter((x): x is { c: (typeof CATS)[number]; r: number } => !!x && x.r > base + 0.001)
    .sort((a, b) => b.r - a.r || (a.c.parent ? 1 : 0) - (b.c.parent ? 1 : 0));
  const items: { r: number; label: string }[] = [], seen = new Set<string>();
  for (const h of hits) { const k = h.r + '|' + (h.c.parent || h.c.id); if (!seen.has(k)) { seen.add(k); items.push({ r: h.r, label: h.c.label.toLowerCase() }); } }
  /* Bonuses with a condition (booked through the bank's travel site, online grocery…) never win a plain category, so add them by name */
  for (const r of p.rules || []) if (r.cond && r.rate * mult > base + 0.001) items.push({ r: Math.round(r.rate * mult * 100) / 100, label: r.label.toLowerCase() });
  items.sort((a, b) => b.r - a.r); // stable: plain categories stay ahead of conditional ones at the same rate
  const tiers: { r: number; labels: string[] }[] = [];
  for (const it of items) {
    const last = tiers[tiers.length - 1];
    if (last && last.r === it.r) { if (!last.labels.includes(it.label)) last.labels.push(it.label); } else tiers.push({ r: it.r, labels: [it.label] });
  }
  const q = p.rotating && p.rotating.schedule[QK];
  const out: BestPill[] = q && !w.activated.includes(QK) ? [{ rate: fmtRate(p.rotating!.rate) + '%', label: q.label.toLowerCase() + ' · activate', warn: true }] : [];
  for (const t of tiers) out.push({ rate: fmtRate(t.r) + '%', label: t.labels.join(', ') });
  out.push({ rate: fmtRate(base) + '%', label: tiers.length || out.length ? 'everything else' : 'everywhere' });
  return out;
}

/* Filter sheet rows: only the filters that make sense for this wallet */
export interface FilterDef { k: keyof WalletFilter; icon: string; label: string; hint?: string; opts: [string, string][] }
export function filterDefs(ctx: Ctx, multiPeople = false): FilterDef[] {
  const ws = ctx.state.wallet, ps = ws.map(w => productOf(ctx, w.product)).filter(Boolean) as NonNullable<ReturnType<typeof productOf>>[];
  const uniq = <T,>(a: T[]) => [...new Set(a)];
  const defs: FilterDef[] = [];
  if (multiPeople) defs.push({ k: 'person', icon: 'user', label: 'Whose card', opts: [['all', 'Everyone'], ...ctx.state.people.filter(pp => ws.some(w => w.owner === pp.id)).map(pp => [pp.id, pp.name] as [string, string])] });
  const cats = visibleCats(ctx).filter(c => c.id !== 'other' && ws.some(w => earnsExtra(ctx, w, c.id)));
  defs.push({ k: 'earns', icon: 'star', label: 'Earns extra at', hint: 'Cards that earn more than their everyday rate there', opts: [['all', 'Anywhere'], ...cats.map(c => [c.id, c.label] as [string, string])] });
  const types = uniq(ps.map(p => p.type));
  if (types.length > 1) defs.push({ k: 'type', icon: 'gauge', label: 'Reward type', opts: [['all', 'All'], ...['cash', 'points', 'miles'].filter(t => types.includes(t)).map(t => [t, TYPE_LABEL[t]] as [string, string])] });
  const banks = uniq(ps.map(p => p.brand)).sort((a, b) => brandOf(ctx, a).name.localeCompare(brandOf(ctx, b).name));
  if (banks.length > 1) defs.push({ k: 'bank', icon: 'home', label: 'Bank', opts: [['all', 'All banks'], ...banks.map(b => [b, brandOf(ctx, b).name] as [string, string])] });
  const nets = uniq(ws.map(w => netOf(ctx, w)).filter(Boolean) as string[]);
  if (nets.length > 1) defs.push({ k: 'network', icon: 'pay', label: 'Network', hint: 'Handy where only some cards are accepted, like Costco (Visa)', opts: [['all', 'All networks'], ...nets.sort().map(n => [n, netLabel(n)] as [string, string])] });
  if (ps.some(p => (p.fee || 0) > 0) && ps.some(p => !((p.fee || 0) > 0))) defs.push({ k: 'fee', icon: 'tag', label: 'Annual fee', opts: [['all', 'All'], ['none', 'No annual fee'], ['paid', 'Has an annual fee']] });
  defs.push({ k: 'status', icon: 'flag', label: 'Status', opts: [['all', 'All cards'], ['setup', 'Needs setup'], ['pinned', 'Pinned'], ['intro', '0% intro APR']] });
  return defs;
}
export function filterValueLabel(ctx: Ctx, k: keyof WalletFilter, val: string) {
  const d = filterDefs(ctx).find(x => x.k === k); const o = d && d.opts.find(x => x[0] === val); return o ? o[1] : val;
}

/* Wallet header numbers: best rate anywhere, everyday rate */
export function walletSummary(ctx: Ctx) {
  let best: { rate: number; catId: string; catLabel: string; card: string } | null = null;
  visibleCats(ctx).filter(c => c.id !== 'other').forEach(c => {
    const r = activeWallet(ctx).map(w => evalCard(ctx, w, c, null)).filter(Boolean).sort((a, b) => b!.rate - a!.rate)[0];
    if (r && (!best || r.rate > best.rate)) best = { rate: r.rate, catId: c.id, catLabel: c.label, card: dn(ctx, r.w) };
  });
  const other = catById('other')!;
  const every = activeWallet(ctx).map(w => evalCard(ctx, w, other, null)).filter(Boolean).sort((a, b) => b!.rate - a!.rate)[0];
  const banks = new Set(activeWallet(ctx).map(w => productOf(ctx, w.product)?.brand).filter(Boolean)).size;
  return { best: best as { rate: number; catId: string; catLabel: string; card: string } | null, everyday: every ? every.rate : null, banks };
}

/* Wallet "this quarter" card: every active card with a quarterly bonus, what it earns this quarter and
   whether anything is left to do. Activations that open early for next quarter get their own row.
   state: on (activated / picks saved), activate, pick (none chosen), confirm (picks from an earlier quarter),
   missed (activation window closed), tbd (bank hasn't posted the categories yet). */
export type QuarterState = 'on' | 'activate' | 'pick' | 'confirm' | 'missed' | 'tbd';
export interface QuarterRow { w: WalletCard; q: string; rate: number; what: string; due: string; state: QuarterState; key?: string }
export function quarterRows(ctx: Ctx): QuarterRow[] {
  const { NOW, TODAY, QK, NQK, PICK_Q } = ctx.clock, out: QuarterRow[] = [];
  for (const w of activeWallet(ctx)) {
    const p = productOf(ctx, w.product); if (!p) continue;
    if (p.rotating) {
      const r = p.rotating, s = r.schedule[QK], by = qDeadline(QK, r.deadlineDay || 31);
      if (!s) out.push({ w, q: QK, rate: r.rate, what: 'Categories not posted yet', due: '', state: 'tbd' });
      else {
        const state: QuarterState = w.activated.includes(QK) ? 'on' : r.retroactive && by < NOW ? 'missed' : 'activate';
        const due = state !== 'activate' ? '' : r.retroactive ? `Activate by ${shortDate(by)}` : 'Activate before you spend';
        out.push({ w, q: QK, rate: r.rate, what: s.label, due, state, key: 'act:' + QK });
      }
      const n = r.schedule[NQK];
      if (n && n.opens && n.opens <= TODAY && !w.activated.includes(NQK))
        out.push({ w, q: NQK, rate: r.rate, what: n.label, due: `Starts ${shortDate(qStart(NQK))}, activate now`, state: 'activate', key: 'act:' + NQK });
    }
    const slots = (p.choice || []).filter(s => s.period === 'quarter');
    if (slots.length) {
      const none = slots.some(s => !selOpts(w, s).length);
      const stale = !none && slots.some(s => (w.sel[s.id]?.quarter || '') < PICK_Q);
      out.push({
        w, q: PICK_Q, rate: Math.max(...slots.map(s => s.rate)),
        what: slots.map(s => `${fmtRate(s.rate)}% ${selLabels(w, s).join(', ') || 'not chosen'}`).join(' · '),
        due: none ? `Earning ${fmtRate(p.base)}% until you choose` : stale ? `Confirm your ${qLabel(PICK_Q)} picks` : '',
        state: none ? 'pick' : stale ? 'confirm' : 'on',
      });
    }
  }
  return out;
}

/* Past bonuses (under the quarterly card): this year's earlier quarters, plus this quarter's bonus once its activation
   window has closed unactivated. They're gone from the main rows and never counted by the engine (it reads only this
   quarter), so this list is just a record. Newest first. */
export interface PastBonus { w: WalletCard; q: string; rate: number; what: string; status: 'missed' | 'activated' | 'ended' }
export function pastBonuses(ctx: Ctx): PastBonus[] {
  const { NOW, QK } = ctx.clock, out: PastBonus[] = [];
  for (const w of activeWallet(ctx)) {
    const r = productOf(ctx, w.product)?.rotating; if (!r) continue;
    const cur = r.schedule[QK];
    if (cur && !w.activated.includes(QK) && r.retroactive && qDeadline(QK, r.deadlineDay || 31) < NOW)
      out.push({ w, q: QK, rate: r.rate, what: cur.label, status: 'missed' });
    Object.keys(r.schedule).filter(k => k.slice(0, 4) === QK.slice(0, 4) && k < QK).forEach(k =>
      out.push({ w, q: k, rate: r.rate, what: r.schedule[k].label, status: w.activated.includes(k) ? 'activated' : 'ended' }));
  }
  return out.sort((a, b) => b.q.localeCompare(a.q));
}

/* Wallet tip: one category where a card beats the wallet's everyday rate. seed (0–1) picks which,
   so the tip changes each time the app opens. Bonuses still waiting on activation or picks don't count. */
export function walletTip(ctx: Ctx, seed: number) {
  const other = catById('other')!, every = rank(ctx, other)[0]?.rate ?? 0;
  const tips = visibleCats(ctx).filter(c => c.id !== 'other').flatMap(c => {
    const top = rank(ctx, c)[0];
    return top && !top.flags.length && top.rate > every ? [{ catId: c.id, catLabel: c.label, card: dn(ctx, top.w), rate: top.rate }] : [];
  });
  return tips.length ? tips[Math.min(tips.length - 1, Math.floor(seed * tips.length))] : null;
}

export const deactivatedLabel =(ctx: Ctx, w: WalletCard) =>
  w.inactive ? `Deactivated ${shortDate(isoToDate(w.inactive))}${w.inactive.slice(0, 4) !== ctx.clock.TODAY.slice(0, 4) ? ', ' + w.inactive.slice(0, 4) : ''}` : '';

/* Spending caps. The user marks a bonus as capped by hand (Lucro doesn't see spending); the engine then skips it until
   the period ends, so the card ranks on what it earns after the cap. These helpers only describe that for the screens. */
export interface CapBonus { key: string; per: string; label: string; rate: number; after: number; until?: string }
/* "Up to $6,000/yr, then 1%" → 1; falls back to the card's base rate */
const afterCap = (text: string | undefined, base: number) => { const m = /then (\d+(?:\.\d+)?)/i.exec(text || ''); return m ? +m[1] : base; };
/* Every bonus on this card that has a cap period, capped or not */
export function capBonuses(ctx: Ctx, w: WalletCard): CapBonus[] {
  const p = productOf(ctx, w.product); if (!p) return [];
  const out: CapBonus[] = [], until = (k: string) => (w.capped[k] && w.capped[k] >= ctx.clock.TODAY ? w.capped[k] : undefined);
  (p.rules || []).forEach((r, i) => { const per = capPeriod(r.note); if (per && !r.cond) out.push({ key: 'r' + i, per, label: r.label, rate: r.rate, after: afterCap(r.note, p.base), until: until('r' + i) }); });
  (p.choice || []).forEach(s => { const per = capPeriod(s.note); if (per) out.push({ key: 'c:' + s.id, per, label: capLabel(ctx, w, 'c:' + s.id), rate: s.rate, after: afterCap(s.note, p.base), until: until('c:' + s.id) }); });
  if (p.rotating) out.push({ key: 'rot', per: 'quarter', label: capLabel(ctx, w, 'rot'), rate: p.rotating.rate, after: afterCap(p.rotating.cap, p.base), until: until('rot') });
  if (p.auto) out.push({ key: 'auto', per: 'month', label: capLabel(ctx, w, 'auto'), rate: p.auto.rate, after: afterCap(p.auto.note, p.base), until: until('auto') });
  return out;
}
export const capsFor = (ctx: Ctx, w: WalletCard) => capBonuses(ctx, w).filter(b => b.until);
/* Short form for pills and notes: "6% supermarkets" */
export const capShort = (b: CapBonus) => `${fmtRate(b.rate)}% ${b.label.replace(/^U\.S\.\s+/, '').replace(/^(\w)(?=[a-z])/, (m: string) => m.toLowerCase())}`;
/* The capped bonus this card would have used here, if any (same evaluation with its caps ignored) */
export function cappedHere(ctx: Ctx, w: WalletCard, cat: Category, store?: Store | null): CapBonus | null {
  const caps = capsFor(ctx, w); if (!caps.length) return null;
  const free = evalCard(ctx, { ...w, capped: {} }, cat, store);
  return (free?.cap && caps.find(b => b.key === free.cap!.key)) || null;
}

/* Name of a capped bonus, for "X marked as capped" */
export function capLabel(ctx: Ctx, w: WalletCard, key: string) {
  const p = productOf(ctx, w.product); if (!p) return key;
  if (key[0] === 'r') return (p.rules || [])[+key.slice(1)]?.label || 'Bonus';
  if (key.startsWith('c:')) return (p.choice || []).find(s => 'c:' + s.id === key)?.label || 'Your pick';
  return key === 'rot' ? 'Quarterly ' + fmtRate(p.rotating?.rate || 5) + '%' : 'Top category ' + fmtRate(p.auto?.rate || 5) + '%';
}
export { qLabel };
