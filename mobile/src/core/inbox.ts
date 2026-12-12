/* Notifications inbox: the to-dos (activate, confirm picks, choose) and caps reached, as one list ordered by when
   they're due, soonest first; undated to-dos next, then caps. Each notice has a stable id so the phone can remember
   which ones were seen (state.seen) and show an unread dot until then. */
import { qDeadline, qEnd, qStart, shortDate, isoToDate } from './dates';
import { type Ctx, type Task, activeWallet, allTasks, dn, productOf } from './engine';
import type { WalletCard } from './types';
import { capLabel } from './wallet';

export type NoticeKind = 'activate' | 'confirm' | 'pick' | 'cap';
export interface Notice {
  id: string; kind: NoticeKind; w: WalletCard; title: string; body: string;
  due?: Date;     // deadline, for the "N days" on the right
  resets?: Date;  // caps: when the bonus counts again
  key?: string;   // task key (act:2026-Q4) or cap key (r0), for Dismiss / Not capped
  pending?: boolean; // "Did you activate it?" (opened the bank, not confirmed yet)
}

function dueOf(ctx: Ctx, t: Task & { w: WalletCard }): Date | undefined {
  const { QK, PICK_Q } = ctx.clock, r = productOf(ctx, t.w.product)?.rotating;
  if (t.kind === 'activate' && t.q && r) return r.retroactive ? qDeadline(t.q, r.deadlineDay || 31) : t.q === QK ? qEnd(t.q) : qStart(t.q);
  if (t.kind === 'confirm') return PICK_Q === QK ? qEnd(QK) : qStart(PICK_Q);
  return undefined;
}

export function inbox(ctx: Ctx): Notice[] {
  const { TODAY } = ctx.clock;
  const tasks: Notice[] = allTasks(ctx).map(t => {
    const pending = !!t.key && t.w.pending === t.key;
    /* Short title, details below: "Activate Q4 2026 bonus" / "Chase Freedom Flex: Grocery stores & dining. Activate by Dec 14" */
    const [head, what] = t.kind === 'activate' ? t.text.split(/:\s*/, 2) : [t.text, ''];
    return {
      id: `${t.w.id}:${t.key || t.kind + ':' + t.text}`, kind: t.kind, w: t.w, key: t.key, pending, due: dueOf(ctx, t),
      title: pending ? 'Did you activate it?' : t.kind === 'activate' ? `${head} bonus` : t.text,
      body: what ? `${dn(ctx, t.w)}: ${what}. ${pending ? 'Tap to confirm' : t.sub}` : `${dn(ctx, t.w)} · ${t.sub}`,
    };
  });
  const caps: Notice[] = [];
  activeWallet(ctx).forEach(w => Object.entries(w.capped || {}).forEach(([k, u]) => {
    if (u < TODAY) return;
    const resets = new Date(isoToDate(u).getTime() + 864e5);
    caps.push({ id: `${w.id}:cap:${k}:${u}`, kind: 'cap', w, key: k, resets,
      title: `${capLabel(ctx, w, k)} capped`, body: `${dn(ctx, w)} · skipped until ${shortDate(resets)}, when the bonus resets` });
  }));
  const dated = tasks.filter(n => n.due).sort((a, b) => a.due!.getTime() - b.due!.getTime());
  return [...dated, ...tasks.filter(n => !n.due), ...caps];
}

export const unread = (ctx: Ctx) => { const seen = new Set(ctx.state.seen || []); return inbox(ctx).filter(n => !seen.has(n.id)).length; };

/* "Today", "1 day", "12 days" until a date */
export function daysUntil(ctx: Ctx, d: Date) {
  const n = Math.ceil((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - isoToDate(ctx.clock.TODAY).getTime()) / 864e5);
  return { n, label: n <= 0 ? 'Today' : `${n} day${n === 1 ? '' : 's'}` };
}
