// Everything that depends on how X builds its pages is in this one file.
// If X changes its page and the panel disappears, this is the file to fix.
// X has two page layouts. The older one names its parts with data-testid. The newer one (seen in December 2026)
// has no data-testid, so there we use the page structure: <main>, <h1>, list rows with data-key="user-...".
// Last checked: see "What was tested" in README.md.
(() => {
  const S = {
    column: '[data-testid="primaryColumn"]',
    newColumn: 'main',
    newName: 'h1',
    newHandle: 'span[dir="ltr"]',
    newUserRow: 'li[data-key^="user-"]',
    newRowLink: '[data-href^="/"]',
    userName: '[data-testid="UserName"]',
    userCell: '[data-testid="UserCell"]',
    tab: '[role="tab"]',
    tabList: '[role="tablist"]',
    avatar: '[data-testid^="UserAvatar-Container-"]',
    avatarPrefix: 'UserAvatar-Container-',
    knownFollowersLink: (handle) => `a[href="/${handle}/followers_you_follow" i]`,
    followersLink: (handle) => `a[href="/${handle}/followers" i], a[href="/${handle}/verified_followers" i]`,
    moduleHeading: 'h2',
  };
  const { cleanHandle } = globalThis.QN;
  const column = (doc) => doc.querySelector(S.column) || doc.querySelector(S.newColumn);
  const isHandle = (el) => el.childElementCount === 0 && /^@[A-Za-z0-9_]{1,15}$/.test(el.textContent.trim());

  /** The block with the display name and the handle, in either layout. */
  function nameBox(doc) {
    const col = column(doc), old = col?.querySelector(S.userName);
    if (old) return old;
    const h1 = col?.querySelector(S.newName);
    // The handle sits next to the <h1>, a few levels up. A display name can contain "@someone", so skip the <h1> itself.
    for (let box = h1?.parentElement, n = 0; box && box !== col && n < 3; box = box.parentElement, n++) {
      if ([...box.querySelectorAll(S.newHandle)].some((el) => !h1.contains(el) && isHandle(el))) return box;
    }
    return null;
  }

  /** The handle written on the profile itself. Compared with the address, so an old page is never read as the new one. */
  function profileHandle(doc) {
    const box = nameBox(doc);
    if (!box) return null;
    const el = [...box.querySelectorAll('span')].find((e) => isHandle(e) && !e.closest(S.newName));
    return el ? cleanHandle(el.textContent.trim()) : null;
  }

  /** Where the panel goes: just above the Posts / Replies tabs. Returns { parent, before } or null. */
  function panelSpot(doc, handle) {
    const col = column(doc);
    const name = nameBox(doc);
    if (!name) return null;
    for (const list of col.querySelectorAll(S.tabList)) {
      if (!(name.compareDocumentPosition(list) & 4)) continue; // 4 = comes after the name
      let nav = list.closest('nav');
      // Newer layout: no <nav>. Climb to the block that sits beside the profile header.
      if (!nav) for (nav = list; nav.parentElement !== col && !nav.parentElement.contains(name);) nav = nav.parentElement;
      return { parent: nav.parentElement, before: nav };
    }
    // Fallback: right after the block that holds both the name and the follower count.
    let block = name;
    while (block.parentElement && block.parentElement !== col && !block.querySelector(S.followersLink(handle))) block = block.parentElement;
    return block.parentElement && block !== col ? { parent: block.parentElement, before: block.nextSibling } : null;
  }

  /** X's own "Followed by ..." line. The older layout has handles on the small avatars. The newer one only has names. */
  function followedBy(doc, handle) {
    const link = [...(column(doc)?.querySelectorAll(S.knownFollowersLink(handle)) || [])].find((a) => !a.matches(S.tab) && a.textContent.trim());
    if (!link) return null;
    const handles = [...link.querySelectorAll(S.avatar)].map((a) => cleanHandle(a.dataset.testid.slice(S.avatarPrefix.length))).filter(Boolean);
    return { handles: [...new Set(handles)], text: link.textContent.slice(0, 600) };
  }

  /** True only when X shows this list as the open tab. */
  function listIsOpen(doc, handle, list) {
    const want = `/${handle}/${list}`;
    return [...(column(doc)?.querySelectorAll(S.tab) || [])].some((t) =>
      t.getAttribute('aria-selected') === 'true' && (t.getAttribute('href') || '').split('?')[0].toLowerCase() === want);
  }

  function cellHandle(cell) {
    for (const a of cell.querySelectorAll('a[href^="/"]')) {
      const parts = a.getAttribute('href').split(/[/?#]/).filter(Boolean);
      if (parts.length === 1) return cleanHandle(parts[0]);
    }
    return null;
  }

  /** Accounts in the open list. Skips the sidebar and "Who to follow" blocks, which sit under their own heading. */
  function listCells(doc) {
    const col = column(doc);
    if (!col) return [];
    // Newer layout: account rows are marked "user-", and "Who to follow" is a row of another kind.
    const rows = [...col.querySelectorAll(S.newUserRow)];
    if (rows.length) return rows.map((cell) => ({ cell, handle: cleanHandle((cell.querySelector(S.newRowLink)?.dataset.href || '').slice(1)) })).filter((c) => c.handle);
    const tabs = [...col.querySelectorAll(S.tabList)].pop();
    const heading = [...col.querySelectorAll(S.moduleHeading)].find((h) => !tabs || tabs.compareDocumentPosition(h) & 4);
    const out = [];
    for (const cell of col.querySelectorAll(S.userCell)) {
      if (heading && heading.compareDocumentPosition(cell) & 4) break;
      const handle = cellHandle(cell);
      if (handle) out.push({ cell, handle });
    }
    return out;
  }

  /** Where the one-line status goes on a list page. */
  function listSpot(doc) {
    const list = [...(column(doc)?.querySelectorAll(S.tabList) || [])].pop();
    if (!list) return null;
    let nav = list.closest('nav');
    // Newer layout: the tab bar sits in boxes of its own. Leave those boxes first.
    if (!nav) for (nav = list; nav.parentElement !== column(doc) && nav.parentElement.childElementCount === 1;) nav = nav.parentElement;
    return { parent: nav.parentElement, before: nav.nextSibling };
  }

  const pageBackground = (doc) => getComputedStyle(doc.body).backgroundColor;

  globalThis.QN.page = { S, profileHandle, panelSpot, followedBy, listIsOpen, listCells, listSpot, pageBackground };
})();
