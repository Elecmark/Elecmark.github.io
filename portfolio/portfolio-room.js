(async function initFolioRoom() {
  const root = document.getElementById("folio-room");
  if (!root) return;

  if (typeof window.__ELECMARK_FOLIO_CLEANUP__ === "function") {
    try { window.__ELECMARK_FOLIO_CLEANUP__(); } catch {}
  }

  const stage = document.getElementById("folio-stage");
  const counterEl = document.getElementById("folio-counter");
  const searchInput = document.getElementById("folio-search");
  const searchDrop = document.getElementById("folio-search-drop");
  const searchWrap = document.getElementById("folio-search-wrap");
  const shelfBtn = document.getElementById("folio-shelf-btn");
  const shelfCountEl = document.getElementById("folio-shelf-count");
  const shelfDrop = document.getElementById("folio-shelf-drop");
  const shelfItemsEl = document.getElementById("folio-shelf-items");
  const shelfClearBtn = document.getElementById("folio-shelf-clear");
  const miniBookBtn = document.getElementById("folio-mini-book");
  const miniInner = document.getElementById("folio-mini-inner");
  const miniFront = document.getElementById("folio-mini-front");
  const miniBack = document.getElementById("folio-mini-back");
  const ctaBtn = document.getElementById("folio-cta");
  const ctaLabel = document.getElementById("folio-cta-label");
  const chipsEl = document.getElementById("folio-chips");
  const focusCloseBtn = document.getElementById("folio-focus-close");
  const panelEl = document.getElementById("folio-panel");
  const pKicker = document.getElementById("folio-p-kicker");
  const pTitle = document.getElementById("folio-p-title");
  const pAuthor = document.getElementById("folio-p-author");
  const pMeta = document.getElementById("folio-p-meta");
  const pNote = document.getElementById("folio-p-note");
  const pTags = document.getElementById("folio-p-tags");
  const pFlip = document.getElementById("folio-p-flip");
  const pSave = document.getElementById("folio-p-save");
  const focusNav = document.getElementById("folio-focus-nav");
  const navPrev = document.getElementById("folio-nav-prev");
  const navNext = document.getElementById("folio-nav-next");
  const navIdx = document.getElementById("folio-nav-idx");
  const modeBtns = Array.from(root.querySelectorAll(".folio-mode-btn"));
  const tooltipEl = document.getElementById("folio-tooltip");
  const toastEl = document.getElementById("folio-toast");

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  // Curated hardcover editorial palettes (cover / spine / endpaper / coverInk)
  const PALETTES = [
    { cover: "#ecebe6", spine: "#cfccc4", endpaper: "#1a1a1a", ink: "#141414" },
    { cover: "#f26b1d", spine: "#c9520f", endpaper: "#141414", ink: "#ffffff" },
    { cover: "#efe6d4", spine: "#1f4fd6", endpaper: "#f26b1d", ink: "#141414" },
    { cover: "#1f4a3a", spine: "#163629", endpaper: "#efe6d4", ink: "#f4f1ea" },
    { cover: "#c9b8ee", spine: "#a995d8", endpaper: "#f7d23e", ink: "#141414" },
    { cover: "#1d4fd6", spine: "#153ba3", endpaper: "#f4f1ea", ink: "#ffffff" },
    { cover: "#f0491f", spine: "#c23612", endpaper: "#141414", ink: "#ffffff" },
    { cover: "#b9b7b2", spine: "#8f8d88", endpaper: "#141414", ink: "#141414" },
    { cover: "#ec3d8c", spine: "#bf2a6c", endpaper: "#ffe066", ink: "#ffffff" },
    { cover: "#16171b", spine: "#050507", endpaper: "#d7ff3a", ink: "#f4f1ea" },
    { cover: "#f4f0e6", spine: "#d8d2c3", endpaper: "#d62b20", ink: "#141414" },
    { cover: "#f5e72d", spine: "#d6c61b", endpaper: "#141414", ink: "#141414" },
  ];
  const BASE_TILTS = [-16, 12, -8, 15, -13, 9, -18, 11, -6, 17, -12, 7];

  function classifyDomain(item) {
    const joined = [...(item.categories || []), ...(item.tags || []), item.title || ""].join(" ").toLowerCase();
    if (joined.includes("unreal")) return "Unreal Engine";
    if (joined.includes("unity")) return "Unity";
    if (joined.includes("blender") || joined.includes("建模")) return "Blender";
    return "OpenGL & C++";
  }

  function shortTitle(title) {
    const m = title.match(/《([^》]+)》\s*(.*)/);
    if (m) {
      const base = m[1];
      const suffix = (m[2] || "").trim();
      if (suffix.includes("技术报告")) return `${base} · 技术`;
      if (suffix.includes("项目报告") && base === "让蛋仔飞") return `${base} · 项目`;
      return base;
    }
    return title.replace(/^[^—]+——/, "").trim();
  }

  // Extract average color from a loaded thumbnail and derive harmonious cover / spine / endpaper / ink tokens
  function extractAverageBookPalette(imgEl) {
    try {
      const S = 28;
      const c = document.createElement("canvas");
      c.width = c.height = S;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(imgEl, 0, 0, S, S);
      const data = ctx.getImageData(0, 0, S, S).data;
      let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        const a = data[i + 3];
        if (a < 100) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const sat = max > 0 ? (max - min) / max : 0;
        // Weight slightly towards chromatic pixels so dark/white letterbox borders don't wash out the average
        const w = 0.65 + sat * 1.1;
        rSum += r * w;
        gSum += g * w;
        bSum += b * w;
        wSum += w;
      }
      if (!wSum) return null;
      let r = Math.round(rSum / wSum);
      let g = Math.round(gSum / wSum);
      let b = Math.round(bSum / wSum);
      const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
      const toHex = (rr, gg, bb) =>
        "#" + [rr, gg, bb].map((v) => clamp(v).toString(16).padStart(2, "0")).join("");

      const cover = toHex(r, g, b);
      const spine = toHex(r * 0.74, g * 0.74, b * 0.74);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const ink = luma > 154 ? "#14171c" : "#ffffff";
      const endpaper = luma > 154
        ? toHex(r * 0.28, g * 0.28, b * 0.32)
        : toHex(225 + (r - 128) * 0.14, 228 + (g - 128) * 0.14, 234 + (b - 128) * 0.14);
      return { cover, spine, endpaper, ink };
    } catch {
      return null;
    }
  }

  const loaderEl = document.getElementById("folio-loader");
  const loaderCtl = typeof window.__EM_CREATE_LOADER__ === "function"
    ? window.__EM_CREATE_LOADER__(loaderEl, {
        defaultStatus: "正在初始化作品集空间…",
        readyStatus: "作品集已就绪",
        stages: [
          [1, "正在加载作品集样式与数据…"],
          [35, "正在加载作品封面与书脊纹理…"],
          [88, "正在排布 3D 立体书环…"],
        ],
      })
    : null;
  if (loaderCtl) {
    loaderCtl.addTask("css", 15);
    loaderCtl.addTask("data", 25);
    loaderCtl.addTask("dom", 15);
    loaderCtl.addTask("covers", 35);
    loaderCtl.addTask("frame", 10);
  }
  const revealRoom = () => {
    if (loaderCtl) {
      loaderCtl.finish("作品集已就绪", () => {
        if (root.isConnected) root.classList.add("is-ready");
      });
    } else {
      root.classList.add("is-ready");
      if (loaderEl) loaderEl.classList.add("is-done");
    }
  };

  let rawItems = [];
  try {
    const cssWait = (typeof window.__EM_WAIT_CSS__ === "function"
      ? window.__EM_WAIT_CSS__("portfolio-room.css", 3200)
      : Promise.resolve()
    ).then(() => { if (loaderCtl) loaderCtl.setTask("css", 1); });
    const dataWait = fetch(root.dataset.source || "/portfolio/data.json")
      .then((resp) => {
        if (loaderCtl) loaderCtl.setTask("data", 0.6);
        return resp.json();
      })
      .then((json) => {
        if (loaderCtl) loaderCtl.setTask("data", 1);
        return json;
      });
    const [json] = await Promise.all([dataWait, cssWait]);
    rawItems = Array.isArray(json.items) ? json.items : [];
  } catch (err) {
    console.error("[FolioRoom] Failed to load data:", err);
  }
  if (!rawItems.length) {
    revealRoom();
    return;
  }

  const BOOKS = rawItems.map((it, i) => {
    const pal = PALETTES[i % PALETTES.length];
    const domain = classifyDomain(it);
    return {
      ...it,
      idx: i,
      domain,
      short: shortTitle(it.title),
      coverBg: pal.cover,
      spineBg: pal.spine,
      endpaperBg: pal.endpaper,
      coverInk: pal.ink,
      baseTilt: BASE_TILTS[i % BASE_TILTS.length],
      tilt: BASE_TILTS[i % BASE_TILTS.length],
      seed: Math.sin(i * 91.7) * 0.5 + 0.5,
      imgUrl: it.image ? encodeURI(it.image) : "/images/wall.webp",
      fallbackImgUrl: it.cover && it.cover !== it.image ? encodeURI(it.cover) : "/images/wall.webp",
      postUrl: encodeURI(it.url),
    };
  });

  // Update top-left counter
  const domainOrder = ["Unreal Engine", "Unity", "OpenGL & C++", "Blender"];
  const domainCounts = new Map();
  BOOKS.forEach((b) => domainCounts.set(b.domain, (domainCounts.get(b.domain) || 0) + 1));
  const activeDomains = domainOrder.filter((d) => domainCounts.has(d));
  counterEl.textContent = `${BOOKS.length} 项作品 · ${activeDomains.length} 大领域`;

  // Render Category Chips
  let activeCategory = null;
  let searchQuery = "";
  let layoutMode = "orbit"; // 'orbit' | 'grid'
  let focusIndex = -1;
  let focusCoverOpen = true;
  let focusOpenTimer = 0;

  function renderChips() {
    chipsEl.innerHTML = activeDomains
      .map((d) => `<button type="button" class="folio-chip${activeCategory === d ? " is-active" : ""}" data-cat="${d}"><span>${d}</span><span class="folio-chip-n">${domainCounts.get(d)}</span></button>`)
      .join("");
  }
  renderChips();

  // Persistent "My Shelf" collection
  const SHELF_KEY = "ELECMARK-FOLIO-SHELF-V1";
  let savedIds = [];
  try {
    const parsed = JSON.parse(localStorage.getItem(SHELF_KEY) || "[]");
    if (Array.isArray(parsed)) savedIds = parsed.filter((id) => BOOKS.some((b) => b.id === id));
  } catch {}

  function persistShelf() {
    try { localStorage.setItem(SHELF_KEY, JSON.stringify(savedIds)); } catch {}
  }

  function renderShelf() {
    shelfCountEl.textContent = String(savedIds.length);
    if (!savedIds.length) {
      shelfItemsEl.innerHTML = `<div class="folio-shelf-empty">点击任意作品的「加入书架」即可收藏到这里</div>`;
    } else {
      shelfItemsEl.innerHTML = savedIds
        .map((id) => {
          const b = BOOKS.find((x) => x.id === id);
          if (!b) return "";
          return `<button type="button" class="folio-shelf-row" data-open="${b.idx}">
            <img class="folio-shelf-mini" src="${b.imgUrl}" alt="" style="background:${b.coverBg}">
            <span class="folio-s-meta">
              <span class="folio-s-title" style="display:block">${b.short}</span>
              <span class="folio-s-sub" style="display:block">${b.domain} · ${b.year}</span>
            </span>
          </button>`;
        })
        .join("");
    }
    updateSaveButton();
  }

  function updateSaveButton() {
    if (focusIndex < 0) return;
    const b = BOOKS[focusIndex];
    const saved = savedIds.includes(b.id);
    pSave.classList.toggle("is-saved", saved);
    pSave.textContent = saved ? "已在书架 ✓" : "加入书架";
  }
  renderShelf();

  // Toast helper
  let toastTimer = 0;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-show"), 2000);
  }

  // Inline 3D Mini-Book cycling cover
  let miniIdx = 0;
  let miniRot = 0;
  function setMiniFace(el, book) {
    el.style.backgroundColor = book.coverBg;
    el.style.backgroundImage = `url("${book.imgUrl}")`;
  }
  setMiniFace(miniFront, BOOKS[0]);
  setMiniFace(miniBack, BOOKS[1 % BOOKS.length]);
  const miniTimer = setInterval(() => {
    if (reduceMotion.matches || focusIndex >= 0) return;
    miniIdx = (miniIdx + 1) % BOOKS.length;
    miniRot += 180;
    const showingBack = (miniRot / 180) % 2 === 1;
    setMiniFace(showingBack ? miniBack : miniFront, BOOKS[miniIdx]);
    miniInner.style.transform = `rotateY(${miniRot}deg)`;
  }, 2600);

  // =========================================================================
  // BUILD 12 PURE CSS-3D HARDCOVER BOOKS
  // =========================================================================
  const STIFF = { x: 120, y: 120, z: 140, rx: 160, ry: 160, rz: 120, s: 170, o: 90, open: 110 };
  const DAMP = { x: 17, y: 17, z: 20, rx: 18, ry: 18, rz: 15, s: 21, o: 19, open: 20 };
  const KEYS = ["x", "y", "z", "rx", "ry", "rz", "s", "o", "open"];

  let W = root.clientWidth || window.innerWidth;
  let H = root.clientHeight || window.innerHeight;
  let BW = 170, BH = 225, BD = 15;
  let stageRect = { left: 0, top: 0 };
  let bookStates = [];

  function computeMetrics() {
    W = root.clientWidth || window.innerWidth;
    H = root.clientHeight || window.innerHeight;
    stageRect = stage.getBoundingClientRect();
    if (W < 760) {
      BW = Math.max(82, Math.min(W * 0.245, H * 0.145, 102));
    } else {
      BW = Math.max(116, Math.min(W * 0.104, H * 0.208, 186));
    }
    BH = BW * 1.327;
    BD = BW * 0.088;
    root.style.setProperty("--w", BW.toFixed(1) + "px");
    root.style.setProperty("--h", BH.toFixed(1) + "px");
    root.style.setProperty("--d", BD.toFixed(1) + "px");
    const shW = (BW * 1.18).toFixed(1) + "px";
    const shH = (BH * 1.18).toFixed(1) + "px";
    for (let i = 0; i < bookStates.length; i++) {
      bookStates[i].sh.style.width = shW;
      bookStates[i].sh.style.height = shH;
    }
  }
  computeMetrics();

  // Arc-length parameterized superellipse orbit (exponent 0.5 per axis, 720 samples)
  // Kept safely inside top & bottom viewport margins so no books are clipped!
  const RING_SAMPLES = 720;
  let ringPts = [];
  function buildRingLut() {
    const safeRx = Math.max(W * 0.28, W * 0.50 - BW * 0.58 - 14);
    const safeRy = W < 760
      ? Math.max(H * 0.28, H * 0.42 - BH * 0.52)
      : Math.max(H * 0.24, H * 0.50 - BH * 0.58 - 18);
    const rx = W < 760 ? Math.min(W * 0.43, safeRx) : Math.min(W * 0.405, safeRx);
    const ry = W < 760 ? Math.min(H * 0.365, safeRy) : Math.min(H * 0.355, safeRy);
    const cx = W * 0.5;
    const cy = W < 760 ? H * 0.535 : H * 0.5;
    const raw = [];
    let total = 0;
    for (let i = 0; i <= RING_SAMPLES; i++) {
      const a = (i / RING_SAMPLES) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const x = cx + Math.sign(ca) * Math.pow(Math.abs(ca), 0.5) * rx;
      const y = cy + Math.sign(sa) * Math.pow(Math.abs(sa), 0.5) * ry;
      if (i > 0) total += Math.hypot(x - raw[i - 1].x, y - raw[i - 1].y);
      raw.push({ x, y, s: total });
    }
    ringPts = [];
    let j = 0;
    for (let i = 0; i < RING_SAMPLES; i++) {
      const targetS = (i / RING_SAMPLES) * total;
      while (j < RING_SAMPLES - 1 && raw[j + 1].s < targetS) j++;
      const a = raw[j], b = raw[j + 1];
      const f = b.s > a.s ? (targetS - a.s) / (b.s - a.s) : 0;
      ringPts.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
    }
  }
  buildRingLut();

  function sampleRing(u) {
    const t = ((u % 1) + 1) % 1;
    const f = t * RING_SAMPLES;
    const i0 = Math.floor(f) % RING_SAMPLES;
    const i1 = (i0 + 1) % RING_SAMPLES;
    const frac = f - Math.floor(f);
    const p0 = ringPts[i0], p1 = ringPts[i1];
    return { x: p0.x + (p1.x - p0.x) * frac, y: p0.y + (p1.y - p0.y) * frac };
  }

  bookStates = BOOKS.map((b, i) => {
    const sh = document.createElement("div");
    sh.className = "f-shadow";
    sh.style.width = (BW * 1.18).toFixed(1) + "px";
    sh.style.height = (BH * 1.18).toFixed(1) + "px";
    stage.appendChild(sh);

    const el = document.createElement("div");
    el.className = "f-book";
    el.dataset.idx = String(i);
    el.style.setProperty("--cover-bg", b.coverBg);
    el.style.setProperty("--spine-bg", b.spineBg);
    el.style.setProperty("--endpaper-bg", b.endpaperBg);
    el.style.setProperty("--cover-ink", b.coverInk);
    el.innerHTML = `
      <div class="f-b3d">
        <div class="f-face f-back"></div>
        <div class="f-face f-spine"><span class="f-spine-txt">${b.short}</span></div>
        <div class="f-face f-fore"></div>
        <div class="f-face f-top"></div>
        <div class="f-face f-bot"></div>
        <div class="f-face f-page1">
          <div>
            <div class="f-p1-cat">${b.domain} · ${b.year}</div>
            <div class="f-p1-title">${b.short}</div>
            <div class="f-p1-note">${b.note || "Elecmark 作品集技术与设计档案。"}</div>
          </div>
          <div class="f-p1-bottom">
            <a class="f-p1-read" href="${b.postUrl}">阅读完整帖子 ↗</a>
            <div class="f-p1-foot">
              <span>Elecmark</span>
              <span>${b.date}</span>
            </div>
          </div>
        </div>
        <div class="f-face f-front">
          <div class="f-cv">
            <div class="f-sheen"></div>
            <div class="f-cv-top">
              <span>${String(i + 1).padStart(2, "0")}</span>
              <span>${b.year}</span>
            </div>
            <div class="f-cv-art">
              <img src="${b.imgUrl}" alt="${b.short}" loading="eager" decoding="async" fetchpriority="high" draggable="false" style="backface-visibility:hidden;-webkit-backface-visibility:hidden;transform:translateZ(0)">
            </div>
            <div class="f-cv-foot">
              <div class="f-cv-title">${b.short}</div>
              <div class="f-cv-sub">${b.domain}</div>
            </div>
          </div>
          <div class="f-inside">
            <span class="f-inside-mark">ELECMARK · FOLIO ${String(i + 1).padStart(2, "0")}</span>
          </div>
        </div>
      </div>
    `;
    stage.appendChild(el);

    const frontEl = el.querySelector(".f-front");
    const sheenEl = el.querySelector(".f-sheen");
    const coverImgEl = el.querySelector(".f-cv-art img");
    const applyAvgPalette = () => {
      const pal = extractAverageBookPalette(coverImgEl);
      if (!pal) return;
      b.coverBg = pal.cover;
      b.spineBg = pal.spine;
      b.endpaperBg = pal.endpaper;
      b.coverInk = pal.ink;
      el.style.setProperty("--cover-bg", pal.cover);
      el.style.setProperty("--spine-bg", pal.spine);
      el.style.setProperty("--endpaper-bg", pal.endpaper);
      el.style.setProperty("--cover-ink", pal.ink);
    };
    if (coverImgEl) {
      let retries = 0;
      coverImgEl.addEventListener("error", () => {
        if (retries === 0) {
          retries = 1;
          coverImgEl.src = b.imgUrl + (b.imgUrl.includes("?") ? "&" : "?") + "r=1";
        } else if (retries === 1 && b.fallbackImgUrl && coverImgEl.src.indexOf(b.fallbackImgUrl) === -1) {
          retries = 2;
          coverImgEl.src = b.fallbackImgUrl;
        }
      });
      if (coverImgEl.complete && coverImgEl.naturalWidth > 0) applyAvgPalette();
      else coverImgEl.addEventListener("load", applyAvgPalette, { once: true });
    }
    const startX = W * 0.5;
    const startY = H * 0.52;

    return {
      book: b,
      el,
      sh,
      frontEl,
      sheenEl,
      releaseAt: reduceMotion.matches ? 0 : 0.02 + i * 0.038,
      p: { x: startX, y: startY, z: -80, rx: 0, ry: 0, rz: b.tilt, s: reduceMotion.matches ? 1 : 0.15, o: reduceMotion.matches ? 1 : 0, open: 0 },
      v: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 0, o: 0, open: 0 },
      target: { x: startX, y: startY, z: 0, rx: 0, ry: 0, rz: b.tilt, s: 1, o: 1, open: 0 },
      _lastO: "",
      _lastZ: "",
      _lastOpen: "",
      _lastGx: "",
      _lastShO: "",
      _lastShZ: "",
    };
  });

  // Filtering logic
  function normalizeStr(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }
  function isBookActive(b) {
    if (activeCategory && b.domain !== activeCategory) return false;
    if (searchQuery) {
      const q = normalizeStr(searchQuery);
      const hay = normalizeStr([b.title, b.short, b.domain, ...(b.categories || []), ...(b.tags || []), b.note].join(" "));
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  // Interaction State
  let mx = 0.5, my = 0.5;
  let ptrX = -999, ptrY = -999;
  let hoveredIdx = -1;
  let phase = 0;
  let phaseV = 0;
  let elapsed = 0;

  let drag = null; // { type: 'book'|'bg', idx, startX, startY, lastX, lastY, vx, vy, moved, offX, offY }
  const THROW_TOASTS = ["投得漂亮。", "它总会飞回书架。", "重力：可选。"];

  function setLayout(mode) {
    if (layoutMode === mode) return;
    layoutMode = mode;
    root.classList.toggle("is-grid", mode === "grid");
    ctaLabel.textContent = mode === "grid" ? "返回环形轨道" : "平铺所有项目";
    modeBtns.forEach((btn) => {
      const on = btn.dataset.mode === mode;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-selected", String(on));
    });
    // Kick every book's velocity for tactile layout morph energy
    if (!reduceMotion.matches) {
      bookStates.forEach((st) => {
        st.v.rz += (Math.random() - 0.5) * 180;
        st.v.z += 220 + Math.random() * 140;
      });
    }
  }

  function openFocus(idx) {
    if (idx < 0 || idx >= BOOKS.length) return;
    focusIndex = idx;
    focusCoverOpen = false;
    root.classList.add("is-focus");
    panelEl.setAttribute("aria-hidden", "false");
    focusNav.setAttribute("aria-hidden", "false");
    tooltipEl.classList.remove("is-show");
    searchDrop.classList.remove("is-open");
    shelfDrop.classList.remove("is-open");

    const b = BOOKS[idx];
    pKicker.textContent = `${b.domain} · ${b.year}`;
    pTitle.textContent = b.short;
    pAuthor.textContent = `by Elecmark · ${b.title}`;
    pMeta.innerHTML = `
      <div><div class="folio-m-lbl">发布日期</div><div class="folio-m-val">${b.date}</div></div>
      <div><div class="folio-m-lbl">所属分类</div><div class="folio-m-val">${b.categories[0] || b.domain}</div></div>
      <div><div class="folio-m-lbl">阅读约需</div><div class="folio-m-val">${b.mins} 分钟</div></div>
    `;
    pNote.textContent = b.note || "点击下方按钮阅读完整项目报告与技术拆解。";
    pTags.innerHTML = (b.tags || []).slice(0, 6).map((t) => `<span class="folio-ptag"># ${t}</span>`).join("");
    pFlip.textContent = "合上封面";
    navIdx.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(BOOKS.length).padStart(2, "0")}`;
    updateSaveButton();

    clearTimeout(focusOpenTimer);
    focusOpenTimer = setTimeout(() => {
      if (focusIndex === idx) {
        focusCoverOpen = true;
        pFlip.textContent = "合上封面";
      }
    }, reduceMotion.matches ? 20 : 650);
  }

  function closeFocus() {
    if (focusIndex < 0) return;
    clearTimeout(focusOpenTimer);
    focusIndex = -1;
    focusCoverOpen = false;
    root.classList.remove("is-focus");
    panelEl.setAttribute("aria-hidden", "true");
    focusNav.setAttribute("aria-hidden", "true");
  }

  function flyToShelf(bookIdx) {
    const st = bookStates[bookIdx];
    const fromRect = st.el.getBoundingClientRect();
    const toRect = shelfBtn.getBoundingClientRect();
    const clone = document.createElement("div");
    clone.className = "folio-fly-clone";
    clone.style.width = fromRect.width + "px";
    clone.style.height = fromRect.height + "px";
    clone.style.left = fromRect.left + "px";
    clone.style.top = fromRect.top + "px";
    clone.style.backgroundColor = st.book.coverBg;
    clone.style.backgroundImage = `url("${st.book.imgUrl}")`;
    document.body.appendChild(clone);

    const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
    const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
    const anim = clone.animate(
      [
        { transform: "translate(0px, 0px) rotate(0deg) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 120}px) rotate(160deg) scale(0.42)`, opacity: 0.92, offset: 0.52 },
        { transform: `translate(${dx}px, ${dy}px) rotate(320deg) scale(0.08)`, opacity: 0.15 },
      ],
      { duration: reduceMotion.matches ? 10 : 880, easing: "cubic-bezier(.22,.8,.22,1)", fill: "forwards" }
    );
    anim.onfinish = () => {
      clone.remove();
      shelfBtn.classList.remove("is-bump");
      void shelfBtn.offsetWidth;
      shelfBtn.classList.add("is-bump");
    };
  }

  // =========================================================================
  // SEARCH DROPDOWN
  // =========================================================================
  let searchSel = -1;
  let searchMatches = [];

  function highlightMatch(text, q) {
    if (!q) return text;
    const idx = normalizeStr(text).indexOf(normalizeStr(q));
    if (idx < 0) return text;
    return text.slice(0, idx) + "<mark>" + text.slice(idx, idx + q.length) + "</mark>" + text.slice(idx + q.length);
  }

  function updateSearchDrop() {
    const q = searchInput.value.trim();
    searchQuery = q;
    if (!q) {
      searchDrop.classList.remove("is-open");
      searchMatches = [];
      searchSel = -1;
      return;
    }
    const nq = normalizeStr(q);
    searchMatches = BOOKS.filter((b) =>
      normalizeStr([b.title, b.short, b.domain, ...(b.categories || []), ...(b.tags || [])].join(" ")).includes(nq)
    );
    searchSel = searchMatches.length ? 0 : -1;
    if (!searchMatches.length) {
      searchDrop.innerHTML = `<div class="folio-s-empty">未找到与「${q.replace(/</g, "&lt;")}」匹配的作品…</div>`;
    } else {
      searchDrop.innerHTML = searchMatches
        .map((b, k) => `<div class="folio-s-item${k === searchSel ? " is-selected" : ""}" role="option" data-bidx="${b.idx}">
          <img class="folio-s-thumb" src="${b.imgUrl}" alt="" style="background:${b.coverBg}">
          <div class="folio-s-meta">
            <div class="folio-s-title">${highlightMatch(b.short, q)}</div>
            <div class="folio-s-sub">${highlightMatch(b.domain, q)} · ${b.date}</div>
          </div>
        </div>`)
        .join("");
    }
    searchDrop.classList.add("is-open");
  }

  // =========================================================================
  // POINTER, WHEEL & KEYBOARD EVENTS
  // =========================================================================
  function onStagePointerDown(e) {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (e.target.closest(".f-p1-read")) return;
    const bookEl = e.target.closest(".f-book");
    if (focusIndex >= 0) {
      if (!bookEl) closeFocus();
      return;
    }
    if (bookEl) {
      const idx = Number(bookEl.dataset.idx);
      const st = bookStates[idx];
      const rect = stage.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      drag = {
        type: "book",
        idx,
        startX: px,
        startY: py,
        lastX: px,
        lastY: py,
        vx: 0,
        vy: 0,
        moved: false,
        offX: st.p.x - px,
        offY: st.p.y - py,
      };
      bookEl.classList.add("is-dragging");
      stage.setPointerCapture(e.pointerId);
    } else {
      drag = { type: "bg", startX: e.clientX, lastX: e.clientX, moved: false };
      stage.setPointerCapture(e.pointerId);
    }
  }

  function onStagePointerMove(e) {
    const px = e.clientX - stageRect.left;
    const py = e.clientY - stageRect.top;
    mx = Math.max(0, Math.min(1, px / Math.max(1, W)));
    my = Math.max(0, Math.min(1, py / Math.max(1, H)));
    ptrX = px;
    ptrY = py;

    if (drag) {
      if (drag.type === "book") {
        const dx = px - drag.lastX;
        const dy = py - drag.lastY;
        drag.vx = drag.vx * 0.55 + dx * 0.45;
        drag.vy = drag.vy * 0.55 + dy * 0.45;
        drag.lastX = px;
        drag.lastY = py;
        if (!drag.moved && Math.hypot(px - drag.startX, py - drag.startY) >= 6) drag.moved = true;
        if (drag.moved) {
          const st = bookStates[drag.idx];
          st.p.x = px + drag.offX;
          st.p.y = py + drag.offY;
          st.p.z = 110;
          st.p.s = 1.1;
          st.p.rz = st.book.tilt + drag.vx * 2.2;
          st.p.ry = Math.max(-45, Math.min(45, drag.vx * 3));
          st.p.rx = Math.max(-45, Math.min(45, -drag.vy * 3));
        }
        tooltipEl.classList.remove("is-show");
      } else {
        const dx = e.clientX - drag.lastX;
        drag.lastX = e.clientX;
        if (Math.abs(e.clientX - drag.startX) > 4) drag.moved = true;
        if (layoutMode === "orbit") phaseV += dx * 0.0018;
      }
      return;
    }

    if (focusIndex < 0) {
      const bookEl = e.target.closest(".f-book");
      hoveredIdx = bookEl ? Number(bookEl.dataset.idx) : -1;
      if (hoveredIdx >= 0) {
        const b = BOOKS[hoveredIdx];
        tooltipEl.innerHTML = `${b.short}<span>${b.domain} · ${b.year}</span>`;
        tooltipEl.style.transform = `translate3d(${e.clientX + 16}px, ${e.clientY - 14}px, 0)`;
        tooltipEl.classList.add("is-show");
      } else {
        tooltipEl.classList.remove("is-show");
      }
    }
  }

  function onStagePointerUp(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (stage.hasPointerCapture(e.pointerId)) stage.releasePointerCapture(e.pointerId);
    if (d.type === "book") {
      const st = bookStates[d.idx];
      st.el.classList.remove("is-dragging");
      if (!d.moved) {
        openFocus(d.idx);
      } else {
        st.v.x = d.vx * 60;
        st.v.y = d.vy * 60;
        st.v.rz = d.vx * 18;
        if (Math.hypot(d.vx, d.vy) > 5) {
          showToast(THROW_TOASTS[Math.floor(Math.random() * THROW_TOASTS.length)]);
        }
      }
    }
  }

  function onStagePointerLeave() {
    hoveredIdx = -1;
    ptrX = -999;
    ptrY = -999;
    tooltipEl.classList.remove("is-show");
  }

  function onWheel(e) {
    if (focusIndex >= 0 || layoutMode !== "orbit") return;
    if (e.target.closest(".folio-search-drop, .folio-shelf-drop")) return;
    e.preventDefault();
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    phaseV += delta * 0.00009;
  }

  function onKeyDown(e) {
    if (e.key === "/" && document.activeElement !== searchInput && focusIndex < 0) {
      e.preventDefault();
      searchInput.focus();
      return;
    }
    if (document.activeElement === searchInput) {
      if (e.key === "Escape") {
        searchInput.blur();
        searchDrop.classList.remove("is-open");
      } else if (e.key === "ArrowDown" && searchMatches.length) {
        e.preventDefault();
        searchSel = (searchSel + 1) % searchMatches.length;
        updateSearchHighlight();
      } else if (e.key === "ArrowUp" && searchMatches.length) {
        e.preventDefault();
        searchSel = (searchSel - 1 + searchMatches.length) % searchMatches.length;
        updateSearchHighlight();
      } else if (e.key === "Enter" && searchSel >= 0 && searchMatches[searchSel]) {
        e.preventDefault();
        openFocus(searchMatches[searchSel].idx);
      }
      return;
    }
    if (focusIndex >= 0) {
      if (e.key === "Escape") closeFocus();
      else if (e.key === "ArrowRight") openFocus((focusIndex + 1) % BOOKS.length);
      else if (e.key === "ArrowLeft") openFocus((focusIndex - 1 + BOOKS.length) % BOOKS.length);
    }
  }

  function updateSearchHighlight() {
    searchDrop.querySelectorAll(".folio-s-item").forEach((el, idx) => {
      el.classList.toggle("is-selected", idx === searchSel);
    });
  }

  function onDocClick(e) {
    if (!searchWrap.contains(e.target)) searchDrop.classList.remove("is-open");
    if (!document.getElementById("folio-shelf-wrap").contains(e.target)) {
      shelfDrop.classList.remove("is-open");
      shelfBtn.setAttribute("aria-expanded", "false");
    }
  }

  // Wire UI listeners
  stage.addEventListener("pointerdown", onStagePointerDown);
  stage.addEventListener("pointermove", onStagePointerMove);
  stage.addEventListener("pointerup", onStagePointerUp);
  stage.addEventListener("pointercancel", onStagePointerUp);
  stage.addEventListener("pointerleave", onStagePointerLeave);
  root.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  document.addEventListener("click", onDocClick);

  searchInput.addEventListener("input", updateSearchDrop);
  searchInput.addEventListener("focus", updateSearchDrop);
  searchDrop.addEventListener("click", (e) => {
    const item = e.target.closest(".folio-s-item");
    if (item) openFocus(Number(item.dataset.bidx));
  });

  chipsEl.addEventListener("click", (e) => {
    const btn = e.target.closest(".folio-chip");
    if (!btn) return;
    const cat = btn.dataset.cat;
    activeCategory = activeCategory === cat ? null : cat;
    renderChips();
  });

  ctaBtn.addEventListener("click", () => setLayout(layoutMode === "orbit" ? "grid" : "orbit"));
  modeBtns.forEach((btn) => btn.addEventListener("click", () => setLayout(btn.dataset.mode)));

  miniBookBtn.addEventListener("click", () => {
    // Shuffle tilts and kick spring velocities!
    bookStates.forEach((st) => {
      st.book.tilt = (Math.random() - 0.5) * 34;
      st.v.rz += (Math.random() - 0.5) * 260;
      st.v.z += 260 + Math.random() * 180;
    });
    phaseV += (Math.random() > 0.5 ? 1 : -1) * 0.24;
    showToast("书架已洗牌");
  });

  focusCloseBtn.addEventListener("click", closeFocus);
  navPrev.addEventListener("click", () => openFocus((focusIndex - 1 + BOOKS.length) % BOOKS.length));
  navNext.addEventListener("click", () => openFocus((focusIndex + 1) % BOOKS.length));
  pFlip.addEventListener("click", () => {
    focusCoverOpen = !focusCoverOpen;
    pFlip.textContent = focusCoverOpen ? "合上封面" : "翻开封面";
  });
  pSave.addEventListener("click", () => {
    if (focusIndex < 0) return;
    const b = BOOKS[focusIndex];
    const exists = savedIds.includes(b.id);
    if (exists) {
      savedIds = savedIds.filter((id) => id !== b.id);
      persistShelf();
      renderShelf();
      showToast("已从书架移除");
    } else {
      savedIds.push(b.id);
      persistShelf();
      renderShelf();
      flyToShelf(focusIndex);
      showToast(`已收藏《${b.short}》`);
    }
  });

  shelfBtn.addEventListener("click", () => {
    const open = !shelfDrop.classList.contains("is-open");
    shelfDrop.classList.toggle("is-open", open);
    shelfBtn.setAttribute("aria-expanded", String(open));
  });
  shelfClearBtn.addEventListener("click", () => {
    savedIds = [];
    persistShelf();
    renderShelf();
    showToast("已清空书架");
  });
  shelfItemsEl.addEventListener("click", (e) => {
    const row = e.target.closest(".folio-shelf-row");
    if (row) openFocus(Number(row.dataset.open));
  });

  const resizeObs = new ResizeObserver(() => {
    computeMetrics();
    buildRingLut();
  });
  resizeObs.observe(root);

  // =========================================================================
  // MAIN SPRING PHYSICS ANIMATION LOOP (4 substeps per frame)
  // =========================================================================
  let rafId = 0;
  let lastTs = 0;
  let disposed = false;

  function computeTargets() {
    const activeStates = bookStates.filter((st) => isBookActive(st.book));
    const nActive = activeStates.length;
    const cols = W < 760 ? 3 : Math.min(6, Math.max(1, nActive));
    const rows = Math.max(1, Math.ceil(nActive / cols));
    let gridScale, cellW, cellH, gridCenterY;
    if (W < 760) {
      const topSafe = 202;
      const botSafe = H - 60;
      const availH = Math.max(240, botSafe - topSafe);
      const availW = Math.max(260, W - 24);
      const sByW = availW / (cols * BW * 1.16);
      const sByH = availH / (rows * BH * 1.14);
      gridScale = Math.min(1.02, sByW, sByH);
      cellW = BW * gridScale * 1.16;
      cellH = BH * gridScale * 1.14;
      gridCenterY = topSafe + availH * 0.5;
    } else {
      gridScale = Math.min(0.78, (H * 0.24) / BH);
      cellW = BW * gridScale * 1.24;
      cellH = BH * gridScale * 1.2;
      gridCenterY = H * 0.66;
    }

    activeStates.forEach((st, k) => {
      st._activeRank = k;
    });

    for (let i = 0; i < bookStates.length; i++) {
      const st = bookStates[i];
      const b = st.book;
      const t = st.target;

      // Staggered intro burst
      if (elapsed < st.releaseAt) {
        t.x = W * 0.5;
        t.y = H * 0.52;
        t.z = -90;
        t.rx = 0; t.ry = 0; t.rz = b.tilt;
        t.s = 0.15; t.o = 0; t.open = 0;
        continue;
      }

      // Focus Mode
      if (focusIndex >= 0) {
        if (i === focusIndex) {
          const fs = W < 760 ? Math.min(1.22, (H * 0.34) / BH) : Math.min(1.55, (H * 0.54) / BH);
          const fx = W < 760
            ? W * 0.5
            : Math.max(BW * fs * 1.05 + 30, W * 0.50 - (BW * fs) * 0.5 - 24);
          const fy = W < 760 ? H * 0.31 : H * 0.5;
          t.x = fx + (mx - 0.5) * -12;
          t.y = fy + (my - 0.5) * -10;
          t.z = 120;
          t.s = fs;
          t.rz = 0;
          t.rx = (my - 0.5) * -8;
          t.ry = -12 + (mx - 0.5) * 12;
          t.o = 1;
          t.open = focusCoverOpen ? 0.92 : 0.08;
        } else {
          const ang = Math.atan2(st.p.y - H * 0.5, st.p.x - W * 0.5);
          t.x = W * 0.5 + Math.cos(ang) * W * 0.72;
          t.y = H * 0.5 + Math.sin(ang) * H * 0.72;
          t.z = -180;
          t.s = 0.6;
          t.rx = 0; t.ry = 0; t.rz = b.tilt * 1.4;
          t.o = 0;
          t.open = 0;
        }
        continue;
      }

      // Filtered out -> fall below viewport
      if (!isBookActive(b)) {
        t.x = st.p.x;
        t.y = H + BH * 1.25;
        t.z = -140;
        t.rx = 22; t.ry = 0; t.rz = b.tilt * 2.2;
        t.s = 0.7;
        t.o = 0;
        t.open = 0;
        continue;
      }

      const depth = 0.6 + b.seed * 0.8;
      const isHover = hoveredIdx === i && (!drag || drag.type !== "book");

      if (layoutMode === "grid") {
        const k = st._activeRank;
        const row = Math.floor(k / cols);
        const col = k % cols;
        const rowCols = Math.min(cols, nActive - row * cols);
        const gx = W * 0.5 + (col - (rowCols - 1) * 0.5) * cellW + (mx - 0.5) * -12 * depth;
        const gy = gridCenterY + (row - (rows - 1) * 0.5) * cellH + (my - 0.5) * -9 * depth;
        t.x = gx;
        t.y = gy;
        t.z = isHover ? 72 : 0;
        t.s = isHover ? gridScale * 1.12 : gridScale;
        t.rz = isHover ? 0 : b.tilt * 0.14;
        t.rx = (my - 0.5) * -12;
        t.ry = (mx - 0.5) * 16;
        t.o = 1;
        t.open = isHover ? 0.08 : 0;
      } else {
        // Orbit Layout on arc-length superellipse (all 12 books stay cleanly inside viewport)
        const u = phase / (Math.PI * 2) + st._activeRank / Math.max(1, nActive);
        const pt = sampleRing(u);
        let tx = pt.x;
        let ty = pt.y;
        let ts = 1;

        // Parallax + gentle bob
        tx += (mx - 0.5) * -28 * depth;
        ty += (my - 0.5) * -18 * depth + (reduceMotion.matches ? 0 : Math.sin(elapsed * 0.7 + i * 1.7) * 4);

        // Cursor repel within 1.25 * BW (only when not hovering this exact book)
        if (!isHover && ptrX > -100 && (!drag || drag.type !== "book")) {
          const rdx = tx - ptrX;
          const rdy = ty - ptrY;
          const dist = Math.hypot(rdx, rdy);
          const repelR = BW * 1.25;
          if (dist > 1 && dist < repelR) {
            const push = (1 - dist / repelR) * BW * 0.35;
            tx += (rdx / dist) * push;
            ty += (rdy / dist) * push;
          }
        }

        t.x = tx;
        t.y = ty;
        t.z = isHover ? 70 : (b.seed - 0.5) * 24;
        t.s = isHover ? ts * 1.07 : ts;
        t.rz = isHover
          ? b.tilt * 0.45
          : b.tilt + (reduceMotion.matches ? 0 : Math.sin(elapsed * 0.55 + i * 1.3) * 2.2);
        t.rx = (my - 0.5) * -16;
        t.ry = (mx - 0.5) * 22;
        t.o = 1;
        t.open = isHover ? 0.06 : 0;
      }
    }
  }

  function tick(ts) {
    if (disposed) return;
    if (!root.isConnected) {
      cleanup();
      return;
    }
    if (document.hidden) {
      rafId = 0;
      lastTs = 0;
      return;
    }
    const dt = lastTs ? Math.max(0.001, Math.min(0.033, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    elapsed += dt;

    if (focusIndex < 0 && layoutMode === "orbit") {
      if (!reduceMotion.matches) phase += dt * 0.035;
      phase += phaseV;
      phaseV *= 0.93;
      if (Math.abs(phaseV) < 1e-5) phaseV = 0;
    }

    computeTargets();

    const subDt = dt / 4;
    for (let i = 0; i < bookStates.length; i++) {
      const st = bookStates[i];
      const isDragged = drag && drag.type === "book" && drag.idx === i && drag.moved;
      if (!isDragged) {
        if (reduceMotion.matches) {
          for (const k of KEYS) {
            st.p[k] = st.target[k];
            st.v[k] = 0;
          }
        } else {
          for (let step = 0; step < 4; step++) {
            for (const k of KEYS) {
              const force = (st.target[k] - st.p[k]) * STIFF[k] - st.v[k] * DAMP[k];
              st.v[k] += force * subDt;
              st.p[k] += st.v[k] * subDt;
            }
          }
        }
      }

      const p = st.p;
      const oClamped = Math.max(0, Math.min(1, p.o));
      const oStr = oClamped < 0.002 ? "0" : oClamped > 0.998 ? "1" : oClamped.toFixed(3);
      if (oStr !== st._lastO) {
        st.el.style.opacity = oStr;
        st._lastO = oStr;
      }
      if (oClamped < 0.002) {
        if (st._lastShO !== "0") {
          st.sh.style.opacity = "0";
          st._lastShO = "0";
        }
        continue;
      }
      const zStr = String(Math.round(500 + p.z + (i === focusIndex ? 600 : 0)));
      if (zStr !== st._lastZ) {
        st.el.style.zIndex = zStr;
        st._lastZ = zStr;
      }
      st.el.style.transform = `translate3d(${(p.x - BW * 0.5).toFixed(1)}px,${(p.y - BH * 0.5).toFixed(1)}px,${p.z.toFixed(1)}px) rotateZ(${p.rz.toFixed(2)}deg) rotateX(${p.rx.toFixed(2)}deg) rotateY(${p.ry.toFixed(2)}deg) scale(${p.s.toFixed(4)})`;

      const openClamped = Math.max(0, Math.min(1, p.open));
      const openStr = openClamped < 0.001 ? "0" : openClamped.toFixed(3);
      if (openStr !== st._lastOpen) {
        st.frontEl.style.setProperty("--open", openStr);
        st._lastOpen = openStr;
      }
      const gxStr = ((p.ry + p.rz * 0.4) * 1.4).toFixed(0);
      if (gxStr !== st._lastGx) {
        st.sheenEl.style.setProperty("--gx", gxStr);
        st._lastGx = gxStr;
      }

      // Pre-feathered radial floor shadow (zero per-frame width/height layout writes!)
      const lift = Math.max(0, (p.z + 60) / 180);
      const sx = p.x - BW * 0.59 + 10 + lift * 22;
      const sy = p.y - BH * 0.59 + 16 + lift * 28;
      const shO = (oClamped * Math.max(0.18, 0.85 - lift * 0.42)).toFixed(2);
      if (shO !== st._lastShO) {
        st.sh.style.opacity = shO;
        st._lastShO = shO;
      }
      const shZ = String(Math.round(100 + p.z));
      if (shZ !== st._lastShZ) {
        st.sh.style.zIndex = shZ;
        st._lastShZ = shZ;
      }
      st.sh.style.transform = `translate3d(${sx.toFixed(1)}px,${sy.toFixed(1)}px,0) rotateZ(${p.rz.toFixed(2)}deg) scale(${(p.s * (0.94 + lift * 0.08)).toFixed(3)})`;
    }

    rafId = requestAnimationFrame(tick);
  }

  function cleanupIfDetached() {
    if (!root.isConnected) cleanup();
  }

  function onVisibilityChange() {
    if (disposed || !root.isConnected) return;
    if (document.hidden) {
      cancelAnimationFrame(rafId);
      rafId = 0;
      lastTs = 0;
    } else if (!rafId) {
      lastTs = 0;
      rafId = requestAnimationFrame(tick);
    }
  }
  document.addEventListener("visibilitychange", onVisibilityChange);

  function cleanup() {
    if (disposed) return;
    disposed = true;
    if (loaderCtl) loaderCtl.dispose();
    cancelAnimationFrame(rafId);
    clearInterval(miniTimer);
    clearTimeout(focusOpenTimer);
    clearTimeout(toastTimer);
    resizeObs.disconnect();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    document.removeEventListener("swup:content:replace", cleanupIfDetached);
    document.removeEventListener("click", onDocClick);
    window.removeEventListener("keydown", onKeyDown);
    tooltipEl.classList.remove("is-show");
    window.__ELECMARK_FOLIO_CLEANUP__ = null;
  }

  window.__ELECMARK_FOLIO_CLEANUP__ = cleanup;
  document.addEventListener("swup:content:replace", cleanupIfDetached);

  if (loaderCtl) loaderCtl.setTask("dom", 1);

  // Wait briefly for book cover thumbnails so covers & palettes are crisp before revealing!
  const coverImgs = Array.from(stage.querySelectorAll("img"));
  let loadedCovers = 0;
  const totalCovers = Math.max(1, coverImgs.length);
  const bumpCover = () => {
    loadedCovers++;
    if (loaderCtl) loaderCtl.setTask("covers", loadedCovers / totalCovers);
  };
  if (!coverImgs.length && loaderCtl) loaderCtl.setTask("covers", 1);
  const waitCovers = Promise.all(
    coverImgs.map((img) => {
      if (img.complete) {
        bumpCover();
        return Promise.resolve();
      }
      return new Promise((res) => {
        const doneOne = () => { bumpCover(); res(); };
        img.addEventListener("load", doneOne, { once: true });
        img.addEventListener("error", doneOne, { once: true });
      });
    })
  );
  await Promise.race([waitCovers, new Promise((res) => setTimeout(res, 1800))]);
  if (disposed || !root.isConnected) return;
  if (loaderCtl) loaderCtl.setTask("covers", 1);

  // Paint initial book placements cleanly before lifting the transition veil
  computeMetrics();
  buildRingLut();
  tick(performance.now());
  cancelAnimationFrame(rafId);
  lastTs = 0;
  if (loaderCtl) loaderCtl.setTask("frame", 1);
  rafId = requestAnimationFrame(tick);
  requestAnimationFrame(revealRoom);
})();
