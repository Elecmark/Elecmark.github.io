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

          const subCount = flattenCatTree(rNode).length - 1;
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
            <div class="em-c1-sub">${subCount} 个子分类 · 共 ${rNode.count} 篇文章</div>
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
      const chipsHtml = flat
        .map(({ node, depth }) => {
          const isAct = activeNode && activeNode.id === node.id;
          const prefix = depth === 0 ? '全部' : depth === 1 ? node.name : `↳ ${node.name}`;
          return `<button type="button" class="em-tx-btn-pill${isAct ? ' is-active' : ''}" data-cat-id="${esc(node.id)}">
            ${esc(prefix)} <span style="opacity:.62">${node.count}</span>
          </button>`;
        })
        .join('');

      const shown = activeNode || rNode;
      drawerEl.innerHTML = `
        <div class="em-tx-drawer-top">
          <h2 class="em-tx-drawer-title">${esc(rNode.name)}${shown.id !== rNode.id ? ' / ' + esc(shown.name) : ''}</h2>
          <a class="em-tx-btn-pill" href="${esc(shown.url)}">查看分类归档 ↗</a>
        </div>
        <div class="em-c1-chips">${chipsHtml}</div>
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
    let W = arena.clientWidth || 960;
    let H = arena.clientHeight || 500;
    let dragging = null;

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

    const isMobileArena = W < 640;
    tags.forEach((tag, idx) => {
      const ratio = tag.count / maxCnt;
      const fs = isMobileArena
        ? +(9.5 + ratio * 2.5).toFixed(1)
        : Math.round(13 + ratio * 9);
      const px = isMobileArena
        ? Math.round(7 + ratio * 3)
        : Math.round(14 + ratio * 10);
      const py = isMobileArena
        ? +(3.5 + ratio * 1.5).toFixed(1)
        : Math.round(8 + ratio * 5);

      const el = document.createElement('div');
      el.className = 'em-t1-pill' + (tag.count >= 4 ? ' is-hero' : '');
      el.style.fontSize = fs + 'px';
      el.style.padding = `${py}px ${px}px`;
      el.innerHTML = `<span>#${esc(tag.name)}</span><span class="em-t1-pill-cnt">${tag.count}</span>`;
      arena.appendChild(el);

      const rect = el.getBoundingClientRect();
      const body = {
        tag,
        el,
        w: rect.width || 110,
        h: rect.height || 38,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        ang: 0,
        vang: 0,
        mass: Math.max(1, (rect.width * rect.height) / 3800),
        delay: idx * 20,
        active: false,
      };
      bodies.push(body);

      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.setPointerCapture(e.pointerId);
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
        dragging.vx = (mx - dragging.lastX) * 0.9;
        dragging.vy = (my - dragging.lastY) * 0.9;
        dragging.lastX = mx;
        dragging.lastY = my;
        body.x = Math.max(body.w * 0.5, Math.min(W - body.w * 0.5, mx + dragging.offX));
        body.y = Math.max(body.h * 0.5, Math.min(H - body.h * 0.5, my + dragging.offY));
        body.ang *= 0.88;
      });

      const endDrag = (e) => {
        if (!dragging || dragging.body !== body || dragging.pointerId !== e.pointerId) return;
        el.classList.remove('is-dragging');
        const wasClick = dragging.moved < 6;
        body.vx = Math.max(-28, Math.min(28, dragging.vx));
        body.vy = Math.max(-28, Math.min(28, dragging.vy));
        body.vang = Math.max(-0.14, Math.min(0.14, dragging.vx * 0.0045));
        dragging = null;
        if (wasClick) renderPreview(body.tag);
      };
      el.addEventListener('pointerup', endDrag);
      el.addEventListener('pointercancel', endDrag);
    });

    let dropStart = performance.now();
    function resetDrop() {
      W = arena.clientWidth || 960;
      H = arena.clientHeight || 500;
      dropStart = performance.now();
      const cols = W < 640 ? 4 : Math.max(3, Math.floor(W / 145));
      const rowStep = W < 640 ? 34 : 56;
      const jitterSpan = W < 640 ? 22 : 44;
      bodies.forEach((b, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const jitter = (Math.random() - 0.5) * jitterSpan;
        b.x = Math.max(b.w * 0.5 + 8, Math.min(W - b.w * 0.5 - 8, ((col + 0.5) / cols) * W + jitter));
        b.y = -32 - row * rowStep - Math.random() * 14;
        b.vx = (Math.random() - 0.5) * 2.2;
        b.vy = 1.4 + Math.random() * 1.6;
        b.ang = (Math.random() - 0.5) * 0.24;
        b.vang = (Math.random() - 0.5) * 0.022;
        b.delay = i * (W < 640 ? 12 : 18);
        b.active = false;
      });
    }

    function shakeAll() {
      bodies.forEach((b) => {
        b.active = true;
        b.vx += (Math.random() - 0.5) * 18;
        b.vy -= 9 + Math.random() * 11;
        b.vang += (Math.random() - 0.5) * 0.12;
      });
    }

    resetDrop();

    let lastTime = performance.now();
    function stepPhysics(now) {
      if (disposed) return;
      rafId = requestAnimationFrame(stepPhysics);
      if (viewMode !== 'physics' || document.hidden) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      const scale = dt * 60;
      const elapsed = now - dropStart;

      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (!b.active) {
          if (elapsed >= b.delay) b.active = true;
          else {
            b.el.style.transform = `translate3d(${(b.x - b.w * 0.5).toFixed(1)}px, -120px, 0)`;
            continue;
          }
        }
        if (dragging && dragging.body === b) continue;

        b.vy += 0.52 * scale;
        b.vx *= Math.pow(0.991, scale);
        b.vy *= Math.pow(0.993, scale);
        b.vang *= Math.pow(0.94, scale);

        b.x += b.vx * scale;
        b.y += b.vy * scale;
        b.ang += b.vang * scale;

        if (Math.abs(b.vy) < 0.5 && Math.abs(b.vx) < 0.5) {
          b.ang *= Math.pow(0.92, scale);
        }
        const maxAng = W < 640 ? 0.14 : 0.32;
        b.ang = Math.max(-maxAng, Math.min(maxAng, b.ang));

        const ca = Math.abs(Math.cos(b.ang));
        const sa = Math.abs(Math.sin(b.ang));
        const hw = (b.w * ca + b.h * sa) * 0.5 + 4;
        const hh = (b.w * sa + b.h * ca) * 0.5 + 4;
        if (b.x < hw) {
          b.x = hw;
          b.vx = Math.abs(b.vx) * 0.45;
        } else if (b.x > W - hw) {
          b.x = W - hw;
          b.vx = -Math.abs(b.vx) * 0.45;
        }
        if (b.y > H - hh) {
          b.y = H - hh;
          if (Math.abs(b.vy) > 1.2) b.vy = -b.vy * 0.34;
          else b.vy = 0;
          b.vx *= Math.pow(0.84, scale);
        }
        if (b.y < hh && b.vy < 0 && b.y > -20) {
          b.y = hh;
          b.vy = Math.abs(b.vy) * 0.28;
        }
      }

      const padSep = W < 640 ? 2 : 6;
      for (let iter = 0; iter < 5; iter++) {
        for (let i = 0; i < bodies.length; i++) {
          const a = bodies[i];
          if (!a.active) continue;
          const aca = Math.abs(Math.cos(a.ang));
          const asa = Math.abs(Math.sin(a.ang));
          const aw = a.w * aca + a.h * asa + padSep;
          const ah = a.w * asa + a.h * aca + padSep;
          for (let j = i + 1; j < bodies.length; j++) {
            const b = bodies[j];
            if (!b.active) continue;
            const bca = Math.abs(Math.cos(b.ang));
            const bsa = Math.abs(Math.sin(b.ang));
            const bw = b.w * bca + b.h * bsa + padSep;
            const bh = b.w * bsa + b.h * bca + padSep;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const ox = (aw + bw) * 0.5 - Math.abs(dx);
            const oy = (ah + bh) * 0.5 - Math.abs(dy);
            if (ox > 0 && oy > 0) {
              const aDrag = dragging && dragging.body === a;
              const bDrag = dragging && dragging.body === b;
              const invA = aDrag ? 0 : 1 / a.mass;
              const invB = bDrag ? 0 : 1 / b.mass;
              const invSum = invA + invB || 1;

              if (ox < oy) {
                const sign = dx >= 0 ? 1 : -1;
                const push = ox * 0.72;
                a.x -= sign * push * (invA / invSum);
                b.x += sign * push * (invB / invSum);
                const rvx = b.vx - a.vx;
                if (rvx * sign < 0) {
                  const imp = -(1.2 * rvx) / invSum;
                  a.vx -= imp * invA;
                  b.vx += imp * invB;
                }
              } else {
                const sign = dy >= 0 ? 1 : -1;
                const push = oy * 0.72;
                a.y -= sign * push * (invA / invSum);
                b.y += sign * push * (invB / invSum);
                const rvy = b.vy - a.vy;
                if (rvy * sign < 0) {
                  const imp = -(1.18 * rvy) / invSum;
                  a.vy -= imp * invA;
                  b.vy += imp * invB;
                  const spin = (dx / ((aw + bw) * 0.5)) * 0.01;
                  if (!aDrag) a.vang -= spin;
                  if (!bDrag) b.vang += spin;
                }
              }
            }
          }
          const rhw = aw * 0.5;
          const rhh = ah * 0.5;
          if (a.x < rhw) a.x = rhw;
          else if (a.x > W - rhw) a.x = W - rhw;
          if (a.y > H - rhh) a.y = H - rhh;
        }
      }

      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (!b.active) continue;
        const tx = (b.x - b.w * 0.5).toFixed(1);
        const ty = (b.y - b.h * 0.5).toFixed(1);
        b.el.style.transform = `translate3d(${tx}px, ${ty}px, 0) rotate(${b.ang.toFixed(3)}rad)`;
      }
    }

    rafId = requestAnimationFrame(stepPhysics);

    const onResize = () => {
      W = arena.clientWidth || 960;
      H = arena.clientHeight || 500;
    };
    window.addEventListener('resize', onResize);

    cleanups.push(() => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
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
