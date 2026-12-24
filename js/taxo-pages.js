(function () {
  'use strict';

  // Clean up any previous Swup mount synchronously before booting
  if (typeof window.__EM_TAXO_CLEANUP__ === 'function') {
    try {
      window.__EM_TAXO_CLEANUP__();
    } catch (_) {}
  }

  const root = document.getElementById('em-cats-page') || document.getElementById('em-tags-page');
  if (!root) return;

  const mode = root.dataset.txMode;
  const dataUrl = root.dataset.source || '/assets/taxo-data.json';
  const stage = document.getElementById('em-tx-stage');
  const statPill = document.getElementById('em-tx-stat');
  if (!stage) return;

  const bootId = (window.__EM_TAXO_BOOT_ID__ || 0) + 1;
  window.__EM_TAXO_BOOT_ID__ = bootId;

  const cleanups = [];
  window.__EM_TAXO_CLEANUP__ = function () {
    while (cleanups.length) {
      const fn = cleanups.pop();
      try {
        fn();
      } catch (_) {}
    }
  };

  // Self-contained loader controller so /tags/ and /categories/ NEVER stall at 0%
  // even if the user entered via Swup from an older cached homepage!
  const activeLoaders = Array.from(document.querySelectorAll('.em-page-loader[data-em-auto-loader="1"]'));
  function setLoaderPct(el, pct) {
    const p = Math.max(0, Math.min(100, Math.round(pct)));
    if (typeof window.__EM_SET_LOADER_PROGRESS__ === 'function') {
      window.__EM_SET_LOADER_PROGRESS__(el, p);
      return;
    }
    el.style.setProperty('--p', p + '%');
    const rect = el.querySelector('.em-wm-clip-rect');
    if (rect) rect.setAttribute('width', (p >= 100 ? 920 : (52 + (816 * p) / 100)).toFixed(1));
    const pctEl = el.querySelector('[data-ul-pct]');
    if (pctEl) pctEl.textContent = p + '%';
  }
  function dismissAllLoaders() {
    document.querySelectorAll('.em-page-loader[data-em-auto-loader="1"]').forEach((el) => {
      setLoaderPct(el, 100);
      el.classList.add('is-done');
      setTimeout(() => {
        if (el.isConnected) el.remove();
      }, 520);
    });
  }
  activeLoaders.forEach((el) => {
    if (el.classList.contains('is-fixed') && el.parentNode !== document.body && document.body) {
      document.body.appendChild(el);
    }
    // Drive smooth monochrome fill immediately if global auto-loader didn't start it
    if (el.dataset.emStarted !== '1') {
      el.dataset.emStarted = '1';
      let cur = 12;
      setLoaderPct(el, cur);
      const t0 = performance.now();
      function step(now) {
        if (!el.isConnected || el.classList.contains('is-done')) return;
        const k = Math.min(1, (now - t0) / 360);
        cur = Math.max(cur, Math.round(12 + 76 * (1 - Math.pow(1 - k, 3))));
        setLoaderPct(el, cur);
        if (k < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
  });
  const loaderFailsafe = setTimeout(dismissAllLoaders, 1100);
  cleanups.push(() => {
    clearTimeout(loaderFailsafe);
    dismissAllLoaders();
  });

  function esc(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function flattenCatTree(nodeRoot) {
    const out = [];
    function walk(node, depth) {
      out.push({ node, depth });
      if (node.children && node.children.length) {
        for (const ch of node.children) walk(ch, depth + 1);
      }
    }
    walk(nodeRoot, 0);
    return out;
  }

  function renderPostCards(posts) {
    if (!posts || !posts.length) {
      return '<div class="em-tx-loading" style="padding:28px 0">暂无匹配文章</div>';
    }
    return `<div class="em-tx-post-grid">${posts
      .map((p) => {
        const thumb = p.image
          ? `<img src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy" decoding="async">`
          : `<span class="em-tx-post-empty">ELECMARK</span>`;
        const tags = (p.tags || [])
          .slice(0, 3)
          .map((t) => `<span class="em-tx-mini-tag">#${esc(t)}</span>`)
          .join('');
        return `<a class="em-tx-post-card" href="${esc(p.url)}">
          <div class="em-tx-post-thumb">${thumb}</div>
          <div class="em-tx-post-body">
            <span class="em-tx-post-date">${esc(p.date)}</span>
            <h3 class="em-tx-post-title">${esc(p.title)}</h3>
            <div class="em-tx-post-tags">${tags}</div>
          </div>
        </a>`;
      })
      .join('')}</div>`;
  }

  // =========================================================================
  // /categories/ — C1 Interactive 3D Folders + Expandable Tree
  // =========================================================================
  function mountCategories(data) {
    const roots = data.categories || [];
    let openRootIdx = 0;
    let activeNode = roots[0] || null;

    stage.innerHTML = `
      <div class="em-c1-folders" id="em-c1-folders" data-glass-ignore="subtree"></div>
      <div class="em-tx-drawer" id="em-c1-drawer"></div>
    `;

    const foldersEl = document.getElementById('em-c1-folders');
    const drawerEl = document.getElementById('em-c1-drawer');

    function drawFolders() {
      foldersEl.innerHTML = roots
        .map((rNode, idx) => {
          const papers = (rNode.posts || []).slice(0, 3);
          const sheetsHtml = [0, 1, 2]
            .map((i) => {
              const p = papers[i];
              if (!p) {
                return `<div class="em-c1-paper" data-i="${i}"><div class="em-c1-paper-fallback">ARCHIVE</div><div class="em-c1-paper-cap">${esc(rNode.name)}</div></div>`;
              }
              const media = p.image
                ? `<img class="em-c1-paper-img" src="${esc(p.image)}" alt="" loading="lazy" decoding="async">`
                : `<div class="em-c1-paper-fallback">${esc(p.date)}</div>`;
              return `<div class="em-c1-paper" data-i="${i}">${media}<div class="em-c1-paper-cap">${esc(p.title)}</div></div>`;
            })
            .join('');

          const subCount = (rNode.children || []).length;
          return `<article class="em-c1-card${idx === openRootIdx ? ' is-open' : ''}" data-idx="${idx}" tabindex="0" role="button">
            <div class="em-c1-stage">
              <div class="em-c1-back"></div>
              <div class="em-c1-papers">${sheetsHtml}</div>
              <div class="em-c1-front">
                <span class="em-c1-idx">FOLDER · ${pad2(idx + 1)}</span>
                <div class="em-c1-front-foot">
                  <span class="em-c1-name">${esc(rNode.name)}</span>
                  <span class="em-c1-num">${pad2(rNode.count)}</span>
                </div>
              </div>
            </div>
            <div class="em-c1-sub">${subCount} 子类 · ${rNode.count} 篇</div>
          </article>`;
        })
        .join('');

      foldersEl.querySelectorAll('.em-c1-card').forEach((card) => {
        const idx = Number(card.dataset.idx);
        card.addEventListener('pointermove', (e) => {
          const r = card.getBoundingClientRect();
          const mx = ((e.clientX - r.left) / r.width - 0.5) * 18;
          const my = ((e.clientY - r.top) / r.height - 0.5) * 12;
          card.style.setProperty('--mx', mx.toFixed(1) + 'px');
          card.style.setProperty('--my', my.toFixed(1) + 'px');
        });
        card.addEventListener('pointerleave', () => {
          card.style.setProperty('--mx', '0px');
          card.style.setProperty('--my', '0px');
        });
        const activate = () => {
          openRootIdx = idx;
          activeNode = roots[idx];
          foldersEl.querySelectorAll('.em-c1-card').forEach((el, i) => {
            el.classList.toggle('is-open', i === openRootIdx);
          });
          drawDrawer();
        };
        card.addEventListener('click', activate);
        card.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            activate();
          }
        });
      });
    }

    function drawDrawer() {
      const rNode = roots[openRootIdx];
      if (!rNode) return;
      const flat = flattenCatTree(rNode);
      const shown = activeNode || rNode;

      // Build clear breadcrumb path (e.g. 本科项目 / 软件工程 / 云去噪)
      let crumbParts = [rNode.name];
      if (shown.id !== rNode.id) {
        const parentLv2 = (rNode.children || []).find(
          (ch) => ch.id === shown.id || (ch.children || []).some((g) => g.id === shown.id)
        );
        if (parentLv2 && parentLv2.id !== shown.id) {
          crumbParts.push(parentLv2.name, shown.name);
        } else {
          crumbParts.push(shown.name);
        }
      }

      // Render clear grouped hierarchy:
      // Standalone Lv2 pills stay crisp; Lv2 with Lv3 children are physically joined inside a single rounded cluster:
      // [ 软件工程 6 › 云去噪 6 ] so parent-child ownership NEVER breaks across wrapped lines!
      const allBtn = `<button type="button" class="em-tx-btn-pill${shown.id === rNode.id ? ' is-active' : ''}" data-cat-id="${esc(rNode.id)}">全部 <span class="em-c1-cnt">${rNode.count}</span></button>`;

      const branchesHtml = (rNode.children || [])
        .map((lv2) => {
          const lv3List = lv2.children || [];
          const lv2Active = shown.id === lv2.id;
          if (!lv3List.length) {
            return `<button type="button" class="em-tx-btn-pill${lv2Active ? ' is-active' : ''}" data-cat-id="${esc(lv2.id)}">${esc(lv2.name)} <span class="em-c1-cnt">${lv2.count}</span></button>`;
          }
          const anyChildActive = lv3List.some((g) => shown.id === g.id);
          const childrenHtml = lv3List
            .map(
              (lv3) =>
                `<span class="em-c1-sep" aria-hidden="true">›</span><button type="button" class="em-c1-sub-pill${shown.id === lv3.id ? ' is-active' : ''}" data-cat-id="${esc(lv3.id)}">${esc(lv3.name)} <span class="em-c1-cnt">${lv3.count}</span></button>`
            )
            .join('');
          return `<div class="em-c1-cluster${lv2Active || anyChildActive ? ' has-active' : ''}">
            <button type="button" class="em-c1-parent-pill${lv2Active ? ' is-active' : ''}" data-cat-id="${esc(lv2.id)}">${esc(lv2.name)} <span class="em-c1-cnt">${lv2.count}</span></button>${childrenHtml}
          </div>`;
        })
        .join('');

      drawerEl.innerHTML = `
        <div class="em-tx-drawer-top">
          <h2 class="em-tx-drawer-title">${crumbParts.map((s) => esc(s)).join(' <span class="em-c1-crumb-sep">/</span> ')}</h2>
          <a class="em-tx-btn-pill" href="${esc(shown.url)}">查看分类归档 ↗</a>
        </div>
        <div class="em-c1-chips">${allBtn}${branchesHtml}</div>
        ${renderPostCards(shown.posts || [])}
      `;

      drawerEl.querySelectorAll('[data-cat-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = flat.find((f) => f.node.id === btn.dataset.catId);
          if (found) {
            activeNode = found.node;
            drawDrawer();
          }
        });
      });
    }

    drawFolders();
    drawDrawer();
  }

  // =========================================================================
  // /tags/ — T1 2D Rigid-Body Physics Tag Pit + One-Click Grid Toggle
  // =========================================================================
  function mountTags(data) {
    const tags = data.tags || [];
    let viewMode = 'physics';
    let query = '';
    let selectedTag = tags[0] || null;
    let rafId = 0;
    let disposed = false;

    stage.innerHTML = `
      <div class="em-t1-toolbar">
        <div class="em-t1-actions">
          <div class="em-t1-seg" role="tablist">
            <button type="button" class="is-active" data-view="physics">物理池</button>
            <button type="button" data-view="grid">整齐网格</button>
          </div>
          <button type="button" class="em-tx-btn-pill" id="em-t1-drop">重新掉落 ↻</button>
          <button type="button" class="em-tx-btn-pill" id="em-t1-shake">摇一摇 ✦</button>
        </div>
        <input type="search" class="em-tx-search" id="em-t1-search" placeholder="筛选 ${tags.length} 个标签…">
      </div>
      <div class="em-t1-arena" id="em-t1-arena" data-glass-ignore="subtree">
        <div class="em-t1-bg-txt" aria-hidden="true">TAGS</div>
      </div>
      <div class="em-t1-grid" id="em-t1-grid"></div>
      <section class="em-tx-drawer em-t1-preview" id="em-t1-preview"></section>
    `;

    const arena = document.getElementById('em-t1-arena');
    const gridEl = document.getElementById('em-t1-grid');
    const previewEl = document.getElementById('em-t1-preview');
    const searchEl = document.getElementById('em-t1-search');
    const maxCnt = Math.max(1, ...tags.map((t) => t.count));

    const bodies = [];
    const getArenaW = () => arena.clientWidth || Math.max(280, (window.innerWidth || 390) - 28);
    const getArenaH = () => arena.clientHeight || 480;
    let W = getArenaW();
    let H = getArenaH();
    let dragging = null;

    function isNarrowMobile() {
      return Math.min(window.innerWidth || 960, W) < 640;
    }

    function renderPreview(tag) {
      if (!tag) return;
      selectedTag = tag;
      bodies.forEach((b) => b.el.classList.toggle('is-selected', b.tag.name === tag.name));
      previewEl.innerHTML = `
        <div class="em-tx-drawer-top">
          <div>
            <span class="em-tx-lbl" style="display:block;margin-bottom:4px">当前选中标签</span>
            <h2 class="em-tx-drawer-title">#${esc(tag.name)}（${tag.count} 篇）</h2>
          </div>
          <a class="em-tx-btn-pill" href="${esc(tag.url)}">查看标签归档 ↗</a>
        </div>
        ${renderPostCards(tag.posts || [])}
      `;
    }

    function renderGrid() {
      const q = query.trim().toLowerCase();
      const filtered = q ? tags.filter((t) => t.name.toLowerCase().includes(q)) : tags;
      gridEl.innerHTML = filtered
        .map(
          (t) => `<button type="button" class="em-tx-btn-pill${selectedTag && selectedTag.name === t.name ? ' is-active' : ''}" data-grid-tag="${esc(t.name)}">
            #${esc(t.name)} <span style="opacity:.62">${t.count}</span>
          </button>`
        )
        .join('');
      gridEl.querySelectorAll('[data-grid-tag]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const found = tags.find((x) => x.name === btn.dataset.gridTag);
          if (found) {
            renderPreview(found);
            renderGrid();
          }
        });
      });
    }

    function sizePills() {
      W = getArenaW();
      H = getArenaH();
      const narrow = isNarrowMobile();
      const ultraNarrow = Math.min(window.innerWidth || 960, W) < 365;
      bodies.forEach((b) => {
        const ratio = b.tag.count / maxCnt;
        const fs = ultraNarrow
          ? +(8.5 + ratio * 2.2).toFixed(1)
          : narrow
            ? +(9.2 + ratio * 2.4).toFixed(1)
            : Math.round(13 + ratio * 9);
        const px = ultraNarrow
          ? Math.round(5.5 + ratio * 2.5)
          : narrow
            ? Math.round(6.5 + ratio * 3)
            : Math.round(14 + ratio * 10);
        const py = ultraNarrow
          ? +(2.8 + ratio * 1.2).toFixed(1)
          : narrow
            ? +(3.2 + ratio * 1.4).toFixed(1)
            : Math.round(8 + ratio * 5);
        b.el.style.fontSize = fs + 'px';
        b.el.style.padding = `${py}px ${px}px`;
      });
      // Measure real pill dimensions after styling
      bodies.forEach((b) => {
        const rect = b.el.getBoundingClientRect();
        b.w = Math.max(28, rect.width || 72);
        b.h = Math.max(18, rect.height || 24);
        b.mass = Math.max(1, (b.w * b.h) / 2800);
      });
    }

    function wakeAll() {
      for (let i = 0; i < bodies.length; i++) {
        bodies[i].sleeping = false;
        bodies[i].sleepFrames = 0;
      }
    }

    tags.forEach((tag, idx) => {
      const el = document.createElement('div');
      el.className = 'em-t1-pill' + (tag.count >= 4 ? ' is-hero' : '');
      el.innerHTML = `<span>#${esc(tag.name)}</span><span class="em-t1-pill-cnt">${tag.count}</span>`;
      arena.appendChild(el);

      const body = {
        tag,
        el,
        w: 80,
        h: 26,
        x: 0,
        y: 0,
        prevX: 0,
        prevY: 0,
        vx: 0,
        vy: 0,
        ang: 0,
        vang: 0,
        mass: 1,
        delay: idx * 14,
        active: false,
        sleeping: false,
        sleepFrames: 0,
        supported: false,
      };
      bodies.push(body);

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
        wakeAll();
        const ar = arena.getBoundingClientRect();
        const mx = e.clientX - ar.left;
        const my = e.clientY - ar.top;
        dragging = {
          body,
          pointerId: e.pointerId,
          offX: body.x - mx,
          offY: body.y - my,
          startX: e.clientX,
          startY: e.clientY,
          lastX: mx,
          lastY: my,
          vx: 0,
          vy: 0,
          moved: 0,
        };
        body.active = true;
        body.vx = 0;
        body.vy = 0;
        body.vang = 0;
        el.classList.add('is-dragging');
      });

      el.addEventListener('pointermove', (e) => {
        if (!dragging || dragging.body !== body || dragging.pointerId !== e.pointerId) return;
        const ar = arena.getBoundingClientRect();
        const mx = e.clientX - ar.left;
        const my = e.clientY - ar.top;
        dragging.moved = Math.hypot(e.clientX - dragging.startX, e.clientY - dragging.startY);
        dragging.vx = (mx - dragging.lastX) * 0.78;
        dragging.vy = (my - dragging.lastY) * 0.78;
        dragging.lastX = mx;
        dragging.lastY = my;
        body.x = Math.max(body.w * 0.5 + 3, Math.min(W - body.w * 0.5 - 3, mx + dragging.offX));
        body.y = Math.max(body.h * 0.5 + 3, Math.min(H - body.h * 0.5 - 3, my + dragging.offY));
        body.prevX = body.x;
        body.prevY = body.y;
        body.ang *= 0.85;
      });

      const endDrag = (e) => {
        if (!dragging || dragging.body !== body || dragging.pointerId !== e.pointerId) return;
        el.classList.remove('is-dragging');
        const wasClick = dragging.moved < 6;
        body.vx = Math.max(-22, Math.min(22, dragging.vx));
        body.vy = Math.max(-22, Math.min(22, dragging.vy));
        body.vang = Math.max(-0.08, Math.min(0.08, dragging.vx * 0.003));
        dragging = null;
        wakeAll();
        if (wasClick) renderPreview(body.tag);
      };
      el.addEventListener('pointerup', endDrag);
      el.addEventListener('pointercancel', endDrag);
    });

    sizePills();

    let dropStart = performance.now();
    function resetDrop() {
      sizePills();
      dropStart = performance.now();
      const narrow = isNarrowMobile();
      // Evenly spread across full arena width so pills never pile lopsidedly on one side!
      const lanes = narrow ? 4 : Math.max(4, Math.floor(W / 150));
      const rowStep = narrow ? 28 : 52;
      bodies.forEach((b, i) => {
        // Serpentine lane order (0,1,2,3, 3,2,1,0) balances wide/narrow pills left-to-right
        const row = Math.floor(i / lanes);
        const colRaw = i % lanes;
        const col = row % 2 === 0 ? colRaw : lanes - 1 - colRaw;
        const padX = b.w * 0.5 + 6;
        const targetX = ((col + 0.5) / lanes) * W + (Math.random() - 0.5) * (narrow ? 14 : 32);
        b.x = Math.max(padX, Math.min(W - padX, targetX));
        b.y = -24 - row * rowStep - Math.random() * 10;
        b.prevX = b.x;
        b.prevY = b.y;
        b.vx = (Math.random() - 0.5) * 1.1;
        b.vy = 1.6 + Math.random() * 1.2;
        b.ang = (Math.random() - 0.5) * (narrow ? 0.14 : 0.22);
        b.vang = (Math.random() - 0.5) * 0.014;
        b.delay = i * (narrow ? 11 : 16);
        b.active = false;
        b.sleeping = false;
        b.sleepFrames = 0;
        b.supported = false;
      });
    }

    function shakeAll() {
      wakeAll();
      const narrow = isNarrowMobile();
      bodies.forEach((b) => {
        b.active = true;
        b.vx += (Math.random() - 0.5) * (narrow ? 11 : 16);
        b.vy -= (narrow ? 7 : 10) + Math.random() * 7;
        b.vang += (Math.random() - 0.5) * 0.08;
      });
    }

    resetDrop();

    // Pure Position-Based Dynamics (PBD) solver with auto-sleep:
    // ZERO impulse feedback inside relaxation iterations -> 100% jitter-free ("不鬼畜") resting pile!
    let lastTime = performance.now();
    function stepPhysics(now) {
      if (disposed) return;
      rafId = requestAnimationFrame(stepPhysics);
      if (viewMode !== 'physics' || document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.025, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const scale = dt * 60;
      const elapsed = now - dropStart;
      const narrow = isNarrowMobile();
      const pad = narrow ? 2.5 : 4.5;
      const maxAng = narrow ? 0.11 : 0.22;

      let anyAwake = !!dragging;

      // 1) Predict positions for active awake bodies
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (!b.active) {
          anyAwake = true;
          if (elapsed >= b.delay) {
            b.active = true;
            b.prevX = b.x;
            b.prevY = b.y;
          } else {
            b.el.style.transform = `translate3d(${(b.x - b.w * 0.5).toFixed(1)}px, -120px, 0)`;
            continue;
          }
        }
        if (dragging && dragging.body === b) {
          b.sleeping = false;
          b.sleepFrames = 0;
          continue;
        }
        if (b.sleeping) continue;
        anyAwake = true;

        b.prevX = b.x;
        b.prevY = b.y;
        b.supported = false;

        b.vy += 0.48 * scale;
        b.vx *= Math.pow(0.985, scale);
        b.vy *= Math.pow(0.992, scale);
        b.x += b.vx * scale;
        b.y += b.vy * scale;

        b.vang *= Math.pow(0.86, scale);
        b.ang += b.vang * scale;
        if (Math.abs(b.vy) < 0.7 && Math.abs(b.vx) < 0.7) {
          b.ang *= Math.pow(0.92, scale);
        }
        b.ang = Math.max(-maxAng, Math.min(maxAng, b.ang));
      }

      if (!anyAwake) return;

      // 2) Pure positional relaxation (8 passes, fixed static capsule boxes, sleeping pills act as solid bricks!)
      for (let iter = 0; iter < 8; iter++) {
        for (let i = 0; i < bodies.length; i++) {
          const a = bodies[i];
          if (!a.active) continue;
          const ahw = a.w * 0.5 + pad;
          const ahh = a.h * 0.5 + pad;

          // Wall constraints
          if (a.x < ahw) a.x = ahw;
          else if (a.x > W - ahw) a.x = W - ahw;
          if (a.y > H - ahh) {
            a.y = H - ahh;
            a.supported = true;
          } else if (a.y < ahh && a.prevY >= ahh) {
            a.y = ahh;
          }

          for (let j = i + 1; j < bodies.length; j++) {
            const b = bodies[j];
            if (!b.active) continue;
            if (a.sleeping && b.sleeping) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minX = (a.w + b.w) * 0.5 + pad;
            const minY = (a.h + b.h) * 0.5 + pad;
            const ox = minX - Math.abs(dx);
            const oy = minY - Math.abs(dy);

            if (ox > 0.35 && oy > 0.35) {
              const aFixed = (dragging && dragging.body === a);
              const bFixed = (dragging && dragging.body === b);
              // Wake sleeping neighbor if bumped significantly
              if (a.sleeping && (Math.abs(b.vx) + Math.abs(b.vy) > 1.2 || bFixed)) {
                a.sleeping = false;
                a.sleepFrames = 0;
              }
              if (b.sleeping && (Math.abs(a.vx) + Math.abs(a.vy) > 1.2 || aFixed)) {
                b.sleeping = false;
                b.sleepFrames = 0;
              }
              const invA = (aFixed || a.sleeping) ? 0 : 1 / a.mass;
              const invB = (bFixed || b.sleeping) ? 0 : 1 / b.mass;
              const invSum = invA + invB;
              if (!invSum) continue;

              if (ox < oy) {
                const sign = dx >= 0 ? 1 : -1;
                const push = (ox - 0.25) * 0.56;
                a.x -= sign * push * (invA / invSum);
                b.x += sign * push * (invB / invSum);
              } else {
                const sign = dy >= 0 ? 1 : -1;
                const push = (oy - 0.25) * 0.56;
                a.y -= sign * push * (invA / invSum);
                b.y += sign * push * (invB / invSum);
                if (sign > 0) a.supported = true;
                else b.supported = true;
              }
            }
          }

          // Re-clamp inside walls after pairwise separation
          if (a.x < ahw) a.x = ahw;
          else if (a.x > W - ahw) a.x = W - ahw;
          if (a.y > H - ahh) {
            a.y = H - ahh;
            a.supported = true;
          }
        }
      }

      // 3) Derive post-solve velocities ONCE per frame, apply friction & auto-sleep
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (!b.active || b.sleeping || (dragging && dragging.body === b)) continue;

        const nextVx = (b.x - b.prevX) / Math.max(0.25, scale);
        const nextVy = (b.y - b.prevY) / Math.max(0.25, scale);

        // Soft bounce ONLY on genuinely fast floor/impact hits; completely dead inelastic when resting!
        if (b.supported && b.vy > 3.2 && nextVy < 0.2) {
          b.vy = -b.vy * 0.22;
        } else {
          b.vy = nextVy;
        }
        b.vx = b.supported ? nextVx * Math.pow(0.76, scale) : nextVx;

        // Clamp max speed to keep simulation rock-steady
        b.vx = Math.max(-24, Math.min(24, b.vx));
        b.vy = Math.max(-24, Math.min(24, b.vy));

        const speed = Math.hypot(b.vx, b.vy);
        if (b.supported && speed < 0.45 && Math.abs(b.vang) < 0.01) {
          b.sleepFrames++;
          if (b.sleepFrames >= 8) {
            b.vx = 0;
            b.vy = 0;
            b.vang = 0;
            b.sleeping = true;
          }
        } else {
          b.sleepFrames = 0;
        }
      }

      // 4) Paint transforms
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (!b.active) continue;
        const tx = (b.x - b.w * 0.5).toFixed(1);
        const ty = (b.y - b.h * 0.5).toFixed(1);
        b.el.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${b.ang.toFixed(3)}rad)`;
      }
    }

    rafId = requestAnimationFrame(stepPhysics);

    let lastResizeW = W;
    const onResize = () => {
      const nextW = getArenaW();
      H = getArenaH();
      if (Math.abs(nextW - lastResizeW) > 12) {
        lastResizeW = nextW;
        W = nextW;
        sizePills();
        wakeAll();
      }
    };
    window.addEventListener('resize', onResize);

    let ro = null;
    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(onResize);
      ro.observe(arena);
    }

    cleanups.push(() => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      if (ro) ro.disconnect();
    });

    document.getElementById('em-t1-drop').addEventListener('click', resetDrop);
    document.getElementById('em-t1-shake').addEventListener('click', shakeAll);

    stage.querySelectorAll('[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        viewMode = btn.dataset.view;
        stage.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('is-active', b === btn));
        arena.classList.toggle('is-hidden', viewMode !== 'physics');
        gridEl.classList.toggle('is-visible', viewMode === 'grid');
        if (viewMode === 'grid') renderGrid();
      });
    });

    searchEl.addEventListener('input', () => {
      query = searchEl.value;
      const q = query.trim().toLowerCase();
      bodies.forEach((b) => {
        const match = !q || b.tag.name.toLowerCase().includes(q);
        b.el.classList.toggle('is-dimmed', !match);
      });
      if (viewMode === 'grid') renderGrid();
    });

    renderGrid();
    renderPreview(selectedTag);
  }

  // ---------------- Boot ----------------
  const waitCss =
    typeof window.__EM_WAIT_CSS__ === 'function'
      ? window.__EM_WAIT_CSS__('taxo-pages.css', 2000)
      : Promise.resolve();

  Promise.all([
    waitCss,
    fetch(dataUrl).then((res) => {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }),
  ])
    .then(([, data]) => {
      if (window.__EM_TAXO_BOOT_ID__ !== bootId) return;
      if (statPill && data.counts) {
        statPill.textContent =
          mode === 'cats'
            ? `${data.counts.rootCategories} 大类 · ${data.counts.totalCategories} 节点 · ${data.counts.posts} 篇`
            : `${data.counts.tags} 个标签 · ${data.counts.posts} 篇`;
      }
      if (mode === 'cats') mountCategories(data);
      else if (mode === 'tags') mountTags(data);
      clearTimeout(loaderFailsafe);
      requestAnimationFrame(() => dismissAllLoaders());
    })
    .catch((err) => {
      if (window.__EM_TAXO_BOOT_ID__ !== bootId) return;
      stage.innerHTML = `<div class="em-tx-loading">数据加载失败：${esc(err && err.message)}</div>`;
      clearTimeout(loaderFailsafe);
      dismissAllLoaders();
    });
})();
