// Everything that depends on how X builds its pages is in this one file.
// If X changes its page and the panel disappears, this is the file to fix.
// Last checked: see "What was tested" in README.md.
(() => {
  const S = {
    column: '[data-testid="primaryColumn"]',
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
  const column = (doc) => doc.querySelector(S.column);

  /** The handle written on the profile itself. Compared with the address, so an old page is never read as the new one. */
  function profileHandle(doc) {
    const box = column(doc)?.querySelector(S.userName);
    if (!box) return null;
    for (const el of box.querySelectorAll('span')) {
      const t = el.textContent.trim();
      if (el.childElementCount === 0 && /^@[A-Za-z0-9_]{1,15}$/.test(t)) return cleanHandle(t);
    }
    return null;
  }

  /** Where the panel goes: just above the Posts / Replies tabs. Returns { parent, before } or null. */
  function panelSpot(doc, handle) {
    const col = column(doc);
    const name = col?.querySelector(S.userName);
    if (!name) return null;
    for (const list of col.querySelectorAll(S.tabList)) {
      if (!(name.compareDocumentPosition(list) & 4)) continue; // 4 = comes after the name
      const nav = list.closest('nav') || list;
      return { parent: nav.parentElement, before: nav };
    }
    // Fallback: right after the block that holds both the name and the follower count.
    let block = name;
    while (block.parentElement && block.parentElement !== col && !block.querySelector(S.followersLink(handle))) block = block.parentElement;
    return block.parentElement && block !== col ? { parent: block.parentElement, before: block.nextSibling } : null;
  }

  /** X's own "Followed by ..." line. Handles come from the small avatars, the text is kept for name matching. */
  function followedBy(doc, handle) {
    const link = column(doc)?.querySelector(S.knownFollowersLink(handle));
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
    const nav = list && (list.closest('nav') || list);
    return nav ? { parent: nav.parentElement, before: nav.nextSibling } : null;
  }

  const pageBackground = (doc) => getComputedStyle(doc.body).backgroundColor;

  globalThis.QN.page = { S, profileHandle, panelSpot, followedBy, listIsOpen, listCells, listSpot, pageBackground };
})();
