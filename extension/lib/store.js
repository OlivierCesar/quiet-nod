// All saved data. Runs only in the background worker, one change at a time, so two tabs cannot overwrite each other.
// Keys:  settings | token | n:<handle> note | e:<handle> who was seen following | c:<handle> what was read | people = Following lists read
(() => {
  const { cleanHandle, today, isDay } = globalThis.QN;
  const NOTE_MAX = 10000;
  const DEFAULTS = { learn: null, demo: false, api: false, apiRows: 100, collapsed: false };
  const VIA = new Set(['followers', 'verified_followers', 'followers_you_follow', 'following', 'followed_by', 'api']);

  function createStore(area, index, now = () => Date.now()) {
    let line = Promise.resolve();
    const queue = (job) => { const run = line.then(job); line = run.catch(() => {}); return run; };
    const get = async (key, fallback) => (await area.get(key))[key] ?? fallback;

    const settings = async () => ({ ...DEFAULTS, ...(await get('settings', {})) });
    const setSettings = (patch) => queue(async () => {
      const next = await settings();
      for (const k of ['learn', 'demo', 'api', 'collapsed']) if (typeof patch[k] === 'boolean') next[k] = patch[k];
      if ([100, 200, 500, 1000].includes(patch.apiRows)) next.apiRows = patch.apiRows;
      await area.set({ settings: next });
      return next;
    });

    /** Adds people to the "seen following" list of each target. pairs: [target, directoryHandle][] */
    async function addEdges(pairs, via, day) {
      const byTarget = new Map();
      for (const [t, h] of pairs) { if (!byTarget.has(t)) byTarget.set(t, new Set()); byTarget.get(t).add(h); }
      if (!byTarget.size) return 0;
      const keys = [...byTarget.keys()].map((t) => `e:${t}`);
      const old = await area.get(keys), patch = {};
      let added = 0;
      for (const [t, set] of byTarget) {
        const key = `e:${t}`, edges = { ...(old[key] || {}) };
        let changed = false;
        for (const h of set) {
          const e = edges[h];
          if (!e) { edges[h] = [day, day, via]; added++; changed = true; }
          else if (e[1] < day) { edges[h] = [e[0], day, via]; changed = true; }
        }
        if (changed) patch[key] = edges;
      }
      if (Object.keys(patch).length) await area.set(patch);
      return added;
    }

    /** Something the user had on screen. list "following" means the owner follows the handles; every other list is the reverse. */
    const seen = ({ handle, list, handles, rows }) => queue(async () => {
      const owner = cleanHandle(handle);
      if (!owner || !VIA.has(list) || list === 'api' || !Array.isArray(handles)) throw new Error('bad request');
      if ((await settings()).learn !== true) return { saved: false };
      const day = today(now());
      const clean = [...new Set(handles.slice(0, 2000).map(cleanHandle).filter((h) => h && h !== owner))];
      const count = Math.min(1e6, Math.max(0, Number(rows) || 0));
      if (list === 'following') {
        if (!index.byHandle.has(owner)) return { saved: false };
        await addEdges(clean.map((t) => [t, owner]), list, day);
        const people = await get('people', {}), old = people[owner];
        if (!old || old.n < count || old.last < day) await area.set({ people: { ...people, [owner]: { n: Math.max(old?.n || 0, count), last: day } } });
        return { saved: true, matches: clean.length };
      }
      const known = clean.filter((h) => index.byHandle.has(h));
      await addEdges(known.map((h) => [owner, h]), list, day);
      const cov = await get(`c:${owner}`, {}), old = cov[list];
      if (!old || old.n < count || old.last < day) await area.set({ [`c:${owner}`]: { ...cov, [list]: { n: Math.max(old?.n || 0, count), last: day } } });
      return { saved: true, matches: known.length };
    });

    const saveApiPage = (handle, page) => queue(async () => {
      const t = cleanHandle(handle), day = today(now());
      const known = page.handles.map(cleanHandle).filter((h) => h && h !== t && index.byHandle.has(h));
      await addEdges(known.map((h) => [t, h]), 'api', day);
      const cov = await get(`c:${t}`, {});
      const read = (page.continued ? cov.api?.n || 0 : 0) + page.handles.length;
      await area.set({ [`c:${t}`]: { ...cov, api: { n: read, last: day, total: page.total, id: page.id, next: page.next || '' } } });
      return { read, total: page.total, found: known.length, more: Boolean(page.next) };
    });

    async function view(handle) {
      const t = cleanHandle(handle);
      if (!t) throw new Error('bad handle');
      const got = await area.get([`e:${t}`, `c:${t}`, `n:${t}`, 'people']);
      const matches = Object.entries(got[`e:${t}`] || {}).flatMap(([h, [first, last, via]]) => {
        const p = index.byHandle.get(h); // people removed from the directory simply stop showing
        return p ? [{ ...p, first, last, via }] : [];
      }).sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : a.name.localeCompare(b.name)));
      return {
        handle: t, settings: await settings(), person: index.byHandle.get(t) || null, matches,
        coverage: got[`c:${t}`] || {}, listsRead: Object.keys(got.people || {}).length, directorySize: index.size,
        note: got[`n:${t}`] || { text: '', updated: 0 },
      };
    }

    const setNote = (handle, text) => queue(async () => {
      const t = cleanHandle(handle);
      if (!t || typeof text !== 'string') throw new Error('bad request');
      const value = text.slice(0, NOTE_MAX);
      if (!value.trim()) { await area.remove(`n:${t}`); return { text: '', updated: 0 }; }
      const note = { text: value, updated: now() };
      await area.set({ [`n:${t}`]: note });
      return note;
    });

    async function all(prefix) {
      return Object.entries(await area.get(null)).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]);
    }

    async function stats() {
      const notes = await all('n:'), edges = await all('e:');
      return { notes: notes.length, profiles: edges.length, follows: edges.reduce((n, [, e]) => n + Object.keys(e).length, 0), listsRead: Object.keys(await get('people', {})).length };
    }

    /** The X API token is never part of the file. */
    async function exportData() {
      return {
        app: 'quiet-nod', version: 1, exported: new Date(now()).toISOString(),
        notes: (await all('n:')).map(([handle, n]) => ({ handle, text: n.text, updated: n.updated })),
        follows: (await all('e:')).flatMap(([target, e]) => Object.entries(e).map(([person, [first, last, via]]) => ({ target, person, first, last, via }))),
      };
    }

    /** Adds to what is there. For a note that exists on both sides, the newer one stays. Bad rows are skipped and counted. */
    const importData = (data) => queue(async () => {
      if (!data || data.app !== 'quiet-nod' || data.version !== 1 || !Array.isArray(data.notes)) throw new Error('This is not a Quiet Nod export file.');
      const out = { notes: 0, kept: 0, follows: 0, skipped: 0 }, day = today(now());
      const newest = new Map(), current = new Map(await all('n:'));
      for (const n of data.notes) {
        const h = cleanHandle(n?.handle);
        if (!h || typeof n.text !== 'string' || !n.text.trim() || !Number.isFinite(n.updated) || n.updated < 0) { out.skipped++; continue; }
        const updated = Math.min(n.updated, now());
        const other = newest.get(h) || current.get(h);
        if (other && other.updated >= updated) { out.kept++; continue; }
        newest.set(h, { text: n.text.slice(0, NOTE_MAX), updated });
      }
      if (newest.size) await area.set(Object.fromEntries([...newest].map(([h, n]) => [`n:${h}`, n])));
      out.notes = newest.size;
      const edges = new Map();
      for (const f of Array.isArray(data.follows) ? data.follows : []) {
        const t = cleanHandle(f?.target), p = cleanHandle(f?.person);
        if (!t || !p || t === p || !index.byHandle.has(p) || !isDay(f.first) || !isDay(f.last) || f.first > f.last || f.last > day || !VIA.has(f.via)) { out.skipped++; continue; }
        if (!edges.has(t)) edges.set(t, []);
        edges.get(t).push([p, [f.first, f.last, f.via]]);
      }
      if (edges.size) {
        const old = await area.get([...edges.keys()].map((t) => `e:${t}`)), patch = {};
        for (const [t, list] of edges) {
          const merged = { ...(old[`e:${t}`] || {}) };
          for (const [p, e] of list) {
            const o = merged[p];
            if (!o) out.follows++;
            merged[p] = o ? [o[0] < e[0] ? o[0] : e[0], o[1] > e[1] ? o[1] : e[1], o[1] >= e[1] ? o[2] : e[2]] : e;
          }
          patch[`e:${t}`] = merged;
        }
        await area.set(patch);
      }
      return out;
    });

    const clear = (what) => queue(async () => {
      const keys = Object.keys(await area.get(null)).filter((k) => (what === 'notes' ? k.startsWith('n:') : what === 'follows' ? /^(e:|c:|people$)/.test(k) : false));
      if (keys.length) await area.remove(keys);
      return { removed: keys.length };
    });

    const token = () => get('token', '');
    const setToken = (t) => queue(() => (t ? area.set({ token: t }) : area.remove('token')));

    return { settings, setSettings, seen, saveApiPage, view, setNote, stats, exportData, importData, clear, token, setToken };
  }
  Object.assign(globalThis.QN, { createStore, NOTE_MAX });
})();
