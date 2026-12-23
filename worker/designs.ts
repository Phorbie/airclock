// Synced designs: /api/designs/sync merges a signed-in browser's saved designs
// with the ones its account keeps and answers the whole list. The browser's side
// is src/lib/sync.ts; the merge rules are in design-sync.ts. Needs Plus; off with accounts.

import { sameOrigin } from './auth';
import { body, current, fail, json, needPlus, type AccountEnv } from './accounts';
import { MAX_SYNC_BYTES, cleanSync } from './design-sync';

export async function designs(req: Request, env: AccountEnv, url: URL): Promise<Response> {
  if (env.ACCOUNTS !== 'on') return fail('Accounts are not open yet', 404);
  if (url.pathname !== '/api/designs/sync') return fail('Not found', 404);
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  if (!sameOrigin(req)) return fail('Forbidden', 403);
  const who = await current(req, env);
  if (!who) return fail('Sign in to keep your designs in your account', 401);
  if (!who.plus) return needPlus('Your designs on every browser come with Air Clock Plus');
  const now = Date.now();
  const b = cleanSync(await body(req, MAX_SYNC_BYTES), now);
  if (!b) return fail('That isn’t a list of designs', 400);
  // The browser thinks it's signed in to another account: it lets go of that one's designs.
  if (b.account && b.account !== who.id) return fail('Signed in to another account', 409);
  return json({ account: who.id, designs: await who.stub.syncDesigns(b.items, b.gone, now), at: now });
}
