// Elecmark Friends — 3D Chromatic-Dispersion Ice Cube Hero + Small 3D Ice Cube Friend Avatars
// Exact "Design World" 6-band chromatic dispersion two-pass GLSL refraction shader & GLB rounded cuboid,
// plus a shared-context WebGL engine that encases every friend's avatar inside its own interactive 3D ice cube!
(async function () {
  "use strict";

  const bootId = (window.__EM_LINKS_ICE_BOOT_ID__ = (window.__EM_LINKS_ICE_BOOT_ID__ || 0) + 1);
  if (typeof window.__EM_LINKS_ICE_CLEANUP__ === "function") {
    try { window.__EM_LINKS_ICE_CLEANUP__(); } catch (_) {}
    window.__EM_LINKS_ICE_CLEANUP__ = null;
  }

  const pageEl = document.getElementById("fl-page");
  const heroEl = document.getElementById("fl-hero");
  const canvas = document.getElementById("fl-scene");
  if (!pageEl || !heroEl || !canvas) return;

  const loaderEl = document.getElementById("links-loader");
  const prevBtn = document.getElementById("fl-prev");
  const nextBtn = document.getElementById("fl-next");
  const taglineEl = document.getElementById("fl-tagline");
  const dotBtns = Array.from(pageEl.querySelectorAll(".fl-dot"));

  let disposed = false;
  const cleanups = [];
  if (loaderEl && loaderEl.parentNode !== document.body && document.body) {
    document.body.appendChild(loaderEl);
    cleanups.push(() => { if (loaderEl && loaderEl.isConnected) loaderEl.remove(); });
  }

  const cssPromise = (function ensureFriendsCss() {
    let link = document.querySelector('link[rel="stylesheet"][href*="friends-ice.css"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "/links/friends-ice.css?v=20261224h";
      document.head.appendChild(link);
    }
    if (typeof window.__EM_WAIT_CSS__ === "function") {
      return window.__EM_WAIT_CSS__("friends-ice.css", 2500);
    }
    return new Promise((resolve) => {
      if (link.sheet) return resolve();
      const done = () => resolve();
      link.addEventListener("load", done, { once: true });
      link.addEventListener("error", done, { once: true });
      setTimeout(done, 2500);
    });
  })();

  const pageLoader =
    loaderEl && typeof window.__EM_CREATE_LOADER__ === "function"
      ? window.__EM_CREATE_LOADER__(loaderEl)
      : null;
  if (pageLoader) {
    pageLoader.addTask("css", 20);
    pageLoader.addTask("three", 45);
    pageLoader.addTask("scene", 35);
    cssPromise.then(() => { if (!disposed) pageLoader.setTask("css", 1); });
  }

  const on = (el, ev, fn, opts) => {
    if (!el) return;
    el.addEventListener(ev, fn, opts);
    cleanups.push(() => el.removeEventListener(ev, fn, opts));
  };
  // Register immediate synchronous cleanup so rapid Swup transitions can NEVER bind duplicate listeners!
  window.__EM_LINKS_ICE_CLEANUP__ = () => {
    disposed = true;
    if (pageLoader) pageLoader.dispose();
    for (const fn of cleanups) {
      try { fn(); } catch (_) {}
    }
    cleanups.length = 0;
  };

  // Smooth scroll for hero jump links & CTA
  pageEl.querySelectorAll("a[data-fl-scroll]").forEach((a) => {
    on(a, "click", (e) => {
      const targetId = a.getAttribute("data-fl-scroll");
      const target = targetId ? document.getElementById(targetId) : null;
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  // One-click copy for friend exchange cards
  pageEl.querySelectorAll(".fl-copy-btn[data-copy]").forEach((btn) => {
    on(btn, "click", async () => {
      const text = btn.getAttribute("data-copy") || "";
      try {
        await navigator.clipboard.writeText(text);
        const orig = btn.textContent;
        btn.textContent = "已复制 ✓";
        setTimeout(() => { btn.textContent = orig; }, 1600);
      } catch (_) {}
    });
  });

  const isDarkTheme = () =>
    document.documentElement.classList.contains("dark") ||
    document.body.classList.contains("dark-mode");

  // Import local Three.js + GLTFLoader + BufferGeometryUtils AND wait for friends-ice.css to apply!
  let THREE, GLTFLoader, mergeVertices, mergeGeometries;
  try {
    const [, threeMod, gltfMod, utilsMod] = await Promise.all([
      cssPromise,
      import("/about/three.module.min.js"),
      import("/about/GLTFLoader.js"),
      import("/about/BufferGeometryUtils.js"),
    ]);
    THREE = threeMod;
    GLTFLoader = gltfMod.GLTFLoader;
    mergeVertices = utilsMod.mergeVertices;
    mergeGeometries = utilsMod.mergeGeometries;
    if (pageLoader) pageLoader.setTask("three", 1);
  } catch (err) {
    if (pageLoader) pageLoader.finish();
    else if (loaderEl) loaderEl.classList.add("is-done");
    return;
  }
  if (disposed || bootId !== window.__EM_LINKS_ICE_BOOT_ID__ || !canvas.isConnected) return;

  // Pure Three.js RoundedBoxGeometry fallback (exact BoxGeometry corner-sphere projection, radius 0.12, segs 8)
  function createRoundedBoxGeometry(width = 1, height = 1, depth = 1, segments = 8, radius = 0.12) {
    const seg = Math.max(2, segments * 2 + 1);
    const geom = new THREE.BoxGeometry(1, 1, 1, seg, seg, seg).toNonIndexed();
    const pos = geom.attributes.position;
    const hw = width / 2, hh = height / 2, hd = depth / 2;
    const r = Math.min(radius, hw, hh, hd);
    const iw = hw - r, ih = hh - r, id = hd - r;
    const v = new THREE.Vector3();
    const clamped = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      v.set(v.x * width, v.y * height, v.z * depth);
      clamped.set(
        Math.max(-iw, Math.min(iw, v.x)),
        Math.max(-ih, Math.min(ih, v.y)),
        Math.max(-id, Math.min(id, v.z))
      );
      dir.subVectors(v, clamped);
      if (dir.lengthSq() > 1e-10) {
        dir.normalize().multiplyScalar(r);
        v.copy(clamped).add(dir);
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geom.deleteAttribute("uv");
    const merged = mergeVertices(geom, 1e-4);
    geom.dispose();
    merged.computeVertexNormals();
    return merged;
  }

  // Exact 6-band chromatic dispersion glass shader from spec (Section 4d)
  const GLASS_VERT = /* glsl */ `
    varying vec3 vNormal;
    varying vec3 vEye;
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vec4 mvPos = viewMatrix * worldPos;
      gl_Position = projectionMatrix * mvPos;
      vNormal = normalize(normalMatrix * normal);
      vEye = normalize(mvPos.xyz);
    }
  `;

  const GLASS_FRAG = /* glsl */ `
    precision highp float;
    uniform sampler2D uTexture;
    uniform vec2 uResolution;
    uniform float uIorR;
    uniform float uIorY;
    uniform float uIorG;
    uniform float uIorC;
    uniform float uIorB;
    uniform float uIorP;
    uniform float uRefractPower;
    uniform float uChromatic;
    uniform float uSaturation;
    uniform float uShininess;
    uniform float uDiffuseness;
    uniform float uFresnelPower;
    uniform vec3 uLight;
    uniform float uBackside;
    uniform float uLightMode;
    varying vec3 vNormal;
    varying vec3 vEye;

    float specularTerm(vec3 lightDir, vec3 n, vec3 eye, float shininess, float diffuseness) {
      vec3 lightVec = normalize(-lightDir);
      vec3 viewVec = -eye;
      vec3 halfVec = normalize(lightVec + viewVec);
      float spec = pow(max(dot(n, halfVec), 0.0), shininess);
      float diff = max(0.0, dot(n, lightVec)) * diffuseness;
      return spec + diff;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / uResolution;
      vec3 n = normalize(vNormal);
      if (uBackside > 0.5) n = -n;
      vec3 eye = normalize(vEye);

      const int LOOP = 16;
      vec3 color = vec3(0.0);
      for (int i = 0; i < LOOP; i++) {
        float slide = (float(i) / float(LOOP)) * 0.045;

        vec3 refrR = refract(eye, n, 1.0 / uIorR);
        vec3 refrY = refract(eye, n, 1.0 / uIorY);
        vec3 refrG = refract(eye, n, 1.0 / uIorG);
        vec3 refrC = refract(eye, n, 1.0 / uIorC);
        vec3 refrB = refract(eye, n, 1.0 / uIorB);
        vec3 refrP = refract(eye, n, 1.0 / uIorP);

        vec3 texR = texture2D(uTexture, clamp(uv + refrR.xy * (uRefractPower + slide * 1.0) * uChromatic, 0.001, 0.999)).rgb;
        vec3 texY = texture2D(uTexture, clamp(uv + refrY.xy * (uRefractPower + slide * 1.0) * uChromatic, 0.001, 0.999)).rgb;
        vec3 texG = texture2D(uTexture, clamp(uv + refrG.xy * (uRefractPower + slide * 2.0) * uChromatic, 0.001, 0.999)).rgb;
        vec3 texC = texture2D(uTexture, clamp(uv + refrC.xy * (uRefractPower + slide * 2.5) * uChromatic, 0.001, 0.999)).rgb;
        vec3 texB = texture2D(uTexture, clamp(uv + refrB.xy * (uRefractPower + slide * 3.0) * uChromatic, 0.001, 0.999)).rgb;
        vec3 texP = texture2D(uTexture, clamp(uv + refrP.xy * (uRefractPower + slide * 1.0) * uChromatic, 0.001, 0.999)).rgb;

        float r = texR.x * 0.5;
        float y = (texY.x * 2.0 + texY.y * 2.0 - texY.z) / 6.0;
        float g = texG.y * 0.5;
        float c = (texC.y * 2.0 + texC.z * 2.0 - texC.x) / 6.0;
        float b = texB.z * 0.5;
        float p = (texP.z * 2.0 + texP.x * 2.0 - texP.y) / 6.0;

        float R = r + (2.0 * p + 2.0 * y - c) / 3.0;
        float G = g + (2.0 * y + 2.0 * c - p) / 3.0;
        float B = b + (2.0 * c + 2.0 * p - y) / 3.0;
        color += vec3(R, G, B);
      }
      color /= float(LOOP);

      float luma = dot(color, vec3(0.2125, 0.7154, 0.0721));
      color = mix(vec3(luma), color, uSaturation);

      float spec = specularTerm(uLight, n, eye, uShininess, uDiffuseness)
                 + 0.6 * specularTerm(vec3(1.0, 1.0, -1.0), n, eye, uShininess * 0.6, uDiffuseness * 0.5);
      color += vec3(spec) * (uBackside > 0.5 ? 0.35 : 1.0);

      float f = pow(clamp(1.0 + dot(eye, n), 0.0, 1.0), uFresnelPower);
      vec3 rimCol = uLightMode > 0.5 ? vec3(0.72, 0.84, 0.98) : vec3(1.0);
      color = mix(color, rimCol, f * (uBackside > 0.5 ? 0.25 : 0.55));
      color += uLightMode > 0.5 ? vec3(0.0) : vec3(0.004, 0.005, 0.007);

      gl_FragColor = vec4(color, 1.0);
#include <colorspace_fragment>
    }
  `;

  function makeGlassMat(isBack, refractPower, chromatic = 0.5) {
    return new THREE.ShaderMaterial({
      vertexShader: GLASS_VERT,
      fragmentShader: GLASS_FRAG,
      side: isBack ? THREE.BackSide : THREE.FrontSide,
      uniforms: {
        uTexture: { value: null },
        uResolution: { value: new THREE.Vector2(1, 1) },
        uIorR: { value: 1.15 },
        uIorY: { value: 1.16 },
        uIorG: { value: 1.18 },
        uIorC: { value: 1.22 },
        uIorB: { value: 1.22 },
        uIorP: { value: 1.22 },
        uRefractPower: { value: refractPower },
        uChromatic: { value: chromatic },
        uSaturation: { value: 1.08 },
        uShininess: { value: 90.0 },
        uDiffuseness: { value: 0.02 },
        uFresnelPower: { value: 5.0 },
        uLight: { value: new THREE.Vector3(-1, 1, 1) },
        uBackside: { value: isBack ? 1.0 : 0.0 },
        uLightMode: { value: isDarkTheme() ? 0.0 : 1.0 },
      },
    });
  }

  const BG_VERT = /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `;
  const BG_FRAG = /* glsl */ `
    precision highp float;
    uniform sampler2D uTex;
    varying vec2 vUv;
    void main() {
      gl_FragColor = texture2D(uTex, vUv);
#include <colorspace_fragment>
    }
  `;

  // ==========================================================================
  // Load Exact Rounded Cube GLB (reused by BOTH the Giant Hero Cube & Small Friend Cubes!)
  // ==========================================================================
  const MODEL_URL =
    "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260929_212926_92423081-b0e4-4f5a-b650-14af6c05c058.glb";

  function loadSharedCubeGeometry() {
    return new Promise((resolve) => {
      let settled = false;
      const done = (geom) => {
        if (settled) return;
        settled = true;
        resolve(geom);
      };
      const timer = setTimeout(() => done(createRoundedBoxGeometry(1, 1, 1, 8, 0.12)), 5500);
      try {
        const loader = new GLTFLoader();
        loader.setCrossOrigin("anonymous");
        loader.load(
          MODEL_URL,
          (gltf) => {
            clearTimeout(timer);
            try {
              gltf.scene.updateMatrixWorld(true);
              const parts = [];
              gltf.scene.traverse((obj) => {
                if (!obj.isMesh || !obj.geometry) return;
                let g = obj.geometry.clone();
                g.deleteAttribute("uv");
                g.deleteAttribute("color");
                g.deleteAttribute("tangent");
                g = mergeVertices(g, 1e-4);
                g.computeVertexNormals();
                g.applyMatrix4(obj.matrixWorld);
                parts.push(g);
              });
              if (!parts.length) return done(createRoundedBoxGeometry(1, 1, 1, 8, 0.12));
              const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
              if (parts.length > 1) parts.forEach((p) => p.dispose());
              if (!merged) return done(createRoundedBoxGeometry(1, 1, 1, 8, 0.12));
              merged.computeBoundingBox();
              const box = merged.boundingBox;
              const center = new THREE.Vector3();
              const size = new THREE.Vector3();
              box.getCenter(center);
              box.getSize(size);
              const maxDim = Math.max(size.x, size.y, size.z) || 1;
              merged.translate(-center.x, -center.y, -center.z);
              merged.scale(1 / maxDim, 1 / maxDim, 1 / maxDim);
              merged.computeVertexNormals();
              done(merged);
            } catch (_) {
              done(createRoundedBoxGeometry(1, 1, 1, 8, 0.12));
            }
          },
          undefined,
          () => {
            clearTimeout(timer);
            done(createRoundedBoxGeometry(1, 1, 1, 8, 0.12));
          }
        );
      } catch (_) {
        clearTimeout(timer);
        done(createRoundedBoxGeometry(1, 1, 1, 8, 0.12));
      }
    });
  }

  // ==========================================================================
  // PART A: GIANT HERO 3D CHROMATIC-DISPERSION GLASS CUBOID
  // ==========================================================================
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(isDarkTheme() ? 0x000000 : 0xf7f9fc, 1);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);
  camera.lookAt(0, 0, 0);

  const scene = new THREE.Scene();
  const pivot = new THREE.Group();
  const spinner = new THREE.Group();
  spinner.quaternion.setFromEuler(new THREE.Euler(-0.42, 0.62, 0.18));
  pivot.add(spinner);
  scene.add(pivot);

  // Offscreen 2D headline canvas -> CanvasTexture -> fullscreen bgScene quad (方案四：热血玩家 × 硬核开发)
  const SLIDES = [
    {
      lines: ["重构", "规则", "玩法"],
      tagline: "世界是巨大的 Bug<br>而我们是<strong>造物玩家。</strong>",
    },
    {
      lines: ["联机", "集结", "友链"],
      tagline: "欢迎进入大厅<br>结识并肩前行的<strong>开发队友。</strong>",
    },
    {
      lines: ["突破", "次元", "边界"],
      tagline: "从一行代码出发<br>渲染无限的<strong>可能未来。</strong>",
    },
  ];
  let activeSlide = 1; // Middle dot active by default -> "联机 / 集结 / 友链"
  let taglineTimer = 0;

  const textCv = document.createElement("canvas");
  const textCtx = textCv.getContext("2d");
  let textTex = new THREE.CanvasTexture(textCv);
  textTex.colorSpace = THREE.SRGBColorSpace;
  textTex.minFilter = THREE.LinearFilter;
  textTex.magFilter = THREE.LinearFilter;
  textTex.generateMipmaps = false;

  const bgScene = new THREE.Scene();
  const bgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const bgQuadGeo = new THREE.PlaneGeometry(2, 2);
  const bgQuadMat = new THREE.ShaderMaterial({
    vertexShader: BG_VERT,
    fragmentShader: BG_FRAG,
    uniforms: { uTex: { value: textTex } },
    depthTest: false,
    depthWrite: false,
  });
  const bgQuad = new THREE.Mesh(bgQuadGeo, bgQuadMat);
  bgQuad.frustumCulled = false;
  bgScene.add(bgQuad);

  const backMat = makeGlassMat(true, 0.22, 0.5);
  const frontMat = makeGlassMat(false, 0.30, 0.5);

  let rtBack = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  let rtFront = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  backMat.uniforms.uTexture.value = rtBack.texture;
  frontMat.uniforms.uTexture.value = rtFront.texture;

  let heroCubeMesh = null;
  let sharedCubeGeo = null;

  let viewW = 1440, viewH = 900, dpr = 1;

  function drawHeadline() {
    const bw = Math.max(2, Math.round(viewW * dpr));
    const bh = Math.max(2, Math.round(viewH * dpr));
    const sizeChanged = textCv.width !== bw || textCv.height !== bh;
    if (sizeChanged) {
      textCv.width = bw;
      textCv.height = bh;
    }
    const dark = isDarkTheme();
    textCtx.save();
    textCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    textCtx.fillStyle = dark ? "#000000" : "#f7f9fc";
    textCtx.fillRect(0, 0, viewW, viewH);

    const mobile = viewW < 768 || viewW / viewH < 1;
    const lines = (SLIDES[activeSlide] || SLIDES[1]).lines;
    let fs = mobile
      ? Math.min(viewH * 0.142, viewW * 0.24)
      : Math.min(viewH * 0.22, viewW * 0.145);
    const fontFamily = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Poppins", sans-serif';
    textCtx.font = `900 ${fs}px ${fontFamily}`;

    const maxW = viewW * (mobile ? 0.78 : 0.52);
    let widest = 0;
    for (const ln of lines) widest = Math.max(widest, textCtx.measureText(ln).width);
    if (widest > maxW && widest > 0) {
      fs *= maxW / widest;
      textCtx.font = `900 ${fs}px ${fontFamily}`;
    }

    textCtx.fillStyle = dark ? "#e9e9e9" : "#111827";
    textCtx.textAlign = "center";
    textCtx.textBaseline = "middle";

    const cx = viewW * (mobile ? 0.5 : 0.505);
    const cy = viewH * (mobile ? 0.39 : 0.475);
    const gap = fs * 1.12;
    for (let i = 0; i < lines.length; i++) {
      const y = cy + (i - 1) * gap;
      textCtx.fillText(lines[i], cx, y);
    }
    textCtx.restore();
    // Reallocate CanvasTexture when dimensions change so WebGL2 never stretches immutable texStorage2D!
    if (sizeChanged) {
      if (textTex) textTex.dispose();
      textTex = new THREE.CanvasTexture(textCv);
      textTex.colorSpace = THREE.SRGBColorSpace;
      textTex.minFilter = THREE.LinearFilter;
      textTex.magFilter = THREE.LinearFilter;
      textTex.generateMipmaps = false;
      bgQuadMat.uniforms.uTex.value = textTex;
    } else {
      textTex.needsUpdate = true;
    }
  }

  function layoutHero() {
    const rect = heroEl.getBoundingClientRect();
    viewW = Math.max(320, Math.round(rect.width || window.innerWidth));
    viewH = Math.max(400, Math.round(rect.height || window.innerHeight));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    renderer.setPixelRatio(dpr);
    renderer.setSize(viewW, viewH, false);
    const bw = Math.max(2, Math.round(viewW * dpr));
    const bh = Math.max(2, Math.round(viewH * dpr));
    rtBack.setSize(bw, bh);
    rtFront.setSize(bw, bh);
    backMat.uniforms.uResolution.value.set(bw, bh);
    frontMat.uniforms.uResolution.value.set(bw, bh);

    const aspect = viewW / viewH;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const mobile = viewW < 768 || aspect < 1;
    const visH = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    const visW = visH * aspect;
    const sx = mobile ? 0.5 : 0.517;
    const sy = mobile ? 0.39 : 0.488;
    pivot.position.set((sx - 0.5) * visW, (0.5 - sy) * visH, 0);

    const px = mobile
      ? Math.min(viewH * 0.33, viewW * 0.50)
      : Math.min(viewH * 0.44, viewW * 0.29);
    const s = (px / viewH) * visH;
    pivot.scale.setScalar(s);

    drawHeadline();
  }

  // Interaction: Drag-to-rotate, inertia, idle drift, Prev/Next 90deg smooth spin, dots
  const axisY = new THREE.Vector3(0, 1, 0);
  const axisX = new THREE.Vector3(1, 0, 0);
  const qTmp = new THREE.Quaternion();

  let dragging = false;
  let lastPtrX = 0, lastPtrY = 0;
  let velX = 0, velY = 0;
  let releaseTime = -10;
  let spinRemaining = 0;

  function applyWorldRotate(rx, ry) {
    if (Math.abs(ry) > 1e-7) {
      qTmp.setFromAxisAngle(axisY, ry);
      spinner.quaternion.premultiply(qTmp);
    }
    if (Math.abs(rx) > 1e-7) {
      qTmp.setFromAxisAngle(axisX, rx);
      spinner.quaternion.premultiply(qTmp);
    }
    spinner.quaternion.normalize();
  }

  on(canvas, "pointerdown", (e) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    dragging = true;
    spinRemaining = 0;
    velX = 0;
    velY = 0;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    canvas.classList.add("dragging");
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
  });
  on(canvas, "pointermove", (e) => {
    if (!dragging) return;
    const dx = (e.clientX - lastPtrX) * 0.008;
    const dy = (e.clientY - lastPtrY) * 0.008;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    applyWorldRotate(dy, dx);
    velX = dx;
    velY = dy;
  });
  function endDrag(e) {
    if (!dragging) return;
    dragging = false;
    releaseTime = performance.now() * 0.001;
    canvas.classList.remove("dragging");
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  on(canvas, "pointerup", endDrag);
  on(canvas, "pointercancel", endDrag);

  function goToSlide(targetIdx, spinDir) {
    const count = SLIDES.length;
    const nextIdx = ((targetIdx % count) + count) % count;
    if (nextIdx === activeSlide && !spinDir) return;

    activeSlide = nextIdx;
    dotBtns.forEach((b, i) => {
      const isAct = i === activeSlide;
      b.classList.toggle("active", isAct);
      b.setAttribute("aria-current", isAct ? "true" : "false");
    });

    // Update refracted 3-line headline immediately
    drawHeadline();

    // Smoothly swap bottom-left tagline to match active slide
    if (taglineEl) {
      clearTimeout(taglineTimer);
      taglineEl.classList.add("is-switching");
      taglineTimer = setTimeout(() => {
        if (disposed || !taglineEl.isConnected) return;
        taglineEl.innerHTML = SLIDES[activeSlide].tagline;
        taglineEl.classList.remove("is-switching");
      }, 150);
    }

    // Smoothly rotate the giant 3D glass cube by ±90deg without runaway accumulation
    if (spinDir !== 0) {
      velX = 0;
      velY = 0;
      releaseTime = performance.now() * 0.001;
      const targetStep = spinDir * (Math.PI / 2);
      spinRemaining = Math.max(-Math.PI, Math.min(Math.PI, spinRemaining + targetStep));
    }
  }

  on(prevBtn, "click", (e) => {
    e.preventDefault();
    goToSlide(activeSlide - 1, -1);
  });
  on(nextBtn, "click", (e) => {
    e.preventDefault();
    goToSlide(activeSlide + 1, 1);
  });
  dotBtns.forEach((btn, idx) => {
    on(btn, "click", (e) => {
      e.preventDefault();
      if (idx === activeSlide) return;
      // Shortest cyclic direction on 3 dots (0->2 wraps left -1, 2->0 wraps right +1)
      const delta = (idx - activeSlide + SLIDES.length) % SLIDES.length;
      const dir = delta === 1 ? 1 : -1;
      goToSlide(idx, dir);
    });
  });

  // ==========================================================================
  // PART B: SHARED-CONTEXT SMALL 3D ICE CUBE AVATAR ENGINE (Every Friend in an Ice Cube!)
  // ==========================================================================
  const miniBoxes = Array.from(pageEl.querySelectorAll(".fl-cube-box"));
  const MINI_SIZE = 224; // Crisp 2x internal buffer for 112px CSS square
  let miniRenderer = null;
  let miniScene = null;
  let miniCam = null;
  let miniSpinner = null;
  let miniMesh = null;
  let miniBackMat = null;
  let miniFrontMat = null;
  let miniBgScene = null;
  let miniBgCam = null;
  let miniBgMat = null;
  let miniRtBack = null;
  let miniRtFront = null;
  const miniItems = [];

  function drawAvatarPlate(plateCtx, img, name, dark) {
    const S = MINI_SIZE;
    plateCtx.clearRect(0, 0, S, S);
    // Deep crisp gallery backdrop inside the cube
    const bgGrad = plateCtx.createRadialGradient(S * 0.5, S * 0.45, S * 0.08, S * 0.5, S * 0.5, S * 0.65);
    if (dark) {
      bgGrad.addColorStop(0, "#101624");
      bgGrad.addColorStop(1, "#020306");
    } else {
      bgGrad.addColorStop(0, "#ffffff");
      bgGrad.addColorStop(1, "#e6eef8");
    }
    plateCtx.fillStyle = bgGrad;
    plateCtx.fillRect(0, 0, S, S);

    // Draw rounded friend avatar centered right behind the crystal cube core
    const pad = S * 0.21;
    const aw = S - pad * 2;
    const r = aw * 0.22;
    plateCtx.save();
    plateCtx.beginPath();
    plateCtx.moveTo(pad + r, pad);
    plateCtx.lineTo(pad + aw - r, pad);
    plateCtx.quadraticCurveTo(pad + aw, pad, pad + aw, pad + r);
    plateCtx.lineTo(pad + aw, pad + aw - r);
    plateCtx.quadraticCurveTo(pad + aw, pad + aw, pad + aw - r, pad + aw);
    plateCtx.lineTo(pad + r, pad + aw);
    plateCtx.quadraticCurveTo(pad, pad + aw, pad, pad + aw - r);
    plateCtx.lineTo(pad, pad + r);
    plateCtx.quadraticCurveTo(pad, pad, pad + r, pad);
    plateCtx.closePath();
    plateCtx.clip();

    if (img && img.complete && img.naturalWidth > 0) {
      const ratio = Math.max(aw / img.naturalWidth, aw / img.naturalHeight);
      const dw = img.naturalWidth * ratio;
      const dh = img.naturalHeight * ratio;
      plateCtx.drawImage(img, pad + (aw - dw) * 0.5, pad + (aw - dh) * 0.5, dw, dh);
    } else {
      // Crisp fallback monogram if image is still loading or blocked
      const g = plateCtx.createLinearGradient(pad, pad, pad + aw, pad + aw);
      g.addColorStop(0, "#2563eb");
      g.addColorStop(1, "#06b6d4");
      plateCtx.fillStyle = g;
      plateCtx.fillRect(pad, pad, aw, aw);
      plateCtx.fillStyle = "#ffffff";
      plateCtx.font = `700 ${Math.round(aw * 0.44)}px "Poppins", sans-serif`;
      plateCtx.textAlign = "center";
      plateCtx.textBaseline = "middle";
      plateCtx.fillText((name || "F").trim().slice(0, 2).toUpperCase(), S * 0.5, S * 0.52);
    }
    plateCtx.restore();
  }

  function initMiniEngine(cubeGeo) {
    if (!miniBoxes.length) return;
    const sharedCv = document.createElement("canvas");
    sharedCv.width = MINI_SIZE;
    sharedCv.height = MINI_SIZE;
    miniRenderer = new THREE.WebGLRenderer({
      canvas: sharedCv,
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    miniRenderer.outputColorSpace = THREE.SRGBColorSpace;
    miniRenderer.setPixelRatio(1);
    miniRenderer.setSize(MINI_SIZE, MINI_SIZE, false);

    miniCam = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
    miniCam.position.set(0, 0, 3.35);
    miniCam.lookAt(0, 0, 0);

    miniScene = new THREE.Scene();
    miniSpinner = new THREE.Group();
    miniMesh = new THREE.Mesh(cubeGeo, null);
    miniSpinner.add(miniMesh);
    miniScene.add(miniSpinner);

    miniBgScene = new THREE.Scene();
    miniBgCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const miniBgGeo = new THREE.PlaneGeometry(2, 2);
    miniBgMat = new THREE.ShaderMaterial({
      vertexShader: BG_VERT,
      fragmentShader: BG_FRAG,
      uniforms: { uTex: { value: null } },
      depthTest: false,
      depthWrite: false,
    });
    const mQuad = new THREE.Mesh(miniBgGeo, miniBgMat);
    mQuad.frustumCulled = false;
    miniBgScene.add(mQuad);

    miniBackMat = makeGlassMat(true, 0.14, 0.42);
    miniFrontMat = makeGlassMat(false, 0.21, 0.44);
    miniBackMat.uniforms.uResolution.value.set(MINI_SIZE, MINI_SIZE);
    miniFrontMat.uniforms.uResolution.value.set(MINI_SIZE, MINI_SIZE);

    miniRtBack = new THREE.WebGLRenderTarget(MINI_SIZE, MINI_SIZE, { type: THREE.HalfFloatType });
    miniRtFront = new THREE.WebGLRenderTarget(MINI_SIZE, MINI_SIZE, { type: THREE.HalfFloatType });
    miniBackMat.uniforms.uTexture.value = miniRtBack.texture;
    miniFrontMat.uniforms.uTexture.value = miniRtFront.texture;

    miniBoxes.forEach((box, idx) => {
      const dstCv = box.querySelector(".fl-mini-cv");
      if (!dstCv) return;
      dstCv.width = MINI_SIZE;
      dstCv.height = MINI_SIZE;
      const dstCtx = dstCv.getContext("2d");

      const plateCv = document.createElement("canvas");
      plateCv.width = MINI_SIZE;
      plateCv.height = MINI_SIZE;
      const plateCtx = plateCv.getContext("2d");

      const plateTex = new THREE.CanvasTexture(plateCv);
      plateTex.colorSpace = THREE.SRGBColorSpace;
      plateTex.minFilter = THREE.LinearFilter;
      plateTex.magFilter = THREE.LinearFilter;
      plateTex.generateMipmaps = false;

      const avatarUrl = box.getAttribute("data-avatar") || "";
      const friendName = box.getAttribute("data-name") || "Friend";

      const item = {
        box,
        dstCtx,
        plateCtx,
        plateTex,
        img: null,
        name: friendName,
        quat: new THREE.Quaternion().setFromEuler(
          new THREE.Euler(-0.34 + (idx % 2) * 0.08, 0.48 - (idx % 3) * 0.14, 0.12)
        ),
        velX: 0,
        velY: 0,
        hovered: false,
        dragging: false,
        lastX: 0,
        lastY: 0,
        inView: true,
        phase: idx * 1.37,
      };

      drawAvatarPlate(plateCtx, null, friendName, isDarkTheme());
      plateTex.needsUpdate = true;

      if (avatarUrl) {
        const im = new Image();
        im.crossOrigin = "anonymous";
        im.decoding = "async";
        im.onload = () => {
          if (disposed) return;
          item.img = im;
          drawAvatarPlate(plateCtx, im, friendName, isDarkTheme());
          plateTex.needsUpdate = true;
        };
        im.onerror = () => {
          // If remote host blocks CORS, reveal the fallback <img> behind the glossy cube shell
          box.classList.add("is-fallback");
        };
        im.src = avatarUrl;
      }

      const card = box.closest(".fl-card");
      if (card) {
        on(card, "pointerenter", () => { item.hovered = true; });
        on(card, "pointerleave", () => { item.hovered = false; });
      }
      on(box, "pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        e.preventDefault();
        e.stopPropagation();
        item.dragging = true;
        item.velX = 0;
        item.velY = 0;
        item.lastX = e.clientX;
        item.lastY = e.clientY;
        box.classList.add("is-dragging");
        try { box.setPointerCapture(e.pointerId); } catch (_) {}
      });
      on(box, "pointermove", (e) => {
        if (!item.dragging) return;
        const dx = (e.clientX - item.lastX) * 0.015;
        const dy = (e.clientY - item.lastY) * 0.015;
        item.lastX = e.clientX;
        item.lastY = e.clientY;
        qTmp.setFromAxisAngle(axisY, dx);
        item.quat.premultiply(qTmp);
        qTmp.setFromAxisAngle(axisX, dy);
        item.quat.premultiply(qTmp);
        item.quat.normalize();
        item.velX = dx;
        item.velY = dy;
      });
      const endMini = (e) => {
        if (!item.dragging) return;
        item.dragging = false;
        box.classList.remove("is-dragging");
        try { box.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      on(box, "pointerup", endMini);
      on(box, "pointercancel", endMini);

      miniItems.push(item);
    });
  }

  function renderMiniItem(item, dt, nowSec) {
    if (!miniRenderer || !miniMesh) return;
    if (!item.dragging) {
      const damp = Math.pow(0.92, dt * 60);
      if (Math.abs(item.velX) > 1e-5 || Math.abs(item.velY) > 1e-5) {
        qTmp.setFromAxisAngle(axisY, item.velX);
        item.quat.premultiply(qTmp);
        qTmp.setFromAxisAngle(axisX, item.velY);
        item.quat.premultiply(qTmp);
        item.velX *= damp;
        item.velY *= damp;
      } else {
        const speed = item.hovered ? 0.014 : 0.0042;
        qTmp.setFromAxisAngle(axisY, speed * dt * 60);
        item.quat.premultiply(qTmp);
        qTmp.setFromAxisAngle(axisX, Math.sin(nowSec * 0.9 + item.phase) * 0.0014 * dt * 60);
        item.quat.premultiply(qTmp);
      }
      item.quat.normalize();
    }

    miniSpinner.quaternion.copy(item.quat);
    miniBgMat.uniforms.uTex.value = item.plateTex;

    // 1) Avatar plate -> miniRtBack
    miniRenderer.autoClear = true;
    miniRenderer.setRenderTarget(miniRtBack);
    miniRenderer.clear();
    miniRenderer.render(miniBgScene, miniBgCam);

    // 2) Avatar plate + BackSide ice cube -> miniRtFront
    miniRenderer.setRenderTarget(miniRtFront);
    miniRenderer.clear();
    miniRenderer.render(miniBgScene, miniBgCam);
    miniRenderer.autoClear = false;
    miniRenderer.clearDepth();
    miniMesh.material = miniBackMat;
    miniRenderer.render(miniScene, miniCam);

    // 3) Transparent canvas + FrontSide ice cube (ONLY the rounded crystal ice block with refracted avatar inside!)
    miniRenderer.setRenderTarget(null);
    miniRenderer.autoClear = true;
    miniRenderer.setClearColor(0x000000, 0);
    miniRenderer.clear();
    miniMesh.material = miniFrontMat;
    miniRenderer.render(miniScene, miniCam);

    // Blit crisp rounded 3D ice cube onto this friend's card canvas
    item.dstCtx.clearRect(0, 0, MINI_SIZE, MINI_SIZE);
    item.dstCtx.drawImage(miniRenderer.domElement, 0, 0);
  }

  // Sync light/dark theme dynamically
  function syncTheme() {
    const dark = isDarkTheme();
    const lm = dark ? 0.0 : 1.0;
    renderer.setClearColor(dark ? 0x000000 : 0xf7f9fc, 1);
    backMat.uniforms.uLightMode.value = lm;
    frontMat.uniforms.uLightMode.value = lm;
    drawHeadline();
    if (miniBackMat && miniFrontMat) {
      miniBackMat.uniforms.uLightMode.value = lm;
      miniFrontMat.uniforms.uLightMode.value = lm;
      for (const it of miniItems) {
        drawAvatarPlate(it.plateCtx, it.img, it.name, dark);
        it.plateTex.needsUpdate = true;
      }
    }
  }

  const themeMo = new MutationObserver(syncTheme);
  themeMo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  themeMo.observe(document.body, { attributes: true, attributeFilter: ["class"] });
  cleanups.push(() => themeMo.disconnect());

  // Visibility observers (pause hero or mini cubes when scrolled offscreen -> 0 idle GPU cost)
  let heroInView = true;
  let dirInView = true;
  const dirEl = document.getElementById("fl-directory");
  if (typeof IntersectionObserver !== "undefined") {
    const heroIo = new IntersectionObserver(
      (entries) => { heroInView = !!(entries[0] && entries[0].isIntersecting); },
      { rootMargin: "120px 0px" }
    );
    heroIo.observe(heroEl);
    cleanups.push(() => heroIo.disconnect());

    if (dirEl) {
      const dirIo = new IntersectionObserver(
        (entries) => { dirInView = !!(entries[0] && entries[0].isIntersecting); },
        { rootMargin: "160px 0px" }
      );
      dirIo.observe(dirEl);
      cleanups.push(() => dirIo.disconnect());
    }
  }

  // Instant first-paint boot: mount smooth RoundedBoxGeometry immediately,
  // then seamlessly hot-swap to the exact CloudFront GLB once loaded in the background!
  sharedCubeGeo = createRoundedBoxGeometry(1, 1, 1, 8, 0.12);
  heroCubeMesh = new THREE.Mesh(sharedCubeGeo, frontMat);
  spinner.add(heroCubeMesh);

  initMiniEngine(sharedCubeGeo);
  layoutHero();

  if (pageLoader) {
    pageLoader.setTask("css", 1);
    pageLoader.setTask("scene", 1);
    // Let one WebGL frame paint behind the monochrome ELECMARK loader before smooth zoom-out reveal
    requestAnimationFrame(() => {
      if (!disposed) pageLoader.finish();
    });
  } else if (loaderEl) {
    loaderEl.classList.add("is-done");
  }

  // Upgrade geometry seamlessly to exact GLB model when CloudFront resolves
  loadSharedCubeGeometry().then((glbGeo) => {
    if (disposed || !canvas.isConnected || !glbGeo) {
      if (glbGeo) glbGeo.dispose();
      return;
    }
    const oldGeo = sharedCubeGeo;
    sharedCubeGeo = glbGeo;
    if (heroCubeMesh) heroCubeMesh.geometry = sharedCubeGeo;
    if (miniMesh) miniMesh.geometry = sharedCubeGeo;
    if (oldGeo && oldGeo !== sharedCubeGeo) oldGeo.dispose();
  });

  if (document.fonts && document.fonts.addEventListener) {
    const onFontLoaded = () => drawHeadline();
    document.fonts.addEventListener("loadingdone", onFontLoaded);
    cleanups.push(() => document.fonts.removeEventListener("loadingdone", onFontLoaded));
    document.fonts.load('800 100px "Poppins"').then(() => { if (!disposed) drawHeadline(); }).catch(() => {});
  }
  on(window, "resize", layoutHero, { passive: true });
  if (typeof ResizeObserver === "function") {
    const ro = new ResizeObserver(() => {
      if (!disposed) layoutHero();
    });
    ro.observe(heroEl);
    cleanups.push(() => ro.disconnect());
  }

  // Main Animation Loop
  let rafId = 0;
  let lastNow = performance.now();
  let lastMiniDraw = 0;

  function tick(now) {
    if (disposed || bootId !== window.__EM_LINKS_ICE_BOOT_ID__ || !canvas.isConnected) return;
    rafId = requestAnimationFrame(tick);
    if (document.hidden) {
      lastNow = now;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
    lastNow = now;
    const nowSec = now * 0.001;

    // 1) Giant Hero Ice Cube (3-pass chromatic dispersion refraction pipeline per Section 4e)
    if (heroInView && heroCubeMesh) {
      if (!dragging) {
        if (Math.abs(spinRemaining) >= 0.0005) {
          const step = spinRemaining * Math.min(1, 0.09 * dt * 60);
          applyWorldRotate(0, step);
          spinRemaining -= step;
          if (Math.abs(spinRemaining) < 0.0005) {
            spinRemaining = 0;
            releaseTime = nowSec;
          }
        } else {
          const damp = Math.pow(0.94, dt * 60);
          if (Math.abs(velX) > 1e-6 || Math.abs(velY) > 1e-6) {
            applyWorldRotate(velY, velX);
            velX *= damp;
            velY *= damp;
          }
          // Idle drift blends in 0.6s after release over 1.0s
          const sinceRelease = releaseTime < 0 ? 10 : nowSec - releaseTime;
          const driftBlend = Math.max(0, Math.min(1, (sinceRelease - 0.6) / 1.0));
          if (driftBlend > 0) {
            const k = driftBlend * dt * 60;
            applyWorldRotate(0.0012 * k, 0.0035 * k);
          }
        }
      }

      // Pass 1: bgScene -> rtBack
      renderer.autoClear = true;
      renderer.setRenderTarget(rtBack);
      renderer.render(bgScene, bgCam);

      // Pass 2: bgScene -> rtFront, then BackSide cube -> rtFront
      renderer.setRenderTarget(rtFront);
      renderer.render(bgScene, bgCam);
      renderer.autoClear = false;
      renderer.clearDepth();
      heroCubeMesh.material = backMat;
      renderer.render(scene, camera);

      // Pass 3: bgScene -> screen, then FrontSide cube -> screen
      renderer.setRenderTarget(null);
      renderer.autoClear = true;
      renderer.render(bgScene, bgCam);
      renderer.autoClear = false;
      renderer.clearDepth();
      heroCubeMesh.material = frontMat;
      renderer.render(scene, camera);
      renderer.autoClear = true;
    }

    // 2) Small 3D Ice Cube Friend Avatars (shared WebGL renderer, throttled smoothly to 60fps when visible)
    if (dirInView && miniItems.length && (now - lastMiniDraw >= 15.5 || miniItems.some((m) => m.dragging))) {
      const miniDt = Math.min(0.05, Math.max(0.004, (now - (lastMiniDraw || now - 16)) * 0.001));
      lastMiniDraw = now;
      for (const item of miniItems) {
        renderMiniItem(item, miniDt, nowSec);
      }
    }
  }

  rafId = requestAnimationFrame(tick);

  window.__EM_LINKS_ICE_CLEANUP__ = function cleanup() {
    if (disposed) return;
    disposed = true;
    clearTimeout(taglineTimer);
    if (rafId) cancelAnimationFrame(rafId);
    for (const fn of cleanups) {
      try { fn(); } catch (_) {}
    }
    try {
      rtBack.dispose();
      rtFront.dispose();
      textTex.dispose();
      bgQuadGeo.dispose();
      bgQuadMat.dispose();
      backMat.dispose();
      frontMat.dispose();
      if (sharedCubeGeo) sharedCubeGeo.dispose();
      renderer.dispose();
      if (miniRtBack) miniRtBack.dispose();
      if (miniRtFront) miniRtFront.dispose();
      if (miniBackMat) miniBackMat.dispose();
      if (miniFrontMat) miniFrontMat.dispose();
      if (miniBgMat) miniBgMat.dispose();
      for (const it of miniItems) {
        try { it.plateTex.dispose(); } catch (_) {}
      }
      if (miniRenderer) miniRenderer.dispose();
    } catch (_) {}
  };
})();
