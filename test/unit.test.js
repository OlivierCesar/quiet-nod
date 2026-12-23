const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const path = require('node:path');
const ext = path.join(__dirname, '..', 'extension');
require(path.join(ext, 'lib/core.js')); require(path.join(ext, 'lib/store.js')); require(path.join(ext, 'lib/xapi.js'));
const QN = globalThis.QN;
const real = JSON.parse(fs.readFileSync(path.join(ext, 'data/directory.json'), 'utf8'));
const person = (handle, name, type = 'investor', org = 'Fund One') => ({ handle, name, type, org, role: 'Partner', source: 'https://example.com' });
const small = { checked: '2026-01-01', funds: { 'Fund One': { stages: ['seed'], stageText: 'Seed', source: 'https://example.com' } },
  people: [person('AnnA', 'Anna Example'), person('bob_1', 'Bob Sample', 'founder', 'Co'), person('twin1', 'Sam Twin'), person('twin2', 'Sam Twin'), person('mono', 'Cher')] };
const index = QN.indexDirectory(small);
const area = (delay = false) => {
  const data = {}; const wait = () => (delay ? new Promise((r) => setTimeout(r, 1)) : null); const copy = (v) => structuredClone(v);
  return { data, async get(k) { await wait(); if (k === null) return copy(data); return Object.fromEntries([k].flat().filter((x) => x in data).map((x) => [x, copy(data[x])])); },
    async set(o) { await wait(); Object.assign(data, copy(o)); }, async remove(k) { await wait(); for (const x of [k].flat()) delete data[x]; } };
};
const D = (s) => Date.parse(s + 'T12:00:00Z');
const store = async (day = '2026-06-10', learn = true) => { const a = area(); const clock = { t: D(day) }; const s = QN.createStore(a, index, () => clock.t); if (learn) await s.setSettings({ learn: true }); return { a, s, clock }; };

test('handles: cleaned, or refused', () => {
  assert.equal(QN.cleanHandle(' @Tobi '), 'tobi');
  for (const bad of ['', '@', 'a b', 'a'.repeat(16), 'é', '<b>', null, 5, undefined, 'a/b']) assert.equal(QN.cleanHandle(bad), null);
});
test('addresses: profile, list or neither', () => {
  assert.deepEqual(QN.parsePath('/Tobi'), { type: 'profile', handle: 'tobi' });
  assert.deepEqual(QN.parsePath('/tobi/with_replies/'), { type: 'profile', handle: 'tobi' });
  assert.deepEqual(QN.parsePath('/tobi/verified_followers'), { type: 'list', handle: 'tobi', list: 'verified_followers' });
  for (const p of ['/', '/home', '/i/lists/1', '/search', '/tobi/status/123', '/tobi/photo', '/settings/account', '/messages', '/a-b', '/@tobi']) assert.equal(QN.parsePath(p).type, 'other', p);
});
test('dates and words', () => {
  const now = D('2026-06-10');
  assert.equal(QN.ago('2026-06-10', now), 'today'); assert.equal(QN.ago('2026-06-08', now), '2d'); assert.equal(QN.ago('2026-05-20', now), '3w'); assert.equal(QN.ago('2026-01-10', now), '4mo');
  assert.equal(QN.ago('2026-06-20', now), 'today'); assert.equal(QN.isOld('2025-06-10', now), true); assert.equal(QN.isOld('2026-05-10', now), false);
  assert.equal(QN.isDay('2026-02-30'), false); assert.equal(QN.isDay('2026-02-28'), true);
  assert.equal(QN.summary([]), 'None seen yet'); assert.equal(QN.summary([{ type: 'investor' }, { type: 'founder' }, { type: 'founder' }]), '1 investor and 2 founders seen following');
});
test('theme from the page colour', () => {
  assert.equal(QN.themeFrom('rgb(255, 255, 255)'), 'light'); assert.equal(QN.themeFrom('rgb(21, 32, 43)'), 'dim'); assert.equal(QN.themeFrom('rgb(0, 0, 0)'), 'dark'); assert.equal(QN.themeFrom('rgba(0, 0, 0, 0)'), 'light');
});
test('names: whole names only, and never when two people share one', () => {
  const find = (t) => QN.namesIn(t, index).map((p) => p.handle);
  assert.deepEqual(find('Followed by Anna Example, Zed, and 12 others'), ['AnnA']);
  assert.deepEqual(find('Suivi par Anna Example et Bob Sample'), ['AnnA', 'bob_1']);
  assert.deepEqual(find('Followed by Joanna Example'), []); assert.deepEqual(find('Followed by Anna Examples'), []); assert.deepEqual(find("Anna Example's Bot"), []);
  assert.deepEqual(find('Followed by Sam Twin'), []); assert.deepEqual(find('Followed by Cher'), []);
});
test('store: follower list keeps only known people, with first and last date', async () => {
  const { a, s, clock } = await store();
  assert.deepEqual(await s.seen({ handle: '@Target', list: 'followers', handles: ['ANNA', 'stranger', 'target', '<x>'], rows: 40 }), { saved: true, matches: 1 });
  clock.t = D('2026-06-20'); await s.seen({ handle: 'target', list: 'verified_followers', handles: ['anna', 'bob_1'], rows: 5 });
  const v = await s.view('TARGET');
  assert.deepEqual(v.matches.map((m) => [m.key, m.first, m.last, m.via]), [['anna', '2026-06-10', '2026-06-20', 'verified_followers'], ['bob_1', '2026-06-20', '2026-06-20', 'verified_followers']]);
  assert.deepEqual(v.coverage, { followers: { n: 40, last: '2026-06-10' }, verified_followers: { n: 5, last: '2026-06-20' } });
  assert.ok(!JSON.stringify(a.data).includes('stranger'), 'people outside the directory are not stored from follower lists');
  assert.deepEqual(v.matches[0].stages, ['seed']);
});
test('store: Following list of a known person points the other way', async () => {
  const { s } = await store();
  await s.seen({ handle: 'anna', list: 'following', handles: ['cool_co', 'bob_1'], rows: 2 });
  assert.deepEqual((await s.view('cool_co')).matches.map((m) => m.key), ['anna']);
  assert.deepEqual((await s.view('anna')).matches, []);
  assert.equal((await s.view('cool_co')).listsRead, 1);
  assert.deepEqual(await s.seen({ handle: 'nobody', list: 'following', handles: ['cool_co'], rows: 1 }), { saved: false });
});
test('store: nothing is learned until the user turns it on', async () => {
  const { a, s } = await store('2026-06-10', false);
  await s.seen({ handle: 'target', list: 'followers', handles: ['anna'], rows: 1 }); assert.deepEqual(a.data, {});
  await s.setSettings({ learn: true }); await s.setSettings({ learn: false });
  await s.seen({ handle: 'target', list: 'followers', handles: ['anna'], rows: 1 }); assert.deepEqual(Object.keys(a.data), ['settings']);
});
test('store: changes at the same time do not lose data', async () => {
  const a = area(true), s = QN.createStore(a, index, () => D('2026-06-10')); await s.setSettings({ learn: true });
  await Promise.all([s.seen({ handle: 't', list: 'followers', handles: ['anna'], rows: 1 }), s.seen({ handle: 't', list: 'followers_you_follow', handles: ['bob_1'], rows: 1 }), s.setNote('t', 'one'), s.setNote('t', 'two')]);
  const v = await s.view('t'); assert.equal(v.matches.length, 2); assert.equal(Object.keys(v.coverage).length, 2); assert.equal(v.note.text, 'two');
});
test('store: bad requests are refused and do not block later ones', async () => {
  const { s } = await store();
  for (const m of [{ handle: 't', list: 'api', handles: [] }, { handle: 't', list: 'nope', handles: [] }, { handle: '..', list: 'followers', handles: [] }, { handle: 't', list: 'followers', handles: 'anna' }]) await assert.rejects(s.seen(m));
  assert.equal((await s.seen({ handle: 't', list: 'followers', handles: ['anna'], rows: 1 })).matches, 1);
});
test('store: the handle __proto__ is only a handle', async () => {
  const { s } = await store();
  await s.setNote('__proto__', 'hi'); await s.seen({ handle: '__proto__', list: 'followers', handles: ['anna', '__proto__'], rows: 2 });
  assert.equal((await s.view('__proto__')).note.text, 'hi'); assert.equal((await s.view('__proto__')).matches.length, 1); assert.equal({}.anna, undefined);
});
test('notes: saved, cut at the limit, emptied', async () => {
  const { a, s } = await store();
  await s.setNote('T', '<script>alert(1)</script>\nligne 2'); assert.equal((await s.view('t')).note.text, '<script>alert(1)</script>\nligne 2');
  await s.setNote('t', 'x'.repeat(QN.NOTE_MAX + 5)); assert.equal((await s.view('t')).note.text.length, QN.NOTE_MAX);
  await s.setNote('t', '  '); assert.ok(!('n:t' in a.data)); await assert.rejects(s.setNote('bad handle', 'x'));
});
test('export and import: round trip, newer note stays, bad rows skipped, no token', async () => {
  const one = await store(); await one.s.setToken('SECRET'); await one.s.setNote('t', 'hello'); await one.s.setNote('u', 'old'); await one.s.seen({ handle: 't', list: 'followers', handles: ['anna'], rows: 1 });
  const file = JSON.parse(JSON.stringify(await one.s.exportData())); assert.ok(!JSON.stringify(file).includes('SECRET'));
  const two = await store('2026-06-12'); await two.s.setNote('u', 'newer');
  file.notes.push({ handle: '<b>', text: 'x', updated: 1 }, null, { handle: 'ok', text: 5, updated: 1 });
  file.follows.push({ target: 't', person: 'stranger', first: '2026-01-01', last: '2026-01-01', via: 'api' }, { target: 't', person: 'bob_1', first: '2030-01-01', last: '2030-01-01', via: 'api' });
  assert.deepEqual(await two.s.importData(file), { notes: 1, kept: 1, follows: 1, skipped: 5 });
  assert.equal((await two.s.view('t')).note.text, 'hello'); assert.equal((await two.s.view('u')).note.text, 'newer'); assert.equal((await two.s.view('t')).matches.length, 1);
  assert.deepEqual(await two.s.importData(file), { notes: 0, kept: 2, follows: 0, skipped: 5 });
  for (const bad of [null, {}, [], { app: 'other', version: 1, notes: [] }]) await assert.rejects(two.s.importData(bad), /not a Quiet Nod/);
});
test('delete: notes and learned data are separate', async () => {
  const { a, s } = await store(); await s.setNote('t', 'x'); await s.seen({ handle: 't', list: 'followers', handles: ['anna'], rows: 1 });
  await s.clear('follows'); assert.deepEqual(Object.keys(a.data).sort(), ['n:t', 'settings']); await s.clear('notes'); assert.deepEqual(Object.keys(a.data), ['settings']);
});
test('X API (fake server): official address only, pages continue, count adds up, errors are clear', async () => {
  const { s } = await store(), calls = [];
  const fake = async (url, opt) => { calls.push([url, opt]); const u = new URL(url); const ok = (b) => ({ ok: true, json: async () => b });
    if (u.pathname === '/2/users/by/username/target') return ok({ data: { id: '42', public_metrics: { followers_count: 3 } } });
    return ok(u.searchParams.get('pagination_token') ? { data: [{ username: 'bob_1' }], meta: {} } : { data: [{ username: 'AnnA' }, { username: 'zed' }], meta: { next_token: 'NEXT' } }); };
  let r = await s.saveApiPage('target', await QN.followersPage(fake, 'TKN', 'target', 100, undefined)); assert.deepEqual(r, { read: 2, total: 3, found: 1, more: true });
  r = await s.saveApiPage('target', await QN.followersPage(fake, 'TKN', 'target', 100, (await s.view('target')).coverage.api)); assert.deepEqual(r, { read: 3, total: 3, found: 1, more: false });
  assert.equal(calls.length, 3); assert.ok(calls.every(([u, o]) => u.startsWith('https://api.x.com/2/') && !u.includes('TKN') && o.headers.authorization === 'Bearer TKN' && o.credentials === 'omit'));
  for (const [status, text] of [[401, /token/], [402, /credits/], [403, /allow/], [429, /wait/], [500, /500/]]) await assert.rejects(QN.followersPage(async () => ({ ok: false, status }), 'T', 'target', 100), text);
  await assert.rejects(QN.followersPage(async () => { throw new TypeError('x'); }, 'T', 'target', 100), /reach/); assert.equal(QN.apiCost(100), '1.01');
});
test('directory: every row is complete and has a source', () => {
  const seen = new Set();
  for (const p of real.people) {
    assert.ok(QN.cleanHandle(p.handle), p.handle); assert.ok(!seen.has(p.handle.toLowerCase()), 'twice: ' + p.handle); seen.add(p.handle.toLowerCase());
    assert.match(p.source, /^https:\/\//); assert.ok(['investor', 'founder'].includes(p.type)); assert.ok(p.name && p.org && QN.isDay(p.checked)); assert.ok(!/&\w+;|[<>|]/.test(p.name + p.role + p.org), p.name);
    if (p.type === 'investor') assert.ok(real.funds[p.org], p.org);
  }
  for (const [name, f] of Object.entries(real.funds)) if (f.stages) { assert.match(f.source, /^https:/, name); assert.ok(f.stages.every((x) => QN.STAGES.includes(x))); }
  assert.ok(real.people.length >= 150);
});
test('extension: smallest set of permissions, no remote code, no unsafe HTML', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  assert.deepEqual(m.permissions, ['storage']); assert.equal(m.host_permissions, undefined); assert.deepEqual(m.optional_host_permissions, ['https://api.x.com/*']);
  for (const f of fs.readdirSync(ext, { recursive: true }).map(String).filter((f) => /\.(js|html)$/.test(f))) { const t = fs.readFileSync(path.join(ext, f), 'utf8'); assert.ok(!/innerHTML|insertAdjacentHTML|eval\(|new Function|<script[^>]+src="http/.test(t), f); }
});
