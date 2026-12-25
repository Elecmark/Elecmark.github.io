// Site-wide React Bits <GlassSurface /> Capsule UI Binder
// Applies authentic WebGL2 Liquid Glass strictly to:
// - Top Dynamic Island navbar (Logo Orb, Icon-Above-Label Tab Bar + Gliding Pill, Search & Menu Orbs, Drawer)
// - Bottom-right standalone circular Liquid Glass tool orbs
// All other page content buttons keep their original colorful dynamic styles!
(function () {
  if (window.__EM_GLASS_UI_INIT__) {
    if (typeof window.__EM_GLASS_UI_SCAN__ === 'function') window.__EM_GLASS_UI_SCAN__();
    return;
  }
  window.__EM_GLASS_UI_INIT__ = true;

  function api() {
    return window.EMGlassSurface || null;
  }
  // Native GPU-composited Liquid Glass everywhere (A1): zero WebGL2 DOM snapshots, 240fps scroll across all pages!
  function isLiteDevice() {
    return true;
  }
  function applyLite(el, kind) {
    if (!el) return;
    el.setAttribute('data-glass-lite', kind || 'pill');
  }

  // =========================================================================
  // 1) Top Navbar Gliding <GlassSurface /> Selection Pill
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
    }
  ];

  // =========================================================================
  // 2) Top Navbar Outer Shells (mounted as WebGL2 <GlassSurface />)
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
    }
  ];

  // =========================================================================
  // 3) Standalone Circular Liquid Glass Orbs (Top Search/Menu + Bottom-Right Tools)
  // =========================================================================
  const BUTTON_SURFACES = [
    {
      // Detached Circular Liquid Glass Search Orb & 3-bar Menu Orb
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
      // Bottom-right floating tool buttons as independent circular Liquid Glass orbs (NEVER fused/melted!)
      selector: '.side-tools-container .right-bottom-tools',
      look: {
        refraction: 1.05,
        depth: 16,
        zoom: 1.03,
        dispersion: 0.12,
        frost: 8,
        saturation: 1.08,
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

  const LITE_ALWAYS_SELECTOR = '';
  const GLASS_GROUPS = [];

  const glideMounted = new WeakMap();

  // Synchronize .active class across desktop Tab Bar & 3-bar Drawer links based on current pathname
  function normRoute(p) {
    let s = String(p || '/').split(/[?#]/)[0].replace(/index\.html$/i, '');
    if (!s.startsWith('/')) s = '/' + s;
    if (s.length > 1) s = s.replace(/\/+$/, '');
    return s.toLowerCase() || '/';
  }
  function syncActiveNavLinks() {
    const cur = normRoute(location.pathname);
    const selectors = [
      '.navbar-container .navbar-content .right .desktop .navbar-list .navbar-item:not(.search) > a',
      '.navbar-container .navbar-drawer .drawer-navbar-list a[href]'
    ];
    selectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(a => {
        const href = normRoute(a.getAttribute('href'));
        const isMatch = href === cur || (href !== '/' && cur.startsWith(href + '/'));
        if (isMatch) {
          if (!a.classList.contains('active')) a.classList.add('active');
        } else {
          if (a.classList.contains('active')) a.classList.remove('active');
        }
      });
    });
  }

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

    // Native GPU-composited CSS Liquid Glass gliding selection pill
    const surf = lite
      ? (applyLite(pill, 'glide'), null)
      : gs.mountSurface(pill, { look: cfg.look, piece: cfg.piece });

    let hovered = null;
    let firstSnap = true;
    let rafId = 0;

    function getActiveItem() {
      if (cfg.container.includes('navbar-list')) {
        syncActiveNavLinks();
      }
      const act = bar.querySelector(cfg.active);
      if (act) return act;
      if (cfg.container.includes('navbar-list')) {
        const cur = normRoute(location.pathname);
        const links = bar.querySelectorAll(cfg.item);
        for (const a of links) {
          const href = normRoute(a.getAttribute('href'));
          if (href === cur || (href !== '/' && cur.startsWith(href + '/'))) {
            a.classList.add('active');
            return a;
          }
        }
      }
      return null;
    }

    function placeOn(target, instant) {
      if (!bar.isConnected) return;
      if (!target || !target.isConnected) {
        if (pill.classList.contains('is-visible')) pill.classList.remove('is-visible');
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

    const mo = new MutationObserver(muts => {
      for (const m of muts) {
        if (m.target === pill || (m.target && m.target.closest && m.target.closest('.em-gs-pill,[data-glass-stage]'))) continue;
        sync(false);
        return;
      }
    });
    mo.observe(bar, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => sync(true)) : null;
    if (ro) ro.observe(bar);

    glideMounted.set(bar, { sync, mo, ro, pill, surf });
    sync(true);
    setTimeout(() => sync(true), 240);
  }

  // Mount crisp native GPU Liquid Glass on .navbar-drawer when opened (zero transform/scale offset bugs!)
  function syncNavbarDrawer() {
    const drawer = document.querySelector('.navbar-container .navbar-drawer');
    if (!drawer) return;
    if (!drawer.hasAttribute('data-glass-lite')) {
      applyLite(drawer, 'panel');
    }
  }

  let scanTimer = 0;
  function scanAll() {
    syncActiveNavLinks();
    const lite = isLiteDevice();
    const gs = api();
    if (gs) gs.prune();

    if (LITE_ALWAYS_SELECTOR) {
      document.querySelectorAll(LITE_ALWAYS_SELECTOR).forEach(el => {
        if (el.isConnected) applyLite(el, 'pill');
      });
    }

    if (lite) {
      // Native GPU-composited CSS Liquid Glass (240fps scroll, zero WebGL2 DOM readbacks!)
      for (const cfg of SHELL_SURFACES) {
        const kind = cfg.selector.includes('.left') ? 'orb' : 'shell';
        document.querySelectorAll(cfg.selector).forEach(el => {
          if (el.isConnected) applyLite(el, kind);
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
        const kind = cfg.selector.includes('.mobile') ? 'orb' : 'pill';
        document.querySelectorAll(cfg.selector).forEach(el => {
          if (!el.isConnected || el.closest('.search-pop-overlay')) return;
          applyLite(el, kind);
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
            (n.matches('.right-bottom-tools,.navbar-content') ||
              (n.querySelector && n.querySelector('.navbar-content,.right-bottom-tools')))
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
  window.addEventListener('popstate', () => {
    syncActiveNavLinks();
    scheduleScan(20);
  }, { passive: true });
  document.addEventListener('swup:content:replace', () => {
    syncActiveNavLinks();
    scheduleScan(20);
  });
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
