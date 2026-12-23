importScripts('lib/core.js', 'lib/store.js', 'lib/xapi.js');

// Saved data (and the optional API token) can be opened only by the extension itself, not by scripts running in web pages.
const locked = chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
const ready = (async () => {
  await locked;
  const directory = await (await fetch(chrome.runtime.getURL('data/directory.json'))).json();
  const index = QN.indexDirectory(directory);
  return { index, store: QN.createStore(chrome.storage.local, index) };
})();

const apiAllowed = () => chrome.permissions.contains({ origins: ['https://api.x.com/*'] });

// What the script on x.com may ask for.
const fromPage = {
  async view({ handle, followedByText }, { store, index }) {
    const v = await store.view(handle);
    if (v.settings.demo) return { ...v, matches: QN.demoMatches(), possible: [], coverage: {}, demo: true };
    const have = new Set(v.matches.map((m) => m.key));
    v.possible = v.settings.learn && followedByText ? QN.namesIn(followedByText, index).filter((p) => !have.has(p.key) && p.key !== v.handle) : [];
    return v;
  },
  seen: (m, { store }) => store.seen(m),
  note: ({ handle, text }, { store }) => store.setNote(handle, text),
  settings: ({ patch }, { store }) => store.setSettings({ learn: patch?.learn, collapsed: patch?.collapsed }),
  person: ({ handle }, { index }) => index.byHandle.get(QN.cleanHandle(handle)) || null,
  async apiFollowers({ handle }, { store }) {
    const s = await store.settings(), token = await store.token(), t = QN.cleanHandle(handle);
    if (!s.api || !token || !t || !(await apiAllowed())) throw new Error('The X API is not set up. Open settings.');
    const before = (await store.view(t)).coverage.api;
    return store.saveApiPage(t, await QN.followersPage(fetch, token, t, s.apiRows, before));
  },
  openOptions: () => chrome.runtime.openOptionsPage(),
};
// Extra things only the settings page may ask for.
const fromOptions = {
  async overview(_, { store, index }) {
    return { settings: await store.settings(), stats: await store.stats(), hasToken: Boolean(await store.token()), apiAllowed: await apiAllowed(), checked: index.checked, size: index.size };
  },
  setSettings: ({ patch }, { store }) => store.setSettings(patch),
  setToken: ({ token }, { store }) => store.setToken(String(token || '').trim()),
  exportData: (_, { store }) => store.exportData(),
  importData: ({ data }, { store }) => store.importData(data),
  clear: ({ what }, { store }) => store.clear(what),
};

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  const trusted = sender.url?.startsWith(chrome.runtime.getURL(''));
  const table = trusted ? { ...fromPage, ...fromOptions } : fromPage;
  const fn = Object.hasOwn(table, msg?.type) ? table[msg.type] : null;
  if (!fn) { reply({ error: 'Unknown request.' }); return; }
  ready.then((ctx) => fn(msg, ctx)).then((value) => reply({ value }), (e) => reply({ error: /quota/i.test(e.message) ? 'Storage is full.' : e.message }));
  return true;
});
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
