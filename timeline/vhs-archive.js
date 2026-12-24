(async function initVhsArchive() {
  const root = document.getElementById("vhs-archive");
  if (!root) return;

  if (typeof window.__ELECMARK_VHS_CLEANUP__ === "function") {
    try { window.__ELECMARK_VHS_CLEANUP__(); } catch {}
  }

  const shelfEl = document.getElementById("vhs-shelf");
  const stageEl = document.getElementById("vhs-stage");
  const capTitleEl = document.getElementById("vhs-cap-title");
  const capSubEl = document.getElementById("vhs-cap-sub");
  const capYearEl = document.getElementById("vhs-cap-year");
  const prevBtn = document.getElementById("vhs-prev");
  const nextBtn = document.getElementById("vhs-next");
  const timelineEl = document.getElementById("vhs-timeline");
  const ticksEl = document.getElementById("vhs-tl-ticks");
  const tlDotEl = document.getElementById("vhs-tl-dot");
  const topCountEl = document.getElementById("vhs-top-count");
  const footerPosEl = document.getElementById("vhs-footer-pos");
  const indexBtn = document.getElementById("vhs-index-btn");
  const indexDrawer = document.getElementById("vhs-index-drawer");
  const indexCloseBtn = document.getElementById("vhs-index-close");
  const indexListEl = document.getElementById("vhs-index-list");
  const detailEl = document.getElementById("vhs-detail");
  const detailCloseBtn = document.getElementById("vhs-detail-close");
  const dSubEl = document.getElementById("vhs-d-sub");
  const dTitleEl = document.getElementById("vhs-d-title");
  const dMetaEl = document.getElementById("vhs-d-meta");
  const dNoteEl = document.getElementById("vhs-d-note");
  const dTagsEl = document.getElementById("vhs-d-tags");
  const dLinkEl = document.getElementById("vhs-d-link");
  const posterLinkEl = document.getElementById("vhs-poster-link");
  const posterBgEl = document.getElementById("vhs-poster-bg");
  const posterImgEl = document.getElementById("vhs-poster-img");
  const posterYearEl = document.getElementById("vhs-poster-year");
  const posterBadgeEl = document.getElementById("vhs-poster-badge");
  const posterTitleBox = document.getElementById("vhs-poster-title-box");
  const inkCircles = Array.from(document.querySelectorAll("#vhs-ink-circles circle"));

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const loaderEl = document.getElementById("vhs-loader");
  const loaderCtl = typeof window.__EM_CREATE_LOADER__ === "function"
    ? window.__EM_CREATE_LOADER__(loaderEl, {
        defaultStatus: "正在初始化时间档案馆…",
        readyStatus: "时间档案馆已就绪",
        stages: [
          [1, "正在加载时间轴样式与档案数据…"],
          [35, "正在加载磁带封面与缩略图…"],
          [88, "正在装配 3D 弧形档案架…"],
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
  const revealArchive = () => {
    if (loaderCtl) {
      loaderCtl.finish("时间档案馆已就绪", () => {
        if (root.isConnected) root.classList.add("is-ready");
      });
    } else {
      root.classList.add("is-ready");
      if (loaderEl) loaderEl.classList.add("is-done");
    }
  };

  let items = [];
  try {
    const cssWait = (typeof window.__EM_WAIT_CSS__ === "function"
      ? window.__EM_WAIT_CSS__("vhs-archive.css", 3200)
      : Promise.resolve()
    ).then(() => { if (loaderCtl) loaderCtl.setTask("css", 1); });
    const dataWait = fetch(root.dataset.source || "/timeline/data.json")
      .then((resp) => {
        if (loaderCtl) loaderCtl.setTask("data", 0.6);
        return resp.json();
      })
      .then((json) => {
        if (loaderCtl) loaderCtl.setTask("data", 1);
        return json;
      });
    const [json] = await Promise.all([dataWait, cssWait]);
    items = Array.isArray(json.items) ? json.items : [];
  } catch (err) {
    console.error("[VhsArchive] Failed to load timeline data:", err);
  }
  if (!items.length) {
    revealArchive();
    return;
  }

  // Curated archival screen-print palettes (inspired by Leon Vasari cobalt / vermilion / ink / forest / ochre)
  const PALETTES = [
    { bg: "#1f3fb0", ink: "#f3f0ea", spBg: "#183392", spInk: "#f3f0ea" },
    { bg: "#c93b27", ink: "#f7f2e8", spBg: "#a82d1c", spInk: "#f7f2e8" },
    { bg: "#1d1d1b", ink: "#ece8e0", spBg: "#262522", spInk: "#ece8e0" },
    { bg: "#1f4a3a", ink: "#efe9dc", spBg: "#16382b", spInk: "#efe9dc" },
    { bg: "#c78624", ink: "#141414", spBg: "#b07319", spInk: "#f7f2e8" },
    { bg: "#2b4263", ink: "#f3f0ea", spBg: "#20334e", spInk: "#f3f0ea" },
    { bg: "#6c2e4b", ink: "#f5efe6", spBg: "#57223b", spInk: "#f5efe6" },
    { bg: "#e4ddd0", ink: "#1f3fb0", spBg: "#d6cebf", spInk: "#141414" },
  ];

  function badgeCode(item) {
    const joined = [...(item.categories || []), ...(item.tags || []), item.title].join(" ").toLowerCase();
    if (joined.includes("unreal")) return "UE5";
    if (joined.includes("unity")) return "UNITY";
    if (joined.includes("opengl")) return "GL";
    if (joined.includes("blender")) return "3D";
    if (joined.includes("图像处理")) return "CV";
    if (joined.includes("软件性能") || joined.includes("mit")) return "MIT";
    if (joined.includes("去噪") || joined.includes("cbdnet")) return "AI";
    if (joined.includes("蓝桥杯")) return "AWARD";
    if (joined.includes("c++")) return "C++";
    if (joined.includes("java")) return "JAVA";
    return "LOG";
  }

  function splitTitleAndKind(t, item) {
    const m = t.match(/《([^》]+)》\s*(.*)/);
    if (m) {
      const base = m[1].trim();
      const tail = (m[2] || "").trim();
      let kind = tail;
      if (!kind) {
        const tagKind = (item.tags || []).find((x) => /报告|毕设|毕业设计|作业|笔记|源码/.test(x));
        kind = tagKind || (item.categories && item.categories[item.categories.length - 1]) || "项目档案";
      }
      return { short: base, kind };
    }
    const parts = t.split("——");
    if (parts.length > 1) {
      const rest = parts.slice(1).join("——").trim();
      const dash = rest.match(/^(.*?)(技术报告|项目报告|学习报告|毕业设计|改编练习)$/);
      if (dash && dash[1].trim()) return { short: dash[1].trim(), kind: dash[2] };
      return { short: rest, kind: parts[0].trim() };
    }
    const sprint = t.match(/^(.*?)-(Alpha冲刺\d+|Beta冲刺\d+)$/i);
    if (sprint) return { short: "云去噪网站", kind: sprint[2] };
    return { short: t.trim(), kind: (item.categories && item.categories[0]) || "随笔日志" };
  }

  const POSTS = items.map((it, i) => {
    const pal = PALETTES[i % PALETTES.length];
    const decYear = it.year + (it.month - 1 + (it.day - 1) / 31) / 12;
    const { short, kind } = splitTitleAndKind(it.title, it);
    const spineTitle = kind && /技术报告|项目报告|学习报告|毕业设计/.test(kind)
      ? `${short}·${kind.replace("报告", "").replace("设计", "")}`
      : short;
    const catLine = ((it.categories && it.categories.length ? it.categories : it.tags) || ["ARCHIVE"]).slice(0, 2).join(" / ").toUpperCase();
    return {
      ...it,
      idx: i,
      decYear,
      badge: badgeCode(it),
      short,
      kind,
      spineTitle,
      genre: (it.categories && it.categories[0]) || "随笔日志",
      subline: kind && !catLine.includes(kind.toUpperCase()) ? `${kind}  ·  ${catLine}` : catLine,
      imgUrl: it.image ? encodeURI(it.image) : "",
      postUrl: encodeURI(it.url),
      pal,
    };
  });

  topCountEl.textContent = `${POSTS.length} 篇档案`;

  // Ensure enough virtual tapes to fill the full curved arc (~33..36 tapes)
  const N = POSTS.length;
  const COPIES = N < 24 ? Math.ceil(36 / N) : 1;
  const TOTAL = N * COPIES;
  let activeIdx = -1;

  // Extract average color from loaded thumbnail so VHS tapes with thumbnails match their artwork too
  function extractAverageTapePalette(imgEl) {
    try {
      const S = 24;
      const c = document.createElement("canvas");
      c.width = c.height = S;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(imgEl, 0, 0, S, S);
      const data = ctx.getImageData(0, 0, S, S).data;
      let rSum = 0, gSum = 0, bSum = 0, wSum = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 100) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const max = Math.max(r, g, b), min = Math.min(r, g, b);
        const w = 0.65 + (max > 0 ? (max - min) / max : 0) * 1.1;
        rSum += r * w; gSum += g * w; bSum += b * w; wSum += w;
      }
      if (!wSum) return null;
      const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
      const toHex = (rr, gg, bb) => "#" + [rr, gg, bb].map((v) => clamp(v).toString(16).padStart(2, "0")).join("");
      const r = rSum / wSum, g = gSum / wSum, b = bSum / wSum;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      return {
        bg: toHex(r, g, b),
        ink: luma > 156 ? "#14171c" : "#f5f7fb",
        spBg: toHex(r * 0.78, g * 0.78, b * 0.78),
        spInk: luma * 0.78 > 142 ? "#14171c" : "#f5f7fb",
      };
    } catch {
      return null;
    }
  }

  // Timeline ruler bounds (tightly fitted from earliest post month to latest post month)
  const firstPost = POSTS[0];
  const lastPost = POSTS[N - 1];
  const startMonthTotal = firstPost.year * 12 + (firstPost.month - 1);
  const endMonthTotal = lastPost.year * 12 + (lastPost.month - 1);
  const minYear = startMonthTotal / 12;
  const maxYear = (endMonthTotal + 1) / 12;
  const spanYears = Math.max(0.25, maxYear - minYear);

  // Build bottom timeline ruler with every month tick, year/month labels, and color-matched dots for every post!
  const tlPostDots = [];
  (function buildRuler() {
    ticksEl.innerHTML = "";
    const totalMonths = endMonthTotal - startMonthTotal + 1;
    for (let k = 0; k <= totalMonths; k++) {
      const mAbs = startMonthTotal + k;
      const yr = Math.floor(mAbs / 12);
      const mo = (mAbs % 12) + 1; // 1..12
      const pct = (k / totalMonths) * 100;
      const isJan = mo === 1;
      const isQuarter = mo === 4 || mo === 7 || mo === 10;
      const isEdge = k === 0 || k === totalMonths;

      const tick = document.createElement("div");
      tick.className = "vhs-tl-tick " + (isJan || isEdge ? "is-major" : isQuarter ? "is-quarter" : "is-minor");
      tick.style.left = pct.toFixed(3) + "%";
      ticksEl.appendChild(tick);

      if (isJan || isEdge) {
        const lbl = document.createElement("div");
        lbl.className = "vhs-tl-yr" + (k === 0 ? " is-first" : k === totalMonths ? " is-last" : "");
        lbl.style.left = pct.toFixed(3) + "%";
        lbl.textContent = isJan ? `${yr}年` : `${yr}.${String(mo).padStart(2, "0")}`;
        ticksEl.appendChild(lbl);
      } else if (isQuarter && pct > 4.5 && pct < 95.5) {
        const mlbl = document.createElement("div");
        mlbl.className = "vhs-tl-mo";
        mlbl.style.left = pct.toFixed(3) + "%";
        mlbl.textContent = `${mo}月`;
        ticksEl.appendChild(mlbl);
      }
    }

    let postsLayer = timelineEl.querySelector(".vhs-tl-posts");
    if (!postsLayer) {
      postsLayer = document.createElement("div");
      postsLayer.className = "vhs-tl-posts";
      timelineEl.insertBefore(postsLayer, tlDotEl);
    }
    postsLayer.innerHTML = "";
    POSTS.forEach((p, idx) => {
      const pct = Math.max(0, Math.min(100, ((p.decYear - minYear) / spanYears) * 100));
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "vhs-tl-post-dot";
      dot.style.left = pct.toFixed(3) + "%";
      dot.style.setProperty("--dot-c", p.pal.bg);
      dot.setAttribute("data-tip", `${p.date.slice(0, 7).replace("-", ".")} · ${p.short}`);
      dot.setAttribute("aria-label", `${p.date} ${p.title}`);
      dot.addEventListener("click", (e) => {
        e.stopPropagation();
        if (detailOpen) return;
        jumpToPostIdx(idx);
      });
      postsLayer.appendChild(dot);
      tlPostDots.push(dot);
    });
  })();

  // Build Index Drawer grouped by year (newest first)
  (function buildIndexDrawer() {
    const byYear = new Map();
    for (let i = N - 1; i >= 0; i--) {
      const p = POSTS[i];
      if (!byYear.has(p.year)) byYear.set(p.year, []);
      byYear.get(p.year).push(p);
    }
    let html = "";
    byYear.forEach((arr, yr) => {
      html += `<div class="vhs-idx-year">${yr} · ${arr.length} 篇</div>`;
      arr.forEach((p) => {
        html += `<button type="button" class="vhs-idx-row" data-jump="${p.idx}">
          <span>${p.title}</span>
          <span class="vhs-idx-date">${p.date.slice(5)}</span>
        </button>`;
      });
    });
    indexListEl.innerHTML = html;
  })();

  // =========================================================================
  // BUILD CURVED 3D VHS TAPES
  // =========================================================================
  const tapes = [];
  for (let v = 0; v < TOTAL; v++) {
    const p = POSTS[v % N];
    const el = document.createElement("div");
    el.className = "vhs-tape";
    el.dataset.v = String(v);
    el.style.setProperty("--sp-bg", p.pal.spBg);
    el.style.setProperty("--sp-ink", p.pal.spInk);
    el.style.setProperty("--cv-bg", p.pal.bg);
    el.style.setProperty("--cv-ink", p.pal.ink);

    const artHtml = p.imgUrl
      ? `<img src="${p.imgUrl}" alt="${p.short}" loading="lazy" draggable="false">`
      : `<div class="vhs-cv-pattern"><span>${p.badge}</span></div>`;
    const spThumbHtml = p.imgUrl
      ? `<img src="${p.imgUrl}" alt="" loading="lazy" draggable="false">`
      : `<div style="width:100%;height:100%;background:${p.pal.bg};display:grid;place-items:center;font-weight:700;font-size:9px;opacity:.8">${p.badge}</div>`;

    el.innerHTML = `
      <div class="vhs-face vhs-sp">
        <div class="vhs-sp-thumb">${spThumbHtml}</div>
        <div class="vhs-sp-title">${p.spineTitle}</div>
        <div class="vhs-sp-foot">
          <span class="vhs-sp-year">${p.year}</span>
          <span class="vhs-sp-badge">${p.badge}</span>
        </div>
      </div>
      <div class="vhs-face vhs-cv">
        <div class="vhs-cv-head">AN ELECMARK ARCHIVE</div>
        <div class="vhs-cv-title">${p.short}</div>
        <div class="vhs-cv-sub">${p.kind}</div>
        <div class="vhs-cv-art">${artHtml}</div>
        <div class="vhs-cv-foot">
          <span>${p.date}</span>
          <span class="vhs-cv-badge">${p.badge}</span>
        </div>
      </div>
    `;
    stageEl.appendChild(el);
    const cvImg = el.querySelector(".vhs-cv-art img");
    if (cvImg) {
      const applyTapeAvg = () => {
        const pal = extractAverageTapePalette(cvImg);
        if (!pal) return;
        p.pal = pal;
        el.style.setProperty("--sp-bg", pal.spBg);
        el.style.setProperty("--sp-ink", pal.spInk);
        el.style.setProperty("--cv-bg", pal.bg);
        el.style.setProperty("--cv-ink", pal.ink);
        if (tlPostDots[p.idx]) tlPostDots[p.idx].style.setProperty("--dot-c", pal.bg);
        if (p.idx === activeIdx) tlDotEl.style.setProperty("--active-c", pal.bg);
      };
      if (cvImg.complete && cvImg.naturalWidth > 0) applyTapeAvg();
      else cvImg.addEventListener("load", applyTapeAvg, { once: true });
    }
    tapes.push({
      v,
      post: p,
      el,
      spEl: el.querySelector(".vhs-sp"),
      cvEl: el.querySelector(".vhs-cv"),
      lift: 0,
      lastRel: 0,
    });
  }

  // =========================================================================
  // EXACT CURVED BOWL ARC GEOMETRY
  // =========================================================================
  const P_PERSP = 1400;
  let H = 360, ws = 61, d = 190, gap = 12, U = 468, W = 1280, stageH = 760;
  let XS = [];

  function measureGeometry() {
    W = root.clientWidth || window.innerWidth;
    stageH = root.clientHeight || window.innerHeight;
    // Measure computed --H using a probe
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;height:var(--H);pointer-events:none;";
    root.appendChild(probe);
    H = Math.max(180, probe.getBoundingClientRect().height || stageH * 0.44);
    probe.remove();

    ws = (H * 142) / 840;
    d = (H * 474) / 900;
    gap = H * 0.035;
    U = W < 768 ? H * 1.05 : H * 1.3;

    root.style.setProperty("--ws", ws.toFixed(2) + "px");
    root.style.setProperty("--d", d.toFixed(2) + "px");

    // Precompute screen-x integral table XS in 2px steps from 0 to 3U
    const steps = Math.ceil((3 * U) / 2) + 4;
    XS = new Float64Array(steps);
    let acc = 0;
    for (let i = 1; i < steps; i++) {
      const u = i * 2;
      acc += 2 / (1 + Math.pow(u / U, 1.6));
      XS[i] = acc;
    }
  }
  measureGeometry();

  function relIndex(v, s) {
    let r = (((v - s) % TOTAL) + TOTAL) % TOTAL;
    if (r >= TOTAL / 2) r -= TOTAL;
    return r;
  }

  function smoothstep(x) {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  }

  function arcLength(r) {
    let B;
    if (Math.abs(r) < 1) B = (r + Math.sin(Math.PI * r) / Math.PI) * 0.5;
    else B = r > 0 ? 0.5 : -0.5;
    return r * (ws + gap) + (d - ws + 1.4 * gap) * B;
  }

  function scl(u) {
    return 1 / (1 + Math.pow(Math.abs(u) / U, 1.6));
  }

  function xsc(u) {
    const au = Math.abs(u);
    const f = au * 0.5;
    const i0 = Math.min(XS.length - 2, Math.floor(f));
    const frac = f - i0;
    const val = XS[i0] + (XS[i0 + 1] - XS[i0]) * frac;
    return u < 0 ? -val : val;
  }

  // =========================================================================
  // CAPTION MASK-SLIDE (Velocity-Adaptive Web Animations API — Zero Overlap!)
  // =========================================================================
  function slideText(maskEl, text, dir, speed = 0) {
    const existing = Array.from(maskEl.querySelectorAll("span"));

    // Immediately drop any already-exiting spans so rapid dragging never stacks text
    const activeSpans = [];
    for (const el of existing) {
      if (el.dataset.exiting === "1") {
        el.getAnimations().forEach((a) => a.cancel());
        el.remove();
      } else {
        activeSpans.push(el);
      }
    }

    const next = document.createElement("span");
    next.textContent = text;
    maskEl.appendChild(next);

    // Ultra-fast scrubbing or reduced motion -> instant crisp swap with zero blur/lag
    if (reduceMotion.matches || !activeSpans.length || speed > 14) {
      activeSpans.forEach((el) => {
        el.getAnimations().forEach((a) => a.cancel());
        el.remove();
      });
      return;
    }

    // Scale animation duration smoothly with drag/scroll velocity (460ms calm -> 85ms fast drag)
    const dur = Math.round(Math.max(85, Math.min(460, 480 / Math.max(1, speed * 0.72))));
    const dSign = dir >= 0 ? 1 : -1;
    const ease = speed > 4 ? "cubic-bezier(.25,.9,.35,1)" : "cubic-bezier(.2,.8,.2,1)";

    next.animate(
      [
        { transform: `translateY(${dSign * 105}%)`, opacity: 0.2 },
        { transform: "translateY(0%)", opacity: 1 },
      ],
      { duration: dur, easing: ease, fill: "both" }
    );

    activeSpans.forEach((old) => {
      old.dataset.exiting = "1";
      // Read live current translateY so interrupting a mid-flight span never jumps back to 0%
      const mat = new DOMMatrixReadOnly(getComputedStyle(old).transform);
      const startY = Number.isFinite(mat.m42) ? mat.m42 : 0;
      old.getAnimations().forEach((a) => a.cancel());
      const anim = old.animate(
        [
          { transform: `translateY(${startY.toFixed(1)}px)`, opacity: 1 },
          { transform: `translateY(${-dSign * 105}%)`, opacity: 0 },
        ],
        { duration: Math.round(dur * 0.82), easing: ease, fill: "both" }
      );
      anim.onfinish = () => old.remove();
      anim.oncancel = () => old.remove();
    });
  }

  // Start on the newest post (index N - 1) so visitors see latest highlights immediately!
  let s = N - 1;
  let T = N - 1;
  let displayYear = POSTS[N - 1].decYear;

  function syncCaption(idx, dir, speed = 0) {
    if (idx === activeIdx) return;
    activeIdx = idx;
    const p = POSTS[idx];
    slideText(capTitleEl, p.short, dir, speed);
    slideText(capSubEl, p.subline, dir, speed);
    slideText(capYearEl, `${p.date} — ${p.genre}`, dir, speed);
    footerPosEl.textContent = `${String(idx + 1).padStart(2, "0")} / ${String(N).padStart(2, "0")}`;
    tlDotEl.style.setProperty("--active-c", p.pal.bg);
    tlPostDots.forEach((dot, i) => dot.classList.toggle("is-active", i === idx));
    indexListEl.querySelectorAll(".vhs-idx-row").forEach((row) => {
      row.classList.toggle("is-active", Number(row.dataset.jump) === idx);
    });
  }
  syncCaption(N - 1, 1, 0);

  // =========================================================================
  // FULL-SCREEN ARCHIVAL DETAIL SHEET + INK BLEED POSTER
  // =========================================================================
  let detailOpen = false;
  let detailAnims = [];
  const INK_DELAYS = [0, 120, 220, 300, 360, 420, 180];

  function getActiveCoverRect() {
    const curV = ((Math.round(T) % TOTAL) + TOTAL) % TOTAL;
    const tape = tapes[curV];
    const rootRect = root.getBoundingClientRect();
    if (!tape) return { top: rootRect.height * 0.25, right: rootRect.width * 0.4, bottom: rootRect.height * 0.25, left: rootRect.width * 0.4 };
    const r = tape.cvEl.getBoundingClientRect();
    return {
      top: Math.max(0, r.top - rootRect.top),
      right: Math.max(0, rootRect.right - r.right),
      bottom: Math.max(0, rootRect.bottom - r.bottom),
      left: Math.max(0, r.left - rootRect.left),
    };
  }

  function openDetail(postIdx) {
    if (detailOpen) return;
    detailOpen = true;
    T = Math.round(T);
    s = T;
    indexDrawer.classList.remove("is-open");
    indexBtn.setAttribute("aria-expanded", "false");

    const p = POSTS[postIdx];
    dSubEl.textContent = p.subline;
    dTitleEl.textContent = p.title;
    dMetaEl.textContent = `${p.date}  /  ${p.genre}  /  约 ${p.mins} 分钟阅读`;
    dNoteEl.textContent = p.note || "收录于 Elecmark 个人技术博客时间档案。点击下方按钮阅读完整全文。";
    if (dTagsEl) {
      dTagsEl.innerHTML = (p.tags || []).slice(0, 6).map((t) => `<span class="vhs-d-tag"># ${t}</span>`).join("");
    }
    dLinkEl.href = p.postUrl;
    if (posterLinkEl) posterLinkEl.href = p.postUrl;

    posterBgEl.setAttribute("fill", p.pal.bg);
    posterImgEl.setAttribute("href", p.imgUrl || "");
    posterImgEl.style.display = p.imgUrl ? "" : "none";
    posterYearEl.textContent = String(p.year);
    posterBadgeEl.textContent = p.badge;
    posterTitleBox.textContent = p.short;

    detailAnims.forEach((a) => { try { a.cancel(); } catch {} });
    detailAnims = [];
    inkCircles.forEach((c) => c.setAttribute("r", "0"));

    const box = getActiveCoverRect();
    const fromClip = `inset(${box.top.toFixed(1)}px ${box.right.toFixed(1)}px ${box.bottom.toFixed(1)}px ${box.left.toFixed(1)}px round 3px)`;
    const toClip = "inset(0px 0px 0px 0px round 0px)";

    detailEl.classList.add("is-mounted");
    detailEl.setAttribute("aria-hidden", "false");

    const dur = reduceMotion.matches ? 1 : 1050;
    detailAnims.push(
      detailEl.animate(
        [{ clipPath: fromClip }, { clipPath: toClip }],
        { duration: dur, easing: "cubic-bezier(.76,0,.18,1)", fill: "both" }
      )
    );

    const lines = Array.from(detailEl.querySelectorAll(".vhs-dmask > *"));
    lines.forEach((el, i) => {
      detailAnims.push(
        el.animate(
          [{ transform: "translateY(112%)" }, { transform: "translateY(0%)" }],
          {
            duration: reduceMotion.matches ? 1 : 900,
            delay: reduceMotion.matches ? 0 : 520 + i * 70,
            easing: "cubic-bezier(.2,.8,.2,1)",
            fill: "both",
          }
        )
      );
    });

    // Ink bleed circles (r: 0 -> 720 via RAF for rock-solid SVG attribute animation across browsers)
    const startAt = performance.now() + (reduceMotion.matches ? -5000 : 480);
    function animateInk(now) {
      if (!detailOpen) return;
      let done = true;
      for (let i = 0; i < inkCircles.length; i++) {
        const t = (now - (startAt + INK_DELAYS[i])) / 1250;
        if (t < 1) done = false;
        const k = Math.max(0, Math.min(1, t));
        const eased = 1 - Math.pow(1 - k, 3);
        inkCircles[i].setAttribute("r", (eased * 880).toFixed(1));
      }
      if (!done) requestAnimationFrame(animateInk);
    }
    requestAnimationFrame(animateInk);
  }

  function closeDetail() {
    if (!detailOpen) return;
    detailOpen = false;
    const box = getActiveCoverRect();
    const toClip = `inset(${box.top.toFixed(1)}px ${box.right.toFixed(1)}px ${box.bottom.toFixed(1)}px ${box.left.toFixed(1)}px round 3px)`;
    const anim = detailEl.animate(
      [{ clipPath: "inset(0px 0px 0px 0px round 0px)" }, { clipPath: toClip }],
      { duration: reduceMotion.matches ? 1 : 780, easing: "cubic-bezier(.76,0,.18,1)", fill: "both" }
    );
    anim.onfinish = () => {
      if (!detailOpen) {
        detailEl.classList.remove("is-mounted");
        detailEl.setAttribute("aria-hidden", "true");
        detailAnims.forEach((a) => { try { a.cancel(); } catch {} });
        detailAnims = [];
      }
    };
  }

  // =========================================================================
  // INPUTS: STANDARD NATIVE MOUSE CLICK, DRAG, WHEEL, TIMELINE & KEYS
  // =========================================================================
  let dragging = false;
  let dragStartX = 0;
  let dragT0 = 0;
  let dragMoved = false;
  let downTapeV = -1;
  let dragPointerId = -1;
  let hoveredV = -1;
  let mx = W * 0.5, my = stageH * 0.5;
  let tiltX = 0, tiltY = 0;
  let wheelSnapTimer = 0;
  let pointerInside = false;

  function jumpToPostIdx(targetIdx) {
    const curMod = ((Math.round(T) % N) + N) % N;
    let diff = targetIdx - curMod;
    if (diff > N / 2) diff -= N;
    if (diff < -N / 2) diff += N;
    T = Math.round(T) + diff;
  }

  // Reliable hit-tester that handles CSS 3D rotateY(-90deg) center cover cleanly across browsers
  function findTapeAtPoint(clientX, clientY, fallbackTarget) {
    // 1) Always check the frontmost active cover rect first
    const centerV = ((Math.round(s) % TOTAL) + TOTAL) % TOTAL;
    const centerTape = tapes[centerV];
    if (centerTape && centerTape.el.style.display !== "none") {
      const cr = centerTape.cvEl.getBoundingClientRect();
      if (clientX >= cr.left && clientX <= cr.right && clientY >= cr.top && clientY <= cr.bottom) {
        return centerV;
      }
    }
    // 2) Fast DOM target check for side spines
    const hitDom = fallbackTarget && fallbackTarget.closest ? fallbackTarget.closest(".vhs-tape") : null;
    if (hitDom) return Number(hitDom.dataset.v);
    // 3) Fallback geometric check across visible spines (frontmost z-index wins)
    let bestV = -1, bestZ = -Infinity;
    for (let i = 0; i < tapes.length; i++) {
      const t = tapes[i];
      if (t.el.style.display === "none") continue;
      const sr = t.spEl.getBoundingClientRect();
      if (clientX >= sr.left && clientX <= sr.right && clientY >= sr.top && clientY <= sr.bottom) {
        const zi = Number(t.el.style.zIndex || 0);
        if (zi > bestZ) { bestZ = zi; bestV = t.v; }
      }
    }
    return bestV;
  }

  function onShelfPointerDown(e) {
    if (detailOpen || (e.button !== 0 && e.pointerType === "mouse")) return;
    dragging = true;
    dragStartX = e.clientX;
    dragT0 = T;
    dragMoved = false;
    dragPointerId = e.pointerId;
    downTapeV = findTapeAtPoint(e.clientX, e.clientY, e.target);
  }

  function onRootPointerMove(e) {
    const rect = root.getBoundingClientRect();
    mx = e.clientX - rect.left;
    my = e.clientY - rect.top;
    pointerInside = true;

    if (dragging) {
      const dx = e.clientX - dragStartX;
      if (!dragMoved && Math.abs(dx) > 6) {
        dragMoved = true;
        shelfEl.classList.add("is-dragging");
        try { shelfEl.setPointerCapture(dragPointerId); } catch {}
      }
      if (dragMoved) {
        T = dragT0 - dx / Math.max(24, ws + gap);
      }
    }

    hoveredV = detailOpen ? -1 : findTapeAtPoint(e.clientX, e.clientY, e.target);
    if (!dragMoved) {
      shelfEl.style.cursor = hoveredV >= 0 ? "pointer" : "grab";
    }
  }

  function onShelfPointerUp(e) {
    if (!dragging) return;
    const wasMoved = dragMoved;
    const clickedV = downTapeV;
    dragging = false;
    dragMoved = false;
    downTapeV = -1;
    shelfEl.classList.remove("is-dragging");
    if (shelfEl.hasPointerCapture(e.pointerId)) shelfEl.releasePointerCapture(e.pointerId);

    if (wasMoved) {
      T = Math.round(T);
    } else if (clickedV >= 0) {
      const r = relIndex(clickedV, s);
      if (Math.abs(r) < 0.45) {
        openDetail(POSTS[clickedV % N].idx);
      } else {
        T = Math.round(T + r);
      }
    }
  }

  function onRootPointerLeave() {
    pointerInside = false;
    hoveredV = -1;
  }

  function onWheel(e) {
    if (detailOpen || indexDrawer.classList.contains("is-open")) return;
    e.preventDefault();
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    T += (delta / Math.max(24, ws + gap)) * 0.45;
    clearTimeout(wheelSnapTimer);
    wheelSnapTimer = setTimeout(() => {
      T = Math.round(T);
    }, 160);
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      if (detailOpen) closeDetail();
      else if (indexDrawer.classList.contains("is-open")) {
        indexDrawer.classList.remove("is-open");
        indexBtn.setAttribute("aria-expanded", "false");
      }
      return;
    }
    if (detailOpen) return;
    if (e.key === "ArrowRight") { e.preventDefault(); T = Math.round(T) + 1; }
    else if (e.key === "ArrowLeft") { e.preventDefault(); T = Math.round(T) - 1; }
    else if (e.key === "Enter") {
      e.preventDefault();
      openDetail(((Math.round(T) % N) + N) % N);
    }
  }

  function onTimelineClick(e) {
    if (detailOpen) return;
    const r = timelineEl.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
    const targetYear = minYear + frac * spanYears;
    let bestIdx = 0, bestDiff = Infinity;
    for (let i = 0; i < N; i++) {
      const df = Math.abs(POSTS[i].decYear - targetYear);
      if (df < bestDiff) { bestDiff = df; bestIdx = i; }
    }
    jumpToPostIdx(bestIdx);
  }

  shelfEl.addEventListener("pointerdown", onShelfPointerDown);
  shelfEl.addEventListener("pointerup", onShelfPointerUp);
  shelfEl.addEventListener("pointercancel", onShelfPointerUp);
  root.addEventListener("pointermove", onRootPointerMove);
  root.addEventListener("pointerleave", onRootPointerLeave);
  root.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);

  prevBtn.addEventListener("click", () => { T = Math.round(T) - 1; });
  nextBtn.addEventListener("click", () => { T = Math.round(T) + 1; });
  detailCloseBtn.addEventListener("click", closeDetail);
  timelineEl.addEventListener("click", onTimelineClick);

  const indexWrap = document.getElementById("vhs-index-wrap");
  function setIndexOpen(open) {
    indexDrawer.classList.toggle("is-open", open);
    indexBtn.setAttribute("aria-expanded", String(open));
    indexDrawer.setAttribute("aria-hidden", String(!open));
  }
  function onDocClick(e) {
    if (!indexDrawer.classList.contains("is-open")) return;
    if (indexWrap && !indexWrap.contains(e.target)) {
      setIndexOpen(false);
    }
  }
  document.addEventListener("click", onDocClick);

  indexBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    setIndexOpen(!indexDrawer.classList.contains("is-open"));
  });
  indexCloseBtn.addEventListener("click", () => setIndexOpen(false));
  indexListEl.addEventListener("click", (e) => {
    const row = e.target.closest(".vhs-idx-row");
    if (!row) return;
    jumpToPostIdx(Number(row.dataset.jump));
    setIndexOpen(false);
  });

  const resizeObs = new ResizeObserver(measureGeometry);
  resizeObs.observe(root);

  // =========================================================================
  // SINGLE REQUESTANIMATIONFRAME LOOP
  // =========================================================================
  let rafId = 0;
  let lastTs = 0;
  let disposed = false;

  function tick(ts) {
    if (disposed) return;
    if (!root.isConnected) {
      cleanup();
      return;
    }
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;

    // Spring towards target index T (track velocity for caption animation speed matching)
    const prevS = s;
    if (reduceMotion.matches) {
      s = T;
    } else {
      const kSpring = dragging ? 18 : 5.2;
      s += (T - s) * (1 - Math.exp(-kSpring * dt));
    }
    const scrollSpeed = Math.max(Math.abs(s - prevS) / Math.max(0.008, dt), Math.abs(T - s) * 3.2);
    // Prevent float drift after many loops
    if (Math.abs(s) > TOTAL * 4) {
      const shift = Math.trunc(s / TOTAL) * TOTAL;
      s -= shift;
      T -= shift;
    }

    const curIdx = ((Math.round(s) % N) + N) % N;
    if (curIdx !== activeIdx) {
      syncCaption(curIdx, T >= s ? 1 : -1, scrollSpeed);
    }

    // Cover tilt tracking
    const cyPx = stageH * (W < 768 ? 0.43 : 0.41);
    const settled = Math.abs(T - s) < 0.3 && !detailOpen;
    const onCover = pointerInside && settled && Math.abs(mx - W * 0.5) < d * 0.55 && Math.abs(my - cyPx) < H * 0.55;
    const targetTiltY = onCover ? ((mx - W * 0.5) / (d * 0.55)) * 8 : pointerInside ? ((mx - W * 0.5) / Math.max(1, W)) * 4 : 0;
    const targetTiltX = onCover ? (-(my - cyPx) / (H * 0.5)) * 5 : 0;
    const tiltLerp = reduceMotion.matches ? 1 : 1 - Math.exp(-7 * dt);
    tiltY += (targetTiltY - tiltY) * tiltLerp;
    tiltX += (targetTiltX - tiltX) * tiltLerp;

    // Timeline dot interpolation
    const f0 = Math.floor(s);
    const frac = s - f0;
    const y0 = POSTS[((f0 % N) + N) % N].decYear;
    const y1 = POSTS[(((f0 + 1) % N) + N) % N].decYear;
    let targetYr;
    if (Math.abs(y1 - y0) > spanYears * 0.65) {
      targetYr = frac < 0.5 ? y0 : y1;
    } else {
      targetYr = y0 + (y1 - y0) * frac;
    }
    if (reduceMotion.matches || Math.abs(targetYr - displayYear) > 2.2) {
      displayYear = targetYr;
    } else {
      displayYear += (targetYr - displayYear) * (1 - Math.exp(-14 * dt));
    }
    const dotPct = Math.max(0, Math.min(100, ((displayYear - minYear) / spanYears) * 100));
    const dotLeftStr = dotPct.toFixed(3) + "%";
    if (tlDotEl._lastLeft !== dotLeftStr) {
      tlDotEl._lastLeft = dotLeftStr;
      tlDotEl.style.left = dotLeftStr;
    }
    const ymYear = Math.floor(displayYear);
    const ymMonth = Math.min(12, Math.max(1, Math.floor((displayYear - ymYear) * 12) + 1));
    const ymStr = `${ymYear}.${String(ymMonth).padStart(2, "0")}`;
    if (tlDotEl._lastYm !== ymStr) {
      tlDotEl._lastYm = ymStr;
      tlDotEl.setAttribute("data-ym", ymStr);
    }

    // Per-tape 3D bowl placement (dirty-checked so idle frames emit 0 DOM mutations)
    const liftLerp = reduceMotion.matches ? 1 : 1 - Math.exp(-12 * dt);
    for (let i = 0; i < tapes.length; i++) {
      const tape = tapes[i];
      const r = relIndex(tape.v, s);
      tape.lastRel = r;
      const u = arcLength(r);

      if (Math.abs(u) > U * 1.95) {
        if (tape._vis !== false) {
          tape._vis = false;
          tape.el.style.display = "none";
        }
        continue;
      }
      if (tape._vis !== true) {
        tape._vis = true;
        tape.el.style.display = "";
      }

      const o = smoothstep(Math.max(0, 1 - Math.abs(r)));
      const sc = scl(u);
      const k = 1 / sc;

      const wantLift = hoveredV === tape.v && Math.abs(r) > 0.5 && !dragging && !detailOpen ? 1 : 0;
      tape.lift += (wantLift - tape.lift) * liftLerp;
      if (Math.abs(wantLift - tape.lift) < 0.0008) tape.lift = wantLift;

      const z = P_PERSP * (1 - k) + o * H * 0.1;
      const x = xsc(u) * k;
      const y = (H * 0.5 * (1 - sc) * 0.42 + o * H * 0.012 - tape.lift * H * 0.055) * k;
      const ry = Math.sign(u) * Math.min(1, Math.abs(u) / U) * 26 * (1 - o) - 90 * o + tiltY * o;
      const rx = tiltX * o;

      const zStr = String(Math.round(3000 + z));
      if (tape._z !== zStr) { tape._z = zStr; tape.el.style.zIndex = zStr; }
      const tfStr = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      if (tape._tf !== tfStr) { tape._tf = tfStr; tape.el.style.transform = tfStr; }

      const spShade = Math.min(0.62, o * 0.55 + (1 - sc) * 0.34).toFixed(3);
      const cvShade = ((1 - o) * 0.82).toFixed(3);
      if (tape._spS !== spShade) { tape._spS = spShade; tape.spEl.style.setProperty("--shade", spShade); }
      if (tape._cvS !== cvShade) { tape._cvS = cvShade; tape.cvEl.style.setProperty("--shade", cvShade); }
    }

    rafId = requestAnimationFrame(tick);
  }

  function cleanupIfDetached() {
    if (!root.isConnected) cleanup();
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    if (loaderCtl) loaderCtl.dispose();
    cancelAnimationFrame(rafId);
    clearTimeout(wheelSnapTimer);
    resizeObs.disconnect();
    document.removeEventListener("swup:content:replace", cleanupIfDetached);
    document.removeEventListener("click", onDocClick);
    window.removeEventListener("keydown", onKeyDown);
    detailAnims.forEach((a) => { try { a.cancel(); } catch {} });
    window.__ELECMARK_VHS_CLEANUP__ = null;
  }

  window.__ELECMARK_VHS_CLEANUP__ = cleanup;
  document.addEventListener("swup:content:replace", cleanupIfDetached);

  if (loaderCtl) loaderCtl.setTask("dom", 1);

  // Measure & place initial tapes once, wait briefly for visible tape cover thumbnails, then lift veil cleanly!
  measureGeometry();
  tick(performance.now());
  cancelAnimationFrame(rafId);
  lastTs = 0;
  const visibleImgs = Array.from(stageEl.querySelectorAll(".vhs-tape"))
    .filter((el) => el.style.display !== "none")
    .flatMap((el) => Array.from(el.querySelectorAll("img")));
  let loadedCovers = 0;
  const totalCovers = Math.max(1, visibleImgs.length);
  const bumpCover = () => {
    loadedCovers++;
    if (loaderCtl) loaderCtl.setTask("covers", loadedCovers / totalCovers);
  };
  if (!visibleImgs.length && loaderCtl) loaderCtl.setTask("covers", 1);
  const waitVisibleCovers = Promise.all(
    visibleImgs.map((img) => {
      img.loading = "eager";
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
  await Promise.race([waitVisibleCovers, new Promise((res) => setTimeout(res, 1800))]);
  if (disposed || !root.isConnected) return;
  if (loaderCtl) loaderCtl.setTask("covers", 1);

  measureGeometry();
  if (loaderCtl) loaderCtl.setTask("frame", 1);
  rafId = requestAnimationFrame(tick);
  requestAnimationFrame(revealArchive);
})();
