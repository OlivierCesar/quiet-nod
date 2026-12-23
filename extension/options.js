const $ = (id) => document.getElementById(id);
const ask = async (type, data = {}) => {
  const a = await chrome.runtime.sendMessage({ type, ...data });
  if (!a || a.error) throw new Error(a?.error || 'No answer. Reload this page.');
  return a.value;
};
let hideTimer;
function say(text, bad = false) {
  const m = $('message');
  m.textContent = text; m.className = bad ? 'bad' : ''; m.hidden = false;
  clearTimeout(hideTimer); if (!bad) hideTimer = setTimeout(() => { m.hidden = true; }, 6000);
}
const on = (id, event, fn) => $(id).addEventListener(event, async (e) => { try { await fn(e); } catch (err) { say(err.message, true); } });
const { plural } = QN;

async function refresh() {
  const o = await ask('overview');
  $('learn').checked = o.settings.learn === true;
  $('demo').checked = o.settings.demo;
  $('apiRows').value = String(o.settings.apiRows);
  const apiOn = o.settings.api && o.hasToken && o.apiAllowed;
  $('apiOff').hidden = !(o.hasToken || o.settings.api);
  $('apiState').textContent = apiOn ? 'On' : 'Off';
  $('token').placeholder = o.hasToken ? 'A token is saved' : 'Paste your token';
  $('stats').textContent = `Learned so far: ${plural(o.stats.follows, 'follow')} on ${plural(o.stats.profiles, 'profile')}, from ${plural(o.stats.listsRead, 'Following list')} and the follower lists you opened.`;
  $('noteStats').textContent = o.stats.notes ? `You have ${plural(o.stats.notes, 'note')}.` : 'You have no notes yet. Write one on any X profile.';
}
function confirmDelete(text) {
  $('confirmText').textContent = text; $('confirm').showModal(); $('no').focus();
  return new Promise((resolve) => {
    const done = (v) => { $('confirm').close(); resolve(v); };
    $('yes').onclick = () => done(true); $('no').onclick = () => done(false); $('confirm').oncancel = () => resolve(false);
  });
}

on('learn', 'change', async (e) => { await ask('setSettings', { patch: { learn: e.target.checked } }); say(e.target.checked ? 'On. Reload X pages that are already open.' : 'Off. Nothing new will be remembered.'); });
on('demo', 'change', async (e) => { await ask('setSettings', { patch: { demo: e.target.checked } }); say(e.target.checked ? 'Demo mode is on. Reload the X page.' : 'Demo mode is off.'); });
on('export', 'click', async () => {
  const data = await ask('exportData');
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `quiet-nod-${QN.today()}.json` });
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
  say(`Exported ${plural(data.notes.length, 'note')} and ${plural(data.follows.length, 'follow')}.`);
});
on('import', 'click', () => $('file').click());
on('file', 'change', async (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  if (file.size > 20e6) throw new Error('This file is too big (20 MB at most).');
  let data; try { data = JSON.parse(await file.text()); } catch { throw new Error('This file is not valid JSON. Nothing was changed.'); }
  const r = await ask('importData', { data });
  say(`Added ${plural(r.notes, 'note')} and ${plural(r.follows, 'follow')}.${r.kept ? ` Kept ${plural(r.kept, 'note')} that you already had in the same or a newer version.` : ''}${r.skipped ? ` Skipped ${plural(r.skipped, 'row')} that could not be read.` : ''}`);
  await refresh();
});
on('clearNotes', 'click', async () => { if (await confirmDelete('Delete all your notes? This cannot be undone. Export first if you may need them.')) { await ask('clear', { what: 'notes' }); await refresh(); say('All notes deleted.'); } });
on('clearFollows', 'click', async () => { if (await confirmDelete('Delete everything Quiet Nod learned about who follows whom? This cannot be undone. Your notes stay.')) { await ask('clear', { what: 'follows' }); await refresh(); say('Learned data deleted.'); } });
on('apiRows', 'change', (e) => ask('setSettings', { patch: { apiRows: Number(e.target.value) } }));
on('apiOn', 'click', async () => {
  const token = $('token').value.trim();
  // The browser shows its own question here. It must be asked first, straight from the click.
  if (!(await chrome.permissions.request({ origins: ['https://api.x.com/*'] }))) throw new Error('The browser did not get your permission to reach api.x.com, so the X API stays off.');
  if (token) await ask('setToken', { token });
  if (!(await ask('overview')).hasToken) throw new Error('Paste your token first.');
  $('token').value = '';
  await ask('setSettings', { patch: { api: true, apiRows: Number($('apiRows').value) } });
  await refresh(); say('X API is on. The button is on each profile.');
});
on('apiOff', 'click', async () => { await ask('setToken', { token: '' }); await ask('setSettings', { patch: { api: false } }); await chrome.permissions.remove({ origins: ['https://api.x.com/*'] }); await refresh(); say('X API is off and the token is deleted.'); });

let dir, limit = 25;
function drawPeople() {
  const q = $('find').value.trim().toLowerCase();
  const hits = dir.people.filter((p) => !q || `${p.name} ${p.handle} ${p.org} ${p.role || ''} ${p.country === 'CA' ? 'canada' : ''} ${p.city || ''}`.toLowerCase().includes(q));
  const cell = (main, small) => { const td = document.createElement('td'); td.append(main); if (small) { const s = document.createElement('small'); s.textContent = small; td.append(s); } return td; };
  const link = (href, text) => { const a = document.createElement('a'); if (/^https:\/\//.test(href)) a.href = href; a.textContent = text; a.target = '_blank'; a.rel = 'noreferrer'; return a; };
  $('people').replaceChildren(...hits.slice(0, limit).map((p) => {
    const tr = document.createElement('tr'), f = dir.funds[p.org];
    tr.append(cell(p.name, '@' + p.handle), cell([p.role, p.org].filter(Boolean).join(', '), p.also ? `Also ${p.also}` : ''),
      cell(p.type === 'investor' ? f?.stageText || 'Not listed' : QN.companyStage(p.stage).replace('Company at', 'At').replace('Stage not', 'Not')), cell(link(p.source, new URL(p.source).hostname.replace(/^www\./, ''))));
    return tr;
  }));
  $('morePeople').hidden = hits.length <= limit;
}
on('find', 'input', () => { limit = 25; drawPeople(); });
on('morePeople', 'click', () => { limit += 100; drawPeople(); });
(async () => {
  try {
    await refresh();
    dir = await (await fetch('data/directory.json')).json();
    const inv = dir.people.filter((p) => p.type === 'investor').length;
    $('dirInfo').textContent = `${plural(inv, 'investor')} and ${plural(dir.people.length - inv, 'founder')}. Each handle was read on the public page in the Source column, on ${dir.checked}. People change jobs, so check before you rely on it.`;
    drawPeople();
  } catch (e) { say(e.message, true); }
})();
