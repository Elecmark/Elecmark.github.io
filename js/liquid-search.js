// Seamless Dynamic-Island Liquid Glass Search UI
// Powered by React Bits <GlassGroup merge={22}> + <GlassSurface /> WebGL2 engine:
// - Expanding top Liquid Glass search pill seamlessly melts & unfolds into a Liquid Glass results panel
// - Live search against Hexo search.xml with highlighted snippets, hot topic chips, recent posts,
//   full keyboard navigation (Ctrl/Cmd+K, /, ↑/↓, Enter, Esc), and smooth Swup SPA navigation.
(function () {
  if (window.__EM_LIQUID_SEARCH_INIT__) return;
  window.__EM_LIQUID_SEARCH_INIT__ = true;

  let indexPromise = null;
  let cachedDocs = null;
  let isOpen = false;
  let activeIdx = -1;
  let barGlass = null;
  let panelGlass = null;
  let closeTimer = 0;
  let debounceTimer = 0;
  let lastTrigger = null;

  let overlay, dock, bar, input, countBadge, clearBtn, closeBtn, iconEl, panel, bodyEl;

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function extractDateFromUrl(url) {
    const m = String(url || '').match(/\/(\d{4})\/(\d{2})\/(\d{2})\//);
    return m ? `${m[1]}.${m[2]}.${m[3]}` : '';
  }

  function getSearchPath() {
    const root = (window.config && window.config.root) || '/';
    const p = (window.config && window.config.path) || 'search.xml';
    return (root.endsWith('/') ? root : root + '/') + p.replace(/^\/+/, '');
  }

  function fetchSearchIndex() {
    if (cachedDocs) return Promise.resolve(cachedDocs);
    if (indexPromise) return indexPromise;
    const url = getSearchPath();
    const isJson = url.toLowerCase().endsWith('.json');
    indexPromise = fetch(url)
      .then(res => {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      })
      .then(text => {
        let entries;
        if (isJson) {
          entries = JSON.parse(text);
        } else {
          const xml = new DOMParser().parseFromString(text, 'text/xml');
          entries = [...xml.querySelectorAll('entry')].map(el => {
            const tags = [...el.querySelectorAll('tags > tag')].map(t => t.textContent.trim()).filter(Boolean);
            const cats = [...el.querySelectorAll('categories > category')].map(c => c.textContent.trim()).filter(Boolean);
            return {
              title: (el.querySelector('title')?.textContent || '').trim(),
              url: (el.querySelector('url')?.textContent || '').trim(),
              content: (el.querySelector('content')?.textContent || '').trim(),
              tags,
              cats
            };
          });
        }
        cachedDocs = entries
          .filter(d => d && d.title)
          .map(d => {
            const cleanContent = (d.content || '')
              .replace(/<script[\s\S]*?<\/script>/gi, ' ')
              .replace(/<style[\s\S]*?<\/style>/gi, ' ')
              .replace(/<[^>]+>/g, ' ')
              .replace(/&nbsp;/g, ' ')
              .replace(/\s+/g, ' ')
              .trim();
            const normUrl = decodeURIComponent(d.url || '/').replace(/\/{2,}/g, '/');
            return {
              title: d.title,
              url: normUrl,
              date: extractDateFromUrl(normUrl),
              content: cleanContent,
              tags: d.tags || [],
              cats: d.cats || [],
              titleLc: d.title.toLowerCase(),
              contentLc: cleanContent.toLowerCase(),
              metaLc: [...(d.tags || []), ...(d.cats || [])].join(' ').toLowerCase()
            };
          })
          .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        return cachedDocs;
      })
      .catch(err => {
        indexPromise = null;
        throw err;
      });
    return indexPromise;
  }

  function highlightText(text, terms) {
    if (!terms.length || !text) return escapeHtml(text);
    const escaped = terms
      .filter(Boolean)
      .sort((a, b) => b.length - a.length)
      .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!escaped.length) return escapeHtml(text);
    const re = new RegExp(`(${escaped.join('|')})`, 'gi');
    const parts = text.split(re);
    let out = '';
    for (let i = 0; i < parts.length; i++) {
      if (i % 2 === 1) out += `<mark class="em-lgs-mark">${escapeHtml(parts[i])}</mark>`;
      else out += escapeHtml(parts[i]);
    }
    return out;
  }

  function buildSnippet(doc, terms) {
    const c = doc.content;
    if (!c) return '';
    let firstPos = -1;
    for (const t of terms) {
      const idx = doc.contentLc.indexOf(t);
      if (idx !== -1 && (firstPos === -1 || idx < firstPos)) firstPos = idx;
    }
    if (firstPos === -1) {
      return escapeHtml(c.slice(0, 96)) + (c.length > 96 ? '…' : '');
    }
    const start = Math.max(0, firstPos - 26);
    const end = Math.min(c.length, firstPos + 88);
    const prefix = start > 0 ? '…' : '';
    const suffix = end < c.length ? '…' : '';
    return prefix + highlightText(c.slice(start, end), terms) + suffix;
  }

  function computeHotKeywords(docs) {
    // Pick concise real topics guaranteed to match posts in this blog
    const candidates = ['UE5', 'GAS', 'Unity', 'Shader', 'AI', 'C++', '算法', '蓝桥杯', '游戏', '图像处理'];
    const found = [];
    for (const kw of candidates) {
      const lc = kw.toLowerCase();
      if (docs.some(d => d.titleLc.includes(lc) || d.metaLc.includes(lc) || d.contentLc.includes(lc))) {
        found.push(kw);
      }
      if (found.length >= 7) break;
    }
    return found.length ? found : ['UE5', 'Unity', 'Shader', '游戏'];
  }

  function buildDom() {
    if (document.getElementById('em-lg-search')) {
      overlay = document.getElementById('em-lg-search');
      dock = document.getElementById('em-lgs-dock');
      bar = document.getElementById('em-lgs-bar');
      input = document.getElementById('em-lgs-input');
      countBadge = document.getElementById('em-lgs-count');
      clearBtn = document.getElementById('em-lgs-clear');
      closeBtn = document.getElementById('em-lgs-close');
      iconEl = document.getElementById('em-lgs-icon');
      panel = document.getElementById('em-lgs-panel');
      bodyEl = document.getElementById('em-lgs-body');
      return;
    }

    overlay = document.createElement('div');
    overlay.id = 'em-lg-search';
    overlay.className = 'em-lgs-overlay';
    overlay.setAttribute('aria-hidden', 'true');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', '站内 Liquid Glass 搜索');

    overlay.innerHTML = `
      <div class="em-lgs-backdrop" data-lgs-close="1"></div>
      <div class="em-lgs-dock" id="em-lgs-dock">
        <div class="em-lgs-bar" id="em-lgs-bar">
          <span class="em-lgs-icon" id="em-lgs-icon" aria-hidden="true">
            <i class="fa-solid fa-magnifying-glass"></i>
          </span>
          <input
            type="search"
            id="em-lgs-input"
            class="em-lgs-input"
            placeholder="搜索文章标题、技术栈、关键词…"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            aria-label="搜索文章"
          />
          <span class="em-lgs-count" id="em-lgs-count" hidden></span>
          <button type="button" class="em-lgs-clear" id="em-lgs-clear" aria-label="清空输入" hidden>
            <i class="fa-solid fa-circle-xmark"></i>
          </button>
          <kbd class="em-lgs-kbd" aria-hidden="true">ESC</kbd>
          <button type="button" class="em-lgs-close" id="em-lgs-close" aria-label="关闭搜索">
            <i class="fa-solid fa-xmark"></i>
          </button>
        </div>
        <div class="em-lgs-panel" id="em-lgs-panel">
          <div class="em-lgs-panel-clip">
            <div class="em-lgs-body" id="em-lgs-body"></div>
            <div class="em-lgs-footer">
              <span class="em-lgs-hints">
                <kbd>↑</kbd><kbd>↓</kbd> 切换
                <span class="em-lgs-dot">·</span>
                <kbd>↵</kbd> 打开
                <span class="em-lgs-dot">·</span>
                <kbd>ESC</kbd> 收起
              </span>
              <span class="em-lgs-brand">LIQUID GLASS SEARCH</span>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    dock = document.getElementById('em-lgs-dock');
    bar = document.getElementById('em-lgs-bar');
    input = document.getElementById('em-lgs-input');
    countBadge = document.getElementById('em-lgs-count');
    clearBtn = document.getElementById('em-lgs-clear');
    closeBtn = document.getElementById('em-lgs-close');
    iconEl = document.getElementById('em-lgs-icon');
    panel = document.getElementById('em-lgs-panel');
    bodyEl = document.getElementById('em-lgs-body');

    // Close on backdrop or close button
    overlay.addEventListener('click', ev => {
      if (ev.target && ev.target.closest && ev.target.closest('[data-lgs-close="1"]')) {
        closeSearch();
      }
    });
    closeBtn.addEventListener('click', closeSearch);
    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.hidden = true;
      renderResults('');
      input.focus({ preventScroll: true });
    });

    // Live input with crisp debounce
    input.addEventListener('input', ev => {
      clearBtn.hidden = !input.value.length;
      if (ev.isComposing) return;
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => renderResults(input.value), 55);
    });
    input.addEventListener('compositionend', () => {
      clearBtn.hidden = !input.value.length;
      renderResults(input.value);
    });

    // Delegate clicks on hot topic chips and result items
    bodyEl.addEventListener('click', ev => {
      const chip = ev.target && ev.target.closest ? ev.target.closest('[data-lgs-chip]') : null;
      if (chip) {
        const kw = chip.getAttribute('data-lgs-chip') || '';
        input.value = kw;
        clearBtn.hidden = !kw.length;
        renderResults(kw);
        input.focus({ preventScroll: true });
        return;
      }
      const link = ev.target && ev.target.closest ? ev.target.closest('a.em-lgs-item') : null;
      if (link) {
        ev.preventDefault();
        navigateTo(link.getAttribute('href'));
      }
    });

    // Keyboard navigation inside search
    overlay.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        closeSearch();
        return;
      }
      const items = [...bodyEl.querySelectorAll('a.em-lgs-item')];
      if (!items.length) return;
      if (ev.key === 'ArrowDown') {
        ev.preventDefault();
        setActiveIndex((activeIdx + 1) % items.length, items);
      } else if (ev.key === 'ArrowUp') {
        ev.preventDefault();
        setActiveIndex((activeIdx - 1 + items.length) % items.length, items);
      } else if (ev.key === 'Enter' && activeIdx >= 0 && items[activeIdx]) {
        ev.preventDefault();
        navigateTo(items[activeIdx].getAttribute('href'));
      }
    });
  }

  function setActiveIndex(idx, items) {
    const list = items || [...bodyEl.querySelectorAll('a.em-lgs-item')];
    activeIdx = idx;
    list.forEach((el, i) => {
      const on = i === activeIdx;
      el.classList.toggle('is-active', on);
      if (on) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function navigateTo(url) {
    if (!url) return;
    closeSearch();
    if (window.swup && typeof window.swup.navigate === 'function') {
      try {
        window.swup.navigate(url);
        return;
      } catch (_) {}
    }
    window.location.href = url;
  }

  function wakeGlass(ms = 550) {
    if (window.EMGlassSurface) window.EMGlassSurface.wake(ms);
  }

  function renderLoading() {
    iconEl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
    countBadge.hidden = true;
    bodyEl.innerHTML = `
      <div class="em-lgs-empty">
        <div class="em-lgs-empty-icon"><i class="fa-solid fa-spinner fa-spin"></i></div>
        <div class="em-lgs-empty-title">正在建立全站检索索引…</div>
      </div>
    `;
    wakeGlass(500);
  }

  function renderDiscover(docs) {
    activeIdx = -1;
    countBadge.hidden = false;
    countBadge.textContent = `${docs.length} 篇文章`;
    const hot = computeHotKeywords(docs);
    const recent = docs.slice(0, 5);

    const chipsHtml = hot
      .map(kw => `<button type="button" class="em-lgs-chip" data-lgs-chip="${escapeHtml(kw)}"># ${escapeHtml(kw)}</button>`)
      .join('');

    const recentHtml = recent
      .map(
        (d, i) => `
        <a class="em-lgs-item" href="${escapeHtml(d.url)}" data-idx="${i}">
          <div class="em-lgs-item-top">
            <span class="em-lgs-item-title">${escapeHtml(d.title)}</span>
            ${d.date ? `<span class="em-lgs-item-date">${escapeHtml(d.date)}</span>` : ''}
          </div>
          ${d.content ? `<p class="em-lgs-item-snippet">${escapeHtml(d.content.slice(0, 80))}…</p>` : ''}
        </a>`
      )
      .join('');

    bodyEl.innerHTML = `
      <div class="em-lgs-section">
        <div class="em-lgs-sec-label">热门关键词 · QUICK TOPICS</div>
        <div class="em-lgs-chips">${chipsHtml}</div>
      </div>
      <div class="em-lgs-section">
        <div class="em-lgs-sec-label">最新归档 · RECENT POSTS</div>
        <div class="em-lgs-list">${recentHtml}</div>
      </div>
    `;
    wakeGlass(650);
  }

  function renderResults(rawQuery) {
    if (!cachedDocs) {
      renderLoading();
      return;
    }
    iconEl.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i>';
    const query = String(rawQuery || '').trim();
    if (!query) {
      renderDiscover(cachedDocs);
      return;
    }

    const qLc = query.toLowerCase();
    const terms = [...new Set(qLc.split(/[\s,，/]+/).filter(Boolean))];
    if (terms.length > 1) terms.push(qLc);

    const hits = [];
    for (const doc of cachedDocs) {
      let score = 0;
      let matchedTerms = 0;
      for (const t of terms) {
        const inTitle = doc.titleLc.includes(t);
        const inMeta = doc.metaLc.includes(t);
        const inBody = doc.contentLc.includes(t);
        if (inTitle || inMeta || inBody) {
          matchedTerms++;
          if (inTitle) score += t === qLc ? 24 : 12;
          if (inMeta) score += 7;
          if (inBody) score += t === qLc ? 6 : 3;
        }
      }
      if (score > 0) {
        hits.push({ doc, score: score + matchedTerms * 5 });
      }
    }

    hits.sort((a, b) => b.score - a.score || (b.doc.date || '').localeCompare(a.doc.date || ''));
    countBadge.hidden = false;
    countBadge.textContent = hits.length ? `${hits.length} 条匹配` : '0 条匹配';

    if (!hits.length) {
      activeIdx = -1;
      const hot = computeHotKeywords(cachedDocs);
      bodyEl.innerHTML = `
        <div class="em-lgs-empty">
          <div class="em-lgs-empty-icon"><i class="fa-regular fa-compass"></i></div>
          <div class="em-lgs-empty-title">未找到与「${escapeHtml(query)}」相关的文章</div>
          <div class="em-lgs-empty-sub">试试下方热门关键词或换一个更短的词</div>
          <div class="em-lgs-chips em-lgs-chips-center">
            ${hot.map(kw => `<button type="button" class="em-lgs-chip" data-lgs-chip="${escapeHtml(kw)}"># ${escapeHtml(kw)}</button>`).join('')}
          </div>
        </div>
      `;
      wakeGlass(650);
      return;
    }

    const listHtml = hits
      .slice(0, 24)
      .map(({ doc }, i) => {
        const titleHtml = highlightText(doc.title, terms);
        const snippetHtml = buildSnippet(doc, terms);
        const tagBadges = [...doc.cats.slice(0, 1), ...doc.tags.slice(0, 2)]
          .map(t => `<span class="em-lgs-tag">${escapeHtml(t)}</span>`)
          .join('');
        return `
          <a class="em-lgs-item${i === 0 ? ' is-active' : ''}" href="${escapeHtml(doc.url)}" data-idx="${i}">
            <div class="em-lgs-item-top">
              <span class="em-lgs-item-title">${titleHtml}</span>
              ${doc.date ? `<span class="em-lgs-item-date">${escapeHtml(doc.date)}</span>` : ''}
            </div>
            ${snippetHtml ? `<p class="em-lgs-item-snippet">${snippetHtml}</p>` : ''}
            ${tagBadges ? `<div class="em-lgs-tags">${tagBadges}</div>` : ''}
          </a>
        `;
      })
      .join('');

    activeIdx = 0;
    bodyEl.innerHTML = `<div class="em-lgs-list">${listHtml}</div>`;
    bodyEl.scrollTop = 0;
    wakeGlass(650);
  }

  function isLiteDevice() {
    return !!(window.matchMedia && window.matchMedia('(max-width: 768px), (pointer: coarse)').matches);
  }

  function mountSearchGlass() {
    if (!bar || !panel) return;
    if (isLiteDevice()) {
      bar.setAttribute('data-glass-lite', 'shell');
      panel.setAttribute('data-glass-lite', 'panel');
      return;
    }
    const gs = window.EMGlassSurface;
    if (!gs) return;
    if (!barGlass) {
      barGlass = gs.mountSurface(bar, {
        look: {
          refraction: 1.04,
          depth: 20,
          zoom: 1.0,
          dispersion: 0.12,
          frost: 14,
          saturation: 1.12,
          brightness: 1.0,
          shine: 1.2,
          lightAngle: 315,
          shadow: 0.58,
          followPointer: true
        },
        piece: {
          borderRadius: 9999,
          tint: 'auto',
          tintOpacity: 0.62,
          elasticity: 0.35,
          interactive: false,
          adaptive: false,
          wrapContent: false
        }
      });
    }
    if (!panelGlass) {
      panelGlass = gs.mountSurface(panel, {
        look: {
          refraction: 1.0,
          depth: 22,
          zoom: 1.0,
          dispersion: 0.12,
          frost: 14,
          saturation: 1.12,
          brightness: 1.0,
          shine: 1.16,
          lightAngle: 315,
          shadow: 0.62,
          followPointer: true
        },
        piece: {
          borderRadius: 28,
          tint: 'auto',
          tintOpacity: 0.70,
          elasticity: 0,
          interactive: false,
          adaptive: false,
          wrapContent: false
        }
      });
    }
    gs.wake(850);
  }

  function unmountSearchGlass() {
    if (barGlass) {
      barGlass.destroy();
      barGlass = null;
    }
    if (panelGlass) {
      panelGlass.destroy();
      panelGlass = null;
    }
  }

  function openSearch(triggerEl) {
    buildDom();
    clearTimeout(closeTimer);
    if (isOpen) {
      input.focus({ preventScroll: true });
      return;
    }
    lastTrigger = triggerEl || document.activeElement;
    isOpen = true;

    // Close 3-bar navbar popover if open
    document.body.classList.remove('navbar-drawer-show');
    // Ensure legacy Redefine popup never shows
    const legacy = document.querySelector('.search-pop-overlay');
    if (legacy) legacy.classList.remove('active');

    overlay.setAttribute('aria-hidden', 'false');
    overlay.classList.add('is-mounted');
    document.body.classList.add('em-search-open');

    // Mount unified Liquid Glass Group (Search Pill + Results Panel melt seamlessly!)
    mountSearchGlass();

    // Next frame trigger smooth horizontal bar + vertical panel expansion
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      wakeGlass(900);
      input.focus({ preventScroll: true });
    });

    if (cachedDocs) {
      renderResults(input.value);
    } else {
      renderLoading();
      fetchSearchIndex()
        .then(() => {
          if (isOpen) renderResults(input.value);
        })
        .catch(() => {
          iconEl.innerHTML = '<i class="fa-solid fa-triangle-exclamation"></i>';
          bodyEl.innerHTML = `
            <div class="em-lgs-empty">
              <div class="em-lgs-empty-title">检索索引加载失败</div>
              <div class="em-lgs-empty-sub">请稍后重试或刷新页面</div>
            </div>
          `;
        });
    }
  }

  function closeSearch() {
    if (!isOpen || !overlay) return;
    isOpen = false;
    overlay.classList.remove('is-open');
    document.body.classList.remove('em-search-open');
    overlay.setAttribute('aria-hidden', 'true');
    wakeGlass(450);

    clearTimeout(closeTimer);
    closeTimer = setTimeout(() => {
      if (!isOpen) {
        overlay.classList.remove('is-mounted');
        unmountSearchGlass();
      }
    }, 360);

    if (lastTrigger && lastTrigger.isConnected && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus({ preventScroll: true });
    }
  }

  // Intercept ALL .search-popup-trigger clicks in capture phase so legacy Redefine modal never fires
  document.addEventListener(
    'click',
    ev => {
      const trigger = ev.target && ev.target.closest ? ev.target.closest('.search-popup-trigger') : null;
      if (!trigger) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      openSearch(trigger);
    },
    true
  );

  // Global keyboard shortcuts: Cmd/Ctrl + K or "/" opens seamless Liquid Glass Search
  document.addEventListener('keydown', ev => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k') {
      ev.preventDefault();
      if (isOpen) closeSearch();
      else openSearch(null);
      return;
    }
    if (ev.key === '/' && !isOpen && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const tag = (ev.target && ev.target.tagName) || '';
      const editable = ev.target && ev.target.isContentEditable;
      if (!/INPUT|TEXTAREA|SELECT/.test(tag) && !editable) {
        ev.preventDefault();
        openSearch(null);
      }
    }
  });

  // Expose public handle for external scripts
  window.EMLiquidSearch = {
    open: openSearch,
    close: closeSearch,
    isOpen: () => isOpen
  };

  // Warm cache quietly when idle if theme preload is enabled
  function maybePreload() {
    if (window.theme && window.theme.navbar && window.theme.navbar.search && window.theme.navbar.search.preload) {
      const run = () => fetchSearchIndex().catch(() => {});
      if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 2500 });
      else setTimeout(run, 1200);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', maybePreload);
  else maybePreload();
})();
