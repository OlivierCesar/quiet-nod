// Optional. Talks only to the official X API, only when the user presses the button, one page at a time.
// Endpoints and prices read from docs.x.com on 2026-12-23. NOT tested against the real API: no token was available.
(() => {
  const BASE = 'https://api.x.com/2';
  const PRICE = 0.01; // US$ for each account returned, for both calls below
  const cost = (rows) => ((rows + 1) * PRICE).toFixed(2);

  const REASON = {
    400: 'X did not accept the request.', 401: 'X refused the token. Check it in settings.', 402: 'Your X developer account has no credits left.',
    403: 'Your X developer account does not allow this call.', 404: 'X could not find this account.', 429: 'X asks you to wait before trying again.',
  };
  async function call(fetchFn, token, path) {
    let res;
    try {
      res = await fetchFn(BASE + path, { headers: { authorization: `Bearer ${token}` }, credentials: 'omit', redirect: 'error', cache: 'no-store' });
    } catch { throw new Error('Could not reach the X API.'); }
    if (!res.ok) throw new Error(REASON[res.status] || `X API error ${res.status}.`);
    return res.json();
  }

  /** Reads one page of followers. `before` is what was saved last time, so the next press continues from there. */
  async function followersPage(fetchFn, token, handle, rows, before) {
    let { id, total } = before || {};
    const next = before?.next;
    if (!id || !next) {
      const user = (await call(fetchFn, token, `/users/by/username/${encodeURIComponent(handle)}?user.fields=public_metrics`)).data;
      if (!user?.id) throw new Error(REASON[404]);
      id = user.id; total = user.public_metrics?.followers_count ?? null;
    }
    if (!/^\d{1,19}$/.test(id)) throw new Error('X sent an answer we could not read.');
    const q = new URLSearchParams({ max_results: String(rows) });
    if (next) q.set('pagination_token', next);
    const page = await call(fetchFn, token, `/users/${id}/followers?${q}`);
    return { id, total, handles: (page.data || []).map((u) => u.username), next: page.meta?.next_token || '', continued: Boolean(next) };
  }
  Object.assign(globalThis.QN, { followersPage, apiCost: cost });
})();
