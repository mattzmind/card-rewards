/* Feedback ("Wrong card?", "Request a store", "Request a card") goes straight to the Lucro team's inbox.
   Web3Forms turns the POST into an email, so the app needs no server of its own. The access key only
   allows sending to the inbox it was created for, so it's fine to ship in the app.
   Anything that can't be sent (offline, no key yet) waits in state.outbox and goes out on the next launch. */
import Constants from 'expo-constants';

import type { Report } from '@/core/types';

import { useApp } from './app';

/* Create one free at https://web3forms.com with the inbox that should receive feedback */
export const FEEDBACK_KEY = 'cfe885a1-a459-4a25-852a-43330e1f2486';
const ENDPOINT = 'https://api.web3forms.com/submit';

async function post(r: Report): Promise<boolean> {
  if (!FEEDBACK_KEY) return false;
  const { catalog } = useApp.getState();
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: FEEDBACK_KEY, from_name: 'Lucro app', subject: `Lucro feedback: ${r.reason.replace(/^Feedback:\s*/, '')}`, // general feedback reasons already start with "Feedback:"
        /* The email lists these fields in order: their own words first, then only the details that have a value */
        message: r.note || '(no message)', type: r.reason.replace(/^Feedback:\s*/, ''),
        ...(r.where && r.where !== 'Lucro app' ? { where: r.where } : {}), ...(r.cat ? { category: r.cat } : {}), ...(r.card ? { card: r.card } : {}),
        ...(r.email ? { email: r.email, replyto: r.email } : {}), // so hitting Reply in the inbox answers the user
        app: `Lucro ${Constants.expoConfig?.version || ''}`, catalog: catalog.version,
      }),
    });
    const data = await res.json().catch(() => null);
    return res.ok && !!data?.success;
  } catch { return false; }
}

/* Send now; keep it for later if that fails */
export async function sendFeedback(r: Report) {
  if (await post(r)) return true;
  useApp.getState().update(s => { s.outbox = [...((s.outbox as Report[]) || []), r]; });
  return false;
}

/* Retry anything left over (called on launch) */
export async function flushOutbox() {
  const box = (useApp.getState().state.outbox as Report[] | undefined) || [];
  if (!box.length) return;
  const left: Report[] = [];
  for (const r of box) if (!(await post(r))) left.push(r);
  useApp.getState().update(s => { s.outbox = left; });
}
