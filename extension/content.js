// Runs on x.com. Watches what X has already drawn, shows the panel, and passes on what was on screen.
// It never scrolls, clicks, or asks X for anything.
(() => {
  const { parsePath, themeFrom, page, ui: draw } = globalThis.QN;
  const WAIT = 120;
  let stopped = false, timer = 0, path = '', turn = 0;
  let panel = null; // { handle, host, box, view, ui, note, sentText }
  let strip = null; // { key, host, box, seen, person }
  let stale = new Map(); // rows that belonged to the page before: never count them for the new page

  async function ask(type, data = {}) {
    let answer;
    try { answer = await chrome.runtime.sendMessage({ type, ...data }); }
    catch (e) {
      if (!chrome.runtime?.id) { stop(); throw new Error('Quiet Nod was updated. Reload this page.'); }
      throw e;
    }
    if (!answer || answer.error) throw new Error(answer?.error || 'No answer from Quiet Nod.');
    return answer.value;
  }
  function stop() { stopped = true; watcher.disconnect(); clearTimeout(timer); }

  function closePanel() { if (!panel) return; panel.note?.save(); panel.host.remove(); panel = null; }
  function closeStrip() { if (!strip) return; strip.unwatch?.(); strip.host.remove(); strip = null; }

  function moved() {
    if (location.pathname === path) return;
    const first = path === '';
    path = location.pathname; turn++;
    stale = new Map(first ? [] : page.listCells(document).map((c) => [c.cell, c.handle]));
    const p = parsePath(path);
    if (p.type !== 'profile' || p.handle !== panel?.handle) closePanel();
    if (p.type !== 'list' || `${p.handle}/${p.list}` !== strip?.key) closeStrip();
  }

  function place(host, spot) {
    // Only move the host when it is not already in the right spot, so X and the panel do not fight.
    if (host.parentElement === spot.parent && (host.nextSibling === spot.before || host === spot.before)) return;
    spot.parent.insertBefore(host, spot.before);
  }
  const setTheme = (box) => { const t = themeFrom(page.pageBackground(document)); if (box.dataset.theme !== t) box.dataset.theme = t; };

  function redraw() {
    const p = panel;
    if (!p?.view) return;
    draw.drawPanel(p.box, p.view, p.ui, {
      ui: (patch) => { Object.assign(p.ui, patch); redraw(); },
      collapse: async (collapsed) => { p.view.settings.collapsed = collapsed; redraw(); await ask('settings', { patch: { collapsed } }).catch(() => {}); },
      learn: async () => { try { await ask('settings', { patch: { learn: true } }); p.sentText = null; await readProfile(p); await load(p); } catch (e) { fail(p, e); } },
      options: () => ask('openOptions').catch((e) => fail(p, e)),
      api: () => useApi(p),
    });
  }
  function fail(p, e) { p.ui.message = e.message; p.ui.bad = true; redraw(); }

  async function load(p) {
    const fb = page.followedBy(document, p.handle);
    const view = await ask('view', { handle: p.handle, followedByText: fb?.text || '' });
    if (panel !== p) return;
    p.view = view;
    if (!p.note) {
      p.note = draw.makeNote(p.handle, view.note.text, (text) => ask('note', { handle: p.handle, text }));
      p.box.append(p.note.node);
    } else p.note.refresh(view.note.text);
    redraw();
  }

  async function useApi(p) {
    const cost = ((p.view.settings.apiRows + 1) * 0.01).toFixed(2);
    if (!p.ui.apiConfirm) { Object.assign(p.ui, { apiConfirm: true, apiCost: cost, message: '', bad: false }); redraw(); return; }
    Object.assign(p.ui, { apiConfirm: false, apiBusy: true }); redraw();
    try {
      const r = await ask('apiFollowers', { handle: p.handle });
      p.ui.message = `Read ${r.read.toLocaleString('en-US')}${r.total ? ` of ${r.total.toLocaleString('en-US')}` : ''} followers. ${r.found} known on this page of results.`; p.ui.bad = false;
      p.ui.apiBusy = false; await load(p);
    } catch (e) { p.ui.apiBusy = false; fail(p, e); }
  }

  /** The "Followed by" line on a profile. Returns true when something new was passed on. */
  async function readProfile(p) {
    const fb = page.followedBy(document, p.handle);
    const sig = fb ? fb.text + fb.handles.join() : '';
    if (!fb || sig === p.sentText) return false;
    p.sentText = sig;
    if (fb.handles.length) await ask('seen', { handle: p.handle, list: 'followed_by', handles: fb.handles, rows: fb.handles.length });
    return true;
  }

  async function onProfile(handle) {
    if (page.profileHandle(document) !== handle) { if (panel) panel.host.remove(); return; }
    const spot = page.panelSpot(document, handle);
    if (!spot) return;
    const fresh = !panel;
    if (fresh) panel = { handle, ...draw.makeHost('quiet-nod-panel'), ui: { type: 'all', stage: null, query: '', limit: 5 } };
    const p = panel;
    setTheme(p.box); place(p.host, spot);
    try {
      const news = await readProfile(p);
      if (fresh || (news && p.view)) await load(p);
    } catch (e) {
      if (panel !== p) return;
      if (p.view) fail(p, e); else draw.drawStrip(p.box, e.message, '');
    }
  }

  async function onList({ handle, list }) {
    if (!page.listIsOpen(document, handle, list)) return;
    const key = `${handle}/${list}`, mine = turn;
    if (!strip) {
      const s = strip = { key, ...draw.makeHost('quiet-nod-strip'), seen: new Set(), sent: 0, matches: new Set(), person: null, learn: false, ready: false };
      try {
        const [view, person] = await Promise.all([ask('view', { handle }), ask('person', { handle })]);
        Object.assign(s, { person, learn: view.settings.learn === true && !view.settings.demo, ready: true });
      } catch { /* shown again on the next page */ }
      if (mine !== turn || strip !== s) return;
      schedule();
    }
    const s = strip;
    if (!s.ready || !s.learn || (list === 'following' && !s.person)) return;
    const spot = page.listSpot(document);
    if (spot) { setTheme(s.box); place(s.host, spot); s.unwatch ??= draw.keepInView(s.host, s.box); }
    // Check again: the page may have changed while we waited.
    if (!page.listIsOpen(document, handle, list) || location.pathname !== path) return;
    const fresh = [];
    for (const { cell, handle: h } of page.listCells(document)) {
      if (stale.get(cell) === h || s.seen.has(h)) continue;
      s.seen.add(h); fresh.push(h);
    }
    if (!fresh.length && s.drawn) return;
    s.drawn = true;
    try {
      if (fresh.length) s.found = (s.found || 0) + ((await ask('seen', { handle, list, handles: fresh, rows: s.seen.size })).matches || 0);
      if (strip !== s) return;
      const rows = globalThis.QN.plural(s.seen.size, 'row') + ' read';
      draw.drawStrip(s.box, list === 'following' ? `Learning who ${s.person.name} follows` : s.found ? `${globalThis.QN.plural(s.found, 'known investor or founder', 'known investors and founders')} in this list` : 'No known investor or founder in this list yet', rows);
    } catch (e) { for (const h of fresh) s.seen.delete(h); if (strip === s) draw.drawStrip(s.box, e.message, ''); }
  }

  function scan() {
    timer = 0;
    if (stopped) return;
    moved();
    const p = parsePath(path);
    if (p.type === 'profile') onProfile(p.handle);
    else if (p.type === 'list') onList(p);
  }
  function schedule() { if (!timer && !stopped) timer = setTimeout(scan, WAIT); }

  const watcher = new MutationObserver(schedule);
  watcher.observe(document.documentElement, { childList: true, subtree: true });
  // The theme lives on <body style>. Watch only that, not every style change on the page.
  watcher.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
  // Fires at the exact moment X changes the address, before it redraws: the rows on screen now belong to the old page.
  globalThis.navigation?.addEventListener('currententrychange', () => { if (!stopped) { moved(); schedule(); } });
  addEventListener('pagehide', () => panel?.note?.save());
  document.addEventListener('visibilitychange', () => { if (stopped) return; if (document.hidden) panel?.note?.save(); else if (panel?.view) load(panel).catch(() => {}); });
  schedule();
})();
