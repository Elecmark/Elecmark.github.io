// Site-wide React Bits <GlassSurface /> & <GlassGroup /> Capsule UI Binder
// Upgrades the Dynamic Island navbar, gliding selection capsules, and all capsule buttons
// across Homepage, /about/, /portfolio/, /archives/, and article pages to real WebGL2 Liquid Glass.
(function () {
  if (window.__EM_GLASS_UI_INIT__) {
    if (typeof window.__EM_GLASS_UI_SCAN__ === 'function') window.__EM_GLASS_UI_SCAN__();
    return;
  }
  window.__EM_GLASS_UI_INIT__ = true;

  function api() {
    return window.EMGlassSurface || null;
  }
  function isLiteDevice() {
    return !!(window.matchMedia && window.matchMedia('(max-width: 768px), (pointer: coarse)').matches);
  }
  function applyLite(el, kind) {
    if (!el) return;
    el.setAttribute('data-glass-lite', kind || 'pill');
  }

  // =========================================================================
  // 1) Segmented Capsule Bars with Real WebGL2 Gliding <GlassSurface /> Pill
  // =========================================================================
  const GLIDE_BARS = [
    {
      container: '.navbar-container .navbar-content .right .desktop .navbar-list',
      item: 'li.navbar-item:not(.search) > a',
      active: 'li.navbar-item:not(.search) > a.active',
      padX: 1,
      padY: 1,
      cutout: true,
      look: {
        refraction: 1.15,
        depth: 16,
        zoom: 1.06,
        dispersion: 0.22,
        frost: 2,
        shine: 1.35,
        shadow: 0.24,
        followPointer: true,
        cutout: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.22,
        elasticity: 1,
        interactive: false,
        adaptive: false
      }
    },
    {
      container: '.realm-dock',
      item: '.dock-chip',
      active: '.dock-chip.is-active',
      padX: 1,
      padY: 1,
      cutout: true,
      look: {
        refraction: 1.15,
        depth: 16,
        zoom: 1.06,
        dispersion: 0.22,
        frost: 2,
        shine: 1.35,
        shadow: 0.22,
        followPointer: true,
        cutout: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.24,
        elasticity: 1,
        interactive: false,
        adaptive: false
      }
    },
    {
      container: '.folio-mode-switch',
      item: '.folio-mode-btn',
      active: '.folio-mode-btn.is-active',
      padX: 1,
      padY: 1,
      cutout: true,
      look: {
        refraction: 1.15,
        depth: 15,
        zoom: 1.06,
        dispersion: 0.2,
        frost: 2,
        shine: 1.35,
        shadow: 0.22,
        followPointer: true,
        cutout: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.24,
        elasticity: 1,
        interactive: false,
        adaptive: false
      }
    },
    {
      container: '.folio-chips',
      item: '.folio-chip',
      active: '.folio-chip.is-active',
      padX: 1,
      padY: 1,
      cutout: false,
      look: {
        refraction: 1.12,
        depth: 15,
        zoom: 1.05,
        dispersion: 0.2,
        frost: 3,
        shine: 1.3,
        shadow: 0.34,
        followPointer: true,
        cutout: false
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.36,
        elasticity: 1,
        interactive: false,
        adaptive: false
      }
    },
    {
      container: '.paginator',
      item: '.page-number',
      active: '.page-number.current',
      padX: 1,
      padY: 1,
      cutout: false,
      look: {
        refraction: 1.12,
        depth: 15,
        zoom: 1.06,
        dispersion: 0.2,
        frost: 3,
        shine: 1.32,
        shadow: 0.34,
        followPointer: true,
        cutout: false
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.34,
        elasticity: 1,
        interactive: false,
        adaptive: false
      }
    }
  ];

  // =========================================================================
  // 2) Outer Container Capsule Bars (mounted as WebGL2 <GlassSurface />)
  // =========================================================================
  const SHELL_SURFACES = [
    {
      // Main iOS 26 / React Bits Liquid Glass Tab Bar capsule
      selector: '.navbar-container .navbar-content .right .desktop .navbar-list',
      look: {
        refraction: 1.0,
        depth: 20,
        zoom: 1.0,
        dispersion: 0.08,
        frost: 10,
        saturation: 1.08,
        brightness: 1.0,
        shine: 1.18,
        lightAngle: 315,
        shadow: 0.52,
        followPointer: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.56,
        elasticity: 0,
        interactive: false,
        adaptive: false,
        wrapContent: false
      }
    },
    {
      // Detached Left Circular Logo Glass Orb
      selector: '.navbar-container .navbar-content .left',
      look: {
        refraction: 1.06,
        depth: 18,
        zoom: 1.03,
        dispersion: 0.12,
        frost: 10,
        saturation: 1.08,
        shine: 1.22,
        lightAngle: 315,
        shadow: 0.52,
        followPointer: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.56,
        elasticity: 1,
        interactive: true,
        adaptive: false,
        wrapContent: false
      }
    },
    {
      selector: '.realm-dock',
      look: {
        refraction: 1.0,
        depth: 18,
        zoom: 1.0,
        dispersion: 0.08,
        frost: 10,
        saturation: 1.08,
        shine: 1.15,
        shadow: 0.48,
        followPointer: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.52,
        elasticity: 0,
        interactive: false,
        adaptive: false,
        wrapContent: false
      }
    },
    {
      selector: '.folio-mode-switch',
      look: {
        refraction: 1.0,
        depth: 18,
        zoom: 1.0,
        dispersion: 0.08,
        frost: 10,
        saturation: 1.08,
        shine: 1.15,
        shadow: 0.48,
        followPointer: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.52,
        elasticity: 0,
        interactive: false,
        adaptive: false,
        wrapContent: false
      }
    },
    {
      selector: '.em-pill',
      look: {
        refraction: 1.0,
        depth: 18,
        zoom: 1.0,
        dispersion: 0.08,
        frost: 10,
        saturation: 1.08,
        shine: 1.15,
        shadow: 0.48,
        followPointer: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.52,
        elasticity: 0,
        interactive: false,
        adaptive: false,
        wrapContent: false
      }
    }
  ];

  // =========================================================================
  // 3) Standalone Interactive Capsule Buttons (press-stretch + refraction!)
  // =========================================================================
  const BUTTON_SURFACES = [
    {
      // Detached Circular Liquid Glass Search Orb & 3-bar Menu Orb (exact React Bits Tab Bar + Search Orb layout!)
      selector: '.navbar-container .navbar-content .mobile .icon-item.search, .navbar-container .navbar-content .mobile .icon-item.navbar-bar',
      look: {
        refraction: 1.06,
        depth: 18,
        zoom: 1.03,
        dispersion: 0.14,
        frost: 10,
        saturation: 1.08,
        shine: 1.22,
        lightAngle: 315,
        shadow: 0.52,
        followPointer: true,
        cutout: false
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.56,
        elasticity: 1,
        interactive: true,
        adaptive: false,
        wrapContent: true
      }
    },
    {
      // /about/, /portfolio/, /archives/ and article action capsule buttons
      selector: [
        '.realm-btn',
        '.proj-action-btn',
        '.game-filter-btn',
        '.folio-shelf-pill',
        '.folio-nav-btn',
        '.folio-btn-primary',
        '.folio-btn-ghost',
        '.vhs-index-btn',
        '.vhs-d-btn',
        '#vhs-index-close',
        '#vhs-detail-close',
        '.category-toggle',
        '.markdown-body a.button',
        '.article-tools-list li'
      ].join(', '),
      look: {
        refraction: 1.04,
        depth: 16,
        zoom: 1.03,
        dispersion: 0.12,
        frost: 8,
        saturation: 1.08,
        shine: 1.22,
        shadow: 0.44,
        followPointer: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.54,
        elasticity: 1,
        interactive: true,
        adaptive: false,
        wrapContent: true
      }
    }
  ];

  // Repeating feed pills use crisp GPU-composited native CSS Liquid Glass so long-feed scroll stays 60fps
  const LITE_ALWAYS_SELECTOR = '.kr-cta-btn, .paginator a.page-number, .paginator .extend';

  // =========================================================================
  // 4) Liquid Metaball <GlassGroup /> Collections (buttons melt when close!)
  // =========================================================================
  const GLASS_GROUPS = [
    {
      container: '.side-tools-container .visible-tools-list',
      items: '.right-bottom-tools',
      look: {
        merge: 12,
        refraction: 1.04,
        depth: 15,
        zoom: 1.03,
        dispersion: 0.12,
        frost: 8,
        shine: 1.22,
        shadow: 0.46,
        followPointer: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.56,
        elasticity: 1,
        interactive: true,
        adaptive: false,
        wrapContent: true
      }
    },
    {
      container: '.side-tools-container .hidden-tools-list',
      items: '.right-bottom-tools',
      look: {
        merge: 12,
        refraction: 1.04,
        depth: 15,
        zoom: 1.03,
        dispersion: 0.12,
        frost: 8,
        shine: 1.22,
        shadow: 0.46,
        followPointer: true
      },
      piece: {
        borderRadius: 9999,
        tint: 'auto',
        tintOpacity: 0.56,
        elasticity: 1,
        interactive: true,
        adaptive: false,
        wrapContent: true
      }
    }
  ];

  const glideMounted = new WeakMap();

  function attachGlideBar(bar, cfg, lite) {
    const gs = api();
    if (!bar || (!lite && !gs) || glideMounted.has(bar)) return;
    const cs = getComputedStyle(bar);
    if (cs.position === 'static') bar.style.position = 'relative';
    bar.setAttribute('data-fg-bar', '1');

    const pill = document.createElement('div');
    pill.className = 'em-gs-pill';
    pill.setAttribute('aria-hidden', 'true');
    bar.prepend(pill);

    // On desktop: real WebGL2 GlassSurface; on mobile/touch: native GPU-composited CSS Liquid Glass!
    const surf = lite
      ? (applyLite(pill, 'pill'), null)
      : gs.mountSurface(pill, { look: cfg.look, piece: cfg.piece });

    let hovered = null;
    let firstSnap = true;
    let rafId = 0;

    function getActiveItem() {
      const act = bar.querySelector(cfg.active);
      if (act) return act;
      if (cfg.container.includes('navbar-list')) {
        const cur = (location.pathname || '/').replace(/index\.html$/i, '').replace(/\/+$/, '') || '/';
        const links = bar.querySelectorAll(cfg.item);
        for (const a of links) {
          const href = (a.getAttribute('href') || '').split(/[?#]/)[0].replace(/index\.html$/i, '').replace(/\/+$/, '') || '/';
          if (href === cur || (href !== '/' && cur.startsWith(href + '/'))) return a;
        }
      }
      return null;
    }

    function placeOn(target, instant) {
      if (!bar.isConnected) return;
      if (!target || !target.isConnected) {
        pill.classList.remove('is-visible');
        return;
      }
      const bRect = bar.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      if (!bRect.width || !tRect.width || !tRect.height) {
        pill.classList.remove('is-visible');
        return;
      }
      const x = tRect.left - bRect.left - (cfg.padX || 0);
      const y = tRect.top - bRect.top - (cfg.padY || 0);
      const w = tRect.width + (cfg.padX || 0) * 2;
      const h = tRect.height + (cfg.padY || 0) * 2;

      if (instant || firstSnap) {
        pill.classList.add('is-instant');
        pill.style.width = w.toFixed(1) + 'px';
        pill.style.height = h.toFixed(1) + 'px';
        pill.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        pill.classList.add('is-visible');
        void pill.offsetWidth;
        pill.classList.remove('is-instant');
        firstSnap = false;
      } else {
        pill.style.width = w.toFixed(1) + 'px';
        pill.style.height = h.toFixed(1) + 'px';
        pill.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
        pill.classList.add('is-visible');
      }
      // Keep WebGL2 GlassSurface awake during the glide so velocity elasticity + refraction run at 60fps!
      if (!lite && gs) gs.wake(520);
    }

    function sync(instant) {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        placeOn(hovered || getActiveItem(), instant);
      });
    }

    function onPointerOver(ev) {
      const it = ev.target && ev.target.closest ? ev.target.closest(cfg.item) : null;
      if (!it || !bar.contains(it)) return;
      if (hovered !== it) {
        hovered = it;
        placeOn(hovered, false);
      }
    }
    function onPointerLeave() {
      hovered = null;
      placeOn(getActiveItem(), false);
    }
    function onFocusIn(ev) {
      const it = ev.target && ev.target.closest ? ev.target.closest(cfg.item) : null;
      if (!it || !bar.contains(it)) return;
      hovered = it;
      placeOn(hovered, false);
    }
    function onFocusOut() {
      hovered = null;
      placeOn(getActiveItem(), false);
    }

    bar.addEventListener('pointerover', onPointerOver, { passive: true });
    bar.addEventListener('pointerleave', onPointerLeave, { passive: true });
    bar.addEventListener('focusin', onFocusIn, { passive: true });
    bar.addEventListener('focusout', onFocusOut, { passive: true });
    bar.addEventListener('click', () => {
      hovered = null;
      setTimeout(() => sync(false), 30);
    }, { passive: true });

    const mo = new MutationObserver(() => sync(false));
    mo.observe(bar, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => sync(true)) : null;
    if (ro) ro.observe(bar);

    glideMounted.set(bar, { sync, mo, ro, pill, surf });
    sync(true);
    setTimeout(() => sync(true), 240);
  }

  // Mount / unmount Liquid Glass on .navbar-drawer dynamically when opened
  function syncNavbarDrawer() {
    const drawer = document.querySelector('.navbar-container .navbar-drawer');
    if (!drawer) return;
    const open = document.body.classList.contains('navbar-drawer-show');
    if (!open) return;
    if (isLiteDevice()) {
      applyLite(drawer, 'panel');
      return;
    }
    const gs = api();
    if (!gs) return;
    gs.mountSurface(drawer, {
      look: {
        refraction: 0.95,
        depth: 22,
        zoom: 1.0,
        dispersion: 0.08,
        frost: 14,
        saturation: 1.1,
        shine: 1.12,
        shadow: 0.62,
        followPointer: true
      },
      piece: {
        borderRadius: 28,
        tint: 'auto',
        tintOpacity: 0.72,
        elasticity: 0,
        interactive: false,
        adaptive: false,
        wrapContent: false
      }
    });
    gs.wake(500);
  }

  let scanTimer = 0;
  function scanAll() {
    const lite = isLiteDevice();
    const gs = api();
    if (gs) gs.prune();

    // Always style repeating feed pills with crisp zero-cost CSS Liquid Glass
    document.querySelectorAll(LITE_ALWAYS_SELECTOR).forEach(el => {
      if (el.isConnected) applyLite(el, 'pill');
    });

    if (lite) {
      // Mobile / Touch Lite Mode: native GPU-composited CSS Liquid Glass (60fps, zero WebGL2 DOM readbacks!)
      for (const cfg of SHELL_SURFACES) {
        document.querySelectorAll(cfg.selector).forEach(el => {
          if (el.isConnected) applyLite(el, 'shell');
        });
      }
      for (const cfg of GLIDE_BARS) {
        document.querySelectorAll(cfg.container).forEach(bar => {
          if (!bar.isConnected) return;
          if (!glideMounted.has(bar)) attachGlideBar(bar, cfg, true);
          else glideMounted.get(bar).sync(false);
        });
      }
      for (const cfg of BUTTON_SURFACES) {
        document.querySelectorAll(cfg.selector).forEach(el => {
          if (!el.isConnected || el.closest('.search-pop-overlay')) return;
          applyLite(el, 'pill');
        });
      }
      for (const cfg of GLASS_GROUPS) {
        document.querySelectorAll(cfg.container).forEach(container => {
          container.querySelectorAll(cfg.items).forEach(item => {
            if (item.isConnected) applyLite(item, 'pill');
          });
        });
      }
      syncNavbarDrawer();
      return;
    }

    if (!gs) return;

    // Desktop Full Mode: authentic WebGL2 <GlassSurface /> on primary chrome & interactive pills
    for (const cfg of SHELL_SURFACES) {
      document.querySelectorAll(cfg.selector).forEach(el => {
        if (!el.isConnected) return;
        gs.mountSurface(el, { look: cfg.look, piece: cfg.piece });
      });
    }

    for (const cfg of GLIDE_BARS) {
      document.querySelectorAll(cfg.container).forEach(bar => {
        if (!bar.isConnected) return;
        if (!glideMounted.has(bar)) attachGlideBar(bar, cfg, false);
        else glideMounted.get(bar).sync(false);
      });
    }

    for (const cfg of BUTTON_SURFACES) {
      document.querySelectorAll(cfg.selector).forEach(el => {
        if (!el.isConnected) return;
        if (el.closest('.search-pop-overlay')) return;
        gs.mountSurface(el, { look: cfg.look, piece: cfg.piece });
      });
    }

    for (const cfg of GLASS_GROUPS) {
      document.querySelectorAll(cfg.container).forEach(container => {
        if (!container.isConnected) return;
        const grp = gs.mountGroup(container, { look: cfg.look });
        if (!grp) return;
        container.querySelectorAll(cfg.items).forEach(item => {
          if (item.isConnected) grp.addPiece(item, cfg.piece);
        });
      });
    }

    syncNavbarDrawer();
    gs.wake(450);
  }

  function scheduleScan(delay = 40) {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scanAll, delay);
  }

  window.__EM_GLASS_UI_SCAN__ = scanAll;
  window.__EM_FLUID_PILLS_SCAN__ = scanAll;

  function boot() {
    scanAll();
    // Watch body.navbar-drawer-show toggle
    const drawerMo = new MutationObserver(() => syncNavbarDrawer());
    drawerMo.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    // Watch dynamically added pills (.dock-chip, .folio-chip, .kr-cta-btn, etc.)
    const bodyMo = new MutationObserver(muts => {
      for (const m of muts) {
        if (!m.addedNodes || !m.addedNodes.length) continue;
        for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.hasAttribute && (n.hasAttribute('data-glass-stage') || n.classList.contains('em-gs-inner'))) continue;
          if (
            n.matches &&
            (n.matches('.dock-chip,.folio-chip,.folio-mode-btn,.page-number,.kr-cta-btn,.realm-btn,.folio-shelf-pill,.vhs-index-btn,.vhs-d-btn,.right-bottom-tools') ||
              (n.querySelector && n.querySelector('.realm-dock,.folio-mode-switch,.folio-chips,.paginator,.kr-cta-btn,.realm-btn,.vhs-index-btn,.navbar-content')))
          ) {
            scheduleScan(50);
            return;
          }
        }
      }
    });
    bodyMo.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
  window.addEventListener('load', () => scheduleScan(60), { passive: true });
  window.addEventListener('resize', () => {
    for (const cfg of GLIDE_BARS) {
      document.querySelectorAll(cfg.container).forEach(b => {
        const m = glideMounted.get(b);
        if (m) m.sync(true);
      });
    }
    if (api()) api().wake(300);
  }, { passive: true });

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => scheduleScan(50)).catch(() => {});
  }

  function bindSwup(sw) {
    if (!sw || !sw.hooks || sw.__EM_GLASS_UI_SWUP__) return;
    sw.__EM_GLASS_UI_SWUP__ = true;
    sw.hooks.on('page:view', () => {
      scheduleScan(30);
      setTimeout(scanAll, 260);
      setTimeout(scanAll, 720);
    });
  }
  window.addEventListener('redefine:swup:ready', ev => {
    if (ev && ev.detail && ev.detail.swup) bindSwup(ev.detail.swup);
  });
  if (window.swup) bindSwup(window.swup);
})();
