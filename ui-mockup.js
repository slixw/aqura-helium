/* Aqura UI preview — interactions (Glance, Boosts, zap/focus, appearance) */
(() => {
  'use strict';

  /* ------------------------------------------------------------------ */
  /* Helpers, copy, storage                                              */
  /* ------------------------------------------------------------------ */

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const root = document.documentElement;
  const app = $('#app');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const icon = (id, cls = 'ico') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><use href="#${id}"/></svg>`;
  const clone = obj => JSON.parse(JSON.stringify(obj));
  const escapeHTML = str => String(str).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const STORAGE_KEY = 'aqura-ui-preview';
  const SITE_HOST = 'theslowweb.studio';

  const PAGES = {
    quiet: {
      title: 'The quiet web is being rebuilt, one calm window at a time — The Slow Web',
      shortTitle: 'The quiet web is being rebuilt — The Slow Web',
      host: SITE_HOST,
      path: '/essays/quiet-web',
      url: `${SITE_HOST}/essays/quiet-web`,
      template: '#tplQuiet',
    },
    field: {
      title: 'A field guide to calmer software — The Slow Web',
      shortTitle: 'A field guide to calmer software — The Slow Web',
      host: SITE_HOST,
      path: '/essays/field-guide',
      url: `${SITE_HOST}/essays/field-guide`,
      template: '#tplField',
    },
    start: {
      title: 'Aqura',
      shortTitle: 'New tab',
      host: '',
      path: '',
      url: '',
      template: null,
    },
  };

  const loadStored = () => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  };
  const stored = loadStored();
  const settings = {
    themeMode: ['system', 'light', 'dark'].includes(stored.themeMode) ? stored.themeMode : 'system',
    accent: typeof stored.accent === 'string' && stored.accent ? stored.accent : '#2563eb',
    glanceEnabled: stored.glanceEnabled !== false,
    sidebarCollapsed: stored.sidebarCollapsed === true,
    boosts: stored.boosts && typeof stored.boosts === 'object' ? stored.boosts : {},
  };
  const saveSettings = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage unavailable */ }
  };

  const defaultBoost = () => ({
    css: '',
    zap: [],
    focus: [],
    color: { hue: 0, sat: 100, bright: 100, contrast: 100, invert: false },
  });

  const normalizeEntries = list => {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      if (typeof item === 'string' && item) out.push({ selector: item, label: item });
      else if (item && typeof item.selector === 'string' && item.selector) {
        out.push({ selector: item.selector, label: typeof item.label === 'string' && item.label ? item.label : item.selector });
      }
    }
    return out;
  };

  const normalizeBoost = raw => {
    const base = defaultBoost();
    if (!raw || typeof raw !== 'object') return base;
    const color = raw.color && typeof raw.color === 'object' ? raw.color : {};
    const num = (value, fallback) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
    return {
      css: typeof raw.css === 'string' ? raw.css : '',
      zap: normalizeEntries(raw.zap),
      focus: normalizeEntries(raw.focus),
      color: {
        hue: clamp(num(color.hue, base.color.hue), 0, 360),
        sat: clamp(num(color.sat, base.color.sat), 0, 200),
        bright: clamp(num(color.bright, base.color.bright), 20, 180),
        contrast: clamp(num(color.contrast, base.color.contrast), 20, 180),
        invert: color.invert === true,
      },
    };
  };

  const getSaved = host => normalizeBoost(host ? settings.boosts[host] : null);
  const setSaved = (host, boost) => {
    settings.boosts[host] = normalizeBoost(boost);
    saveSettings();
  };

  const isIdentityColor = c => c.hue === 0 && c.sat === 100 && c.bright === 100 && c.contrast === 100 && !c.invert;
  const hasActiveBoost = boost => {
    if (!boost) return false;
    return Boolean(boost.css.trim()) || boost.zap.length > 0 || boost.focus.length > 0 || !isIdentityColor(boost.color);
  };
  const filterForColor = c => {
    const parts = [`hue-rotate(${c.hue}deg)`, `saturate(${c.sat}%)`, `brightness(${c.bright}%)`, `contrast(${c.contrast}%)`];
    if (c.invert) parts.push('invert(1)', 'hue-rotate(180deg)');
    return parts.join(' ');
  };
  const countCssRules = css => {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    return clean.split('}').filter(chunk => chunk.trim() && chunk.includes('{')).length;
  };

  /* ------------------------------------------------------------------ */
  /* DOM references                                                      */
  /* ------------------------------------------------------------------ */

  const contentFrame = $('#contentFrame');
  const pageScroll = $('#pageScroll');
  const tabsEl = $('#tabs');
  const urlbar = $('#urlbar');
  const urlText = $('#urlText');
  const siteIcon = $('#siteIcon');
  const boostsBtn = $('#boostsBtn');
  const boostIndicator = $('#boostIndicator');
  const backBtn = $('#backBtn');
  const fwdBtn = $('#fwdBtn');
  const reloadBtn = $('#reloadBtn');
  const helpBtn = $('#helpBtn');
  const appearanceBtn = $('#appearanceBtn');
  const boostPanel = $('#boostPanel');
  const boostMain = $('#boostMain');
  const boostCode = $('#boostCode');
  const boostLists = $('#boostLists');
  const boostHostEl = $('#boostHost');
  const boostScroll = $('#boostScroll');
  const boostSaveState = $('#boostSaveState');
  const boostSaveBtn = $('#boostSave');
  const boostCancelBtn = $('#boostCancel');
  const conicCard = $('#conicCard');
  const pickerDot = $('#pickerDot');
  const colorReset = $('#colorReset');
  const rHue = $('#rHue');
  const rSat = $('#rSat');
  const rBright = $('#rBright');
  const rContrast = $('#rContrast');
  const oHue = $('#oHue');
  const oSat = $('#oSat');
  const oBright = $('#oBright');
  const oContrast = $('#oContrast');
  const smartInvert = $('#smartInvert');
  const cssInput = $('#cssInput');
  const codeGutter = $('#codeGutter');
  const codeSite = $('#codeSite');
  const zapCountLabel = $('#zapCountLabel');
  const focusCountLabel = $('#focusCountLabel');
  const cssCountLabel = $('#cssCountLabel');
  const zapBar = $('#zapBar');
  const zapChips = $('#zapChips');
  const zapHelper = $('#zapHelper');
  const modeZap = $('#modeZap');
  const modeFocus = $('#modeFocus');
  const zapDone = $('#zapDone');
  const zapCursorTag = $('#zapCursorTag');
  const linkStatus = $('#linkStatus');
  const glanceBackdrop = $('#glanceBackdrop');
  const glanceLayer = $('#glanceLayer');
  const glanceCard = $('#glanceCard');
  const glancePreview = $('#glancePreview');
  const glanceActions = $('#glanceActions');
  const glanceOpen = $('#glanceOpen');
  const glanceCopy = $('#glanceCopy');
  const glanceClose = $('#glanceClose');
  const appearancePop = $('#appearancePop');
  const helpPop = $('#helpPop');
  const menuEl = $('#contextMenu');
  const toastEl = $('#toast');
  const startSearchInput = $('#startSearchInput');

  /* ------------------------------------------------------------------ */
  /* State                                                               */
  /* ------------------------------------------------------------------ */

  const state = {
    tabs: [],
    activeTabId: null,
    nextTabId: 1,
    selectedMode: null, // 'zap' | 'focus' | null
    hoverEl: null,
    draft: null,
    boostHost: null,
    panelOpen: false,
    glance: null,
    menuItems: [],
    linkAnchor: null,
  };

  const activeTab = () => state.tabs.find(tab => tab.id === state.activeTabId) || null;
  const activePageEl = () => $('.page[data-page]:not([hidden])');
  const activeSite = () => {
    const pageEl = activePageEl();
    return pageEl ? pageEl.querySelector('.site') : null;
  };
  const activeHost = () => {
    const tab = activeTab();
    return tab && tab.page !== 'start' ? PAGES[tab.page].host : '';
  };
  const tabById = id => state.tabs.find(tab => tab.id === id) || null;

  /* ------------------------------------------------------------------ */
  /* Theme, accent, system preference                                    */
  /* ------------------------------------------------------------------ */

  const mqDark = window.matchMedia('(prefers-color-scheme: dark)');
  const resolvedDark = () => settings.themeMode === 'dark' || (settings.themeMode === 'system' && mqDark.matches);

  function applyTheme() {
    const dark = resolvedDark();
    root.dataset.theme = dark ? 'dark' : 'light';
    if (settings.accent === 'none') root.style.setProperty('--accent', dark ? '#a1a1aa' : '#6b7078');
    else if (settings.accent && settings.accent !== '#2563eb') root.style.setProperty('--accent', settings.accent);
    else root.style.removeProperty('--accent');
  }

  function applyAppearanceControls() {
    $$('#themeMode button').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === settings.themeMode)));
    $$('#accentSwatches .swatch').forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.accent === settings.accent)));
    if ($('#glanceToggle')) $('#glanceToggle').checked = settings.glanceEnabled;
  }

  mqDark.addEventListener('change', () => {
    if (settings.themeMode === 'system') applyTheme();
  });

  /* ------------------------------------------------------------------ */
  /* Toast                                                               */
  /* ------------------------------------------------------------------ */

  let toastTimer = 0;
  let toastOutTimer = 0;
  let toastSeq = 0;

  function showToast(message, ms = 2500) {
    clearTimeout(toastTimer);
    clearTimeout(toastOutTimer);
    const seq = ++toastSeq;
    toastEl.textContent = message;
    toastEl.classList.remove('out');
    toastEl.classList.toggle('above-bar', !zapBar.hidden);
    toastEl.hidden = false;
    toastEl.style.animation = 'none';
    void toastEl.offsetWidth;
    toastEl.style.animation = '';
    toastTimer = window.setTimeout(() => {
      if (seq !== toastSeq) return;
      toastEl.classList.add('out');
      toastOutTimer = window.setTimeout(() => {
        if (seq !== toastSeq) return;
        toastEl.hidden = true;
        toastEl.classList.remove('out');
      }, 190);
    }, ms);
  }

  /* ------------------------------------------------------------------ */
  /* Popovers (Appearance, Tips)                                         */
  /* ------------------------------------------------------------------ */

  function updatePopoverAria() {
    appearanceBtn.setAttribute('aria-expanded', String(!appearancePop.hidden));
    helpBtn.setAttribute('aria-expanded', String(!helpPop.hidden));
  }

  function closePopovers(except = null) {
    [appearancePop, helpPop].forEach(pop => {
      if (pop && pop !== except && !pop.hidden) pop.hidden = true;
    });
    updatePopoverAria();
  }

  function positionAppearancePopover() {
    const r = appearanceBtn.getBoundingClientRect();
    const width = Math.min(272, window.innerWidth - 16);
    const left = clamp(r.left - 8, 8, Math.max(8, window.innerWidth - width - 8));
    appearancePop.style.left = `${left}px`;
    appearancePop.style.bottom = `${Math.min(window.innerHeight - 8, window.innerHeight - r.top + 8)}px`;
  }

  function positionHelpPopover() {
    const r = helpBtn.getBoundingClientRect();
    const width = Math.min(314, window.innerWidth - 16);
    const left = clamp(r.right - width, 8, Math.max(8, window.innerWidth - width - 8));
    helpPop.style.left = `${left}px`;
    helpPop.style.right = 'auto';
    helpPop.style.top = `${r.bottom + 8}px`;
  }

  function openPopover(pop, trigger) {
    closePopovers(pop);
    hideMenu();
    pop.hidden = false;
    if (pop === appearancePop) positionAppearancePopover();
    else positionHelpPopover();
    updatePopoverAria();
  }

  function togglePopover(pop, trigger) {
    if (pop.hidden) openPopover(pop, trigger);
    else {
      pop.hidden = true;
      updatePopoverAria();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Context menu                                                        */
  /* ------------------------------------------------------------------ */

  function hideMenu() {
    if (!menuEl.hidden) menuEl.hidden = true;
    state.menuItems = [];
  }

  function openMenu(x, y, items) {
    state.menuItems = items;
    menuEl.innerHTML = items.map((item, idx) => {
      if (item.sep) return '<div class="menu-sep" role="separator"></div>';
      return `<button class="menu-item" type="button" role="menuitem" data-idx="${idx}" ${item.disabled ? 'disabled' : ''}>${item.icon ? icon(item.icon) : ''}<span class="menu-label">${escapeHTML(item.label)}</span>${item.key ? `<span class="menu-key">${escapeHTML(item.key)}</span>` : ''}</button>`;
    }).join('');
    menuEl.style.left = '0px';
    menuEl.style.top = '0px';
    menuEl.hidden = false;
    const rect = menuEl.getBoundingClientRect();
    const left = clamp(x, 6, Math.max(6, window.innerWidth - rect.width - 6));
    const top = clamp(y, 6, Math.max(6, window.innerHeight - rect.height - 6));
    menuEl.style.left = `${left}px`;
    menuEl.style.top = `${top}px`;
  }

  menuEl.addEventListener('click', event => {
    const btn = event.target.closest('.menu-item');
    if (!btn || btn.disabled) return;
    const item = state.menuItems[Number(btn.dataset.idx)];
    hideMenu();
    if (item && typeof item.action === 'function') item.action();
  });

  /* ------------------------------------------------------------------ */
  /* Sidebar                                                             */
  /* ------------------------------------------------------------------ */

  function updateSidebarToggle() {
    const btn = $('#sidebarToggle');
    const collapsed = app.classList.contains('collapsed');
    btn.title = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-expanded', String(!collapsed));
  }

  function toggleSidebar() {
    settings.sidebarCollapsed = !settings.sidebarCollapsed;
    app.classList.toggle('collapsed', settings.sidebarCollapsed);
    saveSettings();
    updateSidebarToggle();
    if (!appearancePop.hidden) positionAppearancePopover();
  }

  /* ------------------------------------------------------------------ */
  /* Tabs, navigation, URL bar                                           */
  /* ------------------------------------------------------------------ */

  function updateGreeting() {
    const hour = new Date().getHours();
    const greeting = hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    const el = $('#startGreeting');
    if (el) el.textContent = greeting;
  }

  function renderTabs() {
    tabsEl.innerHTML = state.tabs.map(tab => {
      const meta = PAGES[tab.page];
      const active = tab.id === state.activeTabId;
      const favicon = tab.page === 'start'
        ? `<span class="favicon fav-aqura">${icon('i-wave')}</span>`
        : '<span class="favicon fav-slowweb">s</span>';
      return `<div class="tab${active ? ' active' : ''}" role="tab" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-id="${tab.id}" title="${escapeHTML(meta.shortTitle)}">${favicon}<span class="tab-title">${escapeHTML(meta.shortTitle)}</span><button class="tab-close" type="button" title="Close tab" aria-label="Close tab">${icon('i-close')}</button></div>`;
    }).join('');
  }

  function updateToolbar() {
    const tab = activeTab();
    if (!tab) return;
    const meta = PAGES[tab.page];
    backBtn.disabled = tab.hIndex <= 0;
    fwdBtn.disabled = tab.hIndex >= tab.history.length - 1;
    if (tab.page === 'start') {
      urlText.classList.add('placeholder');
      urlText.textContent = 'Search or enter address';
      siteIcon.innerHTML = icon('i-search', 'ico ico-sm');
      boostsBtn.disabled = true;
      boostsBtn.title = 'Open a page to Boost it';
    } else {
      urlText.classList.remove('placeholder');
      urlText.innerHTML = `<span class="url-host">${escapeHTML(meta.host)}</span><span class="url-path">${escapeHTML(meta.path)}</span>`;
      siteIcon.innerHTML = icon('i-lock', 'ico ico-sm');
      boostsBtn.disabled = false;
    }
  }

  function renderActive() {
    const tab = activeTab();
    if (!tab) return;
    const meta = PAGES[tab.page];
    $$('.page[data-page]', pageScroll).forEach(section => {
      section.hidden = section.dataset.page !== tab.page;
    });
    if (meta.template) {
      const section = $(`.page[data-page="${tab.page}"]`, pageScroll);
      if (section && !section.dataset.filled) {
        section.innerHTML = $(meta.template).innerHTML;
        section.dataset.filled = '1';
      }
    }
    endUrlEdit();
    clearHover();
    hideLinkStatus();
    document.title = meta.title;
    updateToolbar();
    applySavedToCurrentPage();
    if (tab.page === 'start') updateGreeting();
    pageScroll.scrollTop = tab.scrollTop || 0;
    updateBoostUi();
  }

  function createTab(page, opts = {}) {
    if (!PAGES[page]) return null;
    const tab = { id: state.nextTabId++, page, history: [page], hIndex: 0, scrollTop: 0 };
    state.tabs.push(tab);
    renderTabs();
    if (opts.activate !== false) setActiveTab(tab.id);
    return tab;
  }

  function setActiveTab(id) {
    const next = tabById(id);
    if (!next) return;
    const prev = activeTab();
    if (prev && prev.id === next.id) { renderTabs(); return; }
    if (state.selectedMode) cancelSelection({ silent: true });
    if (prev) prev.scrollTop = pageScroll.scrollTop;
    if (state.panelOpen) closeBoost({ discard: true });
    closePopovers();
    hideMenu();
    endUrlEdit();
    clearHover();
    hideLinkStatus();
    state.activeTabId = next.id;
    renderTabs();
    renderActive();
  }

  function closeTab(id) {
    const idx = state.tabs.findIndex(tab => tab.id === id);
    if (idx < 0) return;
    const wasActive = state.activeTabId === id;
    if (wasActive && state.selectedMode) cancelSelection({ silent: true });
    if (wasActive && state.panelOpen) closeBoost({ discard: true });
    const neighbor = state.tabs[idx + 1] || state.tabs[idx - 1] || null;
    state.tabs.splice(idx, 1);
    if (!wasActive) { renderTabs(); return; }
    state.activeTabId = null;
    if (neighbor) setActiveTab(neighbor.id);
    else createTab('start', { activate: true });
  }

  function newTab() {
    if (state.glance) closeGlance({ immediate: true, restoreFocus: false });
    createTab('start', { activate: true });
  }

  function openInNewTab(page) {
    if (!PAGES[page]) return;
    if (state.glance) closeGlance({ immediate: true, restoreFocus: false });
    createTab(page, { activate: true });
  }

  function navigateActive(page, opts = {}) {
    const tab = activeTab();
    if (!tab || !PAGES[page]) return;
    if (tab.page === page && !opts.force) { endUrlEdit(); return; }
    if (state.selectedMode) cancelSelection({ silent: true });
    if (state.panelOpen) closeBoost({ discard: true });
    closePopovers();
    hideMenu();
    endUrlEdit();
    hideLinkStatus();
    clearHover();
    tab.page = page;
    if (opts.replace) {
      tab.history[tab.hIndex] = page;
    } else {
      tab.history = tab.history.slice(0, tab.hIndex + 1);
      tab.history.push(page);
      tab.hIndex = tab.history.length - 1;
    }
    tab.scrollTop = 0;
    renderTabs();
    renderActive();
  }

  function stepHistory(delta) {
    const tab = activeTab();
    if (!tab) return;
    const nextIndex = tab.hIndex + delta;
    if (nextIndex < 0 || nextIndex >= tab.history.length) return;
    if (state.selectedMode) cancelSelection({ silent: true });
    if (state.panelOpen) closeBoost({ discard: true });
    closePopovers();
    hideMenu();
    endUrlEdit();
    tab.hIndex = nextIndex;
    tab.page = tab.history[nextIndex];
    tab.scrollTop = 0;
    renderTabs();
    renderActive();
  }

  function reloadActive() {
    const tab = activeTab();
    if (!tab) return;
    const keep = pageScroll.scrollTop;
    tab.scrollTop = keep;
    endUrlEdit();
    renderActive();
    if (!reduceMotion.matches) {
      const ico = reloadBtn.querySelector('.ico');
      if (ico) ico.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: 480, easing: 'cubic-bezier(.3,.7,.2,1)' });
    }
    showToast('Page reloaded', 1400);
  }

  function endUrlEdit() {
    const input = $('#urlEditInput');
    if (input) input.remove();
    urlText.hidden = false;
  }

  function resolveTypedAddress(raw) {
    let value = raw.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').replace(/[?#].*$/, '');
    value = value.replace(/\/+$/, '');
    if (value === SITE_HOST) return 'quiet';
    if (value.startsWith(`${SITE_HOST}/`)) {
      const path = value.slice(SITE_HOST.length);
      if (path === '/essays/field-guide' || path === '/field-guide' || path === '/field') return 'field';
      if (path === '/essays/quiet-web' || path === '/quiet-web' || path === '/quiet' || path === '/') return 'quiet';
      return null;
    }
    if (value === 'field' || value === 'field-guide' || value === '/field-guide' || value === '/field') return 'field';
    if (value === 'quiet' || value === 'quiet-web' || value === '/quiet-web' || value === '/quiet') return 'quiet';
    return null;
  }

  function beginUrlEdit() {
    const tab = activeTab();
    if (!tab || state.selectedMode) return;
    if (tab.page === 'start') { startSearchInput.focus(); return; }
    const existing = $('#urlEditInput');
    if (existing) { existing.focus(); existing.select(); return; }
    const meta = PAGES[tab.page];
    urlText.hidden = true;
    const input = document.createElement('input');
    input.id = 'urlEditInput';
    input.className = 'url-edit-input';
    input.type = 'text';
    input.value = meta.url;
    input.spellcheck = false;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Address');
    urlText.insertAdjacentElement('afterend', input);
    let finished = false;
    const finish = commit => {
      if (finished) return;
      finished = true;
      const value = input.value.trim();
      endUrlEdit();
      if (!commit || !value) return;
      const page = resolveTypedAddress(value);
      if (page) navigateActive(page, { push: true });
      else showToast('This preview only includes theslowweb.studio — try /essays/field-guide');
    };
    input.addEventListener('keydown', event => {
      event.stopPropagation();
      if (event.key === 'Enter') { event.preventDefault(); finish(true); }
      else if (event.key === 'Escape') { event.preventDefault(); finish(false); }
    });
    input.addEventListener('blur', () => finish(false));
    input.focus();
    input.select();
  }

  /* ------------------------------------------------------------------ */
  /* Applying a Boost to the page                                        */
  /* ------------------------------------------------------------------ */

  let userStyleEl = null;

  function ensureUserStyle() {
    if (!userStyleEl || !userStyleEl.isConnected) {
      userStyleEl = document.getElementById('aqura-user-style');
      if (!userStyleEl) {
        userStyleEl = document.createElement('style');
        userStyleEl.id = 'aqura-user-style';
        document.head.appendChild(userStyleEl);
      }
    }
    return userStyleEl;
  }

  const safeQueryAll = (rootEl, selector) => {
    try { return Array.from(rootEl.querySelectorAll(selector)); } catch { return []; }
  };
  const safeQuery = (rootEl, selector) => {
    try { return rootEl.querySelector(selector); } catch { return null; }
  };

  function applyDomEffects(site, boost) {
    if (!site || !boost) return;
    site.querySelectorAll('.aqura-zapped, .focus-hidden, .aqura-focused').forEach(el => {
      el.classList.remove('aqura-zapped', 'focus-hidden', 'aqura-focused');
    });
    site.classList.remove('focus-active');

    boost.zap.forEach(entry => {
      safeQueryAll(site, entry.selector).forEach(el => {
        if (el !== site) el.classList.add('aqura-zapped');
      });
    });

    const focusEntries = boost.focus;
    for (let i = focusEntries.length - 1; i >= 0; i -= 1) {
      const target = safeQuery(site, focusEntries[i].selector);
      if (!target || target === site) continue;
      site.classList.add('focus-active');
      target.classList.add('aqura-focused');
      site.querySelectorAll('*').forEach(el => {
        if (el === target || target.contains(el) || el.contains(target)) return;
        el.classList.add('focus-hidden');
      });
      break;
    }
  }

  function applySavedToCurrentPage() {
    const tab = activeTab();
    const styleEl = ensureUserStyle();
    if (!tab || tab.page === 'start') {
      styleEl.textContent = '';
      return;
    }
    const host = PAGES[tab.page].host;
    const saved = getSaved(host);
    const site = activeSite();
    if (site) applyDomEffects(site, saved);
    styleEl.textContent = saved.css || '';
  }

  function updateBoostUi() {
    const host = activeHost();
    const saved = host ? getSaved(host) : null;
    const active = Boolean(saved && hasActiveBoost(saved));
    boostIndicator.hidden = !active;
    boostsBtn.classList.toggle('active', active || state.panelOpen);
    boostsBtn.setAttribute('aria-expanded', String(state.panelOpen));
    if (!host) {
      boostsBtn.title = 'Open a page to Boost it';
    } else {
      boostsBtn.title = active ? 'Edit Boost for this site' : 'Boost this site';
    }
  }

  /* ------------------------------------------------------------------ */
  /* Boost panel                                                         */
  /* ------------------------------------------------------------------ */

  function isDraftDirty() {
    if (!state.draft || !state.boostHost) return false;
    return JSON.stringify(state.draft) !== JSON.stringify(getSaved(state.boostHost));
  }

  function markDirty() {
    if (!state.draft) return;
    boostSaveState.textContent = isDraftDirty() ? 'Unsaved changes' : 'Saved to this site';
  }

  function updateBoostCounts() {
    if (!state.draft) return;
    zapCountLabel.textContent = String(state.draft.zap.length);
    focusCountLabel.textContent = String(state.draft.focus.length);
    const n = countCssRules(state.draft.css);
    cssCountLabel.textContent = `${n} ${n === 1 ? 'rule' : 'rules'}`;
  }

  function updateConicPreview() {
    if (!state.draft) return;
    const c = state.draft.color;
    const bg = $('.conic-bg', conicCard);
    if (bg) bg.style.filter = filterForColor(c);
    const frac = clamp(c.sat / 200, 0, 1);
    const rad = (c.hue * Math.PI) / 180;
    pickerDot.style.left = `${50 + Math.sin(rad) * frac * 40}%`;
    pickerDot.style.top = `${50 - Math.cos(rad) * frac * 40}%`;
    pickerDot.style.background = `hsl(${c.hue} ${Math.min(100, c.sat)}% ${c.invert ? 68 : 55}%)`;
    pickerDot.setAttribute('aria-valuetext', `Hue ${Math.round(c.hue)} degrees, saturation ${Math.round(c.sat)} percent`);
  }

  function updateColorControls() {
    if (!state.draft) return;
    const c = state.draft.color;
    rHue.value = String(c.hue);
    rSat.value = String(c.sat);
    rBright.value = String(c.bright);
    rContrast.value = String(c.contrast);
    oHue.textContent = `${Math.round(c.hue)}°`;
    oSat.textContent = `${Math.round(c.sat)}%`;
    oBright.textContent = `${Math.round(c.bright)}%`;
    oContrast.textContent = `${Math.round(c.contrast)}%`;
    smartInvert.checked = c.invert;
    updateConicPreview();
  }

  function entryRow(kind, index, item) {
    return `<div class="entry-row"><code title="${escapeHTML(item.selector)}">${escapeHTML(item.selector)}</code><button class="restore" type="button" data-kind="${kind}" data-index="${index}" title="Restore to the page">${icon('i-undo')}Restore</button></div>`;
  }

  function renderBoostLists() {
    const draft = state.draft;
    if (!draft) return;
    let html = '';
    if (draft.zap.length) {
      html += `<div class="entry-group"><div class="entry-head">Zapped elements <span class="n">${draft.zap.length}</span></div>${draft.zap.map((it, i) => entryRow('zap', i, it)).join('')}</div>`;
    }
    if (draft.focus.length) {
      html += `<div class="entry-group"><div class="entry-head">Focused element <span class="n">${draft.focus.length}</span></div>${draft.focus.map((it, i) => entryRow('focus', i, it)).join('')}</div>`;
    }
    if (!html) html = '<p class="empty-note">Nothing removed yet. Use Zap to hide clutter, or Focus to spotlight one part of the page.</p>';
    boostLists.innerHTML = html;
  }

  function updateCodeGutter() {
    const value = state.draft ? state.draft.css : '';
    const lines = Math.max(1, value.split('\n').length);
    let out = '';
    for (let i = 1; i <= lines; i += 1) out += i + (i < lines ? '\n' : '');
    codeGutter.textContent = out;
    codeGutter.scrollTop = cssInput.scrollTop;
  }

  function renderBoostPanel() {
    const draft = state.draft;
    if (!draft) return;
    boostHostEl.textContent = state.boostHost;
    codeSite.textContent = state.boostHost;
    cssInput.value = draft.css;
    updateCodeGutter();
    updateColorControls();
    updateBoostCounts();
    renderBoostLists();
    boostSaveState.textContent = isDraftDirty() ? 'Unsaved changes' : 'Saved to this site';
  }

  function showBoostView(view) {
    const code = view === 'code';
    boostMain.hidden = code;
    boostCode.hidden = !code;
    boostScroll.scrollTop = 0;
    if (code && state.draft) {
      cssInput.value = state.draft.css;
      updateCodeGutter();
    }
  }

  function positionBoostPanel() {
    if (!state.panelOpen) return;
    const r = boostsBtn.getBoundingClientRect();
    const top = Math.max(8, r.bottom + 8);
    boostPanel.style.top = `${top}px`;
    boostPanel.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    boostPanel.style.maxHeight = `${Math.max(240, window.innerHeight - top - 12)}px`;
  }

  function openBoost() {
    const host = activeHost();
    if (!host) { showToast('Open a page to Boost it'); return; }
    if (state.selectedMode) cancelSelection({ silent: true });
    closePopovers();
    hideMenu();
    endUrlEdit();
    hideLinkStatus();
    clearHover();
    state.boostHost = host;
    state.draft = clone(getSaved(host));
    state.panelOpen = true;
    renderBoostPanel();
    boostPanel.hidden = false;
    positionBoostPanel();
    showBoostView('main');
    boostsBtn.classList.add('active');
    boostsBtn.setAttribute('aria-expanded', 'true');
    updateBoostUi();
  }

  function closeBoost(opts = {}) {
    if (!state.panelOpen && !state.draft) return false;
    const discard = opts.discard !== false;
    const wasDirty = state.draft ? isDraftDirty() : false;
    state.panelOpen = false;
    boostPanel.hidden = true;
    boostsBtn.setAttribute('aria-expanded', 'false');
    state.draft = null;
    state.boostHost = null;
    if (discard) applySavedToCurrentPage();
    updateBoostUi();
    return wasDirty;
  }

  function saveBoost() {
    if (!state.panelOpen || !state.boostHost || !state.draft) return;
    const host = state.boostHost;
    setSaved(host, clone(state.draft));
    closeBoost({ discard: true });
    showToast(`Boost saved for ${host}`);
  }

  function cancelBoost() {
    if (!state.panelOpen) return;
    const dirty = isDraftDirty();
    closeBoost({ discard: true });
    if (dirty) showToast('Boost changes discarded');
  }

  function setColorFromPointer(event) {
    if (!state.draft) return;
    const rect = conicCard.getBoundingClientRect();
    const nx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width * 0.4);
    const ny = (event.clientY - (rect.top + rect.height / 2)) / (rect.height * 0.4);
    const frac = clamp(Math.hypot(nx, ny), 0, 1);
    let angle = (Math.atan2(nx, -ny) * 180) / Math.PI;
    if (angle < 0) angle += 360;
    const c = state.draft.color;
    c.hue = Math.round(angle) % 360;
    c.sat = Math.round(frac * 200);
    updateColorControls();
    markDirty();
  }

  function bindBoostPanel() {
    boostsBtn.addEventListener('click', event => {
      event.stopPropagation();
      if (boostsBtn.disabled) return;
      if (state.panelOpen) {
        const dirty = closeBoost({ discard: true });
        if (dirty) showToast('Boost changes discarded', 1700);
      } else {
        openBoost();
      }
    });

    $('#boostClose').addEventListener('click', cancelBoost);
    boostCancelBtn.addEventListener('click', cancelBoost);
    boostSaveBtn.addEventListener('click', saveBoost);
    $('#btnZap').addEventListener('click', () => enterSelection('zap'));
    $('#btnFocus').addEventListener('click', () => enterSelection('focus'));
    $('#btnCode').addEventListener('click', () => showBoostView('code'));
    $('#codeBack').addEventListener('click', () => { showBoostView('main'); markDirty(); });

    conicCard.addEventListener('pointerdown', event => {
      if (!state.draft) return;
      if (event.button !== undefined && event.button !== 0) return;
      if (event.target.closest('#colorReset')) return;
      event.preventDefault();
      setColorFromPointer(event);
      const onMove = ev => setColorFromPointer(ev);
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    });

    pickerDot.addEventListener('keydown', event => {
      if (!state.draft) return;
      const step = event.shiftKey ? 10 : 2;
      const c = state.draft.color;
      let handled = true;
      if (event.key === 'ArrowRight') c.hue = (c.hue + step) % 360;
      else if (event.key === 'ArrowLeft') c.hue = (c.hue - step + 360) % 360;
      else if (event.key === 'ArrowUp') c.sat = clamp(c.sat + step * 2, 0, 200);
      else if (event.key === 'ArrowDown') c.sat = clamp(c.sat - step * 2, 0, 200);
      else handled = false;
      if (!handled) return;
      event.preventDefault();
      event.stopPropagation();
      updateColorControls();
      markDirty();
    });

    colorReset.addEventListener('click', () => {
      if (!state.draft) return;
      state.draft.color = defaultBoost().color;
      updateColorControls();
      markDirty();
      showToast('Magic color reset', 1400);
    });

    const sliderDefs = [
      { input: rHue, output: oHue, key: 'hue', fmt: v => `${Math.round(v)}°` },
      { input: rSat, output: oSat, key: 'sat', fmt: v => `${Math.round(v)}%` },
      { input: rBright, output: oBright, key: 'bright', fmt: v => `${Math.round(v)}%` },
      { input: rContrast, output: oContrast, key: 'contrast', fmt: v => `${Math.round(v)}%` },
    ];
    sliderDefs.forEach(def => {
      def.input.addEventListener('input', () => {
        if (!state.draft) return;
        const value = Number(def.input.value);
        state.draft.color[def.key] = value;
        def.output.textContent = def.fmt(value);
        updateConicPreview();
        markDirty();
      });
    });

    smartInvert.addEventListener('change', () => {
      if (!state.draft) return;
      state.draft.color.invert = smartInvert.checked;
      updateConicPreview();
      markDirty();
    });

    boostLists.addEventListener('click', event => {
      const btn = event.target.closest('.restore');
      if (!btn || !state.draft) return;
      const kind = btn.dataset.kind;
      const index = Number(btn.dataset.index);
      if (kind !== 'zap' && kind !== 'focus') return;
      if (!Number.isInteger(index) || index < 0 || index >= state.draft[kind].length) return;
      state.draft[kind].splice(index, 1);
      renderBoostLists();
      updateBoostCounts();
      markDirty();
      applyDomEffects(activeSite(), state.draft);
    });

    cssInput.addEventListener('input', () => {
      if (!state.draft) return;
      state.draft.css = cssInput.value;
      updateCodeGutter();
      updateBoostCounts();
      markDirty();
    });
    cssInput.addEventListener('scroll', () => { codeGutter.scrollTop = cssInput.scrollTop; });
    cssInput.addEventListener('keydown', event => {
      if (event.key !== 'Tab' || !state.draft) return;
      event.preventDefault();
      event.stopPropagation();
      const start = cssInput.selectionStart;
      const end = cssInput.selectionEnd;
      cssInput.setRangeText('  ', start, end, 'end');
      state.draft.css = cssInput.value;
      updateCodeGutter();
      updateBoostCounts();
      markDirty();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Zap & Focus selection mode                                          */
  /* ------------------------------------------------------------------ */

  const shorten = (str, max) => (str.length > max ? `${str.slice(0, max - 1)}…` : str);

  function describeEl(el) {
    const dataSel = el.getAttribute && el.getAttribute('data-selector');
    if (dataSel) return dataSel;
    if (el.id) return `#${el.id}`;
    const ignored = new Set(['aqura-zapped', 'focus-hidden', 'aqura-focused', 'aqura-zap-hover', 'aqura-focus-hover', 'js-glance', 'active']);
    const classes = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean) : [];
    const cls = classes.find(name => !ignored.has(name));
    return el.tagName.toLowerCase() + (cls ? `.${cls}` : '');
  }

  function buildSelector(el, site) {
    const dataSel = el.getAttribute('data-selector');
    if (dataSel && safeQuery(site, dataSel) === el) return dataSel;
    if (el.id) {
      const byId = `#${window.CSS && CSS.escape ? CSS.escape(el.id) : el.id}`;
      if (safeQuery(site, byId) === el) return byId;
    }
    const parts = [];
    let cur = el;
    while (cur && cur !== site && cur.nodeType === 1) {
      let part = cur.tagName.toLowerCase();
      const parent = cur.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter(child => child.tagName === cur.tagName);
        if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(cur) + 1})`;
      }
      parts.unshift(part);
      cur = parent;
    }
    return parts.join(' > ');
  }

  function selectableFromEvent(event) {
    const target = event.target instanceof Element ? event.target : null;
    if (!target) return null;
    if (target.closest('.glance-layer, .boost-panel, .popover, .context-menu, #zapBar, #toast')) return null;
    const site = activeSite();
    if (!site || !site.contains(target)) return null;
    let el = target;
    if (el.closest('svg')) el = el.closest('svg');
    const marked = el.closest('[data-selector]');
    if (marked && marked !== site && site.contains(marked)) el = marked;
    if (el === site || el.classList.contains('site')) return null;
    if (el.closest('.aqura-zapped, .focus-hidden')) return null;
    return el;
  }

  function clearHover() {
    $$('.aqura-zap-hover, .aqura-focus-hover').forEach(el => el.classList.remove('aqura-zap-hover', 'aqura-focus-hover'));
    state.hoverEl = null;
    zapCursorTag.hidden = true;
  }

  function positionCursorTag(event) {
    const w = zapCursorTag.offsetWidth || 150;
    const h = zapCursorTag.offsetHeight || 26;
    let x = event.clientX + 16;
    let y = event.clientY + 18;
    if (x + w > window.innerWidth - 8) x = event.clientX - w - 12;
    if (y + h > window.innerHeight - 8) y = event.clientY - h - 12;
    zapCursorTag.style.left = `${clamp(x, 8, Math.max(8, window.innerWidth - w - 8))}px`;
    zapCursorTag.style.top = `${clamp(y, 8, Math.max(8, window.innerHeight - h - 8))}px`;
  }

  function handleSelectionMove(event) {
    const el = selectableFromEvent(event);
    if (!el) {
      if (state.hoverEl) clearHover();
      else zapCursorTag.hidden = true;
      return;
    }
    const mode = state.selectedMode;
    if (state.hoverEl !== el) {
      if (state.hoverEl) state.hoverEl.classList.remove('aqura-zap-hover', 'aqura-focus-hover');
      state.hoverEl = el;
      el.classList.add(mode === 'zap' ? 'aqura-zap-hover' : 'aqura-focus-hover');
      zapCursorTag.dataset.mode = mode;
      zapCursorTag.innerHTML = `<span class="tag-action">${mode === 'zap' ? 'Zap' : 'Focus'}</span><span class="tag-target">${escapeHTML(describeEl(el))}</span>`;
      zapCursorTag.hidden = false;
    }
    positionCursorTag(event);
  }

  function updateZapBar() {
    if (!state.selectedMode || !state.draft) return;
    const mode = state.selectedMode;
    modeZap.classList.toggle('active', mode === 'zap');
    modeFocus.classList.toggle('active', mode === 'focus');
    const chips = [];
    state.draft.zap.forEach((entry, index) => chips.push({ kind: 'zap', index, label: entry.label || entry.selector, selector: entry.selector }));
    state.draft.focus.forEach((entry, index) => chips.push({ kind: 'focus', index, label: entry.label || entry.selector, selector: entry.selector }));
    zapChips.innerHTML = chips.map(chip => `<span class="zap-chip" title="${escapeHTML(chip.selector)}"><span class="chip-label">${escapeHTML(shorten(chip.label, 24))}</span><button type="button" data-kind="${chip.kind}" data-index="${chip.index}" title="Restore" aria-label="Restore ${escapeHTML(chip.selector)}">${icon('i-close')}</button></span>`).join('');
    zapBar.classList.toggle('empty', chips.length === 0);
    zapHelper.textContent = mode === 'zap' ? 'Click an element to remove it' : 'Click an element to spotlight it';
  }

  function setSelectionMode(mode) {
    if (!state.selectedMode || state.selectedMode === mode) return;
    clearHover();
    state.selectedMode = mode;
    contentFrame.classList.toggle('zapping', mode === 'zap');
    contentFrame.classList.toggle('focusing', mode === 'focus');
    updateZapBar();
  }

  function enterSelection(mode) {
    const host = activeHost();
    if (!host || !activeSite()) { showToast('Open a page to use Zap'); return; }
    if (state.selectedMode) cancelSelection({ silent: true });
    if (!state.draft || !state.boostHost) {
      state.boostHost = host;
      state.draft = clone(getSaved(host));
    }
    if (state.panelOpen) {
      state.panelOpen = false;
      boostPanel.hidden = true;
      boostsBtn.setAttribute('aria-expanded', 'false');
    }
    closePopovers();
    hideMenu();
    endUrlEdit();
    hideLinkStatus();
    clearHover();
    state.selectedMode = mode;
    contentFrame.classList.toggle('zapping', mode === 'zap');
    contentFrame.classList.toggle('focusing', mode === 'focus');
    zapHelper.textContent = mode === 'zap' ? 'Click an element to remove it' : 'Click an element to spotlight it';
    zapBar.hidden = false;
    toastEl.classList.toggle('above-bar', true);
    updateZapBar();
    updateBoostUi();
  }

  function cancelSelection(opts = {}) {
    if (!state.selectedMode) return;
    const mode = state.selectedMode;
    const hadDraft = Boolean(state.draft && state.boostHost);
    state.selectedMode = null;
    contentFrame.classList.remove('zapping', 'focusing');
    clearHover();
    zapBar.hidden = true;
    toastEl.classList.remove('above-bar');
    if (hadDraft) applySavedToCurrentPage();
    if (!state.panelOpen) {
      state.draft = null;
      state.boostHost = null;
    }
    updateBoostUi();
    if (!opts.silent) showToast(mode === 'focus' ? 'Focus cancelled' : 'Zap cancelled', 1600);
  }

  function finishSelection() {
    if (!state.selectedMode) return;
    const host = state.boostHost || activeHost();
    const draft = clone(state.draft || defaultBoost());
    state.selectedMode = null;
    contentFrame.classList.remove('zapping', 'focusing');
    clearHover();
    zapBar.hidden = true;
    toastEl.classList.remove('above-bar');
    if (host) setSaved(host, draft);
    state.draft = null;
    state.boostHost = null;
    applySavedToCurrentPage();
    updateBoostUi();
    if (host) showToast(`Boost saved for ${host}`, 2000);
  }

  function handlePageClickCapture(event) {
    if (!state.selectedMode || event.button !== 0) return;
    const el = selectableFromEvent(event);
    if (!el) return;
    event.preventDefault();
    event.stopPropagation();
    const site = activeSite();
    if (!site) return;
    const selector = buildSelector(el, site);
    const label = describeEl(el);
    clearHover();
    if (state.selectedMode === 'zap') {
      if (!state.draft.zap.some(entry => entry.selector === selector)) state.draft.zap.push({ selector, label });
    } else {
      state.draft.focus = [{ selector, label }];
    }
    applyDomEffects(site, state.draft);
    updateZapBar();
    if (!reduceMotion.matches) {
      const chip = zapChips.lastElementChild;
      if (chip) chip.animate([{ transform: 'scale(.88)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'cubic-bezier(.2,.9,.25,1.15)' });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Link hover status                                                   */
  /* ------------------------------------------------------------------ */

  function hideLinkStatus() {
    state.linkAnchor = null;
    if (!linkStatus.hidden) linkStatus.hidden = true;
  }

  function showLinkStatus(anchor) {
    if (!anchor || state.selectedMode || state.glance) { hideLinkStatus(); return; }
    state.linkAnchor = anchor;
    const page = anchor.dataset.glance;
    const url = anchor.dataset.url || (PAGES[page] ? PAGES[page].url : '');
    const on = settings.glanceEnabled;
    linkStatus.innerHTML = `${icon(on ? 'i-glance' : 'i-link')}<span>${on ? 'Glance' : 'Open link'}</span><span class="ls-hint">${on ? 'Click or Shift+click to preview' : 'Glance is off'}</span><span class="ls-url">${escapeHTML(url)}</span>`;
    linkStatus.hidden = false;
  }

  /* ------------------------------------------------------------------ */
  /* Glance                                                              */
  /* ------------------------------------------------------------------ */

  let glanceHideTimer = 0;
  let glanceBackdropTimer = 0;
  let glanceOpenAnim = null;
  let glanceActionsAnim = null;

  function glanceGeometry() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gutter = 66;
    const width = Math.max(220, Math.min(vw * 0.8, 1600, vw - gutter * 2));
    const height = Math.max(240, vh - 16);
    const left = (vw - width) / 2;
    const top = (vh - height) / 2;
    const side = (vw - width) / 2;
    return { width, height, left, top, vh, side };
  }

  function layoutGlanceTarget() {
    const geo = glanceGeometry();
    glanceCard.style.left = `${geo.left}px`;
    glanceCard.style.top = `${geo.top}px`;
    glanceCard.style.width = `${geo.width}px`;
    glanceCard.style.height = `${geo.height}px`;
    glanceActions.style.left = 'auto';
    glanceActions.style.right = `${Math.max(6, geo.side - 44 - 12)}px`;
    glanceActions.style.top = '50%';
    glanceActions.style.transform = 'translateY(-50%)';
    return geo;
  }

  function openGlance(page, sourceEl) {
    const meta = PAGES[page];
    if (!meta || !meta.template) return;
    if (state.selectedMode) return;
    clearTimeout(glanceHideTimer);
    clearTimeout(glanceBackdropTimer);
    if (glanceOpenAnim) { try { glanceOpenAnim.cancel(); } catch { /* noop */ } glanceOpenAnim = null; }
    if (glanceActionsAnim) { try { glanceActionsAnim.cancel(); } catch { /* noop */ } glanceActionsAnim = null; }

    glancePreview.innerHTML = $(meta.template).innerHTML;
    glancePreview.scrollTop = 0;
    glanceCard.getAnimations().forEach(a => a.cancel());
    glanceActions.getAnimations().forEach(a => a.cancel());

    hideLinkStatus();
    hideMenu();
    closePopovers();
    endUrlEdit();
    clearHover();

    state.glance = { page, sourceEl: sourceEl || null };
    glanceLayer.hidden = false;
    glanceBackdrop.hidden = false;
    glanceCard.style.opacity = '1';
    glanceActions.style.opacity = '1';

    const geo = layoutGlanceTarget();

    let origin = null;
    if (sourceEl && sourceEl.isConnected) {
      const r = sourceEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        origin = {
          cx: r.left + r.width / 2,
          cy: r.top + r.height / 2,
          sw: clamp(r.width, 48, geo.width),
          sh: clamp(r.height, 24, geo.height),
        };
      }
    }
    if (!origin) origin = { cx: geo.left + geo.width / 2, cy: geo.top + geo.height / 2, sw: 120, sh: 36 };

    if (reduceMotion.matches) {
      glanceActions.style.transform = 'translateY(-50%)';
    } else {
      const startL = origin.cx - origin.sw / 2;
      const startT = origin.cy - origin.sh / 2;
      const tcX = geo.left + geo.width / 2;
      const tcY = geo.top + geo.height / 2;
      const midW = lerp(origin.sw, geo.width, 0.55);
      const midH = lerp(origin.sh, geo.height, 0.55);
      const midCx = lerp(origin.cx, tcX, 0.55);
      const midCy = lerp(origin.cy, tcY, 0.6) - 30;
      glanceOpenAnim = glanceCard.animate([
        { left: `${startL}px`, top: `${startT}px`, width: `${origin.sw}px`, height: `${origin.sh}px`, opacity: 0, offset: 0 },
        { left: `${midCx - midW / 2}px`, top: `${midCy - midH / 2}px`, width: `${midW}px`, height: `${midH}px`, opacity: 1, offset: 0.55 },
        { left: `${geo.left}px`, top: `${geo.top}px`, width: `${geo.width}px`, height: `${geo.height}px`, opacity: 1, offset: 1 },
      ], { duration: 420, easing: 'cubic-bezier(.2,.82,.24,1)', fill: 'both' });
      const openAnim = glanceOpenAnim;
      openAnim.onfinish = () => {
        if (glanceOpenAnim === openAnim) glanceOpenAnim = null;
        try { openAnim.cancel(); } catch { /* noop */ }
      };

      glanceActionsAnim = glanceActions.animate([
        { opacity: 0, transform: 'translateY(-50%) translateX(16px) scale(.86)' },
        { opacity: 1, transform: 'translateY(-50%) translateX(0) scale(1)' },
      ], { duration: 280, delay: 190, easing: 'cubic-bezier(.2,.9,.25,1.1)', fill: 'both' });
      const actAnim = glanceActionsAnim;
      actAnim.onfinish = () => {
        if (glanceActionsAnim === actAnim) glanceActionsAnim = null;
        try { actAnim.cancel(); } catch { /* noop */ }
      };
    }

    glanceBackdrop.classList.remove('show');
    void glanceBackdrop.offsetWidth;
    glanceBackdrop.classList.add('show');

    window.setTimeout(() => {
      if (!state.glance) return;
      try { glanceClose.focus({ preventScroll: true }); } catch { /* noop */ }
    }, 0);
  }

  function closeGlance(opts = {}) {
    const g = state.glance;
    if (!g) return;
    state.glance = null;
    clearTimeout(glanceHideTimer);
    clearTimeout(glanceBackdropTimer);
    if (glanceOpenAnim) { try { glanceOpenAnim.cancel(); } catch { /* noop */ } glanceOpenAnim = null; }
    if (glanceActionsAnim) { try { glanceActionsAnim.cancel(); } catch { /* noop */ } glanceActionsAnim = null; }
    glanceCard.getAnimations().forEach(a => a.cancel());
    glanceActions.getAnimations().forEach(a => a.cancel());
    glanceBackdrop.classList.remove('show');

    const finish = () => {
      glanceLayer.hidden = true;
      glanceBackdrop.hidden = true;
      glancePreview.innerHTML = '';
      glanceCard.getAnimations().forEach(a => a.cancel());
      glanceActions.getAnimations().forEach(a => a.cancel());
    };

    if (opts.immediate || reduceMotion.matches) {
      finish();
    } else {
      glanceCard.animate([
        { opacity: 1, transform: 'scale(1)' },
        { opacity: 0, transform: 'scale(.965)' },
      ], { duration: 150, easing: 'ease-in', fill: 'forwards' });
      glanceActions.animate([
        { opacity: 1, transform: 'translateY(-50%) scale(1)' },
        { opacity: 0, transform: 'translateY(-50%) scale(.9)' },
      ], { duration: 110, easing: 'ease-in', fill: 'forwards' });
      glanceHideTimer = window.setTimeout(finish, 160);
      glanceBackdropTimer = window.setTimeout(() => {
        if (!state.glance) glanceBackdrop.hidden = true;
      }, 215);
    }

    if (opts.restoreFocus !== false && g.sourceEl && g.sourceEl.isConnected) {
      try { g.sourceEl.focus({ preventScroll: true }); } catch { /* noop */ }
    }
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* fall through to legacy path */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function copyPageLink(page) {
    const meta = PAGES[page];
    if (!meta || !meta.url) return;
    const text = `https://${meta.url}`;
    copyText(text).then(ok => {
      showToast(ok ? 'Link copied' : text, ok ? 1500 : 2800);
    });
  }

  function handleGlanceLinkClick(anchor, event) {
    const page = anchor.dataset.glance;
    if (!PAGES[page]) return;
    if (settings.glanceEnabled) {
      openGlance(page, anchor);
      return;
    }
    const wantsNewTab = event.metaKey || event.ctrlKey || event.shiftKey;
    if (wantsNewTab) {
      openInNewTab(page);
      showToast('Glance is off — opened in a new tab', 1900);
    } else {
      navigateActive(page, { push: true });
      showToast('Glance is off — opened in this tab', 1900);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Menus, actions, shortcuts                                           */
  /* ------------------------------------------------------------------ */

  function reloadTabById(id) {
    if (state.activeTabId !== id) setActiveTab(id);
    reloadActive();
  }

  function openBoostForTab(id) {
    const tab = tabById(id);
    if (!tab) return;
    if (tab.page === 'start') { showToast('Open a page to Boost it'); return; }
    if (state.activeTabId !== id) setActiveTab(id);
    openBoost();
  }

  function openAppearanceFromMenu() {
    hideMenu();
    openPopover(appearancePop, appearanceBtn);
  }

  function openHelpFromMenu() {
    hideMenu();
    openPopover(helpPop, helpBtn);
  }

  function resetPreviewData() {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* storage unavailable */ }
    window.location.reload();
  }

  function chromeMenuItems() {
    return [
      { label: 'New tab', icon: 'i-plus', key: 'Ctrl T', action: newTab },
      { label: 'Reload', icon: 'i-reload', key: 'Ctrl R', action: reloadActive },
      { sep: true },
      { label: 'Boost this site…', icon: 'i-sparkle', disabled: !activeHost(), action: openBoost },
      { label: 'Appearance…', icon: 'i-sliders', action: openAppearanceFromMenu },
      { label: 'Tips & shortcuts', icon: 'i-help', key: 'F1', action: openHelpFromMenu },
      { sep: true },
      { label: 'Reset preview data', icon: 'i-undo', action: resetPreviewData },
    ];
  }

  function bindGlobalPointerAndKeys() {
    document.addEventListener('pointerdown', event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (!menuEl.hidden && !menuEl.contains(target)) hideMenu();
      if (!appearancePop.hidden && !appearancePop.contains(target) && !appearanceBtn.contains(target)) {
        appearancePop.hidden = true;
        updatePopoverAria();
      }
      if (!helpPop.hidden && !helpPop.contains(target) && !helpBtn.contains(target)) {
        helpPop.hidden = true;
        updatePopoverAria();
      }
      if (state.panelOpen && !boostPanel.contains(target) && !boostsBtn.contains(target)) {
        const dirty = closeBoost({ discard: true });
        if (dirty) showToast('Boost changes discarded', 1600);
      }
    }, true);

    document.addEventListener('mousemove', event => {
      if (state.selectedMode) handleSelectionMove(event);
    }, { passive: true });

    document.addEventListener('contextmenu', event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest('input, textarea, [contenteditable="true"]')) return;
      event.preventDefault();
      if (state.glance || state.selectedMode) return;
      const tab = activeTab();
      if (!tab) return;
      closePopovers();
      const isSite = tab.page !== 'start';
      const link = target.closest('.site .js-glance');
      const tabEl = target.closest('.tab');
      const items = [];
      if (tabEl) {
        const id = Number(tabEl.dataset.id);
        const ref = tabById(id);
        const canBoost = Boolean(ref && ref.page !== 'start');
        const run = fn => () => {
          if (state.activeTabId !== id) setActiveTab(id);
          fn();
        };
        items.push({ label: 'Reload tab', icon: 'i-reload', action: run(reloadActive) });
        items.push({ sep: true });
        items.push({ label: 'Boost this site…', icon: 'i-sparkle', disabled: !canBoost, action: run(openBoostForTab.bind(null, id)) });
        items.push({ label: 'Zap an element', icon: 'i-zap', disabled: !canBoost, action: run(() => enterSelection('zap')) });
        items.push({ label: 'Focus on an element', icon: 'i-focus', disabled: !canBoost, action: run(() => enterSelection('focus')) });
        items.push({ sep: true });
        items.push({ label: 'Close tab', icon: 'i-close', key: 'Ctrl W', action: () => closeTab(id) });
      } else if (link) {
        const page = link.dataset.glance;
        if (settings.glanceEnabled) items.push({ label: 'Open in Glance', icon: 'i-glance', key: 'Shift', action: () => openGlance(page, link) });
        items.push({ label: 'Open in new tab', icon: 'i-up-right', action: () => openInNewTab(page) });
        items.push({ label: 'Copy link', icon: 'i-link', action: () => copyPageLink(page) });
        items.push({ sep: true });
        items.push({ label: 'Boost this site…', icon: 'i-sparkle', action: openBoost });
        items.push({ label: 'Zap an element', icon: 'i-zap', action: () => enterSelection('zap') });
        items.push({ label: 'Focus on an element', icon: 'i-focus', action: () => enterSelection('focus') });
      } else if (isSite && target.closest('.site')) {
        items.push({ label: 'Boost this site…', icon: 'i-sparkle', action: openBoost });
        items.push({ label: 'Zap an element', icon: 'i-zap', action: () => enterSelection('zap') });
        items.push({ label: 'Focus on an element', icon: 'i-focus', action: () => enterSelection('focus') });
        items.push({ sep: true });
        items.push({ label: 'Back', icon: 'i-back', disabled: tab.hIndex === 0, action: () => stepHistory(-1) });
        items.push({ label: 'Reload', icon: 'i-reload', key: 'Ctrl R', action: reloadActive });
        items.push({ sep: true });
        items.push({ label: 'Copy page link', icon: 'i-link', action: () => copyPageLink(tab.page) });
      } else {
        if (!isSite) items.push({ label: 'Reload', icon: 'i-reload', action: reloadActive });
        items.push({ label: 'New tab', icon: 'i-plus', key: 'Ctrl T', action: newTab });
        items.push({ sep: true });
        items.push({ label: 'Boost this site…', icon: 'i-sparkle', disabled: !isSite, action: openBoost });
        items.push({ label: 'Appearance…', icon: 'i-sliders', action: openAppearanceFromMenu });
        items.push({ label: 'Tips & shortcuts', icon: 'i-help', action: openHelpFromMenu });
        items.push({ sep: true });
        items.push({ label: 'Reset preview data', icon: 'i-undo', action: resetPreviewData });
      }
      openMenu(event.clientX, event.clientY, items);
    });

    document.addEventListener('keydown', event => {
      const target = event.target instanceof Element ? event.target : null;
      const typing = Boolean(target && target.closest('input, textarea, [contenteditable="true"]'));

      if (event.key === 'Escape') {
        if (!menuEl.hidden) { hideMenu(); event.preventDefault(); return; }
        if (state.glance) { closeGlance(); event.preventDefault(); return; }
        if (!appearancePop.hidden || !helpPop.hidden) { closePopovers(); event.preventDefault(); return; }
        if (state.selectedMode) { cancelSelection({}); event.preventDefault(); return; }
        if (state.panelOpen) {
          const dirty = isDraftDirty();
          closeBoost({ discard: true });
          if (dirty) showToast('Boost changes discarded', 1600);
          event.preventDefault();
          return;
        }
        if ($('#urlEditInput')) { endUrlEdit(); event.preventDefault(); return; }
        if (typing && target && target.id === 'startSearchInput') { target.blur(); return; }
        return;
      }

      if (event.key === 'F1') {
        event.preventDefault();
        openPopover(helpPop, helpBtn);
        return;
      }

      const mod = event.ctrlKey || event.metaKey;
      if (mod && !event.altKey) {
        const key = event.key.toLowerCase();
        if (key === 't') { event.preventDefault(); newTab(); }
        else if (key === 'w') { event.preventDefault(); const tab = activeTab(); if (tab) closeTab(tab.id); }
        else if (key === 'b') { event.preventDefault(); toggleSidebar(); }
        else if (key === 'r') { event.preventDefault(); reloadActive(); }
      }
    });

    window.addEventListener('blur', hideMenu);
    window.addEventListener('resize', () => {
      hideMenu();
      if (state.glance) {
        if (glanceOpenAnim) { try { glanceOpenAnim.cancel(); } catch { /* noop */ } glanceOpenAnim = null; }
        glanceCard.style.opacity = '1';
        glanceActions.style.opacity = '1';
        layoutGlanceTarget();
      }
      if (state.panelOpen) positionBoostPanel();
      if (!appearancePop.hidden) positionAppearancePopover();
      if (!helpPop.hidden) positionHelpPopover();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Bindings                                                            */
  /* ------------------------------------------------------------------ */

  function bindSidebar() {
    $('#sidebarToggle').addEventListener('click', toggleSidebar);
    $('#newTabBtn').addEventListener('click', newTab);

    $$('.essential').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.classList.contains('add')) showToast('Pinning essentials is outside this preview', 1600);
        else showToast(`Essential: ${btn.title}`, 1400);
      });
    });
    $$('.sidebar-foot .aux').forEach(btn => {
      btn.addEventListener('click', () => showToast(`${btn.title} isn't part of this preview`, 1700));
    });
    const profile = $('.profile');
    if (profile) profile.addEventListener('click', () => showToast('Signed in as Mara — local preview profile', 1700));
    const workspace = $('.workspace');
    if (workspace) workspace.addEventListener('click', () => showToast('Workspace: Personal — the only workspace in this preview', 1800));

    appearanceBtn.addEventListener('click', event => {
      event.stopPropagation();
      togglePopover(appearancePop, appearanceBtn);
    });
    helpBtn.addEventListener('click', event => {
      event.stopPropagation();
      togglePopover(helpPop, helpBtn);
    });
    $$('[data-close-pop]').forEach(btn => btn.addEventListener('click', () => closePopovers()));

    $$('#themeMode button').forEach(btn => btn.addEventListener('click', () => {
      settings.themeMode = btn.dataset.mode;
      applyTheme();
      applyAppearanceControls();
      saveSettings();
    }));
    $$('#accentSwatches .swatch').forEach(btn => btn.addEventListener('click', () => {
      settings.accent = btn.dataset.accent;
      applyTheme();
      applyAppearanceControls();
      saveSettings();
    }));
    $('#glanceToggle').addEventListener('change', event => {
      settings.glanceEnabled = event.target.checked;
      saveSettings();
      hideLinkStatus();
      showToast(settings.glanceEnabled ? 'Glance previews turned on' : 'Glance previews turned off', 1700);
    });
  }

  function bindToolbar() {
    backBtn.addEventListener('click', () => stepHistory(-1));
    fwdBtn.addEventListener('click', () => stepHistory(1));
    reloadBtn.addEventListener('click', reloadActive);
    urlbar.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('.urlbar-btn')) return;
      beginUrlEdit();
    });
    $('#downloadBtn').addEventListener('click', () => showToast('No downloads yet', 1500));
    $('#menuBtn').addEventListener('click', event => {
      event.stopPropagation();
      if (!menuEl.hidden) { hideMenu(); return; }
      closePopovers();
      const r = $('#menuBtn').getBoundingClientRect();
      openMenu(r.right - 250, r.bottom + 8, chromeMenuItems());
    });
    $$('.win-btn').forEach(btn => btn.addEventListener('click', () => {
      showToast('Window controls are handled by your desktop — this is a preview', 1800);
    }));
  }

  function bindTabs() {
    tabsEl.addEventListener('click', event => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const tabEl = target.closest('.tab');
      if (!tabEl) return;
      const id = Number(tabEl.dataset.id);
      if (target.closest('.tab-close')) { closeTab(id); return; }
      setActiveTab(id);
    });
    tabsEl.addEventListener('auxclick', event => {
      if (event.button !== 1) return;
      const tabEl = event.target instanceof Element ? event.target.closest('.tab') : null;
      if (tabEl) { event.preventDefault(); closeTab(Number(tabEl.dataset.id)); }
    });
    tabsEl.addEventListener('keydown', event => {
      const tabEl = event.target instanceof Element ? event.target.closest('.tab') : null;
      if (!tabEl) return;
      const id = Number(tabEl.dataset.id);
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setActiveTab(id); }
      else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); closeTab(id); }
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const idx = state.tabs.findIndex(tab => tab.id === id);
        const next = state.tabs[clamp(idx + (event.key === 'ArrowDown' ? 1 : -1), 0, state.tabs.length - 1)];
        if (next) {
          setActiveTab(next.id);
          const el = tabsEl.querySelector(`.tab[data-id="${next.id}"]`);
          if (el) el.focus();
        }
      }
    });
  }

  function bindPage() {
    pageScroll.addEventListener('click', handlePageClickCapture, true);
    pageScroll.addEventListener('mousedown', event => {
      if (state.selectedMode) event.preventDefault();
    });
    pageScroll.addEventListener('click', event => {
      if (state.selectedMode) return;
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target && target.closest('.site .js-glance');
      if (!anchor) return;
      event.preventDefault();
      handleGlanceLinkClick(anchor, event);
    });
    pageScroll.addEventListener('mouseover', event => {
      if (state.selectedMode || state.glance) return;
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target && target.closest('.site .js-glance');
      if (anchor) showLinkStatus(anchor);
    });
    pageScroll.addEventListener('mouseout', event => {
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target && target.closest('.site .js-glance');
      if (!anchor) return;
      if (event.relatedTarget instanceof Node && anchor.contains(event.relatedTarget)) return;
      hideLinkStatus();
    });
    pageScroll.addEventListener('scroll', hideLinkStatus, { passive: true });

    const startForm = $('#startSearch');
    startForm.addEventListener('submit', event => {
      event.preventDefault();
      const query = startSearchInput.value.trim();
      if (!query) { startSearchInput.focus(); return; }
      const page = resolveTypedAddress(query);
      if (page) { navigateActive(page, { push: true }); return; }
      showToast("This preview can't browse the web — open the story below to explore", 2200);
      startSearchInput.select();
    });
    startSearchInput.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.stopPropagation(); startSearchInput.blur(); }
    });
    $('#continueReading').addEventListener('click', () => navigateActive('quiet', { push: true }));
  }

  function bindZapBar() {
    modeZap.addEventListener('click', () => setSelectionMode('zap'));
    modeFocus.addEventListener('click', () => setSelectionMode('focus'));
    zapDone.addEventListener('click', finishSelection);
    zapChips.addEventListener('click', event => {
      const btn = event.target instanceof Element ? event.target.closest('button[data-kind]') : null;
      if (!btn || !state.selectedMode || !state.draft) return;
      const kind = btn.dataset.kind;
      const index = Number(btn.dataset.index);
      if (kind !== 'zap' && kind !== 'focus') return;
      if (!Number.isInteger(index) || index < 0 || index >= state.draft[kind].length) return;
      state.draft[kind].splice(index, 1);
      clearHover();
      applyDomEffects(activeSite(), state.draft);
      updateZapBar();
    });
  }

  function bindGlance() {
    glanceClose.addEventListener('click', () => closeGlance());
    glanceBackdrop.addEventListener('click', () => closeGlance());
    glanceOpen.addEventListener('click', () => {
      const g = state.glance;
      if (!g) return;
      const page = g.page;
      closeGlance({ immediate: true, restoreFocus: false });
      openInNewTab(page);
    });
    glanceCopy.addEventListener('click', () => {
      if (state.glance) copyPageLink(state.glance.page);
    });
    glancePreview.addEventListener('click', event => {
      if (event.target instanceof Element && event.target.closest('a')) event.preventDefault();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Init                                                                */
  /* ------------------------------------------------------------------ */

  function init() {
    app.classList.toggle('collapsed', settings.sidebarCollapsed);
    appearanceBtn.setAttribute('aria-haspopup', 'true');
    appearanceBtn.setAttribute('aria-controls', 'appearancePop');
    helpBtn.setAttribute('aria-haspopup', 'true');
    helpBtn.setAttribute('aria-controls', 'helpPop');
    boostsBtn.setAttribute('aria-haspopup', 'true');
    boostsBtn.setAttribute('aria-controls', 'boostPanel');

    applyTheme();
    applyAppearanceControls();
    updateSidebarToggle();

    bindSidebar();
    bindToolbar();
    bindTabs();
    bindBoostPanel();
    bindPage();
    bindZapBar();
    bindGlance();
    bindGlobalPointerAndKeys();

    createTab('quiet', { activate: false });
    createTab('field', { activate: false });
    createTab('start', { activate: false });
    setActiveTab(state.tabs[0].id);
  }

  init();
})();
