// Official React Bits Lanyard (1:1 portrait [1.6, 2.25] geometry, glossy clearcoat physical material,
// grain/weave normal maps, studio PMREM reflections, silver clamp/eyelet/ring, click-to-flip & rigid-body physics)
// Enhanced with:
// - Full-hero transparent canvas (ZERO clipping boundary!) anchored in top-right sky
// - Realistic rubber-band elastic max-stretch cap (1.35x natural strap length — cannot stretch infinitely)
// - Razor-sharp 1024x1440 ELecmark cobalt personal card + custom cobalt ELECMARK woven strap
(function () {
  if (typeof window.__EM_LANYARD_CLEANUP__ === "function") {
    try { window.__EM_LANYARD_CLEANUP__(); } catch (_) {}
  }

  const wrap = document.getElementById("em-lanyard-wrap");
  const canvas = document.getElementById("em-lanyard-cv");
  if (!wrap || !canvas) return;

  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced && reduced.matches) {
    wrap.style.display = "none";
    return;
  }

  let disposed = false;

  const stats = {
    name: wrap.dataset.name || "ELecmark",
    start: wrap.dataset.start || "2023/9/24 19:02:20",
    tags: wrap.dataset.tags || "33",
    categories: wrap.dataset.categories || "20",
    posts: wrap.dataset.posts || "33",
    avatar: wrap.dataset.avatar || "/images/em-logo.png",
    stamp: "/images/pdh-logo-stamp.png",
  };

  function formatUptimeZh(startStr) {
    let start = new Date(startStr || "2023/9/24 19:02:20");
    if (isNaN(start.getTime())) start = new Date(2023, 8, 24, 19, 2, 20);
    const now = new Date();
    let years = now.getFullYear() - start.getFullYear();
    const anniv = new Date(start.getTime());
    anniv.setFullYear(start.getFullYear() + years);
    if (anniv > now) {
      years--;
      anniv.setFullYear(start.getFullYear() + years);
    }
    let rem = Math.max(0, Math.floor((now.getTime() - anniv.getTime()) / 1000));
    const days = Math.floor(rem / 86400); rem -= days * 86400;
    const hrs = Math.floor(rem / 3600); rem -= hrs * 3600;
    const mins = Math.floor(rem / 60);
    const secs = rem - mins * 60;
    const pad2 = (n) => String(n).padStart(2, "0");
    return `${Math.max(0, years)}年 ${days}天 ${pad2(hrs)}时 ${pad2(mins)}分 ${pad2(secs)}秒`;
  }

  import("/about/three.module.min.js").then((THREE) => {
    if (disposed || !wrap.isConnected || !canvas.isConnected) return;
    boot(THREE);
  }).catch((err) => {
    console.warn("[HomeLanyard] Three.js load skipped:", err);
  });

  function isDarkMode() {
    return document.documentElement.classList.contains("dark") ||
      (document.body && document.body.classList.contains("dark-mode"));
  }

  // Exact official React Bits Lanyard constants
  const CARD_W = 1.6;
  const CARD_H = 2.25;
  const THICKNESS = 0.018;
  const BEVEL = 0.007;
  const JOINTS = 4;
  const NODE_WEIGHT = 1 / 0.05;
  const MAX_STEP = 1 / 960;
  const ITERATIONS = 3;
  const SAMPLES = 72;
  const FOV = 24;
  const STRAP_WIDTH = 0.36;
  const STRAP_SCALE = STRAP_WIDTH * 0.65;
  const RING_RADIUS = 0.095;
  const RING_TUBE = 0.0135;
  const EYELET_RADIUS = 0.036;
  const CLAMP_BODY = 0.15;
  const isCompactViewport = () => window.innerWidth <= 768 || (window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
  const FACE_WIDTH = isCompactViewport() ? 640 : 1024;
  const BAND_COLUMNS = [0, 0.07, 0.93, 1];
  const BAND_BEND = [-0.95, -0.28, 0.28, 0.95];
  const FLIP_SPIN = 9;
  const MAX_STRETCH_RATIO = 2.65; // Generous rubber-band elastic ceiling (can pull far & sling freely, never infinite)

  // Matte die-cut vinyl/paper sticker helpers (faithful to React Bits Lanyard sticker aesthetic — zero rainbow foil!)
  function traceDieCutRoundedRect(ctx, x, y, w, h, r, seed) {
    const rand = seeded(seed || 41);
    const pts = [];
    const stepsPerEdge = 16;
    const cornerSteps = 10;
    const pushJittered = (px, py, nx, ny) => {
      const jitter = (rand() - 0.5) * 4.4;
      pts.push([px + nx * jitter, py + ny * jitter]);
    };
    // Top edge
    for (let i = 0; i <= stepsPerEdge; i++) {
      const t = i / stepsPerEdge;
      pushJittered(x + r + (w - 2 * r) * t, y, 0, -1);
    }
    // Top-right corner
    for (let i = 1; i < cornerSteps; i++) {
      const a = -Math.PI / 2 + (Math.PI / 2) * (i / cornerSteps);
      pushJittered(x + w - r + Math.cos(a) * r, y + r + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
    // Right edge
    for (let i = 0; i <= stepsPerEdge; i++) {
      const t = i / stepsPerEdge;
      pushJittered(x + w, y + r + (h - 2 * r) * t, 1, 0);
    }
    // Bottom-right corner
    for (let i = 1; i < cornerSteps; i++) {
      const a = (Math.PI / 2) * (i / cornerSteps);
      pushJittered(x + w - r + Math.cos(a) * r, y + h - r + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
    // Bottom edge
    for (let i = 0; i <= stepsPerEdge; i++) {
      const t = i / stepsPerEdge;
      pushJittered(x + w - r - (w - 2 * r) * t, y + h, 0, 1);
    }
    // Bottom-left corner
    for (let i = 1; i < cornerSteps; i++) {
      const a = Math.PI / 2 + (Math.PI / 2) * (i / cornerSteps);
      pushJittered(x + r + Math.cos(a) * r, y + h - r + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
    // Left edge
    for (let i = 0; i <= stepsPerEdge; i++) {
      const t = i / stepsPerEdge;
      pushJittered(x, y + h - r - (h - 2 * r) * t, -1, 0);
    }
    // Top-left corner
    for (let i = 1; i < cornerSteps; i++) {
      const a = Math.PI + (Math.PI / 2) * (i / cornerSteps);
      pushJittered(x + r + Math.cos(a) * r, y + r + Math.sin(a) * r, Math.cos(a), Math.sin(a));
    }
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  function applyPaperStickerGrain(ctx, x, y, w, h, seed) {
    const rand = seeded(seed || 97);
    ctx.save();
    for (let i = 0; i < 420; i++) {
      const gx = x + rand() * w;
      const gy = y + rand() * h;
      const r = 0.6 + rand() * 1.9;
      ctx.fillStyle = rand() > 0.52 ? "rgba(255,255,255,0.085)" : "rgba(15,23,42,0.065)";
      ctx.fillRect(gx, gy, r, r);
    }
    // Delicate dry-ink paper scuff flecks along edges (subtle risograph sticker vibe)
    for (let i = 0; i < 48; i++) {
      const gx = x + rand() * w;
      const gy = y + rand() * h;
      const lw = 3 + rand() * 12;
      ctx.fillStyle = "rgba(255,255,255,0.055)";
      ctx.fillRect(gx, gy, lw, 1.2);
    }
    ctx.restore();
  }

  const clampVal = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const mixVal = (a, b, t) => a + (b - a) * t;

  function seeded(start) {
    let state = start >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function traceRoundedRect(path, x, y, width, height, radius) {
    const r = Math.max(0, Math.min(radius, width / 2, height / 2));
    const k = r * 0.4477;
    path.moveTo(x + r, y);
    path.lineTo(x + width - r, y);
    path.bezierCurveTo(x + width - k, y, x + width, y + k, x + width, y + r);
    path.lineTo(x + width, y + height - r);
    path.bezierCurveTo(x + width, y + height - k, x + width - k, y + height, x + width - r, y + height);
    path.lineTo(x + r, y + height);
    path.bezierCurveTo(x + k, y + height, x, y + height - k, x, y + height - r);
    path.lineTo(x, y + r);
    path.bezierCurveTo(x, y + k, x + k, y, x + r, y);
  }

  function roundRect2d(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function cardLayout(cornerRadius) {
    const radius = mixVal(0.03, Math.min(CARD_W, CARD_H) * 0.2, clampVal(cornerRadius, 0, 1));
    const slot = { width: 0.34, height: 0.07, y: CARD_H / 2 - 0.13 };
    const ringY = CARD_H / 2 - 0.055;
    return { width: CARD_W, height: CARD_H, radius, slot, ringY, hangY: ringY + RING_RADIUS };
  }

  // Exact official React Bits card geometry (body + beveled edge + crisp front/back face meshes)
  function buildCardGeometry(THREE, layout) {
    const { width, height, radius, slot } = layout;
    const outline = new THREE.Shape();
    traceRoundedRect(
      outline,
      -width / 2 + BEVEL,
      -height / 2 + BEVEL,
      width - BEVEL * 2,
      height - BEVEL * 2,
      Math.max(radius - BEVEL, 0.005)
    );
    const hole = new THREE.Path();
    traceRoundedRect(
      hole,
      -slot.width / 2 - BEVEL,
      slot.y - slot.height / 2 - BEVEL,
      slot.width + BEVEL * 2,
      slot.height + BEVEL * 2,
      slot.height / 2 + BEVEL
    );
    outline.holes.push(hole);
    const body = new THREE.ExtrudeGeometry(outline, {
      depth: THICKNESS,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 5,
      curveSegments: 24,
    });
    body.translate(0, 0, -THICKNESS / 2);

    const face = new THREE.ShapeGeometry(outline, 24);
    const pos = face.getAttribute("position");
    const uv = face.getAttribute("uv");
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + width / 2) / width, (pos.getY(i) + height / 2) / height);
    }
    uv.needsUpdate = true;
    return { body, face };
  }

  // Exact official React Bits metal clamp geometry
  function buildClampGeometry(THREE, width) {
    const shape = new THREE.Shape();
    const w = width * 1.16;
    traceRoundedRect(shape, -w / 2 + 0.014, -CLAMP_BODY / 2 + 0.014, w - 0.028, CLAMP_BODY - 0.028, 0.024);
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.014,
      bevelSegments: 6,
      curveSegments: 10,
    });
    geometry.translate(0, 0, -0.01);
    return geometry;
  }

  function buildBandGeometry(THREE, count) {
    const columns = BAND_COLUMNS.length;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * columns * 3), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * columns * 3), 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * columns * 2), 2));
    const index = [];
    for (let i = 0; i < count - 1; i++) {
      for (let c = 0; c < columns - 1; c++) {
        const a = i * columns + c;
        index.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
      }
    }
    geometry.setIndex(index);
    return geometry;
  }

  // Exact official studio PMREM reflections (gives glossy card clearcoat + silver clasp authentic studio shine)
  function buildEnvironment(THREE, renderer) {
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0.035, 0.035, 0.04);
    const geo = new THREE.PlaneGeometry(1, 1);
    const mats = [];
    const panel = (intensity, position, scale, rotation = 0) => {
      const m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(intensity, intensity, intensity),
        side: THREE.DoubleSide,
      });
      mats.push(m);
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(...position);
      mesh.scale.set(scale[0], scale[1], 1);
      mesh.lookAt(0, 0, 0);
      mesh.rotateZ(rotation);
      envScene.add(mesh);
    };
    panel(2.6, [0, 4.5, 8], [9, 4]);
    panel(6.0, [-5.5, 0.5, 7], [0.9, 14]);
    panel(4.0, [5, -0.5, 8], [0.6, 14]);
    panel(3.5, [0, -1, 9], [24, 0.35], Math.PI / 3);
    panel(2.5, [1, 2.5, 9], [24, 0.2], Math.PI / 3);
    panel(1.4, [0, 6, -6], [12, 4]);
    panel(0.5, [0, -7, 1], [16, 6]);
    panel(0.9, [8, 0, -2], [4, 10]);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(envScene, 0.035);
    pmrem.dispose();
    geo.dispose();
    mats.forEach((m) => m.dispose());
    return target;
  }

  // Exact official fine card micro-grain normal map
  function buildGrainTexture(THREE) {
    const size = 128;
    const cv = document.createElement("canvas");
    cv.width = size;
    cv.height = size;
    const ctx = cv.getContext("2d");
    const rand = seeded(7);
    const field = Float32Array.from({ length: size * size }, () => rand());
    const height = (x, y) => {
      let sum = 0;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) sum += field[((y + j + size) % size) * size + ((x + i + size) % size)];
      }
      return (sum / 9) * 1.6;
    };
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = height((x - 1 + size) % size, y) - height((x + 1) % size, y);
        const ny = height(x, (y - 1 + size) % size) - height(x, (y + 1) % size);
        const len = Math.hypot(nx, ny, 1);
        const i = (y * size + x) * 4;
        img.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
        img.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(5, 7);
    return tex;
  }

  // Exact official woven fabric normal map
  function buildWeaveTexture(THREE) {
    const size = 128;
    const threads = 8;
    const rand = seeded(19);
    const fiber = Float32Array.from({ length: size * size }, () => rand());
    const profile = (f) => Math.sqrt(Math.max(0, 1 - 4 * f * f));
    const height = (x, y) => {
      const px = ((x % size) + size) % size;
      const py = ((y % size) + size) % size;
      const u = (px / size) * threads;
      const v = (py / size) * threads;
      const cu = Math.floor(u), cv = Math.floor(v);
      const fu = u - cu - 0.5, fv = v - cv - 0.5;
      const lift = (cu + cv) % 2 === 0;
      const warp = profile(fu) * (0.55 + 0.45 * Math.cos(fv * Math.PI * (lift ? 1 : 0.6)));
      const weft = profile(fv) * (0.55 + 0.45 * Math.cos(fu * Math.PI * (lift ? 0.6 : 1)));
      return (lift ? Math.max(warp, weft * 0.7) : Math.max(weft, warp * 0.7)) + fiber[py * size + px] * 0.08;
    };
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const nx = (height(x - 1, y) - height(x + 1, y)) * 1.6;
        const ny = (height(x, y - 1) - height(x, y + 1)) * 1.6;
        const len = Math.hypot(nx, ny, 1);
        const i = (y * size + x) * 4;
        data[i] = ((nx / len) * 0.5 + 0.5) * 255;
        data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
        data[i + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, size, size);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
  }

  // Custom woven lanyard strap (sleek matte charcoal/obsidian woven strap matching official React Bits aesthetic)
  function paintCustomStrap(canvasEl, stampImg, dark) {
    const across = 256;
    const along = 768;
    canvasEl.width = across;
    canvasEl.height = along;
    const ctx = canvasEl.getContext("2d");

    const bg = ctx.createLinearGradient(0, 0, across, 0);
    if (dark) {
      bg.addColorStop(0.0, "#0b0d12");
      bg.addColorStop(0.5, "#171b24");
      bg.addColorStop(1.0, "#0b0d12");
    } else {
      bg.addColorStop(0.0, "#151821");
      bg.addColorStop(0.5, "#232836");
      bg.addColorStop(1.0, "#151821");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, across, along);

    ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
    for (let y = 0; y < along; y += 5) ctx.fillRect(0, y, across, 1);
    ctx.fillStyle = dark ? "rgba(255, 255, 255, 0.22)" : "rgba(255, 255, 255, 0.28)";
    for (let y = 0; y < along; y += 16) {
      ctx.fillRect(across * 0.075, y, 3, 9);
      ctx.fillRect(across * 0.925 - 3, y, 3, 9);
    }

    // Crisp monochrome PDH logo mark printed directly on woven strap
    const logoSize = 104;
    ctx.save();
    if (stampImg && stampImg.complete && stampImg.naturalWidth > 0) {
      ctx.globalAlpha = 0.90;
      ctx.drawImage(stampImg, (across - logoSize) * 0.5, 72, logoSize, logoSize);
    } else {
      ctx.fillStyle = "rgba(248, 250, 252, 0.90)";
      ctx.font = "700 46px 'Chillax-Variable', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PDH", across * 0.5, 72 + logoSize * 0.52);
    }
    ctx.restore();

    ctx.save();
    ctx.translate(across * 0.5, 486);
    ctx.rotate(-Math.PI * 0.5);
    ctx.fillStyle = "rgba(248, 250, 252, 0.90)";
    ctx.font = "600 54px 'Chillax-Variable', 'Inter', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("ELECMARK", 0, 0);
    ctx.restore();

    return along / across;
  }

  // Offscreen helper to tint white monochrome stamp image into dark ink for Light Mode white card
  function buildTintedStamp(stampImg, colorHex, size) {
    const off = document.createElement("canvas");
    off.width = size;
    off.height = size;
    const octx = off.getContext("2d");
    octx.drawImage(stampImg, 0, 0, size, size);
    octx.globalCompositeOperation = "source-in";
    octx.fillStyle = colorHex;
    octx.fillRect(0, 0, size, size);
    return off;
  }

  // Paint static front base layers (without the live ticking uptime line) so 1Hz updates cost <0.2ms!
  function paintFrontBase(canvasEl, roughCanvasEl, clearcoatCanvasEl, bumpCanvasEl, avatarImg, dark) {
    const W = 1024;
    const H = Math.round((W * CARD_H) / CARD_W); // 1440 logical design coords
    const texScale = FACE_WIDTH / W;
    const PW = Math.round(W * texScale);
    const PH = Math.round(H * texScale);
    canvasEl.width = PW;
    canvasEl.height = PH;
    const ctx = canvasEl.getContext("2d");
    ctx.setTransform(texScale, 0, 0, texScale, 0, 0);

    // Clean glossy PVC card base: Obsidian Black (Dark) vs. Pearl White (Light)
    const base = ctx.createLinearGradient(0, 0, W, H);
    if (dark) {
      base.addColorStop(0.0, "#0b0d12");
      base.addColorStop(0.52, "#11141c");
      base.addColorStop(1.0, "#191e2a");
    } else {
      base.addColorStop(0.0, "#ffffff");
      base.addColorStop(0.55, "#f7f8fb");
      base.addColorStop(1.0, "#edf0f6");
    }
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    const bloom = ctx.createRadialGradient(W * 0.88, H * 0.92, 24, W * 0.86, H * 0.88, W * 0.80);
    if (dark) {
      bloom.addColorStop(0.0, "rgba(255, 255, 255, 0.08)");
      bloom.addColorStop(0.55, "rgba(148, 163, 184, 0.03)");
      bloom.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    } else {
      bloom.addColorStop(0.0, "rgba(148, 163, 184, 0.14)");
      bloom.addColorStop(0.55, "rgba(203, 213, 225, 0.06)");
      bloom.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    }
    ctx.fillStyle = bloom;
    ctx.fillRect(0, 0, W, H);

    const topGlow = ctx.createRadialGradient(W * 0.22, H * 0.14, 10, W * 0.22, H * 0.14, W * 0.72);
    if (dark) {
      topGlow.addColorStop(0.0, "rgba(255, 255, 255, 0.07)");
      topGlow.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    } else {
      topGlow.addColorStop(0.0, "rgba(255, 255, 255, 0.85)");
      topGlow.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    }
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, W, H);

    // Subtle crisp inner perimeter border
    roundRect2d(ctx, 28, 28, W - 56, H - 56, 62);
    ctx.strokeStyle = dark ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.10)";
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // ── Tactile Die-Cut White Paper/Vinyl Sticker for the EM Avatar (matches React Bits portrait sticker!) ──
    const avSize = 338;
    const avX = (W - avSize) * 0.5;
    const avY = 236;
    const stickerPad = 18;
    const stX = avX - stickerPad;
    const stY = avY - stickerPad;
    const stSize = avSize + stickerPad * 2;

    ctx.save();
    ctx.shadowColor = dark ? "rgba(0, 0, 0, 0.65)" : "rgba(15, 23, 42, 0.24)";
    ctx.shadowBlur = dark ? 16 : 14;
    ctx.shadowOffsetX = 2;
    ctx.shadowOffsetY = 5;
    traceDieCutRoundedRect(ctx, stX, stY, stSize, stSize, 86, 41);
    ctx.fillStyle = dark ? "#f5f7fb" : "#ffffff";
    ctx.fill();
    ctx.restore();

    ctx.save();
    traceDieCutRoundedRect(ctx, stX, stY, stSize, stSize, 86, 41);
    ctx.strokeStyle = dark ? "rgba(15, 23, 42, 0.22)" : "rgba(15, 23, 42, 0.16)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    roundRect2d(ctx, avX, avY, avSize, avSize, 70);
    ctx.clip();
    const avBg = ctx.createRadialGradient(W * 0.5, avY + avSize * 0.88, 16, W * 0.5, avY + avSize * 0.88, avSize * 0.72);
    avBg.addColorStop(0, "#1974b8");
    avBg.addColorStop(0.55, "#061d3a");
    avBg.addColorStop(1, "#02050b");
    ctx.fillStyle = avBg;
    ctx.fillRect(avX, avY, avSize, avSize);
    if (avatarImg && avatarImg.complete && avatarImg.naturalWidth > 0) {
      const pad = 14;
      ctx.drawImage(avatarImg, avX + pad, avY + pad, avSize - pad * 2, avSize - pad * 2);
    } else {
      ctx.fillStyle = "#38bdf8";
      ctx.font = "700 132px 'Chillax-Variable', 'Inter', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("EM", W * 0.5, avY + avSize * 0.52);
    }
    applyPaperStickerGrain(ctx, avX, avY, avSize, avSize, 97);
    ctx.restore();

    // ── Crisp Matte Vinyl-Cut Sticker Typography ──
    const primaryInk = dark ? "#f8fafc" : "#11141a";
    const secondaryInk = dark ? "#cbd5e1" : "#475569";
    const footerInk = dark ? "rgba(226, 232, 240, 0.78)" : "rgba(51, 65, 85, 0.82)";
    const textShadowColor = dark ? "rgba(0, 0, 0, 0.45)" : "rgba(15, 23, 42, 0.10)";

    const drawStickerText = (text, x, y, font, fillColor, liftBlur) => {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = font;
      ctx.shadowColor = textShadowColor;
      ctx.shadowBlur = liftBlur;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = dark ? 2.5 : 1.5;
      ctx.fillStyle = fillColor;
      ctx.fillText(text, x, y);
      ctx.restore();
    };

    drawStickerText(stats.name, W * 0.5, 704, "700 94px 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif", primaryInk, 6);

    // Subtle divider
    ctx.fillStyle = dark ? "rgba(255, 255, 255, 0.14)" : "rgba(15, 23, 42, 0.12)";
    ctx.fillRect(110, 902, W - 220, 2.5);

    // 3 Stats columns: Tags | Categories | Posts
    const cols = [
      { num: stats.tags, label: "Tags", x: W * 0.20 },
      { num: stats.categories, label: "Categories", x: W * 0.50 },
      { num: stats.posts, label: "Posts", x: W * 0.80 },
    ];
    for (const col of cols) {
      drawStickerText(String(col.num), col.x, 1044, "700 84px 'Inter', -apple-system, BlinkMacSystemFont, sans-serif", primaryInk, 5);
      drawStickerText(col.label, col.x, 1134, "500 44px 'Inter', -apple-system, BlinkMacSystemFont, sans-serif", secondaryInk, 4);
    }

    // Clean @Elecmark handle footer
    drawStickerText("@Elecmark", W * 0.5, 1326, "500 32px 'Chillax-Variable', 'Inter', sans-serif", footerInk, 3);

    // ── Physical PBR Material Maps: Glossy PVC card vs. Matte Raised Paper/Vinyl Stickers! ──
    const drawStickerMask = (mctx, bgHex, fgHex) => {
      mctx.fillStyle = bgHex;
      mctx.fillRect(0, 0, W, H);
      traceDieCutRoundedRect(mctx, stX, stY, stSize, stSize, 86, 41);
      mctx.fillStyle = fgHex;
      mctx.fill();
      mctx.textAlign = "center";
      mctx.textBaseline = "middle";
      mctx.fillStyle = fgHex;
      mctx.font = "700 94px 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif";
      mctx.fillText(stats.name, W * 0.5, 704);
      // Matte band for the live uptime counter at y = 804
      roundRect2d(mctx, 88, 766, W - 176, 76, 20);
      mctx.fill();
      for (const col of cols) {
        mctx.font = "700 84px 'Inter', -apple-system, BlinkMacSystemFont, sans-serif";
        mctx.fillText(String(col.num), col.x, 1044);
        mctx.font = "500 44px 'Inter', -apple-system, BlinkMacSystemFont, sans-serif";
        mctx.fillText(col.label, col.x, 1134);
      }
      mctx.font = "500 32px 'Chillax-Variable', 'Inter', sans-serif";
      mctx.fillText("@Elecmark", W * 0.5, 1326);
    };

    if (roughCanvasEl) {
      roughCanvasEl.width = PW;
      roughCanvasEl.height = PH;
      const rctx = roughCanvasEl.getContext("2d");
      rctx.setTransform(texScale, 0, 0, texScale, 0, 0);
      drawStickerMask(rctx, "#424242", "#d6d6d6");
    }
    if (clearcoatCanvasEl) {
      clearcoatCanvasEl.width = PW;
      clearcoatCanvasEl.height = PH;
      const cctx = clearcoatCanvasEl.getContext("2d");
      cctx.setTransform(texScale, 0, 0, texScale, 0, 0);
      drawStickerMask(cctx, "#ffffff", "#1e1e1e");
    }
    if (bumpCanvasEl) {
      bumpCanvasEl.width = PW;
      bumpCanvasEl.height = PH;
      const bctx = bumpCanvasEl.getContext("2d");
      bctx.setTransform(texScale, 0, 0, texScale, 0, 0);
      bctx.filter = "blur(1.5px)";
      drawStickerMask(bctx, "#000000", "#ffffff");
      bctx.filter = "none";
    }
  }

  // Blit cached front base + stamp live 1Hz uptime string into the former "VIP" slot (y = 804)
  function compositeFrontUptime(targetCanvas, baseCanvas, uptimeText, dark) {
    const W = 1024;
    const H = Math.round((W * CARD_H) / CARD_W);
    const texScale = FACE_WIDTH / W;
    const PW = baseCanvas.width;
    const PH = baseCanvas.height;
    if (targetCanvas.width !== PW || targetCanvas.height !== PH) {
      targetCanvas.width = PW;
      targetCanvas.height = PH;
    }
    const ctx = targetCanvas.getContext("2d");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(baseCanvas, 0, 0);
    ctx.setTransform(texScale, 0, 0, texScale, 0, 0);
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 42px 'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.shadowColor = dark ? "rgba(0, 0, 0, 0.45)" : "rgba(15, 23, 42, 0.10)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = dark ? 2 : 1.5;
    ctx.fillStyle = dark ? "#cbd5e1" : "#475569";
    ctx.fillText(uptimeText, W * 0.5, 804);
    ctx.restore();
  }

  // Clean glossy back face with subtle monochrome tone-on-tone watermark PDH logo (Black in Dark / White in Light)
  function paintBackFace(canvasEl, stampImg, dark) {
    const W = 1024;
    const H = Math.round((W * CARD_H) / CARD_W);
    const texScale = FACE_WIDTH / W;
    canvasEl.width = Math.round(W * texScale);
    canvasEl.height = Math.round(H * texScale);
    const ctx = canvasEl.getContext("2d");
    ctx.setTransform(texScale, 0, 0, texScale, 0, 0);

    const bg = ctx.createLinearGradient(0, 0, W, H);
    if (dark) {
      bg.addColorStop(0.0, "#0b0d12");
      bg.addColorStop(0.55, "#11141c");
      bg.addColorStop(1.0, "#171c26");
    } else {
      bg.addColorStop(0.0, "#ffffff");
      bg.addColorStop(0.55, "#f7f8fb");
      bg.addColorStop(1.0, "#eef1f7");
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const glow = ctx.createRadialGradient(W * 0.5, H * 0.48, 30, W * 0.5, H * 0.48, W * 0.62);
    if (dark) {
      glow.addColorStop(0.0, "rgba(255, 255, 255, 0.06)");
      glow.addColorStop(0.65, "rgba(148, 163, 184, 0.02)");
      glow.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");
    } else {
      glow.addColorStop(0.0, "rgba(255, 255, 255, 0.85)");
      glow.addColorStop(0.65, "rgba(226, 232, 240, 0.16)");
      glow.addColorStop(1.0, "rgba(255, 255, 255, 0.0)");
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Subtle tone-on-tone flat monochrome PDH watermark (clean, soft, zero dark halos, matching reactbits.dev back!)
    const stampSize = 500;
    const sx = (W - stampSize) * 0.5;
    const sy = H * 0.46 - stampSize * 0.5;
    if (stampImg && stampImg.complete && stampImg.naturalWidth > 0) {
      ctx.save();
      if (dark) {
        ctx.globalAlpha = 0.16;
        ctx.drawImage(stampImg, sx, sy, stampSize, stampSize);
      } else {
        const tinted = buildTintedStamp(stampImg, "#1e293b", stampSize);
        ctx.globalAlpha = 0.11;
        ctx.drawImage(tinted, sx, sy, stampSize, stampSize);
      }
      ctx.restore();
    } else {
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = dark ? "rgba(255, 255, 255, 0.15)" : "rgba(15, 23, 42, 0.10)";
      ctx.font = "700 180px 'Chillax-Variable', sans-serif";
      ctx.fillText("PDH", W * 0.5, H * 0.46);
    }

    // Minimal clean footer handle matching reactbits.dev back typography
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = dark ? "rgba(226, 232, 240, 0.68)" : "rgba(51, 65, 85, 0.68)";
    ctx.font = "400 40px 'Inter', 'Chillax-Variable', sans-serif";
    ctx.fillText("@Elecmark", W * 0.5, H - 156);
  }

  function createSimulation(THREE) {
    const vectors = () => Array.from({ length: JOINTS + 1 }, () => new THREE.Vector3());
    return {
      nodes: vectors(),
      previous: vectors(),
      velocities: vectors(),
      lengths: new Float64Array(JOINTS),
      impulses: new Float64Array(JOINTS),
      rest: 1,
      anchor: new THREE.Vector3(),
      body: {
        position: new THREE.Vector3(),
        previous: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        quaternion: new THREE.Quaternion(),
        previousQuaternion: new THREE.Quaternion(),
        angular: new THREE.Vector3(),
        mass: 1,
        inverseInertia: new THREE.Vector3(1, 1, 1),
        hang: new THREE.Vector3(),
      },
      grab: null,
      turn: 0,
      twist: 0,
      twistRaw: 0,
      calm: 0,
    };
  }

  function boot(THREE) {
    const compactInit = isCompactViewport();
    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: !compactInit,
      alpha: true,
      powerPreference: compactInit ? "default" : "high-performance",
    });
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.0;

    const anisotropy = Math.min(compactInit ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
    const scene = new THREE.Scene();
    const environment = buildEnvironment(THREE, renderer);
    scene.environment = environment.texture;

    // Tight frustum (near=4, far=50) gives 40x higher depth-buffer precision -> ZERO Z-fighting flicker!
    const camera = new THREE.PerspectiveCamera(FOV, 1, 4.0, 50.0);
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.6);
    keyLight.position.set(-2.5, 4, 6);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.35);
    fillLight.position.set(3, -1, 4);
    scene.add(keyLight, fillLight);

    // Scratch pools (exact official simulation)
    const scratch = {
      a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(),
      d: new THREE.Vector3(), e: new THREE.Vector3(), f: new THREE.Vector3(),
      g: new THREE.Vector3(), pin: new THREE.Vector3(),
      q: new THREE.Quaternion(), r: new THREE.Quaternion(),
    };
    const applyInverseInertia = (body, vec, out) => {
      scratch.r.copy(body.quaternion).invert();
      out.copy(vec).applyQuaternion(scratch.r);
      out.set(out.x * body.inverseInertia.x, out.y * body.inverseInertia.y, out.z * body.inverseInertia.z);
      return out.applyQuaternion(body.quaternion);
    };
    const rotateBody = (q, w) => {
      const { x: qx, y: qy, z: qz, w: qw } = q;
      q.x += 0.5 * (w.x * qw + w.y * qz - w.z * qy);
      q.y += 0.5 * (w.y * qw + w.z * qx - w.x * qz);
      q.z += 0.5 * (w.z * qw + w.x * qy - w.y * qx);
      q.w += 0.5 * (-w.x * qx - w.y * qy - w.z * qz);
      q.normalize();
    };
    const bodyWeight = (body, r, normal) => {
      const rn = scratch.c.crossVectors(r, normal);
      return 1 / body.mass + rn.dot(applyInverseInertia(body, rn, scratch.d));
    };
    const pushBody = (body, r, impulse) => {
      body.position.addScaledVector(impulse, 1 / body.mass);
      rotateBody(body.quaternion, applyInverseInertia(body, scratch.e.crossVectors(r, impulse), scratch.f));
    };

    const solveSegment = (sim, i, h, phys) => {
      const { nodes, body } = sim;
      const a = nodes[i];
      const wa = i === 0 ? 0 : NODE_WEIGHT;
      const last = i === JOINTS - 1;
      const r = scratch.g;
      let b = nodes[i + 1];
      if (last) {
        r.copy(body.hang).applyQuaternion(body.quaternion);
        b = scratch.b.copy(body.position).add(r);
      }
      const delta = scratch.a.subVectors(b, a);
      const length = delta.length();
      const stretch = length - sim.rest;
      if (stretch <= 0 || length < 1e-9) return;
      const normal = delta.divideScalar(length);
      const wb = last ? bodyWeight(body, r, normal) : NODE_WEIGHT;
      const rate = (length - sim.lengths[i]) / h;
      const tension =
        phys.hold * Math.tanh((phys.stiffness * stretch) / phys.hold) +
        phys.spring * stretch +
        phys.bandDamping * Math.max(0, rate);
      const room = tension * h * h - sim.impulses[i];
      let lambda = room > 0 ? Math.min(stretch / (wa + wb), room) : 0;

      // Hard elastic upper limit per segment (prevents infinite over-stretching!)
      const maxSeg = sim.rest * MAX_STRETCH_RATIO;
      if (length > maxSeg) {
        const hardLambda = (length - maxSeg) / (wa + wb);
        if (hardLambda > lambda) lambda = hardLambda;
      }
      if (lambda <= 0) return;

      sim.impulses[i] += lambda;
      if (wa) a.addScaledVector(normal, lambda * wa);
      if (last) pushBody(body, r, normal.multiplyScalar(-lambda));
      else b.addScaledVector(normal, -lambda * wb);
    };

    const solvePin = (body, grab, target) => {
      const r = scratch.g.copy(grab.local).applyQuaternion(body.quaternion);
      const delta = scratch.a.copy(target).sub(body.position).sub(r);
      const dist = delta.length();
      if (dist < 1e-9) return;
      const normal = delta.divideScalar(dist);
      const lambda = dist / bodyWeight(body, r, normal);
      pushBody(body, r, normal.multiplyScalar(lambda));
    };

    const placeHanging = (sim, layout, intro) => {
      const { nodes, previous, velocities, body, anchor } = sim;
      nodes[0].copy(anchor);
      for (let i = 1; i <= JOINTS; i++) {
        nodes[i].copy(nodes[i - 1]);
        if (intro) {
          nodes[i].x += sim.rest * 0.55;
          nodes[i].y -= sim.rest * 0.84;
        } else {
          nodes[i].y -= sim.rest;
        }
      }
      body.quaternion.identity();
      if (intro) body.quaternion.setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.45);
      body.hang.set(0, layout.hangY, 0);
      const offset = scratch.a.copy(body.hang).applyQuaternion(body.quaternion);
      body.position.copy(nodes[JOINTS]).sub(offset);
      body.previous.copy(body.position);
      body.previousQuaternion.copy(body.quaternion);
      body.velocity.set(0, 0, 0);
      body.angular.set(0, 0, 0);
      for (let i = 0; i <= JOINTS; i++) {
        previous[i].copy(nodes[i]);
        velocities[i].set(0, 0, 0);
      }
      sim.lengths.fill(sim.rest);
      sim.turn = 0; sim.twist = 0; sim.twistRaw = 0; sim.calm = 0;
    };

    const configureSimulation = (sim, layout, length) => {
      sim.rest = length / JOINTS;
      const { width, height } = layout;
      const body = sim.body;
      const t = THICKNESS + BEVEL * 2;
      body.mass = 1;
      body.inverseInertia.set(
        12 / (height * height + t * t),
        12 / (width * width + t * t),
        12 / (width * width + height * height)
      );
      body.hang.set(0, layout.hangY, 0);
    };

    // Smooth asymptotic elastic tether clamp on the dragged target so you feel real rubbery resistance!
    const clampedTargetVec = new THREE.Vector3();
    function clampGrabTarget(sim, rawTarget, grab) {
      const restTotal = sim.rest * JOINTS;
      const grabOffsetDist = grab.local.distanceTo(sim.body.hang);
      const softStart = restTotal + grabOffsetDist * 0.85;
      const maxExtra = restTotal * (MAX_STRETCH_RATIO - 1.0); // 35% max elastic stretch!
      clampedTargetVec.subVectors(rawTarget, sim.anchor);
      const dist = clampedTargetVec.length();
      if (dist > softStart && maxExtra > 0.001) {
        const extra = dist - softStart;
        const effective = softStart + maxExtra * Math.tanh(extra / maxExtra);
        clampedTargetVec.multiplyScalar(effective / dist);
      }
      return clampedTargetVec.add(sim.anchor);
    }

    const stepSimulation = (sim, dt, phys, time) => {
      const steps = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6));
      const h = dt / steps;
      const { nodes, previous, velocities, body } = sim;
      const windX = phys.breeze * (Math.sin(time * 0.53) * 0.7 + Math.sin(time * 1.31 + 1.7) * 0.3) * 3;
      const windZ = phys.breeze * Math.sin(time * 0.37 + 0.6) * 2;
      const grab = sim.grab;
      const pin = scratch.pin;
      const nodeDrag = Math.exp(-phys.nodeDrag * h);
      const linearDrag = Math.exp(-phys.linearDrag * h);
      const angularDrag = Math.exp(-phys.angularDrag * h);

      for (let s = 0; s < steps; s++) {
        for (let i = 1; i < JOINTS; i++) {
          const v = velocities[i];
          v.y -= phys.gravity * h;
          v.x += windX * h;
          v.z += windZ * h;
          previous[i].copy(nodes[i]);
          nodes[i].addScaledVector(v, h);
        }
        body.previous.copy(body.position);
        body.previousQuaternion.copy(body.quaternion);
        const q = body.quaternion;
        if (grab) {
          const turn = scratch.q.copy(grab.rotation).multiply(scratch.r.copy(q).invert());
          if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
          const torque = scratch.a.set(turn.x, turn.y, turn.z).multiplyScalar(2 * phys.grip);
          torque.addScaledVector(body.angular, -phys.gripDamping);
          body.angular.addScaledVector(applyInverseInertia(body, torque, scratch.b), h);
        }
        const up = scratch.a.set(0, 1, 0).applyQuaternion(q);
        const front = scratch.b.set(-up.x * up.z, -up.y * up.z, 1 - up.z * up.z);
        if (front.lengthSq() > 1e-3) {
          const facing = scratch.d.set(0, 0, 1).applyQuaternion(q);
          const raw = Math.atan2(scratch.e.crossVectors(front, facing).dot(up), front.dot(facing));
          let turned = raw - sim.twistRaw;
          if (turned > Math.PI) turned -= Math.PI * 2;
          else if (turned < -Math.PI) turned += Math.PI * 2;
          sim.twist += turned;
          sim.twistRaw = raw;
        }
        if (!grab) {
          const spin = body.angular.dot(up);
          body.angular.addScaledVector(up, (phys.twist * (sim.turn - sim.twist) - phys.twistDamping * spin) * h);
        }
        body.velocity.y -= phys.gravity * h;
        body.velocity.x += windX * 0.35 * h;
        body.velocity.z += windZ * 0.35 * h;
        body.position.addScaledVector(body.velocity, h);
        rotateBody(body.quaternion, scratch.f.copy(body.angular).multiplyScalar(h));

        sim.impulses.fill(0);
        if (grab) {
          const bounded = clampGrabTarget(sim, grab.target, grab);
          pin.lerpVectors(grab.from, bounded, (s + 1) / steps);
        }
        for (let iter = 0; iter < ITERATIONS; iter++) {
          if (grab) solvePin(body, grab, pin);
          for (let i = 0; i < JOINTS; i++) solveSegment(sim, i, h, phys);
        }
        for (let i = 1; i < JOINTS; i++) {
          const v = velocities[i].subVectors(nodes[i], previous[i]).divideScalar(h).multiplyScalar(nodeDrag);
          v.multiplyScalar(1 / (1 + phys.nodeAir * v.length() * h));
        }
        body.velocity.subVectors(body.position, body.previous).divideScalar(h);
        const dq = scratch.q.copy(body.previousQuaternion).invert().premultiply(body.quaternion);
        body.angular.set(dq.x, dq.y, dq.z).multiplyScalar((2 / h) * (dq.w < 0 ? -1 : 1));

        const normal = scratch.a.set(0, 0, 1).applyQuaternion(body.quaternion);
        const across = body.velocity.dot(normal);
        const along = scratch.b.copy(body.velocity).addScaledVector(normal, -across);
        along.multiplyScalar(1 / (1 + phys.air * along.length() * h));
        body.velocity
          .copy(along)
          .addScaledVector(normal, across / (1 + phys.broadside * Math.abs(across) * h))
          .multiplyScalar(linearDrag);
        body.angular.multiplyScalar(angularDrag / (1 + phys.spinAir * body.angular.length() * h));
        if (body.velocity.lengthSq() > 3600) body.velocity.setLength(60);
        if (body.angular.lengthSq() > 1600) body.angular.setLength(40);

        nodes[JOINTS].copy(body.hang).applyQuaternion(body.quaternion).add(body.position);
        for (let i = 0; i < JOINTS; i++) sim.lengths[i] = nodes[i].distanceTo(nodes[i + 1]);
      }
      if (grab) grab.from.copy(clampGrabTarget(sim, grab.target, grab));
      let energy = body.velocity.lengthSq() + body.angular.lengthSq() * 0.3;
      for (let i = 1; i < JOINTS; i++) energy += velocities[i].lengthSq() * 0.05;
      sim.calm = energy < 2e-4 ? sim.calm + dt : 0;
    };

    // ── Textures & Materials (clean glossy PVC card + tactile matte die-cut vinyl sticker on avatar & text!) ──
    const frontBaseCanvas = document.createElement("canvas");
    const frontCanvas = document.createElement("canvas");
    const frontRoughCanvas = document.createElement("canvas");
    const frontCoatCanvas = document.createElement("canvas");
    const frontBumpCanvas = document.createElement("canvas");
    const backCanvas = document.createElement("canvas");
    const strapCanvas = document.createElement("canvas");
    let loadedAvatar = null;
    let loadedStamp = null;
    let lastDark = isDarkMode();
    let lastUptimeStr = formatUptimeZh(stats.start);

    paintFrontBase(frontBaseCanvas, frontRoughCanvas, frontCoatCanvas, frontBumpCanvas, null, lastDark);
    compositeFrontUptime(frontCanvas, frontBaseCanvas, lastUptimeStr, lastDark);
    paintBackFace(backCanvas, null, lastDark);
    let tileRatio = paintCustomStrap(strapCanvas, null, lastDark);

    const frontTexture = new THREE.CanvasTexture(frontCanvas);
    frontTexture.colorSpace = THREE.SRGBColorSpace;
    frontTexture.anisotropy = anisotropy;

    const frontRoughTexture = new THREE.CanvasTexture(frontRoughCanvas);
    frontRoughTexture.anisotropy = anisotropy;

    const frontCoatTexture = new THREE.CanvasTexture(frontCoatCanvas);
    frontCoatTexture.anisotropy = anisotropy;

    const frontBumpTexture = new THREE.CanvasTexture(frontBumpCanvas);
    frontBumpTexture.anisotropy = anisotropy;

    const backTexture = new THREE.CanvasTexture(backCanvas);
    backTexture.colorSpace = THREE.SRGBColorSpace;
    backTexture.anisotropy = anisotropy;

    const strapTexture = new THREE.CanvasTexture(strapCanvas);
    strapTexture.colorSpace = THREE.SRGBColorSpace;
    strapTexture.anisotropy = anisotropy;
    strapTexture.wrapS = THREE.ClampToEdgeWrapping;
    strapTexture.wrapT = THREE.RepeatWrapping;

    const grain = buildGrainTexture(THREE);
    const weave = buildWeaveTexture(THREE);
    weave.repeat.set(2, 2 * tileRatio);

    const avImg = new Image();
    avImg.crossOrigin = "anonymous";
    avImg.onload = () => {
      if (disposed) return;
      loadedAvatar = avImg;
      const dark = isDarkMode();
      paintFrontBase(frontBaseCanvas, frontRoughCanvas, frontCoatCanvas, frontBumpCanvas, loadedAvatar, dark);
      lastUptimeStr = formatUptimeZh(stats.start);
      compositeFrontUptime(frontCanvas, frontBaseCanvas, lastUptimeStr, dark);
      frontTexture.needsUpdate = true;
      frontRoughTexture.needsUpdate = true;
      frontCoatTexture.needsUpdate = true;
      frontBumpTexture.needsUpdate = true;
      start();
    };
    avImg.src = stats.avatar;

    const stImg = new Image();
    stImg.crossOrigin = "anonymous";
    stImg.onload = () => {
      if (disposed) return;
      loadedStamp = stImg;
      paintBackFace(backCanvas, loadedStamp, isDarkMode());
      backTexture.needsUpdate = true;
      tileRatio = paintCustomStrap(strapCanvas, loadedStamp, isDarkMode());
      weave.repeat.set(2, 2 * tileRatio);
      strapTexture.needsUpdate = true;
      start();
    };
    stImg.src = stats.stamp;

    // Front: clean glossy PVC card with genuine matte raised paper/vinyl sticker contrast on avatar & text
    const frontMaterial = new THREE.MeshPhysicalMaterial({
      map: frontTexture,
      roughness: 1.0,
      roughnessMap: frontRoughTexture,
      metalness: 0,
      clearcoat: 1.0,
      clearcoatMap: frontCoatTexture,
      clearcoatRoughness: 0.06,
      bumpMap: frontBumpTexture,
      bumpScale: 0.0042,
      normalMap: grain,
      normalScale: new THREE.Vector2(0.05, 0.05),
    });
    // Back: spotless glossy PVC card with clean soft tone-on-tone monochrome PDH watermark
    const backMaterial = new THREE.MeshPhysicalMaterial({
      map: backTexture,
      normalMap: grain,
      normalScale: new THREE.Vector2(0.05, 0.05),
      roughness: 0.30,
      metalness: 0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });

    // Push bodyMesh slightly back in depth buffer via polygonOffset so front/back faces NEVER z-fight!
    const edgeMaterial = new THREE.MeshPhysicalMaterial({
      color: lastDark ? "#12151d" : "#e5e9f2",
      roughness: 0.30,
      metalness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 2,
    });
    const metalMaterial = new THREE.MeshStandardMaterial({
      color: "#d9dce2",
      metalness: 1.0,
      roughness: 0.16,
    });
    const bandMaterial = new THREE.MeshPhysicalMaterial({
      map: strapTexture,
      normalMap: weave,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughness: 0.68,
      sheen: 1,
      sheenRoughness: 0.42,
      sheenColor: new THREE.Color(0.28, 0.30, 0.36),
      side: THREE.DoubleSide,
    });

    // ── Assemble Official Card, Ring, Clamp, Eyelet & Band ──
    const layout = cardLayout(0.3);
    const geom = buildCardGeometry(THREE, layout);

    const cardGroup = new THREE.Group();
    const bodyMesh = new THREE.Mesh(geom.body, edgeMaterial);
    const frontMesh = new THREE.Mesh(geom.face, frontMaterial);
    frontMesh.position.z = THICKNESS / 2 + BEVEL + 0.0028;
    const backMesh = new THREE.Mesh(geom.face.clone(), backMaterial);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -(THICKNESS / 2 + BEVEL + 0.0028);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, RING_TUBE, 18, 72), metalMaterial);
    ring.rotation.y = Math.PI / 2 - 0.7;
    ring.position.set(0, layout.ringY, 0);
    cardGroup.add(bodyMesh, frontMesh, backMesh, ring);
    scene.add(cardGroup);

    const bandGeometry = buildBandGeometry(THREE, SAMPLES);
    const band = new THREE.Mesh(bandGeometry, bandMaterial);
    band.frustumCulled = false;
    scene.add(band);

    const clampGroup = new THREE.Group();
    const clampMesh = new THREE.Mesh(buildClampGeometry(THREE, STRAP_SCALE), metalMaterial);
    clampMesh.position.y = EYELET_RADIUS + CLAMP_BODY / 2 - 0.004;
    const eyelet = new THREE.Mesh(new THREE.TorusGeometry(EYELET_RADIUS, 0.0105, 14, 40), metalMaterial);
    clampGroup.add(clampMesh, eyelet);
    scene.add(clampGroup);

    // ── Full-Hero Framing (NO clipping boundary; hangs neatly in top-right sky!) ──
    const sim = createSimulation(THREE);
    const controls = [];
    const mouth = new THREE.Vector3();
    const tuck = new THREE.Vector3();
    const curve = new THREE.CatmullRomCurve3(controls, false, "centripetal");
    const points = Array.from({ length: SAMPLES }, () => new THREE.Vector3());
    const sides = Array.from({ length: SAMPLES }, () => new THREE.Vector3());
    const bends = BAND_BEND.map((a) => [Math.cos(a), Math.sin(a)]);
    const work = {
      tangent: new THREE.Vector3(), toCamera: new THREE.Vector3(),
      basis: new THREE.Matrix4(), up: new THREE.Vector3(),
      across: new THREE.Vector3(), facing: new THREE.Vector3(), end: new THREE.Vector3(),
    };

    const view = { width: 1, height: 1 };
    let placed = false;

    function frameView() {
      const aspect = view.width / view.height;
      const portrait = view.width <= 768 || aspect < 0.92;
      // Desktop: refined ~27% in top-right; Mobile Portrait: centered ~18.5% hanging cleanly below headline & above flames
      const cardHeightFraction = portrait ? 0.185 : 0.27;
      const viewHeight = layout.height / cardHeightFraction;
      const viewWidth = viewHeight * aspect;
      camera.aspect = aspect;
      camera.position.set(0, 0, viewHeight / 2 / Math.tan((FOV * Math.PI) / 360));
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();

      // Portrait mobile: centered horizontally (anchorX = 0) straight below Dynamic Island & headline!
      const anchorX = portrait ? 0 : 0.35 * viewWidth;
      const anchorY = viewHeight / 2 + 0.24;
      const cardTop = viewHeight / 2 - viewHeight * (portrait ? 0.225 : 0.14);
      const hangTop = cardTop + (layout.hangY - layout.height / 2);
      sim.anchor.set(anchorX, anchorY, 0);
      configureSimulation(sim, layout, anchorY - hangTop);
      sim.nodes[0].copy(sim.anchor);
      sim.previous[0].copy(sim.anchor);
      if (!placed) {
        placeHanging(sim, layout, true);
        placed = true;
      }
    }

    function updateBand() {
      const hang = sim.nodes[JOINTS];
      const reach = EYELET_RADIUS + CLAMP_BODY + 0.05;
      let guide = JOINTS - 1;
      while (guide > 0 && sim.nodes[guide].distanceTo(hang) < reach * 1.1) guide--;
      const axis = work.up.subVectors(sim.nodes[guide], hang);
      if (axis.lengthSq() < 1e-8) axis.set(0, 1, 0).applyQuaternion(sim.body.quaternion);
      axis.normalize();
      mouth.copy(hang).addScaledVector(axis, reach);
      tuck.copy(hang).addScaledVector(axis, EYELET_RADIUS + CLAMP_BODY * 0.35);
      controls.length = 0;
      for (let i = 0; i <= guide; i++) controls.push(sim.nodes[i]);
      controls.push(mouth, tuck);
      curve.updateArcLengths();
      for (let i = 0; i < SAMPLES; i++) curve.getPointAt(i / (SAMPLES - 1), points[i]);
      const length = curve.getLength();
      const held = 1 - mouth.distanceTo(tuck) / Math.max(length, 0.001);
      const position = bandGeometry.getAttribute("position");
      const normal = bandGeometry.getAttribute("normal");
      const uv = bandGeometry.getAttribute("uv");
      const columns = BAND_COLUMNS.length;
      const restLength = sim.rest * JOINTS;
      const repeats = restLength / (STRAP_SCALE * tileRatio);
      const width = STRAP_SCALE / Math.pow(Math.max(1, length / Math.max(restLength, 0.001)), 0.35);
      const { tangent, toCamera, across, facing } = work;
      for (let i = 0; i < SAMPLES; i++) {
        tangent.subVectors(points[Math.min(SAMPLES - 1, i + 1)], points[Math.max(0, i - 1)]);
        if (tangent.lengthSq() < 1e-12) tangent.set(0, -1, 0);
        tangent.normalize();
        toCamera.subVectors(camera.position, points[i]).normalize();
        const side = sides[i].crossVectors(toCamera, tangent);
        if (side.lengthSq() < 1e-10) side.copy(i > 0 ? sides[i - 1] : scratch.a.set(1, 0, 0));
        side.normalize();
        if (i > 0 && side.dot(sides[i - 1]) < 0) side.negate();
        const angle = -sim.twist * Math.pow(Math.min(1, i / (SAMPLES - 1) / held), 1.3);
        facing.crossVectors(tangent, side);
        across.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(facing, Math.sin(angle));
        facing.crossVectors(tangent, across);
        const p = points[i];
        const v = (1 - i / (SAMPLES - 1)) * repeats;
        for (let c = 0; c < columns; c++) {
          const k = i * columns + c;
          const offset = (BAND_COLUMNS[c] - 0.5) * width;
          const [bendCos, bendSin] = bends[c];
          position.setXYZ(k, p.x + across.x * offset, p.y + across.y * offset, p.z + across.z * offset);
          normal.setXYZ(
            k,
            facing.x * bendCos + across.x * bendSin,
            facing.y * bendCos + across.y * bendSin,
            facing.z * bendCos + across.z * bendSin
          );
          uv.setXY(k, BAND_COLUMNS[c], v);
        }
      }
      work.end.copy(across);
      position.needsUpdate = true;
      normal.needsUpdate = true;
      uv.needsUpdate = true;

      across.copy(work.end).addScaledVector(axis, -work.end.dot(axis)).normalize();
      facing.crossVectors(across, axis).normalize();
      work.basis.makeBasis(across, axis, facing);
      clampGroup.quaternion.setFromRotationMatrix(work.basis);
      clampGroup.position.copy(hang);
    }

    // ── Exact Official Interaction: Drag + Elastic Fling + Click-to-Flip (zero navigation, full pass-through outside badge!) ──
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let hovering = false;
    let press = null;

    function toPointer(ev) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      pointer.set(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        -((ev.clientY - rect.top) / rect.height) * 2 + 1
      );
      if (pointer.x < -1 || pointer.x > 1 || pointer.y < -1 || pointer.y > 1) return false;
      raycaster.setFromCamera(pointer, camera);
      return true;
    }

    function pickCard() {
      cardGroup.updateMatrixWorld();
      const hits = raycaster.intersectObjects([bodyMesh, frontMesh, backMesh], false);
      return hits[0] || null;
    }

    function flipCard(point) {
      const body = sim.body;
      const up = scratch.a.set(0, 1, 0).applyQuaternion(body.quaternion);
      let direction = sim.turn > 0 ? -1 : 1;
      if (sim.turn === 0) {
        const away = scratch.c.subVectors(point, camera.position).normalize();
        direction = scratch.b.subVectors(point, body.position).cross(away).dot(up) < 0 ? -1 : 1;
      }
      sim.turn = sim.turn === 0 ? Math.PI * direction : 0;
      body.angular.addScaledVector(up, FLIP_SPIN * direction);
    }

    function onWindowMove(ev) {
      if (sim.grab) return;
      if (!toPointer(ev)) {
        if (hovering) {
          hovering = false;
          canvas.style.pointerEvents = "none";
          canvas.style.cursor = "";
        }
        return;
      }
      const hit = pickCard();
      const nowHover = !!hit;
      if (nowHover && !hovering) {
        const kick = clampVal((ev.movementX || 0) * 0.12, -3.5, 3.5);
        sim.body.velocity.x += kick;
        sim.body.angular.y += kick * 0.7;
        start();
      }
      hovering = nowHover;
      canvas.style.pointerEvents = nowHover ? "auto" : "none";
      canvas.style.cursor = nowHover ? "grab" : "";
    }

    function onPointerDown(ev) {
      if (ev.button > 0) return;
      if (!toPointer(ev)) return;
      const hit = pickCard();
      if (!hit) return;
      sim.grab = {
        local: hit.point.clone().sub(sim.body.position).applyQuaternion(sim.body.quaternion.clone().invert()),
        rotation: sim.body.quaternion.clone(),
        reach: hit.distance,
        from: hit.point.clone(),
        target: hit.point.clone(),
      };
      press = { x: ev.clientX, y: ev.clientY, time: performance.now(), point: hit.point.clone() };
      try { canvas.setPointerCapture(ev.pointerId); } catch (_) {}
      canvas.style.pointerEvents = "auto";
      canvas.style.cursor = "grabbing";
      ev.preventDefault();
      ev.stopPropagation();
      start();
    }

    function onPointerMove(ev) {
      if (!sim.grab) return;
      if (press && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 6) press = null;
      toPointer(ev);
      raycaster.ray.at(sim.grab.reach, sim.grab.target);
      ev.preventDefault();
      start();
    }

    function onPointerUp(ev) {
      if (!sim.grab) return;
      sim.grab = null;
      if (press && ev.type === "pointerup" && performance.now() - press.time < 450) {
        flipCard(press.point);
      }
      press = null;
      try { canvas.releasePointerCapture(ev.pointerId); } catch (_) {}
      canvas.style.cursor = hovering ? "grab" : "";
      if (!hovering) canvas.style.pointerEvents = "none";
      start();
    }

    function swallowClick(ev) { ev.preventDefault(); ev.stopPropagation(); }

    // Support touch tap & drag directly without blocking vertical page scroll outside the badge!
    function onWindowTouchDown(ev) {
      if (ev.pointerType === "mouse" || sim.grab) return;
      if (!visible) return;
      if (!toPointer(ev)) return;
      const hit = pickCard();
      if (!hit) return;
      onPointerDown(ev);
    }

    function onWindowTouchMove(ev) {
      if (!sim.grab) return;
      onPointerMove(ev);
    }

    function onWindowTouchUp(ev) {
      if (!sim.grab) return;
      onPointerUp(ev);
    }

    // Prevent passive touch scroll ONLY while finger is actively dragging the lanyard card
    function onTouchMoveBlock(ev) {
      if (sim.grab) ev.preventDefault();
    }

    window.addEventListener("pointermove", onWindowMove, { passive: true });
    window.addEventListener("pointerdown", onWindowTouchDown, { passive: false });
    window.addEventListener("pointermove", onWindowTouchMove, { passive: false });
    window.addEventListener("pointerup", onWindowTouchUp, { passive: true });
    window.addEventListener("pointercancel", onWindowTouchUp, { passive: true });
    window.addEventListener("touchmove", onTouchMoveBlock, { passive: false });
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("lostpointercapture", onPointerUp);
    canvas.addEventListener("click", swallowClick);

    const physCfg = {
      gravity: 40,
      hold: 40 * mixVal(2.2, 5.5, 0.78),
      stiffness: 40 * 7.5 * JOINTS,
      spring: 40 * mixVal(0.1, 0.4, 0.78) * JOINTS,
      bandDamping: 40 * mixVal(0.3, 0.08, 0.78) * JOINTS,
      linearDrag: 0.25 * Math.pow(16, 0.42),
      angularDrag: 0.5 * Math.pow(12, 0.42),
      air: 0.15,
      broadside: 0.5,
      spinAir: 0.03,
      nodeDrag: 2,
      nodeAir: 0.2,
      twist: 30,
      twistDamping: 3,
      grip: 45,
      gripDamping: 6,
      breeze: compactInit ? 0 : 0.42,
    };

    let rafId = 0, visible = true, last = performance.now(), time = 0;

    function resize() {
      view.width = Math.max(120, Math.round(wrap.clientWidth));
      view.height = Math.max(120, Math.round(wrap.clientHeight));
      const dprCap = view.width <= 768 ? 1.5 : 2;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));
      renderer.setSize(view.width, view.height, false);
      physCfg.breeze = view.width <= 768 ? 0 : 0.42;
      frameView();
      start();
    }
    resize();
    window.addEventListener("resize", resize, { passive: true });

    function applyCardTheme(dark) {
      paintFrontBase(frontBaseCanvas, frontRoughCanvas, frontCoatCanvas, frontBumpCanvas, loadedAvatar, dark);
      lastUptimeStr = formatUptimeZh(stats.start);
      compositeFrontUptime(frontCanvas, frontBaseCanvas, lastUptimeStr, dark);
      frontTexture.needsUpdate = true;
      frontRoughTexture.needsUpdate = true;
      frontCoatTexture.needsUpdate = true;
      frontBumpTexture.needsUpdate = true;
      paintBackFace(backCanvas, loadedStamp, dark);
      backTexture.needsUpdate = true;
      tileRatio = paintCustomStrap(strapCanvas, loadedStamp, dark);
      weave.repeat.set(2, 2 * tileRatio);
      strapTexture.needsUpdate = true;
      edgeMaterial.color.set(dark ? "#12151d" : "#e5e9f2");
    }

    function refreshLiveUptime(dark) {
      const nextStr = formatUptimeZh(stats.start);
      if (nextStr === lastUptimeStr) return false;
      lastUptimeStr = nextStr;
      compositeFrontUptime(frontCanvas, frontBaseCanvas, lastUptimeStr, dark);
      frontTexture.needsUpdate = true;
      return true;
    }

    function renderScene() {
      const dark = isDarkMode();
      if (dark !== lastDark) {
        lastDark = dark;
        applyCardTheme(dark);
      } else {
        refreshLiveUptime(dark);
      }
      cardGroup.position.copy(sim.body.position);
      cardGroup.quaternion.copy(sim.body.quaternion);
      updateBand();
      renderer.render(scene, camera);
    }

    function tick(now) {
      rafId = 0;
      if (disposed || !wrap.isConnected) return cleanup();
      const dt = Math.min(1 / 30, Math.max(1 / 240, (now - last) / 1000));
      last = now;
      time += dt;
      stepSimulation(sim, dt, physCfg, time);
      const body = sim.body;
      if (!Number.isFinite(body.position.x + body.position.y + body.position.z + body.quaternion.w)) {
        sim.grab = null;
        placeHanging(sim, layout, false);
      }
      renderScene();
      // On mobile/touch, auto-sleep once the badge settles (0% GPU/CPU at rest!) until touched again
      if (physCfg.breeze === 0 && !sim.grab && sim.calm > 1.2) return;
      if (visible && !document.hidden) rafId = requestAnimationFrame(tick);
    }

    function start() {
      if (rafId || !visible || document.hidden || disposed) return;
      sim.calm = 0;
      last = performance.now();
      rafId = requestAnimationFrame(tick);
    }
    function stop() {
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    }
    function onVis() {
      if (document.hidden) stop();
      else start();
    }
    document.addEventListener("visibilitychange", onVis);

    const io = typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver((entries) => {
          visible = !!(entries[0] && entries[0].isIntersecting);
          if (visible) start();
          else stop();
        }, { threshold: 0.02 })
      : null;
    if (io) io.observe(wrap);

    // Immediately repaint card when user toggles Dark/Light mode (even while auto-sleeping on mobile!)
    const themeMo = new MutationObserver(() => {
      const dark = isDarkMode();
      if (dark !== lastDark) {
        lastDark = dark;
        applyCardTheme(dark);
        renderScene();
      }
    });
    themeMo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    if (document.body) themeMo.observe(document.body, { attributes: true, attributeFilter: ["class"] });

    // 1Hz live uptime ticker (keeps the card's uptime ticking even while auto-sleeping on mobile!)
    const uptimeTimer = setInterval(() => {
      if (disposed || !visible || document.hidden) return;
      if (refreshLiveUptime(isDarkMode()) && !rafId) {
        renderer.render(scene, camera);
      }
    }, 1000);

    function cleanup() {
      if (disposed) return;
      disposed = true;
      stop();
      clearInterval(uptimeTimer);
      themeMo.disconnect();
      window.removeEventListener("pointermove", onWindowMove);
      window.removeEventListener("pointerdown", onWindowTouchDown);
      window.removeEventListener("pointermove", onWindowTouchMove);
      window.removeEventListener("pointerup", onWindowTouchUp);
      window.removeEventListener("pointercancel", onWindowTouchUp);
      window.removeEventListener("touchmove", onTouchMoveBlock);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("lostpointercapture", onPointerUp);
      canvas.removeEventListener("click", swallowClick);
      if (io) io.disconnect();
      try {
        [bodyMesh, frontMesh, backMesh, ring, clampMesh, eyelet, band].forEach((m) => m.geometry && m.geometry.dispose());
        [frontMaterial, backMaterial, edgeMaterial, metalMaterial, bandMaterial].forEach((m) => m.dispose());
        [frontTexture, frontRoughTexture, frontCoatTexture, frontBumpTexture, backTexture, strapTexture, grain, weave].forEach((t) => t.dispose());
        environment.dispose();
        renderer.dispose();
      } catch (_) {}
      window.__EM_LANYARD_CLEANUP__ = null;
    }

    window.__EM_LANYARD_CLEANUP__ = cleanup;
    renderScene();
    start();
  }
})();
