(async function () {
  "use strict";

  // Clean up any prior WebGL instance on Swup navigation
  if (typeof window.__ELECMARK_ABOUT_CLEANUP__ === "function") {
    try {
      window.__ELECMARK_ABOUT_CLEANUP__();
    } catch (_) {}
  }

  const root = document.getElementById("about-3d-realm");
  if (!root) return;

  const stage = document.getElementById("realm-stage");
  const canvas = document.getElementById("realm-canvas");
  const pinsLayer = document.getElementById("realm-pins-layer");
  const drawer = document.getElementById("realm-drawer");
  const drawerIcon = document.getElementById("drawer-icon-badge");
  const drawerKicker = document.getElementById("drawer-kicker");
  const drawerTitle = document.getElementById("drawer-title");
  const drawerBody = document.getElementById("drawer-body");
  const drawerClose = document.getElementById("drawer-close");
  const dockEl = document.getElementById("realm-dock");
  const breadcrumbEl = document.getElementById("realm-breadcrumb");
  const subBannerEl = document.getElementById("realm-sub-banner");
  const btnBackMain = document.getElementById("btn-back-main");
  const btnResetCam = document.getElementById("btn-reset-cam");
  const btnToggleDigest = document.getElementById("btn-toggle-digest");
  const digestBtnText = document.getElementById("digest-btn-text");
  const digestEl = document.getElementById("realm-digest");
  const toastEl = document.getElementById("realm-toast");
  const hintEl = document.getElementById("realm-hint");

  if (!canvas || !stage) return;

  // 0-100% Unified Asset Preloader (blocks reveal until CSS, 3D modules, all GLB models & icon textures finish!)
  const loaderEl = document.getElementById("realm-loader");
  const loaderPctEl = document.getElementById("realm-loader-pct");
  const loaderFillEl = document.getElementById("realm-loader-fill");
  const loaderStatusEl = document.getElementById("realm-loader-status");
  const progressTasks = new Map();
  const pendingAssets = [];
  let loaderDone = false;
  let loaderShownPct = 0;
  let loaderRaf = 0;

  function addProgressTask(id, weight) {
    if (!progressTasks.has(id)) progressTasks.set(id, { weight, ratio: 0 });
  }
  function setProgressTask(id, ratio) {
    const t = progressTasks.get(id);
    if (!t) return;
    t.ratio = Math.max(t.ratio, Math.min(1, Number(ratio) || 0));
  }
  function computeRawProgress() {
    let totalW = 0, doneW = 0;
    for (const t of progressTasks.values()) {
      totalW += t.weight;
      doneW += t.weight * t.ratio;
    }
    return totalW > 0 ? doneW / totalW : 0;
  }
  function renderLoaderUi(pct, statusText) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    if (loaderEl && typeof window.__EM_SET_LOADER_PROGRESS__ === "function") {
      window.__EM_SET_LOADER_PROGRESS__(loaderEl, clamped, statusText);
      return;
    }
    if (loaderPctEl) loaderPctEl.textContent = clamped + "%";
    if (loaderFillEl) loaderFillEl.style.width = clamped + "%";
    if (loaderStatusEl && statusText) loaderStatusEl.textContent = statusText;
  }
  function tickLoaderUi() {
    if (loaderDone || !root.isConnected) return;
    const raw = computeRawProgress() * 99;
    const target = Math.max(loaderShownPct, raw);
    loaderShownPct += (target - loaderShownPct) * 0.22;
    if (target - loaderShownPct < 0.2) loaderShownPct = target;
    let msg = "正在加载 3D 引擎与样式…";
    if (loaderShownPct >= 82) msg = "正在装配图标贴图与星系…";
    else if (loaderShownPct >= 14) msg = "正在加载 3D 建模与材质…";
    renderLoaderUi(loaderShownPct, msg);
    loaderRaf = requestAnimationFrame(tickLoaderUi);
  }
  const GLB_VER = "?v=20261223opt4";
  const GLB_WEIGHTS = {
    "xbox-elite-2.glb": 34,
    "nexus-hero.glb": 18,
    "office-projectiles.glb": 7,
    "guardian-masks.glb": 5,
    "genie-player.glb": 4,
    "wuxiang-mask.glb": 4,
  };
  const glbBufCache = (window.__ELECMARK_GLB_BUF_V2__ = window.__ELECMARK_GLB_BUF_V2__ || new Map());
  function fetchGlbWithProgress(url, taskId) {
    return fetch(url).then(async (r) => {
      if (!r.ok) throw new Error("HTTP " + r.status + " for " + url);
      const total = parseInt(r.headers.get("content-length") || "0", 10);
      if (!r.body || !total) {
        const buf = await r.arrayBuffer();
        setProgressTask(taskId, 0.85);
        return buf;
      }
      const reader = r.body.getReader();
      const chunks = [];
      let received = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          received += value.byteLength;
          setProgressTask(taskId, Math.min(0.85, (received / total) * 0.85));
        }
      }
      const out = new Uint8Array(received);
      let offset = 0;
      for (const chunk of chunks) {
        out.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return out.buffer;
    });
  }
  function prefetchGlbRaw(baseName) {
    const url = "/about/assets/" + baseName + GLB_VER;
    const taskId = "glb:" + baseName;
    addProgressTask(taskId, GLB_WEIGHTS[baseName] || 4);
    if (!glbBufCache.has(url)) {
      glbBufCache.set(url, fetchGlbWithProgress(url, taskId));
    } else {
      setProgressTask(taskId, 0.85);
    }
    return url;
  }

  addProgressTask("css", 4);
  addProgressTask("three", 6);
  addProgressTask("gltf", 3);
  addProgressTask("meshopt", 2);
  addProgressTask("utils", 2);
  addProgressTask("nePaths", 2);
  addProgressTask("compile", 5);
  // Kick off all 6 compressed GLB downloads at t=0ms in parallel with Three.js module imports (eliminates 950ms waterfall!)
  Object.keys(GLB_WEIGHTS).forEach(prefetchGlbRaw);
  if (loaderEl) loaderRaf = requestAnimationFrame(tickLoaderUi);

  // Load stylesheet, local Three.js, local GLTFLoader, local MeshoptDecoder, and smooth NetEase 3D paths in parallel
  let THREE;
  let GLTFLoader, MeshoptDecoder, mergeGeometries;
  let neteasePaths = [];
  try {
    const cssWait = typeof window.__EM_WAIT_CSS__ === "function"
      ? window.__EM_WAIT_CSS__("about-islands.css", 3500).then(() => setProgressTask("css", 1))
      : Promise.resolve().then(() => setProgressTask("css", 1));
    const [threeMod, gltfMod, meshoptMod, geometryUtils, neResp] = await Promise.all([
      (window.__ELECMARK_THREE__
        ? Promise.resolve(window.__ELECMARK_THREE__)
        : import("/about/three.module.min.js").then((m) => (window.__ELECMARK_THREE__ = m))
      ).then((m) => { setProgressTask("three", 1); return m; }),
      (window.__ELECMARK_GLTFLOADER__
        ? Promise.resolve(window.__ELECMARK_GLTFLOADER__)
        : import("/about/GLTFLoader.js").then((m) => (window.__ELECMARK_GLTFLOADER__ = m))
      ).then((m) => { setProgressTask("gltf", 1); return m; }),
      (window.__ELECMARK_MESHOPT__
        ? Promise.resolve(window.__ELECMARK_MESHOPT__)
        : import("/about/meshopt_decoder.module.js").then(async (m) => {
            await m.MeshoptDecoder.ready;
            return (window.__ELECMARK_MESHOPT__ = m.MeshoptDecoder);
          })
      ).then((d) => { setProgressTask("meshopt", 1); return d; }),
      (window.__ELECMARK_GEOUTILS__
        ? Promise.resolve(window.__ELECMARK_GEOUTILS__)
        : import("/about/BufferGeometryUtils.js").then((m) => (window.__ELECMARK_GEOUTILS__ = m))
      ).then((m) => { setProgressTask("utils", 1); return m; }),
      (window.__ELECMARK_NE_PATHS_V2__
        ? Promise.resolve(window.__ELECMARK_NE_PATHS_V2__)
        : fetch("/about/assets/netease-logo-paths.json?v=2")
            .then((r) => (r.ok ? r.json() : []))
            .then((d) => (window.__ELECMARK_NE_PATHS_V2__ = d))
            .catch(() => [])
      ).then((d) => { setProgressTask("nePaths", 1); return d; }),
      cssWait,
    ]);
    THREE = threeMod;
    GLTFLoader = gltfMod.GLTFLoader;
    MeshoptDecoder = meshoptMod;
    mergeGeometries = geometryUtils.mergeGeometries;
    neteasePaths = Array.isArray(neResp) ? neResp : [];
  } catch (err) {
    console.error("[About 3D] Failed to initialize 3D modules:", err);
    loaderDone = true;
    cancelAnimationFrame(loaderRaf);
    root.classList.add("is-ready");
    if (loaderEl) loaderEl.classList.add("is-done");
    return;
  }

  if (!document.body.contains(root)) {
    loaderDone = true;
    cancelAnimationFrame(loaderRaf);
    return;
  }

  /* =========================================================================
     DATA MODEL (All 6 projects have real covers & direct post/video links)
     ========================================================================= */

  const PROJECTS_DATA = [
    {
      id: "proj_shengyu",
      radius: 2.34,
      name: "《生鱼忧患》",
      shortName: "生鱼忧患",
      subtitle: "UE5 · 3D俯视角趣味游戏",
      badge: "UE5 团队",
      event: "抖音清芽游戏大赛",
      role: "策划 / UE5 客户端",
      period: "2025.12 - 2026.01",
      color: "#fbbf24",
      grad: "linear-gradient(135deg, #78350f 0%, #b45309 55%, #fbbf24 100%)",
      cover: "/about/assets/cover-shengyu.webp",
      icon: "fa-solid fa-fish-fins",
      videoUrl: "https://b23.tv/Vjseive",
      videoLabel: "Bilibili 演示视频",
      blogUrl: "/2026/01/07/《生鱼忧患》项目报告/",
      blogLabel: "阅读项目报告",
      tags: ["UE5", "核心玩法循环", "抛物线可视化", "行为树 AI", "数值经济", "MVC UI"],
      bullets: [
        ["办公室玩法", "工作提高 KPI，也会增加压力。摸鱼积攒能量，投出纸团打掉同事的 5 颗内卷豆，就能把他变成咸鱼。"],
        ["投掷预览", "用 UE5 预测弹道，将采样点和切线交给 Spline Mesh，瞄准时实时显示投掷弧线。"],
        ["同事的行为树", "分别处理巡逻和固定岗位，结合扇形视野、转身和警告条，让玩家判断何时会被发现。"],
        ["压力与收益", "KPI 决定收入，压力决定摸鱼效率。压力超过 30 和 60 时，单次基础收益从 5 点降到 3 点、1 点。"],
        ["工位交互", "工位与摸鱼点共用 C++ 计时逻辑，蓝图分别结算奖励，PlayerState 通过委托通知界面更新。"],
      ],
    },
    {
      id: "proj_wuxiang",
      radius: 2.18,
      name: "《万相》",
      shortName: "万相",
      subtitle: "UE5 · 3D ARPG 俯视角",
      badge: "GGJ 40h",
      event: "GlobalGameJam (40小时)",
      role: "策划 / UE5 客户端",
      period: "2026.02",
      color: "#ef4444",
      grad: "linear-gradient(135deg, #18181b 0%, #7f1d1d 55%, #b45309 100%)",
      cover: "/about/assets/cover-wuxiang.webp",
      icon: "fa-solid fa-masks-theater",
      videoUrl: "https://youtu.be/F1VMsL0cdOQ?si=n7AcUVCkRC4w4jAe",
      videoLabel: "YouTube 演示视频",
      blogUrl: "/2026/02/01/《无相》项目报告/",
      blogLabel: "阅读项目报告",
      tags: ["UE5", "表里世界切换", "多面具技能", "动态 Boss 运镜", "三阶段 Boss 战"],
      bullets: [
        ["表里世界机制", "主导「阳间探索解谜 / 阴间战斗压迫」双界切换核心机制，实现场景氛围、敌人形态与解谜逻辑的实时联动。"],
        ["面具与技能系统", "用 DT_Mask 配置面具和技能。钟馗能破墙和近战，孟婆用灵视和扇形攻击，谢必安可瞬移并在鼠标指向的位置召唤闪电。"],
        ["3C 与动态镜头", "实现角色控制器与 Boss 战定制运镜（如入场自动拉远转向），强化战斗视觉冲击与演出张力。"],
        ["怪物与三阶段 Boss", "实现石狮子、莲花精等双界异态敌人；规划阎王神像三阶段 Boss 战（横扫、双手猛击、飞剑 + 石化回血）。"],
        ["五段式关卡心流", "设计线性五段关卡，通过「阳间探索引导 → 阴间高压战斗」交替节奏平滑拉升玩家心流体验。"],
      ],
    },
    {
      id: "proj_nexus",
      radius: 2.0,
      name: "《Nexus》",
      shortName: "Nexus",
      subtitle: "UE5 · GAS 3D 多人 RPG",
      badge: "UE5 个人",
      event: "UE5 GAS 个人全栈项目",
      role: "策划 / UE5 客户端（独立完成）",
      period: "2026.02 - 2026.03",
      color: "#8b5cf6",
      grad: "linear-gradient(135deg, #312e81 0%, #6d28d9 52%, #0284c7 100%)",
      cover: "/images/《GAS_Nexus》技术报告/thumbnail.webp",
      icon: "fa-solid fa-bolt",
      videoUrl: "https://youtu.be/ZX_Yvtn5fIQ",
      videoLabel: "YouTube 演示视频",
      blogUrl: "/2026/03/19/《GAS-Nexus》技术报告/",
      blogLabel: "阅读技术报告",
      tags: ["UE5 C++", "GAS 框架", "多人同步", "PrimaryDataAsset 天赋树", "元素协同 Debuff"],
      bullets: [
        ["GAS 技能框架", "独立完成基于 Gameplay Ability System 的技能全生命周期设计，涵盖近战三连击窗口、远程弹道投射与双阶段范围 AOE。"],
        ["战斗数值与元属性", "构建力量与护甲属性体系及动态伤害公式，借助元属性实现「先扣护盾再扣血」的可扩展伤害管线。"],
        ["数据驱动天赋树", "基于 PrimaryDataAsset 架构天赋树，支持冷却缩减/次数增益/伤害递增及互斥规则，拓展 Build 构筑深度。"],
        ["多人协同 Debuff", "采用 Aggregate by Target 叠加策略设计火焰/冰冻层数阈值机制，实现多玩家协作触发冻结效果。"],
        ["全栈技术验证", "独立完成全部 C++ 与蓝图工程实现，在 UE5 GAS 框架内闭环验证方案可行性。"],
      ],
    },
    {
      id: "proj_lost",
      radius: 2.16,
      name: "《Lost or Lose》",
      shortName: "Lost or Lose",
      subtitle: "Unity · 2D 类银河恶魔城",
      badge: "CUSGA / 吉比特",
      event: "CUSGA / 吉比特游戏开发者大赛",
      role: "策划 / Unity 客户端（项目负责人）",
      period: "2024.03 - 2024.05",
      color: "#ec4899",
      grad: "linear-gradient(135deg, #1e1b4b 0%, #831843 58%, #0891b2 100%)",
      cover: "/images/《Lost-or-Lose》项目报告/thumbnail.webp",
      icon: "fa-solid fa-khanda",
      videoUrl: "https://b23.tv/0ooGg2S",
      videoLabel: "Bilibili 演示视频",
      blogUrl: "/2024/05/15/《Lost-or-Lose：双面迷途》项目报告/",
      blogLabel: "阅读项目报告",
      tags: ["Unity", "血精共享槽位", "动作 3C 手感", "手K动画与双阶段Boss", "银河恶魔城"],
      bullets: [
        ["血精共享核心机制", "独创「血量与精力共享同一槽位」机制：精力上限可溢出占用已扣除的血量槽，让玩家在极限操作与生存保命之间博弈翻盘。"],
        ["动作 3C 手感打磨", "完整实现移动、多段跳跃、闪避、轻重连段与上下劈，精细调校攻击后摇与动作取消窗口。"],
        ["手 K 动画与双阶段 Boss", "手 K Boss 全部关键帧动画，设计一阶段规律前刺 + 二阶段（HP ≤ 50%）狂暴追踪打击，并配有丝滑处决与剧情演出。"],
        ["探索循环与叙事", "构建「获得新能力 → 解锁能力锁区域 → 发现 Boss」经典银河恶魔城循环，结合 URP 光影与碎片化环境叙事。"],
      ],
    },
    {
      id: "proj_pidan",
      radius: 1.82,
      name: "《让皮蛋飞》",
      shortName: "让皮蛋飞",
      subtitle: "Unity · 2D 微信小游戏",
      badge: "1000+ 用户",
      event: "微信小游戏已上线产品",
      role: "Unity 个人全栈开发",
      period: "2023.11 - 2023.12",
      color: "#f59e0b",
      grad: "linear-gradient(135deg, #0284c7 0%, #f59e0b 62%, #fbbf24 100%)",
      cover: "/images/《让蛋仔飞》项目报告/thumbnail.webp",
      icon: "fa-solid fa-feather-pointed",
      videoUrl: null,
      miniProgram: "#小程序://让皮蛋飞/m3ATZQVsSqintay",
      blogUrl: "/2024/01/09/《让蛋仔飞》项目报告/",
      blogLabel: "阅读项目报告",
      tags: ["Unity", "微信小游戏上线", "AI 美术管线", "100天 1000+ 用户", "个人全栈"],
      bullets: [
        ["完整上线闭环", "独立完成核心玩法设计、程序开发、提审发布与运营验证，跑通轻量级产品从 0 到 1 完整流程。"],
        ["AI 辅助美术管线", "结合 AI 生成工具与 Photoshop 独立完成游戏内全部视觉资产搭建，极大提升单人迭代效率。"],
        ["真实用户验证", "上线 100 天内自然吸引 1,000+ 微信玩家体验，积累了移动端小游戏适配与上线调优经验。"],
      ],
    },
    {
      id: "proj_mr",
      radius: 1.84,
      name: "《MR 海洋扩散模拟》",
      shortName: "MR 海洋模拟",
      subtitle: "Unity / HoloLens2 · 毕业设计",
      badge: "本科毕设",
      event: "中国海洋大学 本科毕业设计",
      role: "Unity MR 独立研发",
      period: "2025.01 - 2025.05",
      color: "#06b6d4",
      grad: "linear-gradient(135deg, #0c4a6e 0%, #0891b2 55%, #3b82f6 100%)",
      cover: "/images/《基于MR的海洋塑料污染物扩散模拟与交互可视化》毕业设计/thumbnail.webp",
      icon: "fa-solid fa-water",
      videoUrl: null,
      blogUrl: "/2025/05/14/《基于MR的海洋塑料污染物扩散模拟与交互可视化》毕业设计/",
      blogLabel: "阅读毕设报告",
      tags: ["Unity", "HoloLens 2", "混合现实 MR", "裸手空间交互", "洋流粒子模拟"],
      bullets: [
        ["跨领域空间计算", "将游戏引擎开发经验与海洋科学可视化结合，在 HoloLens 2 平台上实现海洋塑料污染物扩散模拟。"],
        ["裸手空间交互", "构建支持自然手势抓取、缩放、视角操控的混合现实交互体系，将抽象洋流数据转化为直观立体演示。"],
      ],
    },
  ];

  // Gaming history (Confidentiality-safe)
  const GAMES_DATA = [
    { cat: "FPS与动作", sub: "FPS 竞技", name: "无畏契约 (端游)", ach: "2000+h · 钻石 · 千场霓虹 · 国服79星礈 · 广东200+奇乐", note: "深度体悟射击手感与五排团队协同、角色技能联动、地图攻防结构与反作弊竞技生态。" },
    { cat: "FPS与动作", sub: "动作竞技", name: "永劫无间 (端游)", ach: "1000+h · 三排坠日", note: "拆解振刀博弈规则、近战动作技能框架、霸体克制链与高频心理博弈。" },
    { cat: "FPS与动作", sub: "FPS 竞技", name: "和平精英 (手游)", ach: "300h 左右 · 荣耀皇冠", note: "理解移动端射击操作辅助优化、战场节奏收敛与社交组队留存设计。" },
    { cat: "RPG与魂系", sub: "开放世界 RPG", name: "塞尔达传说系列", ach: "300h+ · 两代全通深度游玩", note: "研究开放世界三角法则、视觉引导机制与「化学引擎」驱动的涌现式交互设计。" },
    { cat: "RPG与魂系", sub: "魂系 ARPG", name: "艾尔登法环", ach: "150h · 全成就全收集", note: "拆解箱庭式立体关卡结构、碎片化叙事手法与张弛有度的难度曲线。" },
    { cat: "RPG与魂系", sub: "CRPG", name: "博德之门 3", ach: "123h · 心目中的游戏设计巅峰", note: "领略网状叙事结构、极高玩家自由度与选择后果深度绑定的设计范式。" },
    { cat: "RPG与魂系", sub: "箱庭 ARPG", name: "黑神话：悟空", ach: "72h · 全成就二周目全收集", note: "分析装备/精魄构筑与动作战斗融合，以及 Boss 战多阶段机制与演出节奏。" },
    { cat: "RPG与魂系", sub: "回合制 RPG", name: "光与影：33号远征队", ach: "50h · 全成就", note: "剖析回合制与动作 QTE 的巧妙融合，以及姿态切换/元素系统等角色差异化设计。" },
    { cat: "模拟与沙盒", sub: "沙盒建造", name: "Minecraft", ach: "1000h+", note: "洞察玩家从「生存需求」到「创造表达」的目标跃迁，以及红石代表的「给工具而非剧本」涌现设计。" },
    { cat: "模拟与沙盒", sub: "生存沙盒", name: "饥荒", ach: "多人联机 500h+", note: "研究三维状态（饥饿/精神/生命）动态平衡、季节更替规划压力与 Boss 阶段性目标驱动。" },
    { cat: "模拟与沙盒", sub: "生活模拟", name: "动物森友会", ach: "300+h（一年深度体验）", note: "体会 NPC 好感度如何引导玩家自主立项、节日活动长线留存与家居「自我表达」驱动力。" },
    { cat: "模拟与沙盒", sub: "模拟经营", name: "星露谷物语", ach: "多人联机 100h+", note: "剖析种田游戏的每日节奏、正反馈循环、季节作物策略与 NPC 社交系统互补。" },
    { cat: "模拟与沙盒", sub: "生活模拟", name: "金垦小镇", ach: "多人联机 100h+", note: "关注生活模拟中的 NPC 日程系统、好感养成与对话树对角色立体感的影响。" },
    { cat: "卡牌与捉宠", sub: "卡牌 RPG", name: "阴阳师", ach: "签到 1100+ 天 · 真全图 · 大名士", note: "深度理解卡牌养成策略、御魂构筑深度、抽卡商业化模型与长线内容运营逻辑。" },
    { cat: "卡牌与捉宠", sub: "捉宠冒险", name: "宝可梦系列", ach: "GBC 黄 ~ NS 朱紫 每代全通", note: "拆解「收集-养成-交换-对战」经典闭环、双打战术环境与属性克制生态。" },
    { cat: "卡牌与捉宠", sub: "开放世界捉宠", name: "洛克王国：世界", ach: "285h · 异色全收集 · 千分大师", note: "观察类宝可梦玩法在开放世界网游中的长线运营落地与精灵生态环境构建。" },
    { cat: "卡牌与捉宠", sub: "捉宠生存", name: "幻兽帕鲁", ach: "50h+ · 多人全流程", note: "研究机制融合思路，以及自动化生产线与捉宠玩法结合带来的爽感创新。" },
  ];

  const MAIN_ITEMS = [
    {
      id: "basic",
      name: "基础信息",
      en: "IDENTITY & EDUCATION",
      sub: "名片 · 教育 · 荣誉",
      badge: "个人档案",
      color: "#3b82f6",
      icon: "fa-solid fa-earth-asia",
      pos: [0, 0.35, 0],
      pinY: 2.25,
      pinBelow: false,
      hitRadius: 2.1,
    },
    {
      id: "netease",
      name: "工作经历",
      en: "WORK EXPERIENCE",
      sub: "网易互娱 · 技术策划",
      badge: "网易互娱",
      color: "#e62429",
      iconImg: "/about/assets/netease-logo-white.png",
      icon: "fa-solid fa-briefcase",
      pos: [-6.0, 1.4, -1.35],
      pinY: 2.15,
      pinBelow: false,
      hitRadius: 2.25,
    },
    {
      id: "projects",
      name: "项目星系",
      en: "PROJECT GALAXY",
      sub: "点击展开 6 项立体项目",
      badge: "6 项作品",
      color: "#8b5cf6",
      icon: "fa-solid fa-cubes",
      pos: [6.0, 1.4, -1.35],
      pinY: 2.15,
      pinBelow: false,
      hitRadius: 2.35,
    },
    {
      id: "skills",
      name: "技能核心",
      en: "TECH & DESIGN CORE",
      sub: "策划 · UE5 · C++ · AI",
      badge: "全栈能力",
      color: "#10b981",
      icon: "fa-solid fa-microchip",
      pos: [-5.42, -0.75, 2.9],
      pinY: -2.05,
      pinBelow: true,
      hitRadius: 1.95,
    },
    {
      id: "games",
      name: "游戏宇宙",
      en: "5100H+ GAMEVERSE",
      sub: "Steam 15000+元 · 深度拆解",
      badge: "5100h+",
      color: "#f59e0b",
      icon: "fa-solid fa-gamepad",
      pos: [5.42, -0.75, 2.9],
      pinY: -2.18,
      pinBelow: true,
      hitRadius: 2.15,
    },
  ];

  const PROJECT_ITEMS = PROJECTS_DATA.map((p, idx) => {
    const angle = (idx / PROJECTS_DATA.length) * Math.PI * 2 - Math.PI / 2;
    const ringR = 5.6;
    const yOff = Math.sin(idx * 1.6) * 0.12;
    return {
      id: p.id,
      name: p.shortName,
      fullName: p.name,
      en: p.event,
      sub: p.subtitle,
      badge: p.badge,
      color: p.color,
      icon: p.icon,
      pos: [Math.cos(angle) * ringR, yOff, Math.sin(angle) * ringR],
      pinY: 2.0,
      pinBelow: false,
      hitRadius: p.radius,
      projectData: p,
    };
  });

  /* =========================================================================
     LUXURY WEBGL STUDIO HDR ENVIRONMENT, LIQUID GLASS & FLOWING METAL SHADERS
     ========================================================================= */

  const isMobileAbout = !!(window.matchMedia && window.matchMedia("(max-width: 768px), (pointer: coarse)").matches);
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobileAbout,
    alpha: true,
    powerPreference: isMobileAbout ? "default" : "high-performance",
  });
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  // Fast 1-Pass Optical Thin-Slab Chromatic Dispersion Glass for the Basic-Info (PDH) Square Crystal
  // Half-res refraction RT + 5-step 6-band spectral dispersion => < 0.8ms/frame (locked 60fps!)
  const pdhGlassVert = `
    varying vec3 vNormal;
    varying vec3 vEye;
    varying vec3 vLocalPos;
    void main() {
      vLocalPos = position;
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vec4 mvPos = viewMatrix * worldPos;
      gl_Position = projectionMatrix * mvPos;
      vNormal = normalize(normalMatrix * normal);
      vEye = normalize(mvPos.xyz);
    }
  `;
  const pdhGlassFrag = `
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
    uniform float uFresnelPower;
    uniform float uDark;
    varying vec3 vNormal;
    varying vec3 vEye;
    varying vec3 vLocalPos;

    float specBlinn(vec3 lDir, vec3 n, vec3 v, float shine) {
      vec3 h = normalize(lDir + v);
      return pow(max(dot(n, h), 0.0), shine);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / uResolution;
      vec3 n = normalize(vNormal);
      vec3 eye = normalize(vEye);
      vec3 v = -eye;
      float ndv = clamp(dot(n, v), 0.0, 1.0);

      // True thin-slab optical physics:
      // - Flat front face (ndv -> 1): subtle clean lens refraction so PDH stays crisp & centered inside!
      // - Rounded bevels & corners (ndv -> 0): vivid chromatic dispersion & internal prism glow!
      float edgeCurve = pow(1.0 - ndv, 1.35);
      float basePower = uRefractPower * (0.28 + 1.35 * edgeCurve);
      float chromSpread = uChromatic * (0.18 + 1.65 * edgeCurve);

      // 5-tap spectral chromatic dispersion (30 fetches vs 192 -> 6.4x faster, butter-smooth 60fps)
      const int LOOP = 5;
      vec3 color = vec3(0.0);
      for (int i = 0; i < LOOP; i++) {
        float slide = float(i) / float(LOOP) * 0.036;
        vec3 refrR = refract(eye, n, 1.0 / uIorR);
        vec3 refrY = refract(eye, n, 1.0 / uIorY);
        vec3 refrG = refract(eye, n, 1.0 / uIorG);
        vec3 refrC = refract(eye, n, 1.0 / uIorC);
        vec3 refrB = refract(eye, n, 1.0 / uIorB);
        vec3 refrP = refract(eye, n, 1.0 / uIorP);

        vec3 tR = texture2D(uTexture, clamp(uv + refrR.xy * (basePower + slide * 0.8) * chromSpread, 0.002, 0.998)).rgb;
        vec3 tY = texture2D(uTexture, clamp(uv + refrY.xy * (basePower + slide * 1.0) * chromSpread, 0.002, 0.998)).rgb;
        vec3 tG = texture2D(uTexture, clamp(uv + refrG.xy * (basePower + slide * 1.5) * chromSpread, 0.002, 0.998)).rgb;
        vec3 tC = texture2D(uTexture, clamp(uv + refrC.xy * (basePower + slide * 2.0) * chromSpread, 0.002, 0.998)).rgb;
        vec3 tB = texture2D(uTexture, clamp(uv + refrB.xy * (basePower + slide * 2.5) * chromSpread, 0.002, 0.998)).rgb;
        vec3 tP = texture2D(uTexture, clamp(uv + refrP.xy * (basePower + slide * 1.1) * chromSpread, 0.002, 0.998)).rgb;

        float r = tR.x * 0.5;
        float y = (tY.x * 2.0 + tY.y * 2.0 - tY.z) / 6.0;
        float g = tG.y * 0.5;
        float c = (tC.y * 2.0 + tC.z * 2.0 - tC.x) / 6.0;
        float b = tB.z * 0.5;
        float p = (tP.z * 2.0 + tP.x * 2.0 - tP.y) / 6.0;

        float R = r + (2.0 * p + 2.0 * y - c) / 3.0;
        float G = g + (2.0 * y + 2.0 * c - p) / 3.0;
        float B = b + (2.0 * c + 2.0 * p - y) / 3.0;
        color += vec3(R, G, B);
      }
      color /= float(LOOP);

      float luma = dot(color, vec3(0.2125, 0.7154, 0.0721));
      color = mix(vec3(luma), color, uSaturation);

      // Subtle cool crystal-glass body tint & internal beveled caustic glint
      vec3 crystalTint = uDark > 0.5 ? vec3(0.06, 0.14, 0.30) : vec3(0.14, 0.28, 0.56);
      color += crystalTint * (0.08 + 0.24 * edgeCurve);

      // Crisp studio directional specular highlights (view-space upper-left key + lower-right cool rim)
      vec3 keyL = normalize(vec3(-0.55, 0.72, 0.62));
      vec3 rimL = normalize(vec3(0.68, -0.42, 0.58));
      float spec1 = specBlinn(keyL, n, v, uShininess);
      float spec2 = specBlinn(rimL, n, v, uShininess * 0.55) * 0.45;
      // Subtle diagonal glass surface sheen across the flat face
      float sheen = smoothstep(0.62, 0.98, dot(n, normalize(vec3(-0.32, 0.48, 0.82)))) * 0.075;
      color += vec3(0.94, 0.97, 1.0) * (spec1 * 0.95 + sheen) + vec3(0.55, 0.82, 1.0) * spec2;

      // Delicate optical Fresnel rim (crisp translucent ice-crystal border, NEVER opaque flat gray!)
      float fresnel = pow(1.0 - ndv, uFresnelPower);
      vec3 rimCol = mix(vec3(0.58, 0.84, 1.0), vec3(0.96, 0.99, 1.0), fresnel);
      color += rimCol * fresnel * 0.72;

      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  const pdhGlassFrontMat = new THREE.ShaderMaterial({
    vertexShader: pdhGlassVert,
    fragmentShader: pdhGlassFrag,
    side: THREE.FrontSide,
    uniforms: {
      uTexture: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uIorR: { value: 1.12 },
      uIorY: { value: 1.135 },
      uIorG: { value: 1.155 },
      uIorC: { value: 1.185 },
      uIorB: { value: 1.205 },
      uIorP: { value: 1.215 },
      uRefractPower: { value: 0.085 },
      uChromatic: { value: 0.52 },
      uSaturation: { value: 1.08 },
      uShininess: { value: 110.0 },
      uFresnelPower: { value: 3.4 },
      uDark: { value: 1.0 },
    },
  });

  // Half-resolution linear HDR buffer for fast optical refraction (4x fewer pixels -> locked 60fps!)
  const pdhRtOpts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const rtGlassBack = new THREE.WebGLRenderTarget(1, 1, pdhRtOpts);
  pdhGlassFrontMat.uniforms.uTexture.value = rtGlassBack.texture;
  let pdhGlassMesh = null;

  // Build a smoothly rounded, welded-normal thin crystal slab (ZERO flat gray faceted side walls!)
  function createSmoothCrystalSlabGeo(w, h, d, radius, segs) {
    const g = new THREE.BoxGeometry(w, h, d, segs, segs, Math.max(6, Math.round(segs * 0.5)));
    const pos = g.attributes.position;
    const hw = w * 0.5 - radius;
    const hh = h * 0.5 - radius;
    const hd = d * 0.5 - radius;
    const v = new THREE.Vector3();
    const c = new THREE.Vector3();
    const diff = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      c.set(
        Math.max(-hw, Math.min(hw, v.x)),
        Math.max(-hh, Math.min(hh, v.y)),
        Math.max(-hd, Math.min(hd, v.z))
      );
      diff.subVectors(v, c);
      if (diff.lengthSq() > 1e-8) {
        diff.normalize().multiplyScalar(radius);
        v.copy(c).add(diff);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }

  function renderGalaxyFrame() {
    if (!pdhGlassMesh || state.mode !== "main" || !mainCluster.visible) {
      camera.layers.set(0);
      renderer.setRenderTarget(null);
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      renderer.render(scene, camera);
      return;
    }

    const dbW = Math.max(1, Math.round(state.width * pixelRatio));
    const dbH = Math.max(1, Math.round(state.height * pixelRatio));
    const rtW = Math.max(128, Math.round(dbW * 0.5));
    const rtH = Math.max(128, Math.round(dbH * 0.5));
    if (rtGlassBack.width !== rtW || rtGlassBack.height !== rtH) {
      rtGlassBack.setSize(rtW, rtH);
    }
    pdhGlassFrontMat.uniforms.uResolution.value.set(dbW, dbH);
    pdhGlassFrontMat.uniforms.uDark.value = isDarkMode() ? 1.0 : 0.0;

    const bgHex = isDarkMode() ? 0x050811 : 0x162a52;

    // Pass 1: Fast half-res background capture (PDH + nearby stars/planets, no glass) -> rtGlassBack
    camera.layers.set(0);
    renderer.autoClear = true;
    renderer.setClearColor(bgHex, 1);
    renderer.setRenderTarget(rtGlassBack);
    renderer.render(scene, camera);

    // Pass 2: Full crisp MSAA 3D scene -> screen, then single-pass optical FrontSide crystal slab with real depth!
    renderer.setRenderTarget(null);
    renderer.autoClear = true;
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);

    renderer.autoClear = false;
    camera.layers.set(2);
    renderer.render(scene, camera);

    camera.layers.set(0);
    renderer.autoClear = true;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 220);

  // Smooth Feathered Studio Softbox Dome (eliminates hard diagonal reflection seams & overexposure!)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x090d18);
  const softboxTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(128, 128, 8, 128, 128, 124);
    grad.addColorStop(0.0, "rgba(255,255,255,0.92)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.58)");
    grad.addColorStop(0.7, "rgba(255,255,255,0.16)");
    grad.addColorStop(1.0, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();
  const addSoftbox = (color, pos, scale, opacity = 0.72) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(scale[0], scale[1]),
      new THREE.MeshBasicMaterial({
        color,
        map: softboxTex,
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    m.position.set(pos[0], pos[1], pos[2]);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  addSoftbox(0xf8fafc, [0, 18, 14], [34, 18], 0.68);
  addSoftbox(0xdbeafe, [-18, 10, 10], [22, 26], 0.52);
  addSoftbox(0xfef3c7, [18, 10, 8], [22, 26], 0.48);
  addSoftbox(0x818cf8, [0, 8, -18], [30, 16], 0.42);
  addSoftbox(0x38bdf8, [-14, -10, 10], [22, 14], 0.34);
  addSoftbox(0xf472b6, [14, -10, -8], [22, 14], 0.32);
  const envRT = pmrem.fromScene(envScene, 0.085);
  scene.environment = envRT.texture;
  softboxTex.dispose();
  pmrem.dispose();

  // Balanced studio lighting rig (crisp sculpted highlights without clipping)
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x101828, 0.72);
  scene.add(hemiLight);
  const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.65);
  keyLight.position.set(12, 18, 16);
  scene.add(keyLight);

  // Soft front fill active only in Light Mode to keep planets crisp and luminous against the brighter sky
  const lightModeFrontFill = new THREE.DirectionalLight(0xe0f2fe, 0);
  lightModeFrontFill.position.set(-7, 7, 18);
  scene.add(lightModeFrontFill);

  const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.05);
  rimLight.position.set(-15, 7, -12);
  scene.add(rimLight);

  const backRim = new THREE.DirectionalLight(0xc084fc, 0.72);
  backRim.position.set(0, -10, -14);
  scene.add(backRim);

  const warmAccentLight = new THREE.PointLight(0xff6b6b, 0.95, 36);
  warmAccentLight.position.set(-8, 4, -2);
  scene.add(warmAccentLight);

  const coolAccentLight = new THREE.PointLight(0x818cf8, 0.95, 36);
  coolAccentLight.position.set(8, 4, -2);
  scene.add(coolAccentLight);

  const animators = [];
  const shaderUniforms = [];

  const glowTexCache = new Map();
  function getGlowTexture(hexColor) {
    if (glowTexCache.has(hexColor)) return glowTexCache.get(hexColor);
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
    const g = c.getContext("2d");
    const col = new THREE.Color(hexColor);
    const r = Math.round(col.r * 255);
    const gr = Math.round(col.g * 255);
    const b = Math.round(col.b * 255);
    const grad = g.createRadialGradient(128, 128, 4, 128, 128, 126);
    grad.addColorStop(0, `rgba(${r},${gr},${b},0.62)`);
    grad.addColorStop(0.32, `rgba(${r},${gr},${b},0.24)`);
    grad.addColorStop(0.7, `rgba(${r},${gr},${b},0.05)`);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    glowTexCache.set(hexColor, tex);
    return tex;
  }

  const glowSpriteMats = [];
  const glowSprites = [];
  const trailMats = [];
  const orbitTrackMats = [];
  const _glowParentW = new THREE.Vector3();
  const _glowDir = new THREE.Vector3();
  const _glowTargetW = new THREE.Vector3();

  function registerTrailMat(mat, baseOpacity) {
    mat.userData.baseOpacity = baseOpacity;
    trailMats.push(mat);
    return mat;
  }

  // Tapering Volumetric Flowing Comet-Tail Ribbon (two crossed tapered ribbons + GLSL flowing shimmer!)
  const _cometT = new THREE.Vector3();
  const _cometN1 = new THREE.Vector3();
  const _cometN2 = new THREE.Vector3();
  const _cometUp = new THREE.Vector3(0, 1, 0);
  const _cometAlt = new THREE.Vector3(1, 0, 0);

  function fillCometRibbonPositions(posArr, pts, baseWidth) {
    const N = pts.length;
    for (let i = 0; i < N; i++) {
      const p = pts[i];
      if (i < N - 1) _cometT.subVectors(pts[i + 1], p);
      else _cometT.subVectors(p, pts[i - 1]);
      if (_cometT.lengthSq() < 1e-8) _cometT.set(1, 0, 0);
      else _cometT.normalize();
      const ref = Math.abs(_cometT.y) > 0.92 ? _cometAlt : _cometUp;
      _cometN1.crossVectors(_cometT, ref).normalize();
      _cometN2.crossVectors(_cometT, _cometN1).normalize();
      const u = i / (N - 1);
      // Taper cleanly: plump luminous head swelling just behind satellite, narrowing smoothly to razor tip
      const hw = baseWidth * Math.pow(Math.max(0, 1 - u), 0.78) * (0.35 + 0.65 * Math.min(1, u * 6.0));
      const b1 = i * 2 * 3;
      posArr[b1]     = p.x - _cometN1.x * hw;
      posArr[b1 + 1] = p.y - _cometN1.y * hw;
      posArr[b1 + 2] = p.z - _cometN1.z * hw;
      posArr[b1 + 3] = p.x + _cometN1.x * hw;
      posArr[b1 + 4] = p.y + _cometN1.y * hw;
      posArr[b1 + 5] = p.z + _cometN1.z * hw;
      const b2 = (N * 2 + i * 2) * 3;
      posArr[b2]     = p.x - _cometN2.x * hw;
      posArr[b2 + 1] = p.y - _cometN2.y * hw;
      posArr[b2 + 2] = p.z - _cometN2.z * hw;
      posArr[b2 + 3] = p.x + _cometN2.x * hw;
      posArr[b2 + 4] = p.y + _cometN2.y * hw;
      posArr[b2 + 5] = p.z + _cometN2.z * hw;
    }
  }

  function createCometRibbon(pointCount, headHex, tailHex, baseWidth = 0.085, opacity = 0.92, initialPts = null) {
    const N = pointCount;
    const vertCount = N * 4;
    const pos = new Float32Array(vertCount * 3);
    const uv = new Float32Array(vertCount * 2);
    const indices = [];
    for (let s = 0; s < 2; s++) {
      const base = s * N * 2;
      for (let i = 0; i < N; i++) {
        const u = i / (N - 1);
        uv[(base + i * 2) * 2] = u;
        uv[(base + i * 2) * 2 + 1] = 0;
        uv[(base + i * 2 + 1) * 2] = u;
        uv[(base + i * 2 + 1) * 2 + 1] = 1;
        if (i < N - 1) {
          const a = base + i * 2;
          const b = a + 1;
          const c = a + 2;
          const d = a + 3;
          indices.push(a, b, c, b, d, c);
        }
      }
    }
    if (initialPts) fillCometRibbonPositions(pos, initialPts, baseWidth);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setIndex(indices);

    const uniforms = {
      uTime: { value: 0 },
      uHeadColor: { value: new THREE.Color(headHex) },
      uTailColor: { value: new THREE.Color(tailHex ?? headHex) },
      uOpacity: { value: opacity },
      uPhase: { value: Math.random() * Math.PI * 2 },
    };
    shaderUniforms.push(uniforms);

    const mat = registerTrailMat(
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uHeadColor;
          uniform vec3 uTailColor;
          uniform float uOpacity;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            float u = vUv.x;
            float d = abs(vUv.y * 2.0 - 1.0);
            float core = pow(max(0.0, 1.0 - d), 3.4);
            float aura = pow(max(0.0, 1.0 - d), 1.35);
            float flow = 0.78 + 0.22 * sin(u * 15.0 - uTime * 5.0 + uPhase);
            float glint = smoothstep(0.82, 1.0, sin(u * 38.0 - uTime * 8.2 + uPhase * 2.1) * sin(vUv.y * 17.0 + u * 23.0));
            float along = pow(max(0.0, 1.0 - u), 1.6) * smoothstep(0.0, 0.045, u);
            vec3 tint = mix(uHeadColor, uTailColor, clamp(u * 1.25, 0.0, 1.0));
            vec3 hot = mix(tint, vec3(1.0), 0.72 * (1.0 - u * 0.72));
            vec3 col = mix(tint, hot, core) * flow + vec3(1.0) * glint * 0.42 * (1.0 - u);
            float alpha = (aura * 0.48 + core * 0.88 + glint * 0.25) * along * uOpacity;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
      opacity
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.userData.baseWidth = baseWidth;
    mesh.userData.pts = Array.from({ length: N }, () => new THREE.Vector3());
    return mesh;
  }

  function makeCircularCometRibbon(radius, dir, headHex, tailHex, arcLen = 1.65, width = 0.085, opacity = 0.92) {
    const steps = 32;
    const pts = [];
    for (let j = 0; j < steps; j++) {
      const dAng = -dir * (j / (steps - 1)) * arcLen;
      pts.push(new THREE.Vector3(radius * Math.cos(dAng), 0, -radius * Math.sin(dAng)));
    }
    return createCometRibbon(steps, headHex, tailHex, width, opacity, pts);
  }

  function easeOutBack(x) {
    const t = Math.max(0, Math.min(1, x));
    const c1 = 1.42;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function smoothstep01(x) {
    const t = Math.max(0, Math.min(1, x));
    return t * t * (3 - 2 * t);
  }

  function getRevealTarget(id) {
    if (state.selectedId === id) return 1.0;
    if (!state.selectedId && state.hoveredId === id) return 1.0;
    return 0.0;
  }

  // Smoothly filleted 3D polyline curve (great for crisp 90°/45° PCB traces without tube miter artifacts)
  function createFilletedPath(points, cornerRadius = 0.14) {
    const path = new THREE.CurvePath();
    if (points.length < 2) return path;
    let prev = points[0].clone();
    for (let i = 1; i < points.length - 1; i++) {
      const curr = points[i];
      const next = points[i + 1];
      const vIn = new THREE.Vector3().subVectors(prev, curr);
      const vOut = new THREE.Vector3().subVectors(next, curr);
      const lenIn = vIn.length();
      const lenOut = vOut.length();
      const r = Math.min(cornerRadius, lenIn * 0.42, lenOut * 0.42);
      const pBefore = curr.clone().addScaledVector(vIn.normalize(), r);
      const pAfter = curr.clone().addScaledVector(vOut.normalize(), r);
      if (prev.distanceToSquared(pBefore) > 1e-6) {
        path.add(new THREE.LineCurve3(prev, pBefore));
      }
      path.add(new THREE.QuadraticBezierCurve3(pBefore, curr.clone(), pAfter));
      prev = pAfter;
    }
    const last = points[points.length - 1];
    if (prev.distanceToSquared(last) > 1e-6) {
      path.add(new THREE.LineCurve3(prev, last.clone()));
    }
    return path;
  }

  // Animated 3D luminous conduit / circuit beam that shoots outward along uReveal with flowing energy pulses
  function createFlowBeam(curve, segments, radius, colorAHex, colorBHex, opacity = 0.85, pulseSpeed = 4.2) {
    const geo = new THREE.TubeGeometry(curve, segments, radius, 6, false);
    const uniforms = {
      uTime: { value: 0 },
      uReveal: { value: 0 },
      uColorA: { value: new THREE.Color(colorAHex) },
      uColorB: { value: new THREE.Color(colorBHex ?? colorAHex) },
      uOpacity: { value: opacity },
      uPulseSpeed: { value: pulseSpeed },
      uPhase: { value: Math.random() * Math.PI * 2 },
    };
    shaderUniforms.push(uniforms);
    const mat = registerTrailMat(
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uReveal;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          uniform float uOpacity;
          uniform float uPulseSpeed;
          uniform float uPhase;
          varying vec2 vUv;
          void main() {
            float u = vUv.x;
            float rev = clamp(uReveal, 0.0, 1.0);
            float mask = 1.0 - smoothstep(max(0.0, rev - 0.04), rev + 0.005, u);
            float tip = smoothstep(max(0.0, rev - 0.16), rev, u) * mask * (1.0 - smoothstep(0.92, 1.0, rev));
            float p1 = pow(0.5 + 0.5 * sin(u * 15.0 - uTime * uPulseSpeed + uPhase), 7.0);
            float p2 = pow(0.5 + 0.5 * sin(u * 8.0 - uTime * (uPulseSpeed * 0.6) + uPhase * 1.9), 4.0);
            float lum = 0.34 + 0.42 * p2 + 0.85 * p1 + 0.95 * tip;
            vec3 baseCol = mix(uColorA, uColorB, u);
            vec3 col = baseCol * lum + vec3(1.0) * (p1 * 0.52 + tip * 0.65);
            float endFade = smoothstep(0.0, 0.04, u) * smoothstep(0.0, 0.07, rev);
            float alpha = clamp(lum * 0.78, 0.0, 1.0) * endFade * uOpacity * mask;
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(col, alpha);
          }
        `,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      opacity
    );
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.userData.uniforms = uniforms;
    return mesh;
  }

  function createGlowSprite(hexColor, scale, opacity) {
    const baseOp = opacity ?? 0.68;
    const mat = new THREE.SpriteMaterial({
      map: getGlowTexture(hexColor),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      opacity: baseOp,
    });
    mat.userData.baseOpacity = baseOp;
    glowSpriteMats.push(mat);
    const sp = new THREE.Sprite(mat);
    sp.scale.set(scale, scale, 1);
    sp.renderOrder = -5;
    sp.userData.baseScale = scale;
    // Push backdrop glow strictly behind the 3D mesh volume along the view ray so it never z-slices tilted models!
    sp.userData.pushBack = scale > 2.5 ? 2.8 : 0.75;
    glowSprites.push(sp);
    return sp;
  }

  // Animated Flowing Prismatic Iridescent Glass Aura Shader (Liquid-Light Rim!)
  function createFlowingAuroraShell(radius, hexColor1, hexColor2, power, intensity) {
    const uniforms = {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(hexColor1) },
      uColorB: { value: new THREE.Color(hexColor2 || hexColor1) },
      uPower: { value: power || 2.8 },
      uIntensity: { value: intensity || 1.05 },
    };
    shaderUniforms.push(uniforms);
    const mat = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewPos = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uPower;
        uniform float uIntensity;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        varying vec3 vLocalPos;
        void main() {
          vec3 n = normalize(vNormal);
          vec3 v = normalize(vViewPos);
          float fresnel = pow(1.0 - max(0.0, dot(n, v)), uPower);
          float wave = 0.5 + 0.5 * sin(vLocalPos.y * 4.5 + vLocalPos.x * 3.0 - uTime * 2.1);
          float shimmer = 0.8 + 0.35 * sin(vLocalPos.z * 6.0 + uTime * 3.2);
          vec3 col = mix(uColorA, uColorB, wave);
          gl_FragColor = vec4(col * shimmer, fresnel * uIntensity);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.FrontSide,
    });
    return new THREE.Mesh(new THREE.SphereGeometry(radius, 64, 64), mat);
  }

  // Helper: Luxury Liquid Glass outer shell (Apple Vision Pro / refractive crystal feel)
  function createLiquidGlassShell(radius, tintHex, iridescenceAmt) {
    return new THREE.Mesh(
      new THREE.SphereGeometry(radius, 72, 72),
      new THREE.MeshPhysicalMaterial({
        color: tintHex || 0xffffff,
        transparent: true,
        opacity: 0.34,
        roughness: 0.04,
        metalness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02,
        reflectivity: 1.0,
        ior: 1.5,
        iridescence: iridescenceAmt ?? 0.9,
        iridescenceIOR: 1.38,
        iridescenceThicknessRange: [180, 520],
        envMapIntensity: 2.2,
        depthWrite: false,
      })
    );
  }

  // Helper: Flowing Iridescent Liquid Metal material
  function makeLiquidMetalMat(hexColor, emissiveHex, emissiveInt, irid) {
    return new THREE.MeshPhysicalMaterial({
      color: hexColor,
      metalness: 0.98,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      iridescence: irid ?? 0.72,
      iridescenceIOR: 1.45,
      iridescenceThicknessRange: [140, 480],
      emissive: emissiveHex || 0x000000,
      emissiveIntensity: emissiveInt || 0,
      envMapIntensity: 1.9,
    });
  }

  function hash2(x, y, seed) {
    const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
    return n - Math.floor(n);
  }
  function smoothNoise(x, y, seed) {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy, seed);
    const b = hash2(ix + 1, iy, seed);
    const c = hash2(ix, iy + 1, seed);
    const d = hash2(ix + 1, iy + 1, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(x, y, seed, oct) {
    let val = 0, amp = 0.5, freq = 1;
    for (let i = 0; i < (oct || 4); i++) {
      val += smoothNoise(x * freq, y * freq, seed + i * 17) * amp;
      freq *= 2.02;
      amp *= 0.5;
    }
    return val;
  }

  function createEarthTextures() {
    const w = 768, h = 384;
    const colC = document.createElement("canvas");
    colC.width = w; colC.height = h;
    const colG = colC.getContext("2d");
    const colImg = colG.createImageData(w, h);

    for (let y = 0; y < h; y++) {
      const v = y / h;
      const lat = Math.abs(v - 0.5) * 2;
      for (let x = 0; x < w; x++) {
        const ang = (x / w) * Math.PI * 2;
        const n = fbm(Math.cos(ang) * 2.2 + 4 + v * 1.4, Math.sin(ang) * 2.2 + 4 + v * 3.2, 7, 5);
        const idx = (y * w + x) * 4;
        let r, g, b;
        if (lat > 0.84 - n * 0.1) {
          r = 224; g = 244; b = 255;
        } else if (n > 0.52) {
          const t = Math.min(1, (n - 0.52) * 3.8);
          r = Math.round(24 + t * 56);
          g = Math.round(182 + t * 54);
          b = Math.round(176 - t * 24);
        } else {
          const d = n / 0.52;
          r = Math.round(8 + d * 24);
          g = Math.round(48 + d * 102);
          b = Math.round(152 + d * 95);
        }
        colImg.data[idx] = r; colImg.data[idx + 1] = g; colImg.data[idx + 2] = b; colImg.data[idx + 3] = 255;
      }
    }
    colG.putImageData(colImg, 0, 0);
    const map = new THREE.CanvasTexture(colC);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }

  function createSwirlTexture(palette, seed) {
    const w = 768, h = 384;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    const cols = palette.map((hex) => new THREE.Color(hex));
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const ang = (x / w) * Math.PI * 2;
        const swirl = fbm(Math.cos(ang) * 2.3 + 5, Math.sin(ang) * 2.3 + v * 5.8, seed, 5);
        const band = (v * 3.4 + swirl * 1.25) % 1;
        const pos = Math.abs(band * 2 - 1) * (cols.length - 1);
        const i0 = Math.floor(pos);
        const i1 = Math.min(cols.length - 1, i0 + 1);
        const t = pos - i0;
        const idx = (y * w + x) * 4;
        img.data[idx] = Math.round((cols[i0].r + (cols[i1].r - cols[i0].r) * t) * 255);
        img.data[idx + 1] = Math.round((cols[i0].g + (cols[i1].g - cols[i0].g) * t) * 255);
        img.data[idx + 2] = Math.round((cols[i0].b + (cols[i1].b - cols[i0].b) * t) * 255);
        img.data[idx + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createCircuitTextures() {
    const w = 768, h = 384;
    const colC = document.createElement("canvas");
    colC.width = w; colC.height = h;
    const g = colC.getContext("2d");
    g.fillStyle = "#081222";
    g.fillRect(0, 0, w, h);

    const emC = document.createElement("canvas");
    emC.width = w; emC.height = h;
    const eg = emC.getContext("2d");
    eg.fillStyle = "#000000";
    eg.fillRect(0, 0, w, h);

    const drawTrace = (ctx2d, stroke, nodeCol) => {
      ctx2d.strokeStyle = stroke;
      ctx2d.fillStyle = nodeCol;
      ctx2d.lineWidth = 2.6;
      for (let i = 0; i < 64; i++) {
        let x = (i * 67) % w;
        let y = 20 + ((i * 43) % (h - 40));
        ctx2d.beginPath();
        ctx2d.moveTo(x, y);
        for (let s = 0; s < 3; s++) {
          const dir = (i + s) % 4;
          const len = 34 + ((i * 23 + s * 17) % 52);
          if (dir === 0) x += len;
          else if (dir === 1) { x += len * 0.6; y += len * 0.6; }
          else if (dir === 2) { x += len * 0.6; y -= len * 0.6; }
          else y += (s % 2 === 0 ? 1 : -1) * len * 0.65;
          ctx2d.lineTo(x, y);
        }
        ctx2d.stroke();
        ctx2d.beginPath();
        ctx2d.arc(x, y, 4.2, 0, Math.PI * 2);
        ctx2d.fill();
      }
    };
    drawTrace(g, "#10b981", "#6ee7b7");
    drawTrace(eg, "#14b8a6", "#5eead4");

    const map = new THREE.CanvasTexture(colC);
    map.colorSpace = THREE.SRGBColorSpace;
    const emissiveMap = new THREE.CanvasTexture(emC);
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    return { map, emissiveMap };
  }

  function createYinYangTexture() {
    const w = 768, h = 384;
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const wave = Math.sin(v * Math.PI * 2) * 0.12 + (fbm(u * 5, v * 5, 88, 4) - 0.5) * 0.06;
        const split = (u + wave + 1) % 1;
        const idx = (y * w + x) * 4;
        const edge = Math.min(Math.abs(split - 0.5), Math.min(split, 1 - split));
        if (edge < 0.022) {
          img.data[idx] = 255; img.data[idx + 1] = 190; img.data[idx + 2] = 85; img.data[idx + 3] = 255;
        } else if (split < 0.5) {
          const n = fbm(u * 6, v * 6, 12, 3);
          img.data[idx] = Math.round(240 + n * 15);
          img.data[idx + 1] = Math.round(236 + n * 15);
          img.data[idx + 2] = Math.round(225 + n * 20);
          img.data[idx + 3] = 255;
        } else {
          const n = fbm(u * 8, v * 8, 31, 4);
          const vein = n > 0.69 ? 1 : 0;
          img.data[idx] = vein ? 235 : Math.round(14 + n * 24);
          img.data[idx + 1] = vein ? 32 : Math.round(12 + n * 16);
          img.data[idx + 2] = vein ? 42 : Math.round(22 + n * 22);
          img.data[idx + 3] = 255;
        }
      }
    }
    g.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createGripBumpTexture() {
    const s = 128;
    const c = document.createElement("canvas");
    c.width = s; c.height = s;
    const g = c.getContext("2d");
    g.fillStyle = "#282828";
    g.fillRect(0, 0, s, s);
    g.fillStyle = "#d0d0d0";
    const step = 8;
    for (let y = 0; y < s; y += step) {
      for (let x = 0; x < s; x += step) {
        const ox = ((y / step) % 2) * (step / 2);
        g.beginPath();
        g.moveTo(x + ox, y + 1);
        g.lineTo(x + ox + 3, y + 4);
        g.lineTo(x + ox, y + 7);
        g.lineTo(x + ox - 3, y + 4);
        g.closePath();
        g.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    return tex;
  }

  /* =========================================================================
     SIX BESPOKE NON-SPHERE LUXURY 3D PROJECT SCULPTURES
     ========================================================================= */

  // Logo coordinates in pixels, with +Y down. Keep the tail hinge inside the body.
  function buildFishBadge() {
    const badge = new THREE.Group();
    const body = new THREE.Group();
    const tail = new THREE.Group();
    badge.add(body, tail);
    badge.scale.setScalar(0.0092);
    body.position.set(-235, 190, 0);
    tail.position.set(310 - 235, 190 - 226, 0);
    tail.name = "tail";

    const enamel = new THREE.MeshStandardMaterial({
      color: 0xffe78a, emissive: 0xffb600, emissiveIntensity: 0.18, roughness: 0.33,
    });
    const gold = new THREE.MeshStandardMaterial({
      color: 0xffbc18, metalness: 0.38, roughness: 0.32, emissive: 0xe78400, emissiveIntensity: 0.22,
    });
    const ink = new THREE.MeshStandardMaterial({ color: 0x482200, roughness: 0.55 });
    const strokes = new Map();

    // Each segment is a line, quadratic or cubic Bézier, like the strokes of the emblem.
    function path([x, y], ...segments) {
      const shape = new THREE.Shape();
      shape.moveTo(x, -y);
      for (const s of segments) {
        if (s.length === 2) shape.lineTo(s[0], -s[1]);
        else if (s.length === 4) shape.quadraticCurveTo(s[0], -s[1], s[2], -s[3]);
        else shape.bezierCurveTo(s[0], -s[1], s[2], -s[3], s[4], -s[5]);
      }
      return shape;
    }

    function plate(parent, shape, depth, material) {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth, bevelSize: 5, bevelThickness: 8, bevelSegments: 5, curveSegments: 18,
      });
      geo.translate(0, 0, -depth / 2);
      parent.add(new THREE.Mesh(geo, material));
    }

    function stroke(parent, material, radius, z, shape) {
      const pts2d = shape.getPoints(12);
      if (!strokes.has(parent)) strokes.set(parent, new Map());
      const batches = strokes.get(parent);
      if (!batches.has(material)) batches.set(material, []);
      for (const side of [1, -1]) {
        const pts = pts2d.map(p => new THREE.Vector3(p.x, p.y, z * side));
        const curve = new THREE.CatmullRomCurve3(pts);
        const geo = new THREE.TubeGeometry(curve, Math.max(5, Math.ceil(curve.getLength() / 3)), radius, 8);
        batches.get(material).push(geo);
      }
    }

    // The little V-shaped mouth and the dorsal fin belong to the silhouette.
    const outline = path([82, 166], [63, 153], [57, 149, 63, 141],
      [95, 98, 145, 80, 199, 83], [280, 51], [290, 47, 295, 59],
      [306, 81, 293, 118], [315, 138, 327, 187]);
    const belly = path([295, 273], [232, 330, 91, 319, 57, 207],
      [50, 181, 61, 177], [82, 166]);
    const silhouette = new THREE.Shape();
    silhouette.curves = [...outline.curves, ...path([327, 187], [332, 238, 295, 273]).curves, ...belly.curves];
    plate(body, silhouette, 34, enamel);
    stroke(body, ink, 5.5, 25, outline);
    stroke(body, ink, 5.5, 25, belly);
    const stripe = (r, ...points) => stroke(body, gold, r, 26, path(...points));
    stripe(5, [74, 144], [142, 60, 299, 85, 313, 183], [318, 232, 289, 268]);
    stripe(6, [194, 97], [161, 190, 129, 287]);
    stripe(5, [171, 168], [228, 166], [236, 166], [232, 174], [202, 237], [199, 243], [192, 238], [155, 208]);
    stripe(4, [164, 187], [212, 190]);
    stripe(4, [157, 205], [193, 211]);
    stripe(3, [249, 83], [280, 73]);
    stripe(3, [265, 94], [283, 90]);

    // Crossed eye and two curved gill marks.
    const detail = (r, ...points) => stroke(body, ink, r, 26, path(...points));
    detail(3.8, [124, 137], [147, 150]);
    detail(3.8, [145, 138], [125, 149]);
    detail(3.2, [114, 153], [119, 180, 145, 178]);
    detail(3, [116, 155], [133, 172, 153, 160]);
    detail(2, [52, 143], [86, 95, 140, 69, 194, 73]);
    detail(2, [202, 71], [274, 41]);
    detail(2, [293, 37], [320, 52, 306, 117]);
    detail(2, [304, 120], [324, 143, 335, 178]);
    detail(2, [341, 177], [405, 174]);
    detail(5, [326, 183], [329, 188], [337, 188]);
    detail(2, [45, 217], [31, 180, 55, 165]);
    detail(2, [120, 306], [201, 345, 281, 298]);

    const fan = path([322, 188], [408, 185], [417, 185, 417, 199],
      [419, 256, 388, 302, 356, 326], [349, 331, 343, 325], [289, 274]);
    const fin = new THREE.Shape();
    fin.curves = [...fan.curves, ...path([289, 274], [268, 210], [322, 188]).curves];
    plate(tail, fin, 10, enamel);
    stroke(tail, ink, 5, 13, fan);
    stroke(tail, ink, 2, 13, path([425, 192], [434, 245, 404, 309, 364, 337]));
    stroke(tail, ink, 2, 13, path([293, 292], [348, 342]));
    for (const [x, y, u, v] of [[331, 214, 391, 228], [325, 237, 378, 258], [313, 259, 358, 290]]) {
      stroke(tail, gold, 5, 14, path([x, y], [u, v]));
    }

    // Batch by material so both galaxy views share a small number of draw calls.
    for (const [parent, batches] of strokes) {
      for (const [material, parts] of batches) {
        parent.add(new THREE.Mesh(mergeGeometries(parts), material));
      }
    }
    for (const mesh of tail.children) mesh.geometry.translate(-310, 226, 0);
    return badge;
  }

  // Load once per scene & cache raw GLB ArrayBuffers across Swup navigations (with streaming byte progress!)
  const projectLoader = new GLTFLoader();
  if (MeshoptDecoder) projectLoader.setMeshoptDecoder(MeshoptDecoder);
  const sharedTexLoader = new THREE.TextureLoader();
  function loadTrackedTexture(url, weight = 1.0) {
    const taskId = "tex:" + url;
    addProgressTask(taskId, weight);
    let resolveDone;
    const donePromise = new Promise((res) => { resolveDone = res; });
    pendingAssets.push(donePromise);
    const tex = sharedTexLoader.load(
      url,
      () => { setProgressTask(taskId, 1); resolveDone(tex); },
      undefined,
      () => { setProgressTask(taskId, 1); resolveDone(tex); }
    );
    return tex;
  }
  function loadTrackedTextureAsync(url, weight = 1.0) {
    const taskId = "tex:" + url;
    addProgressTask(taskId, weight);
    const p = sharedTexLoader.loadAsync(url).then(
      (tex) => { setProgressTask(taskId, 1); return tex; },
      (err) => { setProgressTask(taskId, 1); throw err; }
    );
    pendingAssets.push(p.catch(() => {}));
    return p;
  }
  function preloadImageAsset(url, weight = 0.8) {
    const taskId = "img:" + url;
    addProgressTask(taskId, weight);
    const p = new Promise((resolve) => {
      const img = new Image();
      const finish = () => { setProgressTask(taskId, 1); resolve(); };
      img.onload = finish;
      img.onerror = finish;
      img.src = url;
      if (img.complete) finish();
    });
    pendingAssets.push(p);
    return p;
  }
  // Preload drawer & digest images so opening any card or scrolling digest is instant
  preloadImageAsset("/about/assets/netease-logo-white.png", 0.8);
  preloadImageAsset("/about/assets/cover-shengyu.webp", 0.8);
  preloadImageAsset("/about/assets/cover-wuxiang.webp", 0.8);

  function fetchGlbCached(url) {
    const base = url.split("/").pop().split("?")[0];
    const verUrl = url.includes("?") ? url : (url + GLB_VER);
    const taskId = "glb:" + base;
    addProgressTask(taskId, GLB_WEIGHTS[base] || 4);
    if (!glbBufCache.has(verUrl)) {
      glbBufCache.set(verUrl, fetchGlbWithProgress(verUrl, taskId));
    }
    const p = glbBufCache.get(verUrl)
      .then((buf) => projectLoader.parseAsync(buf.slice(0), ""))
      .then((gltf) => { setProgressTask(taskId, 1); return gltf; })
      .catch((err) => { setProgressTask(taskId, 1); throw err; });
    pendingAssets.push(p.catch(() => {}));
    return p;
  }
  const models = new Map();
  let disposed = false;

  function loadProjectModel(name, attach) {
    if (!models.has(name)) {
      models.set(
        name,
        fetchGlbCached("/about/assets/" + name + ".glb").catch((error) =>
          console.error("[About 3D]", name, error)
        )
      );
    }
    const attachPromise = models.get(name).then((model) => {
      if (model && !disposed && document.body.contains(root)) attach(model.scene, model.animations);
    });
    pendingAssets.push(attachPromise.catch(() => {}));
  }

  function solid(color, glow = 0.08) {
    return new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: glow, metalness: 0.08, roughness: 0.38,
    });
  }

  function part(parent, geo, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  // Project galaxy satellites stay permanently visible and continuously orbiting.
  function makeSatelliteGroup(parent) {
    const frame = new THREE.Group();
    parent.add(frame);
    return frame;
  }

  function addSatellites(group, isMini, masks) {
    const radiusX = masks ? 1.72 : 1.98;
    const radiusY = masks ? 1.67 : 1.46;
    const rotation = masks ? -0.4 : 0.46;
    const sizes = masks ? [0.93, 0.94, 1.02] : [0.58, 0.83, 0.97];
    const colors = masks ? [0xff3040, 0xaa64ff, 0x42bdff] : [0xfff4d6, 0xff9f26, 0xffdc32];
    const names = masks ? ["ZhongKui", "MengPo", "XieBiAn"] : ["Paper", "Snack", "SaltedFish"];
    const frame = makeSatelliteGroup(group, isMini ? "projects" : masks ? "proj_wuxiang" : "proj_shengyu");
    frame.rotation.z = masks ? -0.13 : 0.13;

    loadProjectModel(masks ? "guardian-masks" : "office-projectiles", model => {
      const satellites = names.map((name, i) => {
        const mesh = model.getObjectByName(name).clone();
        const pivot = new THREE.Group();
        pivot.add(mesh);
        frame.add(pivot);
        if (!isMini) {
          pivot.add(createGlowSprite(colors[i], 1.26, 0.32));
          const comet = createCometRibbon(24, colors[i], colors[i], 0.072, 0.88);
          frame.add(comet);
          pivot.userData.comet = comet;
        }
        return pivot;
      });

      animators.push(t => {
        if (!frame.visible) return;
        satellites.forEach((pivot, i) => {
          const a = rotation * t + i * Math.PI * 2 / 3 + 0.35;
          const depth = -Math.sin(a);
          pivot.position.set(radiusX * Math.cos(a), -depth * radiusY, depth * 0.92);
          pivot.scale.setScalar(sizes[i] * (1 + depth * 0.12));
          pivot.rotation.y = Math.cos(a) * -0.29;
          pivot.rotation.z = -frame.rotation.z + Math.sin(2 * a) * 0.13;
          if (!masks) {
            if (i === 0) pivot.rotation.x = t * 1.5;
            if (i === 1) pivot.rotation.z += 0.28;
            if (i === 2) pivot.rotation.z += Math.sin(t * 3) * 0.22;
          }
          const comet = pivot.userData.comet;
          if (!comet) return;
          const pts = comet.userData.pts;
          for (let j = 0; j < pts.length; j++) {
            const b = a - Math.sign(rotation) * j * 0.056;
            pts[j].set(radiusX * Math.cos(b), radiusY * Math.sin(b), -Math.sin(b) * 0.92);
          }
          const posAttr = comet.geometry.attributes.position;
          fillCometRibbonPositions(posAttr.array, pts, comet.userData.baseWidth);
          posAttr.needsUpdate = true;
        });
      });
    });
  }

  // Fried egg: a scalloped albumen shell, raised yolk and enamel facial features.
  function buildFriedEgg(group, isMini) {
    const white = new THREE.MeshPhysicalMaterial({
      color: 0xfffef0,
      emissive: 0xfff8dc,
      emissiveIntensity: 0.16,
      metalness: 0.02,
      roughness: 0.34,
      clearcoat: 0.35,
      clearcoatRoughness: 0.38,
    });
    const ink = solid(0x101e42);
    const yolk = solid(0xffb511, 0.25);
    const gloss = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const sphere = new THREE.SphereGeometry(1, isMini ? 16 : 32, isMini ? 12 : 22);
    const oval = (parent, mat, x, y, z, w, h, d) => {
      const m = part(parent, sphere, mat, x, y, z);
      m.scale.set(w, h, d);
      return m;
    };

    const egg = new THREE.Group();
    group.add(egg);
    const edge = new THREE.CatmullRomCurve3([
      [0, 1.45], [0.54, 1.26], [1.05, 0.96], [1.26, 0.53],
      [1.58, 0.03], [1.49, -0.54], [1.14, -0.81], [0.91, -1.25],
      [0.18, -1.28], [-0.44, -1.44], [-0.79, -1.26], [-1, -0.88],
      [-1.38, -0.61], [-1.52, -0.06], [-1.25, 0.48], [-1.04, 0.9], [-0.58, 1.31],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)), true);
    const rim = edge.getSpacedPoints(isMini ? 56 : 112);
    const shell = new THREE.Shape(rim.map(p => new THREE.Vector2(p.x, p.y)));
    const geo = new THREE.ExtrudeGeometry(shell, {
      depth: 0.12, bevelThickness: 0.16, bevelSize: 0.075, bevelSegments: 6,
    });
    geo.translate(0, 0, -0.17);
    // Keep the dark cartoon outline centered thinly on the rim so the white fried-egg albumen shows on BOTH front & back!
    part(egg, geo, ink, 0, 0, -0.06).scale.set(1.045, 1.045, 0.45);
    part(egg, geo, white);
    // Subtle organic cooked egg-white cushion on the back (-Z) for a smooth fried-egg texture
    if (!isMini) {
      const backWhite = new THREE.MeshPhysicalMaterial({
        color: 0xfffcf2,
        emissive: 0xfff5d6,
        emissiveIntensity: 0.14,
        metalness: 0.01,
        roughness: 0.42,
        clearcoat: 0.34,
        clearcoatRoughness: 0.38,
      });
      // Soft slightly-domed creamy albumen back + gentle organic wave fullness
      oval(egg, backWhite, 0, 0.02, -0.28, 1.12, 1.04, 0.11);
      oval(egg, backWhite, -0.52, -0.22, -0.29, 0.56, 0.48, 0.07);
      oval(egg, backWhite, 0.54, 0.24, -0.29, 0.52, 0.46, 0.07);
      oval(egg, backWhite, 0.14, -0.48, -0.29, 0.58, 0.42, 0.065);
    }
    // Use front-only hemisphere domes for the yolk so it stays at its exact front Z without poking out the white back!
    const yolkDome = new THREE.SphereGeometry(1, isMini ? 16 : 32, isMini ? 10 : 18, 0, Math.PI * 2, 0, Math.PI * 0.56);
    yolkDome.rotateX(Math.PI / 2);
    part(egg, yolkDome, ink, 0, 0.04, 0.17).scale.set(0.965, 0.935, 0.47);
    part(egg, yolkDome, yolk, 0, 0.065, 0.23).scale.set(0.91, 0.885, 0.59);

    const eyes = new THREE.Group();
    egg.add(eyes);
    const coral = solid(0xff7135, 0.19);
    const sapphire = solid(0x355998, 0.26);
    for (const side of [-1, 1]) {
      const x = side * 0.46;
      oval(eyes, ink, x, 0.12, 0.724, 0.255, 0.275, 0.16);
      oval(eyes, sapphire, x, -0.003, 0.83, 0.148, 0.085, 0.04);
      oval(eyes, gloss, x + 0.07, 0.215, 0.88, 0.091, 0.089, 0.027);
      oval(eyes, gloss, x - 0.095, 0.196, 0.878, 0.043, 0.046, 0.02);
      oval(eyes, gloss, x + 0.1, 0.015, 0.865, 0.03, 0.03, 0.016);
      oval(egg, ink, side * 0.34, 0.534, 0.685, 0.071, 0.037, 0.035).rotation.z = -side * 0.38;
      oval(egg, coral, side * 0.5, -0.26, 0.693, 0.107, 0.045, 0.026);
    }
    const mouth = new THREE.Shape();
    mouth.moveTo(-0.15, 0.014);
    mouth.quadraticCurveTo(0, -0.05, 0.15, 0.014);
    mouth.bezierCurveTo(0.18, -0.29, -0.18, -0.29, -0.15, 0.014);
    part(egg, new THREE.ExtrudeGeometry(mouth, {
      depth: 0.03, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2,
    }), ink, 0, -0.06, 0.819);
    oval(egg, coral, 0, -0.206, 0.868, 0.088, 0.048, 0.015);
    oval(egg, gloss, -0.35, 0.61, 0.636, 0.113, 0.055, 0.024).rotation.z = 0.48;
    oval(egg, gloss, -0.181, 0.73, 0.604, 0.046, 0.036, 0.016);

    const star = new THREE.Shape();
    star.moveTo(0, 1);
    star.quadraticCurveTo(0.12, 0.13, 0.8, 0);
    star.quadraticCurveTo(0.12, -0.13, 0, -1);
    star.quadraticCurveTo(-0.12, -0.13, -0.8, 0);
    star.quadraticCurveTo(-0.12, 0.13, 0, 1);
    const sparkle = new THREE.ExtrudeGeometry(star, { depth: 0.14, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 });
    const stars = [-1, 1].flatMap(s => [
      part(egg, sparkle, yolk, s * 1.55, 0.7, 0.3),
      part(egg, sparkle, gloss, s * 1.36, 0.98, 0.22),
    ]);
    group.add(createGlowSprite("#ffb024", 4.6, 0.35));
    animators.push(t => {
      group.lookAt(camera.position);
      egg.rotation.y = Math.sin(t * 1.4) * 0.14;
      egg.rotation.z = Math.sin(t * 2.15) * 0.06;
      egg.position.y = 0.09 * Math.sin(2.15 * t);
      eyes.scale.y = 1 - 0.94 * Math.pow(Math.max(0, Math.cos(t * 1.58)), 180);
      stars.forEach((m, i) => m.scale.setScalar((i % 2 ? 0.085 : 0.17) * (1 + 0.27 * Math.sin(t * 4 + i))));
    });
  }

  // Project_Genie: the handheld boss carries both versions of the player.
  function buildGenieBoss(group) {
    const boss = new THREE.Group();
    group.add(boss, createGlowSprite("#a477ff", 5.1, 0.4));
    const graphite = solid(0x222334);
    const chrome = solid(0xaab3cb);
    const light = solid(0xfff9e3, 0.46);
    const dark = solid(0x101126);
    const red = solid(0xff174b, 0.72);
    const cyan = solid(0x00deff, 0.7);

    function panel(w, h, r, z, mat) {
      const a = w / 2, b = h / 2;
      const rect = new THREE.Shape();
      rect.moveTo(-a + r, -b);
      rect.lineTo(a - r, -b);
      rect.quadraticCurveTo(a, -b, a, -b + r);
      rect.lineTo(a, b - r);
      rect.quadraticCurveTo(a, b, a - r, b);
      rect.lineTo(-a + r, b);
      rect.quadraticCurveTo(-a, b, -a, b - r);
      rect.lineTo(-a, -b + r);
      rect.quadraticCurveTo(-a, -b, -a + r, -b);
      return part(boss, new THREE.ExtrudeGeometry(rect, {
        depth: 0.12, bevelSize: 0.035, bevelThickness: 0.04, bevelSegments: 3,
      }), mat, 0, 0.22, z);
    }
    const matteBlack = new THREE.MeshStandardMaterial({
      color: 0x11131a, metalness: 0.1, roughness: 0.72, envMapIntensity: 0.42,
    });
    const handleGrey = new THREE.MeshStandardMaterial({
      color: 0x8e96a6, metalness: 0.22, roughness: 0.46, envMapIntensity: 0.85,
    });
    const handleGreyDark = new THREE.MeshStandardMaterial({
      color: 0x5c6373, metalness: 0.2, roughness: 0.55, envMapIntensity: 0.7,
    });
    // Back outer silhouette in tactile grey (forms left & right Joy-Con handles on the back)
    panel(2.88, 1.62, 0.32, -0.14, handleGrey);
    // Back center console chassis in deep matte black (matches the 1.98 front screen chassis)
    panel(1.98, 1.63, 0.06, -0.18, matteBlack);
    // Subtle rear console details: top exhaust vent slots, recessed kickstand plate & handle seam lines
    for (let v = 0; v < 4; v++) {
      part(boss, new THREE.BoxGeometry(0.11, 0.026, 0.02), handleGreyDark, -0.24 + v * 0.16, 0.82, -0.225);
    }
    part(boss, new THREE.BoxGeometry(0.92, 0.56, 0.014), new THREE.MeshStandardMaterial({
      color: 0x181b24, metalness: 0.12, roughness: 0.68, envMapIntensity: 0.45,
    }), 0, -0.12, -0.222);
    for (const side of [-1, 1]) {
      // Seam groove between black console body and grey handles
      part(boss, new THREE.BoxGeometry(0.022, 1.56, 0.03), dark, side * 0.99, 0.22, -0.205);
      // Top ZL/ZR shoulder trigger accent in darker grey
      part(boss, new THREE.BoxGeometry(0.32, 0.11, 0.075), handleGreyDark, side * 1.21, 0.87, -0.17);
    }
    panel(2.83, 1.57, 0.32, 0, chrome);
    panel(1.98, 1.59, 0.06, 0.12, dark);
    const screen = new THREE.BoxGeometry(0.89, 1.19, 0.05);
    part(boss, screen, light, -0.445, 0.29, 0.3);
    part(boss, screen, graphite, 0.445, 0.29, 0.3);
    const players = new THREE.Group();
    boss.add(players);
    const button = new THREE.SphereGeometry(1, 16, 12);
    loadProjectModel("genie-player", scene => {
      scene.updateMatrixWorld(true);
      const src = scene.getObjectByName("Player");
      const bakedGeo = src.geometry.clone().applyMatrix4(src.matrixWorld);
      for (const sign of [-1, 1]) {
        const actor = part(players, bakedGeo,
          sign < 0 ? dark : light, sign * 0.416, 0.26, 0.366);
        actor.scale.set(-sign * 1.06, 1.06, 1);
        for (const x of [0.024, 0.102]) {
          part(actor, button, sign < 0 ? cyan : red, x, 0.28, 0.054).scale.set(0.019, 0.023, 0.014);
        }
      }
    });
    const bar = new THREE.BoxGeometry(1, 0.072, 0.04);
    const hp = part(boss, bar, red, 0, -0.425, 0.32);
    const energy = part(boss, bar, cyan, 0, -0.425, 0.32);

    const legs = [];
    for (const side of [-1, 1]) {
      part(boss, button, graphite, side * 1.21, 0.22 - side * 0.33, 0.19).scale.set(0.14, 0.14, 0.085);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2;
        part(boss, button, i === 1 ? (side < 0 ? red : cyan) : dark,
          side * 1.21 + Math.cos(a) * 0.115, 0.22 + side * 0.33 + Math.sin(a) * 0.115, 0.19).scale.setScalar(0.058);
      }
      // Two curved mechanical legs and a shorter claw on each side.
      for (let i = 0; i < 3; i++) {
        const leg = new THREE.Group();
        const reach = [1.16, 0.81, 0.52][i];
        leg.position.set(side * (1.02 - i * 0.28), -0.47, -0.06);
        leg.scale.x = side;
        boss.add(leg);
        const joint = new THREE.Vector3(0.54, 0.38 - i * 0.35, 0);
        const knee = new THREE.Vector3(0.83, 0.1 - i * 0.39, 0.05);
        const path = new THREE.CatmullRomCurve3([
          new THREE.Vector3(), joint, knee, new THREE.Vector3(reach, -0.54 - i * 0.18, 0.15),
          new THREE.Vector3(reach - 0.21, -0.88 - i * 0.13, 0.32),
        ]);
        part(leg, new THREE.TubeGeometry(path, 22, 0.043, 8), graphite);
        part(leg, button, chrome, joint.x, joint.y, 0).scale.setScalar(0.093);
        part(leg, button, side < 0 ? red : cyan, reach - 0.21, -0.88 - i * 0.13, 0.32).scale.setScalar(0.065);
        legs.push(leg);
      }
    }
    animators.push(t => {
      group.lookAt(camera.position);
      boss.rotation.z = -0.09 + 0.055 * Math.sin(t * 1.6);
      boss.rotation.y = Math.sin(t * 0.94) * 0.23;
      boss.position.y = 0.19 + Math.sin(t * 2) * 0.07;
      players.position.y = Math.max(0, Math.sin(t * 3)) * 0.065;
      legs.forEach((leg, i) => leg.rotation.z = leg.scale.x * Math.sin(t * 3 + i * 1.5) * 0.12);
      const share = 0.5 + Math.sin(t * 1.3) * 0.24;
      hp.scale.x = 1.76 * share;
      energy.scale.x = 1.76 - hp.scale.x;
      hp.position.x = -energy.scale.x * 0.5;
      energy.position.x = hp.scale.x * 0.5;
    });
  }

  // The visor stays on the front of the rotating ocean globe.
  let oceanMap;
  function buildOceanGlobe(group, isMini) {
    const rig = new THREE.Group();
    group.add(rig, createGlowSprite("#0ea5ff", 5.5, 0.49));
    if (!oceanMap) {
      oceanMap = loadTrackedTexture("/about/assets/ocean-earth.webp", 1.5);
      oceanMap.colorSpace = THREE.SRGBColorSpace;
    }
    const globe = part(rig, new THREE.SphereGeometry(1.47, 64, 40), new THREE.MeshStandardMaterial({
      map: oceanMap, emissiveMap: oceanMap, emissive: 0xb5dcff, emissiveIntensity: 0.48, roughness: 0.65,
    }));

    // Schematic tracks for the North Atlantic, South Pacific and Indian Ocean gyres.
    const paths = [
      [[-78, 24], [-73, 37], [-46, 44], [-18, 52], [-19, 31], [-33, 18], [-63, 16]],
      [[155, -15], [158, -34], [186, -44], [240, -43], [274, -28], [272, -10], [210, -6]],
      [[48, -12], [49, -30], [76, -38], [105, -30], [100, -14], [73, -10]],
    ];
    const currents = makeSatelliteGroup(globe, isMini ? "projects" : "proj_mr");
    const pathsOnSea = paths.map(points => {
      const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), true);
      const samples = curve.getPoints(100).map(p => {
        const lon = p.x * Math.PI / 180, lat = p.y * Math.PI / 180;
        return new THREE.Vector3(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)).multiplyScalar(1.492);
      });
      const track = new THREE.CatmullRomCurve3(samples.slice(0, -1), true);
      part(currents, new THREE.TubeGeometry(track, 96, 0.009, 5, true), solid(0x14caff, 0.75));
      return track;
    });
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 10, 8), solid(0x88faff, 1.8), 18);
    beads.frustumCulled = false;
    currents.add(beads);
    const marker = new THREE.Object3D();

    // The rear strap and the forward sensor bar use different radii.
    const headset = new THREE.Group();
    rig.add(headset);
    const graphite = solid(0x172236);
    const rubber = solid(0x070e1a);
    const metal = new THREE.MeshStandardMaterial({ color: 0x435572, metalness: 0.52, roughness: 0.31 });
    const edge = solid(0x8edbff, 0.45);
    const blackGlass = solid(0x020617);
    const led = solid(0x36ddff, 1.3);
    function band(r, y, height, width, span, mat) {
      const a = y - height / 2, b = a + height;
      const profile = [[r - width, a], [r - 0.025, a], [r, a + 0.025],
        [r, b - 0.025], [r - 0.025, b], [r - width, b], [r - width, a]];
      return part(headset, new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 64, -span, span * 2), mat);
    }
    band(1.61, 0.19, 0.31, 0.17, Math.PI, rubber);
    band(1.635, 0.25, 0.19, 0.08, Math.PI, graphite);
    band(1.73, 0.36, 0.52, 0.31, 1.34, graphite);
    band(1.745, 0.39, 0.43, 0.085, 1.14, metal);
    band(1.747, 0.135, 0.075, 0.09, 1.14, rubber);

    // Wrapped transparent polycarbonate, cut up in the center for the nose.
    const pos = [], indices = [], leftEdge = [], lowerEdge = [], rightEdge = [];
    const steps = isMini ? 32 : 64;
    for (let j = 0; j <= 8; j++) {
      for (let i = 0; i <= steps; i++) {
        const u = (2 * i / steps) - 1, v = j / 8;
        const bottom = -0.66 + 0.32 * Math.exp(-u * u * 25) + 0.4 * Math.pow(u, 6);
        const r = 1.7 - 0.095 * v * v;
        const a = u * (1.01 - 0.125 * v * v);
        const p = new THREE.Vector3(r * Math.sin(a), 0.12 + (bottom - 0.12) * v, r * Math.cos(a));
        pos.push(p.x, p.y, p.z);
        if (j === 8) lowerEdge.push(p);
        else if (i === 0) leftEdge.push(p);
        else if (i === steps) rightEdge.unshift(p);
        if (i && j) {
          const k = j * (steps + 1) + i;
          indices.push(k - steps - 2, k - 1, k, k - steps - 2, k, k - steps - 1);
        }
      }
    }
    const lens = new THREE.BufferGeometry();
    lens.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    lens.setIndex(indices);
    lens.computeVertexNormals();
    part(headset, lens, new THREE.MeshPhysicalMaterial({
      color: 0x2286da, transparent: true, opacity: 0.46, depthWrite: false,
      side: THREE.DoubleSide, clearcoat: 1, roughness: 0.11, metalness: 0.24,
    }));
    const rim = leftEdge.concat(lowerEdge, rightEdge);
    part(headset, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim), 96, 0.027, 8), edge);
    for (const side of [-1, 1]) {
      const bracket = new THREE.Group();
      bracket.rotation.y = side * 1.29;
      headset.add(bracket);
      part(bracket, new THREE.BoxGeometry(0.39, 0.31, 0.16), graphite, 0, 0.27, 1.63);
      part(bracket, new THREE.BoxGeometry(0.22, 0.027, 0.04), led, 0, 0.24, 1.708);
      const reflection = new THREE.CatmullRomCurve3([0, 0.1, 0.2, 0.3].map(v => {
        const a = side * (0.78 - v * 0.47);
        return new THREE.Vector3(Math.sin(a) * 1.72, 0.055 - v, Math.cos(a) * 1.72);
      }));
      part(headset, new THREE.TubeGeometry(reflection, 10, 0.012, 5), edge);
    }
    const optic = new THREE.SphereGeometry(1, 20, 12);
    for (const a of [-0.71, -0.51, 0, 0.51, 0.71]) {
      const sensor = new THREE.Group();
      sensor.rotation.y = a;
      headset.add(sensor);
      const r = a === 0 ? 0.095 : 0.131;
      part(sensor, optic, rubber, 0, 0.39, 1.747).scale.set(r * 1.22, r, 0.06);
      part(sensor, optic, blackGlass, 0, 0.39, 1.79).scale.set(r * 0.73, r * 0.73, 0.05);
      part(sensor, new THREE.TorusGeometry(0.047, 0.009, 6, 18), led, 0, 0.39, 1.836);
      part(sensor, optic, edge, -0.018, 0.41, 1.84).scale.setScalar(0.016);
    }
    animators.push(t => {
      group.lookAt(camera.position);
      rig.rotation.set(-0.105 + 0.055 * Math.sin(t * 0.6), -0.26 + Math.sin(t * 0.56) * 0.28, 0.08);
      globe.rotation.y = 1.35 + t * 0.17;
      if (!currents.visible) return;
      pathsOnSea.forEach((track, i) => {
        for (let j = 0; j < 6; j++) {
          track.getPoint((t * 0.085 + j / 6) % 1, marker.position);
          marker.updateMatrix();
          beads.setMatrixAt(i * 6 + j, marker.matrix);
        }
      });
      beads.instanceMatrix.needsUpdate = true;
    });
  }

  const fishBadge = buildFishBadge();

  function buildProjectArtifact(projId, isMini = false) {
    const group = new THREE.Group();

    if (projId === "proj_shengyu") {
      const fish = fishBadge.clone();
      fish.scale.multiplyScalar(0.79);
      const tail = fish.getObjectByName("tail");
      group.add(fish, createGlowSprite("#ffb329", 5.1, 0.38));
      addSatellites(group, isMini, false);
      animators.push(t => {
        group.lookAt(camera.position);
        fish.rotation.y = Math.sin(t * 0.9) * 0.23;
        fish.rotation.z = Math.sin(t * 1.7) * 0.055;
        fish.position.y = Math.sin(t * 1.5) * 0.065;
        tail.rotation.y = Math.sin(t * 4.2) * 0.22;
        tail.rotation.z = Math.sin(t * 4.2 + 0.7) * 0.04;
      });
    } else if (projId === "proj_wuxiang") {
      const mask = new THREE.Group();
      mask.scale.setScalar(0.73);
      group.add(mask, createGlowSprite("#c4d5ed", 5.1, 0.34));
      loadProjectModel("wuxiang-mask", model => mask.add(model.clone()));
      addSatellites(group, isMini, true);
      animators.push(t => {
        group.lookAt(camera.position);
        mask.rotation.y = Math.sin(t * 0.72) * 0.31;
        mask.rotation.x = Math.sin(t * 0.52) * 0.07;
      });
    } else if (projId === "proj_nexus") {
      // Nexus uses the same jog and spine-mounted weapons in both views.
      const runner = new THREE.Group();
      group.add(runner);
      loadProjectModel("nexus-hero", (model, clips) => {
        // A regular scene clone still points at the original skeleton.
        const hero = model.clone();
        const bones = new Map();
        hero.traverse(node => {
          if (node.isBone) bones.set(node.name, node);
        });
        hero.traverse(mesh => {
          if (!mesh.isSkinnedMesh) return;
          const skeleton = mesh.skeleton.clone();
          skeleton.bones = skeleton.bones.map(bone => bones.get(bone.name));
          mesh.bind(skeleton, mesh.bindMatrix);
          mesh.frustumCulled = false;
        });
        hero.scale.setScalar(1.26);
        hero.position.y = -1.16;
        runner.add(hero);
        const mixer = new THREE.AnimationMixer(hero);
        mixer.clipAction(clips[0]).play();
        animators.push((_, dt) => mixer.update(dt));
      });

      // Three elemental skills orbiting with luminous fading trails (no solid track ring)
      const fire = new THREE.Shape();
      fire.moveTo(0, -0.32);
      fire.bezierCurveTo(-0.42, -0.27, -0.28, 0.12, -0.09, 0.39);
      fire.quadraticCurveTo(-0.09, 0.19, 0.09, 0.05);
      fire.lineTo(0.17, 0.2);
      fire.bezierCurveTo(0.42, -0.13, 0.19, -0.31, 0, -0.32);
      const bolt = new THREE.Shape([
        [-0.04, 0.37], [0.23, 0.37], [0.03, 0.06], [0.24, 0.06],
        [-0.15, -0.4], [-0.05, -0.08], [-0.23, -0.08],
      ].map(([x, y]) => new THREE.Vector2(x, y)));
      const gemOptions = { depth: 0.08, bevelSize: 0.018, bevelThickness: 0.026, bevelSegments: 3 };

      const spells = makeSatelliteGroup(group, isMini ? "projects" : "proj_nexus");
      const flamePivot = new THREE.Group();
      const flame = part(flamePivot, new THREE.ExtrudeGeometry(fire, gemOptions), solid(0xff5615, 0.65));
      const core = part(flame, new THREE.SphereGeometry(0.105, 12, 10), solid(0xffdb36, 1), 0, -0.135, 0.09);
      core.scale.y = 1.45;
      spells.add(flamePivot);

      const icePivot = new THREE.Group();
      const ice = new THREE.Group();
      icePivot.add(ice);
      const frost = solid(0x60edff, 0.64);
      const spike = new THREE.OctahedronGeometry(0.37);
      for (let i = 0; i < 3; i++) {
        const shard = part(ice, spike, frost);
        shard.scale.set(0.21, 1, 0.25);
        shard.rotation.z = i * Math.PI / 3;
      }
      spells.add(icePivot);

      const lightningPivot = new THREE.Group();
      part(lightningPivot, new THREE.ExtrudeGeometry(bolt, gemOptions), solid(0xf9a8ff, 0.92));
      spells.add(lightningPivot);

      const skills = [flamePivot, icePivot, lightningPivot];
      const skillColors = [0xff6b2b, 0x5eeeff, 0xd884ff];
      const skillTails = [0xf59e0b, 0x2563eb, 0x7c3aed];
      if (!isMini) {
        skills.forEach((pivot, i) => {
          pivot.add(createGlowSprite(skillColors[i], 1.24, 0.34));
          const comet = createCometRibbon(24, skillColors[i], skillTails[i], 0.078, 0.9);
          spells.add(comet);
          pivot.userData.comet = comet;
        });
      }

      group.add(createGlowSprite("#8b5cf6", 5.4, 0.58));
      animators.push(t => {
        group.lookAt(camera.position);
        // Face toward the viewer with a gentle small-range sway
        runner.rotation.y = -0.24 + Math.sin(t * 0.95) * 0.24;
        if (!spells.visible) return;
        skills.forEach((pivot, i) => {
          const a = i * Math.PI * 2 / 3 + t * 0.58;
          pivot.position.set(1.7 * Math.cos(a), 1.59 * Math.sin(a), -0.94 * Math.sin(a));
          pivot.rotation.y = 0.38 * Math.cos(a);
          const comet = pivot.userData.comet;
          if (!comet) return;
          const pts = comet.userData.pts;
          for (let j = 0; j < pts.length; j++) {
            const b = a - j * 0.058;
            pts[j].set(1.7 * Math.cos(b), 1.59 * Math.sin(b), -0.94 * Math.sin(b));
          }
          const posAttr = comet.geometry.attributes.position;
          fillCometRibbonPositions(posAttr.array, pts, comet.userData.baseWidth);
          posAttr.needsUpdate = true;
        });
        ice.rotation.z = t * 0.8;
        flame.scale.y = 1 + 0.13 * Math.sin(t * 7);
      });
    } else if (projId === "proj_lost") {
      buildGenieBoss(group);
    } else if (projId === "proj_pidan") {
      buildFriedEgg(group, isMini);
    } else {
      buildOceanGlobe(group, isMini);
    }

    return group;
  }

  /* =========================================================================
     5 MAIN HERO 3D ARTIFACTS (Liquid Glass + Smooth NetEase + 1:1 Xbox Elite 2!)
     ========================================================================= */

  // 1. BASIC INFO — Sculptural 3D PDH Avatar Monogram Core + 4 School Emblem Satellites on 4 Distinct Orbits!
  function buildBasicPlanet() {
    const group = new THREE.Group();
    const logoPivot = new THREE.Group();
    group.add(logoPivot);

    // Coordinate mapper from 800x800 avatar image space -> centered 3D units (2.02 x 2.02)
    const S = 2.02;
    const mx = (px) => (px / 800 - 0.5) * S;
    const my = (py) => (0.5 - py / 800) * S;

    // 1) Left Brushed-Silver Vertical Stem of "P" (x: 0..153, y: 0..800)
    function makeRoundedBoxShape(x0, x1, yTop, yBot, r) {
      const sh = new THREE.Shape();
      const l = mx(x0), ri = mx(x1), t = my(yTop), b = my(yBot);
      const rad = Math.min(r, (ri - l) * 0.45, (t - b) * 0.45);
      sh.moveTo(l + rad, b);
      sh.lineTo(ri - rad, b);
      sh.quadraticCurveTo(ri, b, ri, b + rad);
      sh.lineTo(ri, t - rad);
      sh.quadraticCurveTo(ri, t, ri - rad, t);
      sh.lineTo(l + rad, t);
      sh.quadraticCurveTo(l, t, l, t - rad);
      sh.lineTo(l, b + rad);
      sh.quadraticCurveTo(l, b, l + rad, b);
      return sh;
    }

    // Smooth D-loop helper for "P" bowl and "D" body
    function makeDShape(xLeft, xArcStart, xRight, yTop, yBot, inner) {
      const sh = new THREE.Shape();
      const l = mx(xLeft), aX = mx(xArcStart), r = mx(xRight);
      const t = my(yTop), b = my(yBot);
      const cy = (t + b) * 0.5;
      const rx = r - aX;
      const ry = (t - b) * 0.5;
      sh.moveTo(l, b);
      sh.lineTo(aX, b);
      sh.absellipse(aX, cy, rx, ry, -Math.PI / 2, Math.PI / 2, false, 0);
      sh.lineTo(l, t);
      sh.closePath();

      if (inner) {
        const hole = new THREE.Path();
        const hl = mx(inner.xLeft), haX = mx(inner.xArcStart), hr = mx(inner.xRight);
        const ht = my(inner.yTop), hb = my(inner.yBot);
        const hcy = (ht + hb) * 0.5;
        const hrx = hr - haX;
        const hry = (ht - hb) * 0.5;
        hole.moveTo(hl, hb);
        hole.lineTo(hl, ht);
        hole.lineTo(haX, ht);
        hole.absellipse(haX, hcy, hrx, hry, Math.PI / 2, -Math.PI / 2, true, 0);
        hole.closePath();
        sh.holes.push(hole);
      }
      return sh;
    }

    // Procedural brushed-silver texture for the left vertical P-stem
    function createSilverStemTexture() {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 1024;
      const g = c.getContext("2d");
      const grad = g.createLinearGradient(0, 0, 256, 1024);
      grad.addColorStop(0, "#eef2f7");
      grad.addColorStop(0.35, "#d6dce6");
      grad.addColorStop(0.65, "#e6ebf2");
      grad.addColorStop(1, "#c8d0dc");
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 1024);
      for (let x = 0; x < 256; x += 2) {
        g.fillStyle = x % 4 === 0 ? "rgba(255,255,255,0.12)" : "rgba(80,94,116,0.08)";
        g.fillRect(x, 0, 1, 1024);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }

    // Procedural royal-blue + diagonal midnight-navy metallic texture for "D"
    function createBlueDTexture() {
      const N = 1024;
      const c = document.createElement("canvas");
      c.width = c.height = N;
      const g = c.getContext("2d");

      // Rich royal sapphire gradient base (#1f51a4)
      const baseGrad = g.createLinearGradient(0, 0, N, N);
      baseGrad.addColorStop(0, "#245ec0");
      baseGrad.addColorStop(0.5, "#1f51a4");
      baseGrad.addColorStop(1, "#18438f");
      g.fillStyle = baseGrad;
      g.fillRect(0, 0, N, N);

      // Exact diagonal deep-navy metallic ribbon matching pdh-logo.webp
      // In 800x800: left edge (294,795)->(630,360), right edge (525,795)->(775,450)
      const sx = (px) => (px / 800) * N;
      const sy = (py) => (py / 800) * N;
      const stripeGrad = g.createLinearGradient(sx(280), sy(800), sx(760), sy(360));
      stripeGrad.addColorStop(0, "#1c3356");
      stripeGrad.addColorStop(0.5, "#25406b");
      stripeGrad.addColorStop(1, "#1d345a");
      g.fillStyle = stripeGrad;
      g.beginPath();
      g.moveTo(sx(286), sy(804));
      g.lineTo(sx(648), sy(335));
      g.lineTo(sx(830), sy(390));
      g.lineTo(sx(520), sy(804));
      g.closePath();
      g.fill();

      // Subtle glossy metallic edge line along the diagonal seam
      g.strokeStyle = "rgba(147, 197, 253, 0.24)";
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(sx(286), sy(804));
      g.lineTo(sx(648), sy(335));
      g.moveTo(sx(520), sy(804));
      g.lineTo(sx(815), sy(405));
      g.stroke();

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    }

    function mapAvatarUVs(geo) {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) / S + 0.5, pos.getY(i) / S + 0.5);
      }
      uv.needsUpdate = true;
      return geo;
    }

    const silverStemMat = new THREE.MeshPhysicalMaterial({
      map: createSilverStemTexture(),
      color: 0xe6ecf4,
      metalness: 0.72,
      roughness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      envMapIntensity: 2.1,
    });
    const pearlWhiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fbff,
      metalness: 0.14,
      roughness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.85,
    });
    const chromeSideMat = new THREE.MeshPhysicalMaterial({
      color: 0xdbe5f4,
      metalness: 0.88,
      roughness: 0.16,
      clearcoat: 0.9,
      envMapIntensity: 2.1,
    });
    const blueDFaceMat = new THREE.MeshPhysicalMaterial({
      map: createBlueDTexture(),
      color: 0xffffff,
      metalness: 0.42,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 0.22,
      envMapIntensity: 2.0,
    });
    const blueDSideMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4fa3,
      metalness: 0.78,
      roughness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 2.1,
    });

    const backDepth = 0.24;
    const backBevel = { depth: backDepth, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.024, bevelSegments: 5, curveSegments: 48 };

    // Left silver pillar of P (slightly stepped for crisp architectural silhouette)
    const stemGeo = mapAvatarUVs(
      new THREE.ExtrudeGeometry(makeRoundedBoxShape(0, 154, 0, 800, 0.025), backBevel)
    );
    stemGeo.translate(0, 0, -0.20);
    logoPivot.add(new THREE.Mesh(stemGeo, [silverStemMat, chromeSideMat]));

    // White bowl of P (x: 146..531, y: 0..518, inner hole y: 133..382, x: 146..376)
    const pBowlShape = makeDShape(146, 294, 531, 0, 518, {
      xLeft: 146, xArcStart: 242, xRight: 376, yTop: 133, yBot: 382,
    });
    const pBowlGeo = new THREE.ExtrudeGeometry(pBowlShape, backBevel);
    pBowlGeo.translate(0, 0, -0.22);
    logoPivot.add(new THREE.Mesh(pBowlGeo, [pearlWhiteMat, chromeSideMat]));

    // White "H" at upper-right (legs x: 638..689 & 751..800, crossbar y: 228..298)
    const hShape = new THREE.Shape();
    const hl0 = mx(638), hl1 = mx(689), hr0 = mx(751), hr1 = mx(800);
    const ht = my(0), hbarT = my(228), hbarB = my(298);
    const hbL = my(380), hbR = my(475);
    hShape.moveTo(hl0, hbL);
    hShape.lineTo(hl0, ht);
    hShape.lineTo(hl1, ht);
    hShape.lineTo(hl1, hbarT);
    hShape.lineTo(hr0, hbarT);
    hShape.lineTo(hr0, ht);
    hShape.lineTo(hr1, ht);
    hShape.lineTo(hr1, hbR);
    hShape.lineTo(hr0, hbR);
    hShape.lineTo(hr0, hbarB);
    hShape.lineTo(hl1, hbarB);
    hShape.lineTo(hl1, hbL);
    hShape.closePath();
    const hGeo = new THREE.ExtrudeGeometry(hShape, {
      depth: 0.22, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.018, bevelSegments: 4,
    });
    hGeo.translate(0, 0, -0.21);
    logoPivot.add(new THREE.Mesh(hGeo, [pearlWhiteMat, chromeSideMat]));

    // Foreground Royal-Blue "D" with Diagonal Midnight-Navy Stripe (proudly layered in front!)
    const dShape = makeDShape(285, 546, 800, 308, 800, {
      xLeft: 419, xArcStart: 526, xRight: 662, yTop: 405, yBot: 707,
    });
    const dGeo = mapAvatarUVs(
      new THREE.ExtrudeGeometry(dShape, {
        depth: 0.26, bevelEnabled: true, bevelThickness: 0.032, bevelSize: 0.028, bevelSegments: 6, curveSegments: 56,
      })
    );
    dGeo.translate(0, 0, 0.02);
    logoPivot.add(new THREE.Mesh(dGeo, [blueDFaceMat, blueDSideMat]));

    // Smoothly rounded thin square crystal glass slab encasing the 3D PDH monogram (welded normals -> zero gray seams!)
    {
      const slabGeo = createSmoothCrystalSlabGeo(2.44, 2.44, 0.70, 0.22, 18);
      slabGeo.translate(0, 0, 0.04);

      pdhGlassMesh = new THREE.Mesh(slabGeo, pdhGlassFrontMat);
      pdhGlassMesh.layers.set(2);
      pdhGlassMesh.frustumCulled = false;
      logoPivot.add(pdhGlassMesh);
    }

    // Dedicated local studio lights so silver stem, pearl P/H, and sapphire D gleam realistically
    const pdhKey = new THREE.PointLight(0xffffff, 7.2, 6.0, 1.5);
    pdhKey.position.set(1.4, 1.5, 2.5);
    const pdhFill = new THREE.PointLight(0xbfdbfe, 4.2, 5.5, 1.5);
    pdhFill.position.set(-1.6, -0.6, 2.2);
    const pdhBack = new THREE.PointLight(0x93c5fd, 4.5, 5.5, 1.5);
    pdhBack.position.set(0.3, 0.4, -2.4);
    group.add(pdhKey, pdhFill, pdhBack);

    group.add(createGlowSprite("#3b82f6", 5.8, 0.52));

    // Education timeline
    // Hover or focus reveals a single left-to-right pulse.
    const schoolMilestones = [
      {
        img: "/about/assets/school-szsy.webp",
        restPos: [-0.84, -1.36, 0.04],
        focusPos: [-1.65, -1.28, 0.04],
        emissive: 0x1d4ed8,
      },
      {
        img: "/about/assets/school-hongling.webp",
        restPos: [-0.28, -1.41, 0.08],
        focusPos: [-0.55, -1.38, 0.14],
        emissive: 0x991b1b,
      },
      {
        img: "/about/assets/school-ouc.webp",
        restPos: [0.28, -1.41, 0.08],
        focusPos: [0.55, -1.38, 0.14],
        emissive: 0x0369a1,
      },
      {
        img: "/about/assets/school-polyu.webp",
        restPos: [0.84, -1.36, 0.04],
        focusPos: [1.65, -1.28, 0.04],
        emissive: 0x9f1239,
      },
    ];

    const archGroup = new THREE.Group();
    group.add(archGroup);

    // Horizontal left->right glowing timeline conduit threading all 4 school medallions
    const timelineCurve = new THREE.CatmullRomCurve3(
      schoolMilestones.map((s) => new THREE.Vector3(s.focusPos[0], s.focusPos[1], s.focusPos[2] - 0.06))
    );
    const timelineRibbon = createFlowBeam(timelineCurve, 64, 0.032, 0x38bdf8, 0xfbbf24, 0.95, 6.8);
    archGroup.add(timelineRibbon);

    const timelineAura = createFlowBeam(timelineCurve, 64, 0.072, 0x60a5fa, 0xf59e0b, 0.34, 4.6);
    archGroup.add(timelineAura);

    const flowPacketGeo = new THREE.SphereGeometry(0.052, 12, 10);
    const bead = new THREE.Mesh(flowPacketGeo, new THREE.MeshBasicMaterial({
      color: 0xfef08a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    const comet = createCometRibbon(16, 0xfef08a, 0x38bdf8, 0.072, 0.95);
    archGroup.add(bead, comet);

    const schoolItems = schoolMilestones.map((cfg) => {
      const tex = loadTrackedTexture(cfg.img, 1.4);
      tex.colorSpace = THREE.SRGBColorSpace;

      const medalGroup = new THREE.Group();
      const bezelMat = makeLiquidMetalMat(0xf8fafc, cfg.emissive, 0.28, 0.78);
      const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.31, 0.036, 20, 48),
        bezelMat
      );
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(0.295, 40),
        new THREE.MeshPhysicalMaterial({
          map: tex,
          side: THREE.DoubleSide,
          roughness: 0.14,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
        })
      );
      medalGroup.add(bezel, disc);
      medalGroup.position.set(cfg.restPos[0], cfg.restPos[1], cfg.restPos[2]);
      archGroup.add(medalGroup);
      return {
        medalGroup,
        bezelMat,
        rest: new THREE.Vector3(...cfg.restPos),
        focus: new THREE.Vector3(...cfg.focusPos),
      };
    });

    let basicReveal = 0;
    let timelineTime = 0;
    let focused = false;
    animators.push((t, motionDt, rawDt) => {
      const targetRev = getRevealTarget("basic");
      const k = reduceMotion.matches ? 1 : 1 - Math.exp(-(targetRev > basicReveal ? 6.8 : 8.0) * (rawDt || 0.016));
      basicReveal += (targetRev - basicReveal) * k;
      const revSmooth = smoothstep01(basicReveal);

      const swayAmp = 1 - revSmooth * 0.45;
      logoPivot.position.y = 0.34 * revSmooth;
      logoPivot.rotation.y = Math.sin(t * 0.55) * 0.34 * swayAmp;
      logoPivot.rotation.x = -0.06 + Math.cos(t * 0.42) * 0.09 * swayAmp;
      logoPivot.rotation.z = Math.sin(t * 0.36) * 0.035 * swayAmp;

      archGroup.visible = basicReveal > 0.02;
      const isFocused = state.selectedId === "basic";
      if (!archGroup.visible || (isFocused && !focused)) timelineTime = 0;
      focused = isFocused;
      if (!archGroup.visible) return;

      const ribbonRev = smoothstep01((basicReveal - 0.08) / 0.92);
      timelineRibbon.userData.uniforms.uReveal.value = ribbonRev;
      timelineRibbon.visible = ribbonRev > 0.01;
      timelineAura.userData.uniforms.uReveal.value = ribbonRev;
      timelineAura.visible = ribbonRev > 0.01;

      // A single travelling pulse drives both the light and the four badges.
      if (basicReveal > 0.85 && !reduceMotion.matches) timelineTime += motionDt;
      const count = schoolItems.length;
      const phase = (timelineTime / 0.8) % count - 0.5;
      const head = phase / (count - 1);
      bead.visible = comet.visible = head > 0 && head < 1 && !reduceMotion.matches;
      if (bead.visible) {
        const fade = smoothstep01(Math.min(head, 1 - head) / 0.1) * ribbonRev;
        timelineCurve.getPoint(head, bead.position);
        bead.material.opacity = fade;
        const pts = comet.userData.pts;
        for (let j = 0; j < pts.length; j++) {
          timelineCurve.getPoint(Math.max(0, head - 0.18 * j / (pts.length - 1)), pts[j]);
        }
        const pos = comet.geometry.attributes.position;
        fillCometRibbonPositions(pos.array, pts, comet.userData.baseWidth * fade);
        pos.needsUpdate = true;
      }

      for (let i = 0; i < count; i++) {
        const item = schoolItems[i];
        const stagger = i * 0.07;
        const eased = smoothstep01((basicReveal - stagger) / (1 - stagger));
        const pulse = reduceMotion.matches ? 0 : smoothstep01(timelineTime / 0.3) *
          Math.max(0, Math.cos((phase - i) * 2 * Math.PI / count)) ** 4;
        item.medalGroup.position.lerpVectors(item.rest, item.focus, eased);
        item.medalGroup.scale.setScalar(0.94 * eased * (1 + 0.16 * pulse));
        item.bezelMat.emissiveIntensity = 0.26 + pulse * 0.65;
        item.medalGroup.lookAt(camera.position);
      }
    });
    return group;
  }

  // 2. WORK EXPERIENCE — SILK-SMOOTH LIQUID-LACQUER 3D NETEASE GAMES FLAME LOGO (ZERO JAGGIES!)
  function buildNetEaseLogoSculpture() {
    const group = new THREE.Group();
    const logoPivot = new THREE.Group();

    // Iridescent Liquid-Ruby Lacquer Glass-Metal Finish (zero z-fighting, liquid-smooth!)
    const liquidCrimsonMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6161e,
      metalness: 0.34,
      roughness: 0.07,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      iridescence: 0.52,
      iridescenceIOR: 1.48,
      iridescenceThicknessRange: [120, 380],
      emissive: 0x8f0b12,
      emissiveIntensity: 0.28,
      envMapIntensity: 1.25,
    });

    if (neteasePaths.length > 0) {
      const logoMeshes = new THREE.Group();
      let cachedGeos = window.__ELECMARK_NE_GEOS_V3__;
      if (!cachedGeos || !cachedGeos.length) {
        const extrudeSettings = {
          depth: 0.28,
          bevelEnabled: true,
          bevelThickness: 0.075,
          bevelSize: 0.042,
          bevelSegments: 5,
          curveSegments: 8,
        };
        cachedGeos = [];
        neteasePaths.forEach((item) => {
          if (!item.outer || item.outer.length < 4) return;
          const vecs = item.outer.map((pt) => new THREE.Vector2(pt[0], pt[1]));
          const shape = new THREE.Shape();
          shape.moveTo(vecs[0].x, vecs[0].y);
          shape.splineThru([...vecs.slice(1), vecs[0]]);

          if (item.holes && item.holes.length) {
            item.holes.forEach((hl) => {
              if (hl.length < 4) return;
              const hVecs = hl.map((pt) => new THREE.Vector2(pt[0], pt[1]));
              const holePath = new THREE.Path();
              holePath.moveTo(hVecs[0].x, hVecs[0].y);
              holePath.splineThru([...hVecs.slice(1), hVecs[0]]);
              shape.holes.push(holePath);
            });
          }

          const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
          geo.translate(0, 0, -extrudeSettings.depth / 2);
          geo.computeVertexNormals();
          geo.userData.keepAlive = true;
          cachedGeos.push(geo);
        });
        window.__ELECMARK_NE_GEOS_V3__ = cachedGeos;
      }
      cachedGeos.forEach((geo) => {
        logoMeshes.add(new THREE.Mesh(geo, liquidCrimsonMat));
      });

      logoMeshes.scale.setScalar(1.06);
      logoPivot.add(logoMeshes);
    } else {
      const tex = loadTrackedTexture("/about/assets/netease-logo.png", 1.0);
      tex.colorSpace = THREE.SRGBColorSpace;
      logoPivot.add(
        new THREE.Mesh(
          new THREE.PlaneGeometry(3.1, 2.4),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
        )
      );
    }

    group.add(logoPivot);

    // NetEase game tiles and color-matched trails
    function makeRoundedSquare(size, r) {
      const h = size / 2;
      const s = new THREE.Shape();
      s.moveTo(-h + r, -h);
      s.lineTo(h - r, -h);
      s.quadraticCurveTo(h, -h, h, -h + r);
      s.lineTo(h, h - r);
      s.quadraticCurveTo(h, h, h - r, h);
      s.lineTo(-h + r, h);
      s.quadraticCurveTo(-h, h, -h, h - r);
      s.lineTo(-h, -h + r);
      s.quadraticCurveTo(-h, -h, -h + r, -h);
      return s;
    }

    const tileFrameGeo = new THREE.ExtrudeGeometry(makeRoundedSquare(0.62, 0.14), {
      depth: 0.055,
      bevelEnabled: true,
      bevelThickness: 0.024,
      bevelSize: 0.022,
      bevelSegments: 5,
      curveSegments: 14,
    });
    tileFrameGeo.translate(0, 0, -0.0275);

    const innerSize = 0.56;
    const innerHalf = innerSize / 2;
    const tileFaceGeo = new THREE.ShapeGeometry(makeRoundedSquare(innerSize, 0.12), 14);
    const uvAttr = tileFaceGeo.attributes.uv;
    for (let k = 0; k < uvAttr.count; k++) {
      uvAttr.setXY(k, (uvAttr.getX(k) + innerHalf) / innerSize, (uvAttr.getY(k) + innerHalf) / innerSize);
    }
    uvAttr.needsUpdate = true;

    // Only add the corner mark to artwork that ships without one.
    const mark = loadTrackedTextureAsync("/about/assets/game-onmyoji.webp", 0.6);
    function cardTexture(card) {
      if (!card.needsMark) return loadTrackedTexture(card.img, 1.0);
      const texture = new THREE.Texture();
      const composePromise = Promise.all([loadTrackedTextureAsync(card.img, 1.0), mark]).then(([icon, logo]) => {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 256;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(icon.image, 0, 0, 256, 256);
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.moveTo(180, 256);
        ctx.lineTo(180, 207);
        ctx.quadraticCurveTo(180, 188, 200, 188);
        ctx.lineTo(232, 188);
        ctx.quadraticCurveTo(252, 188, 256, 172);
        ctx.lineTo(256, 256);
        ctx.fill();
        ctx.clip();
        // Reuse the square app badge, including its white margin, at the original scale.
        ctx.drawImage(logo.image, 183, 191, 59, 57, 183, 191, 59, 57);
        texture.image = canvas;
        texture.needsUpdate = true;
        icon.dispose();
      }).catch(() => {
        sharedTexLoader.load(card.img, original => {
          texture.image = original.image;
          texture.needsUpdate = true;
        });
      });
      pendingAssets.push(composePromise);
      return texture;
    }

    const gameCards = [
      {
        img: "/about/assets/game-marvel-rivals.webp",
        headColor: 0xfacc15,
        tailColor: 0x3b5bdb,
        bezelEmissive: 0x854d0e,
      },
      {
        img: "/about/assets/game-onmyoji.webp",
        headColor: 0xff6b95,
        tailColor: 0xdc2626,
        bezelEmissive: 0x9f1239,
      },
      {
        img: "/about/assets/game-sea-of-remnants.webp",
        headColor: 0xf43f8e,
        tailColor: 0x9333ea,
        bezelEmissive: 0x701a75,
      },
      {
        img: "/about/assets/game-eggy-party.webp?v=classic",
        needsMark: true,
        headColor: 0xfde047,
        tailColor: 0x38bdf8,
        bezelEmissive: 0x0369a1,
      },
      {
        img: "/about/assets/game-where-winds-meet.webp",
        headColor: 0xeab354,
        tailColor: 0xdc2626,
        bezelEmissive: 0x78350f,
      },
      { img: "/about/assets/game-fantasy.webp", headColor: 0xffdb27, tailColor: 0xdb2119, bezelEmissive: 0x991b1b },
      { img: "/about/assets/game-odyssey.webp", needsMark: true, headColor: 0xffb52b, tailColor: 0x1774dd, bezelEmissive: 0x92400e },
      { img: "/about/assets/game-identity.webp", headColor: 0xa5cede, tailColor: 0x816a58, bezelEmissive: 0x365165 },
      { img: "/about/assets/game-knives.webp", headColor: 0xffd69d, tailColor: 0xc84231, bezelEmissive: 0xb45309 },
      { img: "/about/assets/game-lifeafter.webp", headColor: 0xcbd5e1, tailColor: 0x64748b, bezelEmissive: 0x334155 },
    ];

    // Steeply tilted single Ferris-Wheel plane angled along the crimson flame wing sweep
    const ferrisTilt = new THREE.Group();
    ferrisTilt.rotation.set(1.04, 0.32, -0.34);
    const ferrisSpin = new THREE.Group();
    ferrisTilt.add(ferrisSpin);
    group.add(ferrisTilt);

    const baseFerrisR = 1.88;
    const ferrisRimMat = new THREE.MeshBasicMaterial({
      color: 0xf87171,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ferrisRim = new THREE.Mesh(new THREE.RingGeometry(0.988, 1.012, 80), ferrisRimMat);
    ferrisRim.rotation.x = Math.PI / 2;
    ferrisTilt.add(ferrisRim);

    const ferrisItems = gameCards.map((cfg, idx) => {
      const slotAngle = (idx / gameCards.length) * Math.PI * 2;
      const slotGroup = new THREE.Group();
      slotGroup.rotation.y = slotAngle;

      // Flowing color-matched comet ribbon streaming smoothly behind each wheel gondola
      const comet = makeCircularCometRibbon(baseFerrisR, 1, cfg.headColor, cfg.tailColor, 1.6 * Math.PI / gameCards.length, 0.07, 0.90);
      slotGroup.add(comet);

      const tex = cardTexture(cfg);
      tex.colorSpace = THREE.SRGBColorSpace;
      const tileGroup = new THREE.Group();
      const tileTilt = new THREE.Group();
      const bezelMat = makeLiquidMetalMat(0xfdf2eb, cfg.bezelEmissive, 0.24, 0.74);
      const faceMat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.14,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });
      const frameMesh = new THREE.Mesh(tileFrameGeo, bezelMat);
      const frontFace = new THREE.Mesh(tileFaceGeo, faceMat);
      frontFace.position.z = 0.054;
      const backFace = new THREE.Mesh(tileFaceGeo, faceMat);
      backFace.rotation.y = Math.PI;
      backFace.position.z = -0.054;
      tileTilt.add(frameMesh, frontFace, backFace);
      tileGroup.add(tileTilt);
      tileGroup.position.set(baseFerrisR, 0, 0);

      slotGroup.add(tileGroup);
      ferrisSpin.add(slotGroup);
      return { slotGroup, comet, tileGroup, tileTilt, bezelMat, slotAngle, idx };
    });

    group.add(createGlowSprite("#ef4444", 6.6, 0.68));

    const _ferrisLocal = new THREE.Vector3();
    let neteaseReveal = 0;
    let ferrisAngle = 0.4;
    animators.push((t, motionDt, rawDt) => {
      const targetRev = getRevealTarget("netease");
      const k = reduceMotion.matches ? 1 : 1 - Math.exp(-(targetRev > neteaseReveal ? 6.5 : 8.2) * (rawDt || 0.016));
      neteaseReveal += (targetRev - neteaseReveal) * k;
      const revSmooth = smoothstep01(neteaseReveal);

      const swayAmp = 1 - revSmooth * 0.42;
      logoPivot.rotation.y = Math.sin(t * 0.65) * 0.40 * swayAmp;
      logoPivot.rotation.x = Math.sin(t * 0.45) * 0.07 * swayAmp;

      if (neteaseReveal <= 0.02) {
        ferrisTilt.visible = false;
        return;
      }
      ferrisTilt.visible = true;
      ferrisAngle += motionDt * 0.48;
      ferrisSpin.rotation.y = ferrisAngle;

      const curR = THREE.MathUtils.lerp(0.65, baseFerrisR, easeOutBack(revSmooth));
      const rScale = Math.max(0.01, curR / baseFerrisR);
      ferrisRim.scale.setScalar(curR);
      ferrisRimMat.opacity = 0.24 * revSmooth;

      for (const item of ferrisItems) {
        item.comet.scale.setScalar(rScale);
        item.tileGroup.position.set(curR, 0, 0);

        // Compute true frontness in group space (after ferrisSpin + ferrisTilt) so front-most tile gently enlarges & glows!
        const a = ferrisAngle + item.slotAngle;
        _ferrisLocal.set(curR * Math.cos(a), 0, -curR * Math.sin(a)).applyEuler(ferrisTilt.rotation);
        const frontNorm = THREE.MathUtils.clamp((_ferrisLocal.z + curR * 0.5) / (curR * 1.45), 0, 1);
        const frontHighlight = Math.pow(frontNorm, 2.4);

        const baseSc = Math.max(0.001, revSmooth * 0.82);
        item.tileGroup.scale.setScalar(baseSc * (0.86 + frontHighlight * 0.36));
        item.bezelMat.emissiveIntensity = 0.20 + frontHighlight * 0.56;
        item.tileGroup.lookAt(camera.position);
        item.tileTilt.rotation.z = Math.sin(t * 1.2 + item.idx) * 0.04;
      }
    });
    return group;
  }

  // 3. PROJECT GALAXY CLUSTER — 6 Miniature Liquid-Glass Project Artifacts Clustered Together
  function buildProjectGalaxyCluster() {
    const group = new THREE.Group();
    const clusterPivot = new THREE.Group();

    const miniOffsets = [
      [1.24, 0.54, 0.35],
      [-1.2, 0.66, 0.45],
      [0.12, 1.14, -0.78],
      [-0.96, -0.68, -0.66],
      [1.06, -0.58, -0.58],
      [0.05, -0.32, 1.26],
    ];

    const linePts = [];
    PROJECTS_DATA.forEach((p, idx) => {
      const mini = buildProjectArtifact(p.id, true);
      mini.scale.setScalar(0.36);
      const pos = miniOffsets[idx];
      mini.position.set(pos[0], pos[1], pos[2]);
      clusterPivot.add(mini);

      const next1 = miniOffsets[(idx + 1) % miniOffsets.length];
      const next2 = miniOffsets[(idx + 2) % miniOffsets.length];
      linePts.push(new THREE.Vector3(...pos), new THREE.Vector3(...next1));
      linePts.push(new THREE.Vector3(...pos), new THREE.Vector3(...next2));
    });

    const links = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(linePts),
      new THREE.LineBasicMaterial({ color: 0xc4b5fd, transparent: true, opacity: 0.36 })
    );
    clusterPivot.add(links);

    group.add(clusterPivot);
    group.add(createGlowSprite("#8b5cf6", 6.2, 0.52));

    animators.push((t) => {
      clusterPivot.rotation.y = t * 0.32;
      clusterPivot.rotation.x = Math.sin(t * 0.4) * 0.12;
    });
    return group;
  }

  // 4. SKILLS CORE — Photorealistic Brushed-Nickel Metallic CPU Core + Gyroscope Rings
  function buildSkillsCoreArtifact() {
    const group = new THREE.Group();
    const cpuPivot = new THREE.Group();
    group.add(cpuPivot);

    function makeRoundedRectShape(w, h, r, notchR = 0, scallop = false) {
      const s = new THREE.Shape();
      const hw = w / 2, hh = h / 2;
      if (!scallop) {
        s.moveTo(-hw + r, -hh);
        s.lineTo(hw - r, -hh);
        s.quadraticCurveTo(hw, -hh, hw, -hh + r);
        if (notchR > 0) {
          s.lineTo(hw, -notchR - 0.12);
          s.absarc(hw, -0.12, notchR, -Math.PI / 2, Math.PI / 2, true);
        }
        s.lineTo(hw, hh - r);
        s.quadraticCurveTo(hw, hh, hw - r, hh);
        s.lineTo(-hw + r, hh);
        s.quadraticCurveTo(-hw, hh, -hw, hh - r);
        if (notchR > 0) {
          s.lineTo(-hw, -0.12 + notchR);
          s.absarc(-hw, -0.12, notchR, Math.PI / 2, -Math.PI / 2, true);
        }
        s.lineTo(-hw, -hh + r);
        s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      } else {
        // AM5-inspired precision scalloped IHS silhouette with 8 perimeter capacitor cutouts
        const cutW = w * 0.21;
        const cutD = w * 0.075;
        const gap = w * 0.14;
        s.moveTo(-hw + r, -hh);
        s.lineTo(-gap - cutW, -hh);
        s.lineTo(-gap - cutW + 0.025, -hh + cutD);
        s.lineTo(-gap - 0.025, -hh + cutD);
        s.lineTo(-gap, -hh);
        s.lineTo(gap, -hh);
        s.lineTo(gap + 0.025, -hh + cutD);
        s.lineTo(gap + cutW - 0.025, -hh + cutD);
        s.lineTo(gap + cutW, -hh);
        s.lineTo(hw - r, -hh);
        s.quadraticCurveTo(hw, -hh, hw, -hh + r);
        s.lineTo(hw, -gap - cutW);
        s.lineTo(hw - cutD, -gap - cutW + 0.025);
        s.lineTo(hw - cutD, -gap - 0.025);
        s.lineTo(hw, -gap);
        s.lineTo(hw, gap);
        s.lineTo(hw - cutD, gap + 0.025);
        s.lineTo(hw - cutD, gap + cutW - 0.025);
        s.lineTo(hw, gap + cutW);
        s.lineTo(hw, hh - r);
        s.quadraticCurveTo(hw, hh, hw - r, hh);
        s.lineTo(gap + cutW, hh);
        s.lineTo(gap + cutW - 0.025, hh - cutD);
        s.lineTo(gap + 0.025, hh - cutD);
        s.lineTo(gap, hh);
        s.lineTo(-gap, hh);
        s.lineTo(-gap - 0.025, hh - cutD);
        s.lineTo(-gap - cutW + 0.025, hh - cutD);
        s.lineTo(-gap - cutW, hh);
        s.lineTo(-hw + r, hh);
        s.quadraticCurveTo(-hw, hh, -hw, hh - r);
        s.lineTo(-hw, gap + cutW);
        s.lineTo(-hw + cutD, gap + cutW - 0.025);
        s.lineTo(-hw + cutD, gap + 0.025);
        s.lineTo(-hw, gap);
        s.lineTo(-hw, -gap);
        s.lineTo(-hw + cutD, -gap - 0.025);
        s.lineTo(-hw + cutD, -gap - cutW + 0.025);
        s.lineTo(-hw, -gap - cutW);
        s.lineTo(-hw, -hh + r);
        s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
      }
      return s;
    }

    function normalizePlanarUVs(geo, size) {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) / size + 0.5, pos.getY(i) / size + 0.5);
      }
      uv.needsUpdate = true;
      return geo;
    }

    // --- Procedural 1024x1024 Brushed Nickel-Titanium IHS Textures (Color + Roughness + Bump) ---
    function createBrushedIHSTextures() {
      const S = 1024;
      const cCol = document.createElement("canvas");
      const cRgh = document.createElement("canvas");
      const cBmp = document.createElement("canvas");
      cCol.width = cCol.height = cRgh.width = cRgh.height = cBmp.width = cBmp.height = S;
      const gCol = cCol.getContext("2d");
      const gRgh = cRgh.getContext("2d");
      const gBmp = cBmp.getContext("2d");

      // Bright machined brushed nickel-silver metallic base gradient
      const bg = gCol.createLinearGradient(0, 0, S, S);
      bg.addColorStop(0, "#f6f9fd");
      bg.addColorStop(0.28, "#dde5f0");
      bg.addColorStop(0.52, "#ffffff");
      bg.addColorStop(0.76, "#cfd9e6");
      bg.addColorStop(1, "#edf2f9");
      gCol.fillStyle = bg;
      gCol.fillRect(0, 0, S, S);

      gRgh.fillStyle = "rgb(72,72,72)";
      gRgh.fillRect(0, 0, S, S);
      gBmp.fillStyle = "rgb(128,128,128)";
      gBmp.fillRect(0, 0, S, S);

      // Fine anisotropic horizontal brushed-steel micro-grooves
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
      for (let y = 0; y < S; y++) {
        const v = rand();
        const a = 0.05 + v * 0.10;
        gCol.fillStyle = v > 0.45 ? `rgba(255,255,255,${a})` : `rgba(110,124,144,${a * 0.85})`;
        gCol.fillRect(0, y, S, 1);

        const rv = Math.round(52 + v * 42);
        gRgh.fillStyle = `rgb(${rv},${rv},${rv})`;
        gRgh.fillRect(0, y, S, 1);

        const bv = Math.round(112 + v * 32);
        gBmp.fillStyle = `rgb(${bv},${bv},${bv})`;
        gBmp.fillRect(0, y, S, 1);
      }
      // Subtle machined specular sheen diagonal highlight band
      const sheen = gCol.createLinearGradient(0, 0, S, S);
      sheen.addColorStop(0.0, "rgba(255,255,255,0)");
      sheen.addColorStop(0.42, "rgba(255,255,255,0.22)");
      sheen.addColorStop(0.50, "rgba(255,255,255,0.42)");
      sheen.addColorStop(0.58, "rgba(255,255,255,0.16)");
      sheen.addColorStop(1.0, "rgba(255,255,255,0)");
      gCol.fillStyle = sheen;
      gCol.fillRect(0, 0, S, S);
      // Micro scratch highlights
      for (let i = 0; i < 420; i++) {
        const x = rand() * S, y = rand() * S, len = 40 + rand() * 260;
        gCol.fillStyle = rand() > 0.35 ? "rgba(255,255,255,0.2)" : "rgba(115,128,148,0.12)";
        gCol.fillRect(x, y, len, 1);
      }

      // Precision CNC machined border groove
      const pad = 74;
      gCol.strokeStyle = "rgba(62,74,92,0.42)";
      gCol.lineWidth = 4;
      gCol.strokeRect(pad, pad, S - pad * 2, S - pad * 2);
      gBmp.strokeStyle = "rgb(70,70,70)";
      gBmp.lineWidth = 5;
      gBmp.strokeRect(pad, pad, S - pad * 2, S - pad * 2);

      // Corner precision alignment ticks + pin-1 gold triangle on lid
      gCol.fillStyle = "#e6b84c";
      gCol.beginPath();
      gCol.moveTo(106, S - 106);
      gCol.lineTo(156, S - 106);
      gCol.lineTo(106, S - 156);
      gCol.closePath();
      gCol.fill();

      // Laser-etched hardware typography (darker satin etch on brushed nickel)
      function drawEtch(ctx, color) {
        ctx.save();
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "800 54px 'Segoe UI', Arial, sans-serif";
        ctx.fillText("ELECMARK", S / 2, 185);
        ctx.font = "600 28px Consolas, monospace";
        ctx.fillText("SKILL CORE  //  ULTRA-X", S / 2, 248);

        ctx.font = "700 27px Consolas, monospace";
        ctx.fillText("UE5 · C++ · GAS · AI", S / 2, S - 232);
        ctx.font = "500 22px Consolas, monospace";
        ctx.fillText("2026  ·  DESIGN & ENGINEERING  ·  64-BIT", S / 2, S - 178);

        // Micro laser-etched geometric corner brackets around center die bay
        const b0 = 326, b1 = S - 326, bl = 34;
        ctx.lineWidth = 4;
        [[b0, b0, 1, 1], [b1, b0, -1, 1], [b0, b1, 1, -1], [b1, b1, -1, -1]].forEach(([x, y, dx, dy]) => {
          ctx.beginPath();
          ctx.moveTo(x + dx * bl, y);
          ctx.lineTo(x, y);
          ctx.lineTo(x, y + dy * bl);
          ctx.stroke();
        });
        ctx.restore();
      }
      drawEtch(gCol, "rgba(46, 56, 72, 0.72)");
      drawEtch(gRgh, "rgb(148, 148, 148)");
      drawEtch(gBmp, "rgb(78, 78, 78)");

      const map = new THREE.CanvasTexture(cCol);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const roughnessMap = new THREE.CanvasTexture(cRgh);
      roughnessMap.anisotropy = 8;
      const bumpMap = new THREE.CanvasTexture(cBmp);
      bumpMap.anisotropy = 8;
      return { map, roughnessMap, bumpMap };
    }

    // --- Procedural Emerald-Teal PCB Top Texture (Micro-Traces & Silkscreen) ---
    function createPCBTopTexture() {
      const S = 1024;
      const c = document.createElement("canvas");
      c.width = c.height = S;
      const g = c.getContext("2d");

      const grad = g.createRadialGradient(S / 2, S / 2, 80, S / 2, S / 2, S * 0.75);
      grad.addColorStop(0, "#126b55");
      grad.addColorStop(0.6, "#0d5242");
      grad.addColorStop(1, "#08382d");
      g.fillStyle = grad;
      g.fillRect(0, 0, S, S);

      // Subtle fiberglass weave grid
      g.strokeStyle = "rgba(110, 231, 183, 0.08)";
      g.lineWidth = 1;
      for (let i = 0; i < S; i += 8) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke();
      }

      // Radiating copper/gold micro-traces around substrate edge
      g.strokeStyle = "rgba(234, 198, 92, 0.56)";
      g.lineWidth = 2.6;
      for (let side = 0; side < 4; side++) {
        g.save();
        g.translate(S / 2, S / 2);
        g.rotate((side * Math.PI) / 2);
        for (let k = -13; k <= 13; k++) {
          const x0 = k * 28;
          g.beginPath();
          g.moveTo(x0, -340);
          g.lineTo(x0, -412);
          g.lineTo(x0 + (k >= 0 ? 18 : -18), -434);
          g.lineTo(x0 + (k >= 0 ? 18 : -18), -478);
          g.stroke();
          // Gold micro-via
          g.fillStyle = "#e5b84b";
          g.beginPath();
          g.arc(x0 + (k >= 0 ? 18 : -18), -478, 4.2, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
      }

      // Gold pin-1 corner triangle on PCB
      g.fillStyle = "#f5c542";
      g.beginPath();
      g.moveTo(26, S - 26);
      g.lineTo(108, S - 26);
      g.lineTo(26, S - 108);
      g.closePath();
      g.fill();

      // Corner metallic fiducial rings
      [[54, 54], [S - 54, 54], [S - 54, S - 54]].forEach(([x, y]) => {
        g.strokeStyle = "#eab308";
        g.lineWidth = 4;
        g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.stroke();
        g.fillStyle = "#facc15";
        g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill();
      });

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    }

    // --- Procedural Gold LGA Contact Pad Underside Texture ---
    function createLGAGoldTexture() {
      const S = 1024;
      const c = document.createElement("canvas");
      const b = document.createElement("canvas");
      c.width = c.height = b.width = b.height = S;
      const g = c.getContext("2d");
      const gb = b.getContext("2d");

      g.fillStyle = "#072d25";
      g.fillRect(0, 0, S, S);
      gb.fillStyle = "rgb(40,40,40)";
      gb.fillRect(0, 0, S, S);

      const cols = 30;
      const margin = 52;
      const step = (S - margin * 2) / cols;
      for (let r = 0; r < cols; r++) {
        for (let col = 0; col < cols; col++) {
          // Leave central capacitor courtyard open
          if (r >= 9 && r < 21 && col >= 9 && col < 21) continue;
          // Leave pin-1 corner chamfer open
          if (r >= cols - 2 && col < 2) continue;
          const x = margin + col * step + step * 0.16;
          const y = margin + r * step + step * 0.16;
          const w = step * 0.68;
          g.fillStyle = (r + col) % 3 === 0 ? "#ffd966" : "#eab83f";
          g.fillRect(x, y, w, w);
          gb.fillStyle = "rgb(235,235,235)";
          gb.fillRect(x, y, w, w);
        }
      }
      // Central SMD courtyard gold traces
      g.strokeStyle = "rgba(245, 197, 66, 0.55)";
      g.lineWidth = 3;
      g.strokeRect(margin + 9 * step, margin + 9 * step, 12 * step, 12 * step);

      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 8;
      const bumpMap = new THREE.CanvasTexture(b);
      bumpMap.anisotropy = 8;
      return { map, bumpMap };
    }

    // --- Procedural Iridescent Silicon Die Micro-Architecture Texture ---
    function createSiliconDieTexture() {
      const S = 512;
      const c = document.createElement("canvas");
      c.width = c.height = S;
      const g = c.getContext("2d");
      const grad = g.createLinearGradient(0, 0, S, S);
      grad.addColorStop(0, "#0b1a2a");
      grad.addColorStop(0.5, "#112b3c");
      grad.addColorStop(1, "#0a1f28");
      g.fillStyle = grad;
      g.fillRect(0, 0, S, S);

      // Multi-core compute cluster grid (L2/L3 cache + ALU banks)
      const pad = 28, gap = 14, cols = 4, rows = 4;
      const cw = (S - pad * 2 - gap * (cols - 1)) / cols;
      const ch = (S - pad * 2 - gap * (rows - 1)) / rows;
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const x = pad + col * (cw + gap);
          const y = pad + r * (ch + gap);
          g.fillStyle = (r === 1 || r === 2) && (col === 1 || col === 2)
            ? "rgba(52, 211, 153, 0.24)"
            : "rgba(56, 189, 248, 0.16)";
          g.fillRect(x, y, cw, ch);
          g.strokeStyle = "rgba(110, 231, 183, 0.58)";
          g.lineWidth = 1.6;
          g.strokeRect(x, y, cw, ch);
          // Micro logic sub-lines
          g.strokeStyle = "rgba(167, 243, 208, 0.28)";
          g.lineWidth = 1;
          for (let l = 1; l < 5; l++) {
            const ly = y + (ch * l) / 5;
            g.beginPath(); g.moveTo(x + 4, ly); g.lineTo(x + cw - 4, ly); g.stroke();
          }
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      return tex;
    }

    const pcbSize = 1.50;
    const pcbDepth = 0.10;
    const pcbTopTex = createPCBTopTexture();
    const lgaTex = createLGAGoldTexture();
    const ihsTex = createBrushedIHSTextures();
    const dieTex = createSiliconDieTexture();

    // 1) Multi-layer Beveled Emerald PCB Substrate
    const pcbShape = makeRoundedRectShape(pcbSize, pcbSize, 0.08, 0.048, false);
    const pcbGeo = normalizePlanarUVs(
      new THREE.ExtrudeGeometry(pcbShape, {
        depth: pcbDepth,
        bevelEnabled: true,
        bevelThickness: 0.016,
        bevelSize: 0.016,
        bevelSegments: 3,
      }),
      pcbSize + 0.032
    );
    pcbGeo.translate(0, 0, -pcbDepth / 2);

    const pcbEdgeMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b3d33,
      roughness: 0.34,
      metalness: 0.25,
      clearcoat: 0.65,
      clearcoatRoughness: 0.22,
    });
    const pcbTopMat = new THREE.MeshPhysicalMaterial({
      map: pcbTopTex,
      roughness: 0.28,
      metalness: 0.38,
      clearcoat: 0.85,
      clearcoatRoughness: 0.15,
      envMapIntensity: 1.4,
    });
    const pcbMesh = new THREE.Mesh(pcbGeo, [pcbTopMat, pcbEdgeMat]);
    cpuPivot.add(pcbMesh);

    // Subtle thin copper/gold inner PCB trace layer visible on the side edge
    const copperSeam = new THREE.Mesh(
      new THREE.BoxGeometry(pcbSize + 0.024, pcbSize + 0.024, 0.016),
      new THREE.MeshStandardMaterial({ color: 0xd99b43, metalness: 0.94, roughness: 0.24 })
    );
    cpuPivot.add(copperSeam);

    // 2) Underside 24K Gold LGA Contact Array Plate
    const lgaPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(pcbSize - 0.05, pcbSize - 0.05),
      new THREE.MeshPhysicalMaterial({
        map: lgaTex.map,
        bumpMap: lgaTex.bumpMap,
        bumpScale: 0.014,
        metalness: 0.96,
        roughness: 0.18,
        clearcoat: 0.3,
        envMapIntensity: 1.85,
      })
    );
    lgaPlate.rotation.y = Math.PI;
    lgaPlate.position.z = -pcbDepth / 2 - 0.018;
    cpuPivot.add(lgaPlate);

    // 3) Thermal Epoxy Seal Gasket between PCB and IHS
    const gasketShape = makeRoundedRectShape(1.26, 1.26, 0.09, 0, true);
    const gasketGeo = new THREE.ExtrudeGeometry(gasketShape, {
      depth: 0.022,
      bevelEnabled: false,
    });
    const gasketMesh = new THREE.Mesh(
      gasketGeo,
      new THREE.MeshStandardMaterial({ color: 0x161c26, roughness: 0.65, metalness: 0.3 })
    );
    gasketMesh.position.z = pcbDepth / 2 + 0.012;
    cpuPivot.add(gasketMesh);

    // 4) Sculpted Brushed Nickel-Titanium IHS Base Flange (AM5 Scalloped Profile)
    const brushedMetalMat = new THREE.MeshPhysicalMaterial({
      map: ihsTex.map,
      roughnessMap: ihsTex.roughnessMap,
      bumpMap: ihsTex.bumpMap,
      bumpScale: 0.008,
      color: 0xf4f8ff,
      metalness: 0.78,
      roughness: 0.28,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
      envMapIntensity: 2.35,
    });
    const brushedFlangeMat = new THREE.MeshPhysicalMaterial({
      color: 0xcbd5e1,
      metalness: 0.84,
      roughness: 0.24,
      clearcoat: 0.5,
      clearcoatRoughness: 0.12,
      envMapIntensity: 2.2,
    });
    const polishedChromeMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0.94,
      roughness: 0.09,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 2.5,
    });
    const goldPinMat = new THREE.MeshPhysicalMaterial({
      color: 0xffd15c,
      metalness: 0.92,
      roughness: 0.16,
      clearcoat: 0.4,
      envMapIntensity: 2.3,
    });

    const ihsBaseShape = makeRoundedRectShape(1.24, 1.24, 0.09, 0, true);
    const ihsBaseGeo = normalizePlanarUVs(
      new THREE.ExtrudeGeometry(ihsBaseShape, {
        depth: 0.056,
        bevelEnabled: true,
        bevelThickness: 0.018,
        bevelSize: 0.018,
        bevelSegments: 4,
      }),
      1.28
    );
    const ihsBaseMesh = new THREE.Mesh(ihsBaseGeo, [brushedFlangeMat, polishedChromeMat]);
    ihsBaseMesh.position.z = pcbDepth / 2 + 0.032;
    cpuPivot.add(ihsBaseMesh);

    // 5) Stepped Machined IHS Crown Plate with Mirror-Polished Chamfer
    const ihsCrownShape = makeRoundedRectShape(1.04, 1.04, 0.08, 0, false);
    const ihsCrownGeo = normalizePlanarUVs(
      new THREE.ExtrudeGeometry(ihsCrownShape, {
        depth: 0.052,
        bevelEnabled: true,
        bevelThickness: 0.026,
        bevelSize: 0.028,
        bevelSegments: 5,
      }),
      1.10
    );
    const ihsCrownMesh = new THREE.Mesh(ihsCrownGeo, [brushedMetalMat, polishedChromeMat]);
    ihsCrownMesh.position.z = pcbDepth / 2 + 0.096;
    cpuPivot.add(ihsCrownMesh);

    // 6) Recessed Precision Chrome Bezel + Iridescent Silicon Micro-Die Core Window
    const dieZ = pcbDepth / 2 + 0.174;
    const dieBezel = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.42, 0.02),
      polishedChromeMat
    );
    dieBezel.position.z = dieZ - 0.004;
    cpuPivot.add(dieBezel);

    const siliconDie = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.36, 0.018),
      new THREE.MeshPhysicalMaterial({
        map: dieTex,
        emissive: 0x34d399,
        emissiveMap: dieTex,
        emissiveIntensity: 0.72,
        metalness: 0.92,
        roughness: 0.08,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        iridescence: 1.0,
        iridescenceIOR: 1.65,
        iridescenceThicknessRange: [180, 520],
        envMapIntensity: 2.1,
      })
    );
    siliconDie.position.z = dieZ + 0.004;
    cpuPivot.add(siliconDie);

    // 7) 3D Ceramic SMD Decoupling Capacitors in the 8 Scalloped Cutouts (like Ryzen AM5!)
    const smdBodyGeo = new THREE.BoxGeometry(0.042, 0.024, 0.028);
    const smdCapGeo = new THREE.BoxGeometry(0.012, 0.025, 0.030);
    const smdBodyMat = new THREE.MeshStandardMaterial({ color: 0xb6864c, roughness: 0.36, metalness: 0.22 });
    const smdSolderMat = new THREE.MeshStandardMaterial({ color: 0xe6edf6, roughness: 0.14, metalness: 0.96 });

    const smdSlots = [];
    const slotOffsets = [-0.295, -0.235, 0.235, 0.295];
    const edgePos = 0.625;
    slotOffsets.forEach((o) => {
      smdSlots.push([o, edgePos, 0], [o, -edgePos, 0], [edgePos, o, Math.PI / 2], [-edgePos, o, Math.PI / 2]);
    });
    const smdZ = pcbDepth / 2 + 0.03;
    smdSlots.forEach(([x, y, rot]) => {
      const cap = new THREE.Group();
      const body = new THREE.Mesh(smdBodyGeo, smdBodyMat);
      const endL = new THREE.Mesh(smdCapGeo, smdSolderMat);
      const endR = new THREE.Mesh(smdCapGeo, smdSolderMat);
      endL.position.x = -0.02;
      endR.position.x = 0.02;
      cap.add(body, endL, endR);
      cap.position.set(x, y, smdZ);
      cap.rotation.z = rot;
      cpuPivot.add(cap);
    });

    // 8) Gleaming Gold Perimeter Contact Pins around PCB Edge
    const pinGeo = new THREE.BoxGeometry(0.03, 0.055, 0.022);
    const pinCount = 12;
    const pinSpan = 1.18;
    const pinInst = new THREE.InstancedMesh(pinGeo, goldPinMat, pinCount * 4);
    const dummy = new THREE.Object3D();
    let pi = 0;
    for (let side = 0; side < 4; side++) {
      for (let k = 0; k < pinCount; k++) {
        const u = -pinSpan / 2 + (k / (pinCount - 1)) * pinSpan;
        const rEdge = pcbSize / 2 + 0.012;
        if (side === 0) { dummy.position.set(u, rEdge, -pcbDepth / 2 + 0.008); dummy.rotation.set(0, 0, 0); }
        else if (side === 1) { dummy.position.set(u, -rEdge, -pcbDepth / 2 + 0.008); dummy.rotation.set(0, 0, 0); }
        else if (side === 2) { dummy.position.set(rEdge, u, -pcbDepth / 2 + 0.008); dummy.rotation.set(0, 0, Math.PI / 2); }
        else { dummy.position.set(-rEdge, u, -pcbDepth / 2 + 0.008); dummy.rotation.set(0, 0, Math.PI / 2); }
        dummy.updateMatrix();
        pinInst.setMatrixAt(pi++, dummy.matrix);
      }
    }
    pinInst.instanceMatrix.needsUpdate = true;
    cpuPivot.add(pinInst);

    // 9) Dedicated Local Studio Rim & Key Lights for True Metallic Sheen on Brushed Nickel + Gold
    const cpuKeyLight = new THREE.PointLight(0xffffff, 3.8, 5.2, 1.6);
    cpuKeyLight.position.set(1.35, 1.45, 2.35);
    const cpuFillLight = new THREE.PointLight(0xdbeafe, 2.2, 4.8, 1.6);
    cpuFillLight.position.set(-1.55, -0.75, 2.05);
    const cpuWarmBack = new THREE.PointLight(0xffe7b3, 1.8, 4.5, 1.6);
    cpuWarmBack.position.set(0.5, 0.4, -2.1);
    group.add(cpuKeyLight, cpuFillLight, cpuWarmBack);

    // 10) 8 Orbiting Beveled 3D Glossy Tech-Skill Tiles with Color-Matched Comet Trails (no gyroscope rings!)
    function makeSkillRoundedSquare(size, r) {
      const h = size / 2;
      const s = new THREE.Shape();
      s.moveTo(-h + r, -h);
      s.lineTo(h - r, -h);
      s.quadraticCurveTo(h, -h, h, -h + r);
      s.lineTo(h, h - r);
      s.quadraticCurveTo(h, h, h - r, h);
      s.lineTo(-h + r, h);
      s.quadraticCurveTo(-h, h, -h, h - r);
      s.lineTo(-h, -h + r);
      s.quadraticCurveTo(-h, -h, -h + r, -h);
      return s;
    }

    const skillFrameGeo = new THREE.ExtrudeGeometry(makeSkillRoundedSquare(0.54, 0.12), {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.02,
      bevelSegments: 5,
      curveSegments: 14,
    });
    skillFrameGeo.translate(0, 0, -0.025);

    const sInner = 0.485;
    const sHalf = sInner / 2;
    const skillFaceGeo = new THREE.ShapeGeometry(makeSkillRoundedSquare(sInner, 0.105), 14);
    const sUv = skillFaceGeo.attributes.uv;
    for (let k = 0; k < sUv.count; k++) {
      sUv.setXY(k, (sUv.getX(k) + sHalf) / sInner, (sUv.getY(k) + sHalf) / sInner);
    }
    sUv.needsUpdate = true;

    // 8 Skill Peripheral Tiles — Mode 3: 4-Quadrant PCB Circuit Matrix (non-rotating)
    // Overview: 100% pure metallic CPU (icons hidden inside chip); Hover: traces peek; Focus: 90°/45° PCB beams shoot out!
    const skillCircuitNodes = [
      // Top-Left & Mid-Left: Game Engines (UE5, Unity)
      {
        img: "/about/assets/skill-ue.webp",
        head: 0x7dd3fc, tail: 0x0ea5e9, bezel: 0x334155, phase: 0.1,
        trace: [[-0.36, 0.74, -0.02], [-0.36, 1.14, 0.02], [-0.56, 1.32, 0.08], [-1.36, 1.32, 0.12]],
      },
      {
        img: "/about/assets/skill-unity.webp",
        head: 0xf8fafc, tail: 0x38bdf8, bezel: 0x475569, phase: 0.9,
        trace: [[-0.74, 0.34, -0.02], [-1.14, 0.34, 0.06], [-1.28, 0.44, 0.14], [-1.66, 0.44, 0.18]],
      },
      // Mid-Left & Bottom-Left: Systems & Languages (C++, Python)
      {
        img: "/about/assets/skill-cpp.webp",
        head: 0x60a5fa, tail: 0x1d4ed8, bezel: 0x1e3a8a, phase: 1.7,
        trace: [[-0.74, -0.34, -0.02], [-1.14, -0.34, 0.05], [-1.28, -0.46, 0.12], [-1.66, -0.46, 0.16]],
      },
      {
        img: "/about/assets/skill-python.webp",
        head: 0xffd43b, tail: 0x3776ab, bezel: 0x1e40af, phase: 2.5,
        trace: [[-0.36, -0.74, -0.02], [-0.36, -1.14, 0.02], [-0.56, -1.32, 0.06], [-1.34, -1.32, 0.08]],
      },
      // Top-Right & Mid-Right: 3D & Digital Art (Blender, Photoshop)
      {
        img: "/about/assets/skill-blender.webp",
        head: 0xfb923c, tail: 0x2563eb, bezel: 0x9a3412, phase: 3.3,
        trace: [[0.36, 0.74, -0.02], [0.36, 1.14, 0.02], [0.56, 1.32, 0.08], [1.36, 1.32, 0.12]],
      },
      {
        img: "/about/assets/skill-photoshop.webp",
        head: 0x31a8ff, tail: 0x0284c7, bezel: 0x075985, phase: 4.1,
        trace: [[0.74, 0.34, -0.02], [1.14, 0.34, 0.06], [1.28, 0.44, 0.14], [1.66, 0.44, 0.18]],
      },
      // Mid-Right & Bottom-Right: AI Workflow (GPT, Gemini)
      {
        img: "/about/assets/skill-gpt.webp",
        head: 0x34d399, tail: 0x059669, bezel: 0x065f46, phase: 4.9,
        trace: [[0.74, -0.34, -0.02], [1.14, -0.34, 0.05], [1.28, -0.46, 0.12], [1.66, -0.46, 0.16]],
      },
      {
        img: "/about/assets/skill-gemini.webp",
        head: 0x818cf8, tail: 0xa855f7, bezel: 0x581c87, phase: 5.7,
        trace: [[0.36, -0.74, -0.02], [0.36, -1.14, 0.02], [0.56, -1.32, 0.06], [1.34, -1.32, 0.08]],
      },
    ];

    const pcbMatrixGroup = new THREE.Group();
    group.add(pcbMatrixGroup);

    const viaGeo = new THREE.SphereGeometry(0.042, 12, 10);
    const skillMatrixItems = skillCircuitNodes.map((cfg, idx) => {
      const pts = cfg.trace.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      const curve = createFilletedPath(pts, 0.16);
      const beam = createFlowBeam(curve, 36, 0.021, 0x10b981, cfg.head, 0.92, 5.2);
      pcbMatrixGroup.add(beam);

      // Tiny glowing gold-emerald solder via at the PCB pin exit
      const viaMat = new THREE.MeshBasicMaterial({ color: cfg.head, transparent: true, opacity: 0.9 });
      const via = new THREE.Mesh(viaGeo, viaMat);
      via.position.copy(pts[0]);
      pcbMatrixGroup.add(via);

      const tex = loadTrackedTexture(cfg.img, 0.9);
      tex.colorSpace = THREE.SRGBColorSpace;
      const tileGroup = new THREE.Group();
      const tileTilt = new THREE.Group();
      const bezelMat = makeLiquidMetalMat(0xe2e8f0, cfg.bezel, 0.26, 0.8);
      const faceMat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.14,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });
      const frameMesh = new THREE.Mesh(skillFrameGeo, bezelMat);
      const frontFace = new THREE.Mesh(skillFaceGeo, faceMat);
      frontFace.position.z = 0.048;
      const backFace = new THREE.Mesh(skillFaceGeo, faceMat);
      backFace.rotation.y = Math.PI;
      backFace.position.z = -0.048;
      tileTilt.add(frameMesh, frontFace, backFace);
      tileGroup.add(tileTilt);
      tileGroup.visible = false;
      pcbMatrixGroup.add(tileGroup);

      return {
        beam,
        via,
        viaMat,
        curve,
        tileGroup,
        tileTilt,
        phase: cfg.phase,
        idx,
      };
    });

    group.add(createGlowSprite("#10b981", 5.0, 0.36));

    // Heroic front-facing 3/4 tilt so brushed metal IHS catches studio reflections smoothly
    cpuPivot.rotation.set(-0.22, 0.28, 0.06);

    const _pcbSample = new THREE.Vector3();
    let skillsReveal = 0;
    animators.push((t, _, rawDt) => {
      const targetRev = getRevealTarget("skills");
      const k = reduceMotion.matches ? 1 : 1 - Math.exp(-(targetRev > skillsReveal ? 6.5 : 8.5) * (rawDt || 0.016));
      skillsReveal += (targetRev - skillsReveal) * k;

      // In overview: freer heroic float; in focus: calmer front alignment with the 4-quadrant PCB bus
      const freeAmp = 1 - skillsReveal * 0.62;
      cpuPivot.rotation.y = 0.24 * freeAmp + Math.sin(t * 0.55) * (0.16 + 0.24 * freeAmp);
      cpuPivot.rotation.x = -0.18 * freeAmp + Math.cos(t * 0.42) * (0.07 + 0.10 * freeAmp);
      cpuPivot.rotation.z = Math.sin(t * 0.35) * (0.03 + 0.05 * freeAmp);
      siliconDie.material.emissiveIntensity = 0.62 + skillsReveal * 0.24 + Math.sin(t * 2.4) * 0.18;

      pcbMatrixGroup.visible = skillsReveal > 0.02;
      if (!pcbMatrixGroup.visible) return;
      pcbMatrixGroup.scale.setScalar(smoothstep01(skillsReveal));
      for (let i = 0; i < skillMatrixItems.length; i++) {
        const item = skillMatrixItems[i];
        const stagger = (i % 4) * 0.055;
        const localP = THREE.MathUtils.clamp((skillsReveal - stagger) / (1 - stagger), 0, 1);

        // Pin via pulses subtly even in overview (tiny hardware heartbeat), brighter on focus
        const pinPulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 3.2 + item.phase), 3);
        item.viaMat.opacity = 0.22 * pinPulse + 0.78 * localP;
        item.via.scale.setScalar(0.55 + 0.55 * localP + 0.18 * pinPulse);

        // Circuit trace shoots outward along PCB path
        const beamP = smoothstep01(localP);
        item.beam.userData.uniforms.uReveal.value = beamP;
        item.beam.visible = beamP > 0.01;

        if (localP <= 0.03) {
          item.tileGroup.visible = false;
        } else {
          item.tileGroup.visible = true;
          const travelU = Math.min(1, 0.15 + beamP * 0.85);
          item.curve.getPoint(travelU, _pcbSample);
          const bob = Math.sin(t * 1.7 + item.phase) * 0.045 * localP;
          item.tileGroup.position.set(_pcbSample.x, _pcbSample.y + bob, _pcbSample.z + 0.04);

          const pop = skillsReveal > 0.45
            ? easeOutBack(THREE.MathUtils.clamp((localP - 0.18) / 0.82, 0, 1))
            : smoothstep01(localP) * 0.68;
          item.tileGroup.scale.setScalar(Math.max(0.001, pop * 1.06));
          item.tileGroup.lookAt(camera.position);
          item.tileTilt.rotation.z = Math.sin(t * 1.3 + item.phase) * 0.03;
        }
      }
    });
    return group;
  }

  // 5. GAMEVERSE — 1:1 REAL BLENDER XBOX ELITE WIRELESS CONTROLLER SERIES 2 CORE (WHITE & BLACK) + X-SHAPED B&W RINGS!
  function buildXboxElite2GLB() {
    const group = new THREE.Group();
    const padPivot = new THREE.Group();
    group.add(padPivot);

    // Luxury PBR Materials for White & Black Xbox Elite Series 2 Core Edition
    const whiteCeramicMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f6fa,
      roughness: 0.2,
      metalness: 0.05,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.5,
    });
    const gripBump = createGripBumpTexture();
    const blackRubberGripMat = new THREE.MeshPhysicalMaterial({
      color: 0x14171d,
      roughness: 0.68,
      metalness: 0.08,
      bumpMap: gripBump,
      bumpScale: 0.015,
    });
    const satinBlackMat = new THREE.MeshPhysicalMaterial({
      color: 0x161920,
      roughness: 0.42,
      metalness: 0.2,
      clearcoat: 0.45,
    });
    const liquidChromeMat = makeLiquidMetalMat(0xe6ecf5, 0x000000, 0, 0.35);
    const glossyWhiteBtnMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.1,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    const ledGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 1.9,
      roughness: 0.1,
    });
    const decalDarkMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.35,
      metalness: 0.45,
    });

    const xboxAttachPromise = fetchGlbCached("/about/assets/xbox-elite-2.glb")
      .then((gltf) => {
        if (!document.body.contains(root)) return;
        const model = gltf.scene;

        // Skin all 22 named meshes cleanly into White & Black Xbox Elite Series 2 Core Edition!
        model.traverse((child) => {
          if (!child.isMesh) return;
          const n = (child.name || "").toLowerCase();

          if (n.includes("d-pad-cross")) {
            // Hide the alternate cross D-pad so the iconic Elite 2 faceted chrome dish shines cleanly!
            child.visible = false;
            return;
          }
          if (n.includes("d-pad-faceted")) {
            child.material = liquidChromeMat;
          } else if (n.includes("grips-front") || n.includes("grips-back")) {
            child.material = blackRubberGripMat;
          } else if (
            n.includes("body-top-case") ||
            n.includes("back-case") ||
            n.includes("bumpers")
          ) {
            child.material = whiteCeramicMat;
          } else if (n.includes("thumbstick-rings") || n.includes("thumbstick-bases") || n.includes("back-switches")) {
            child.material = liquidChromeMat;
          } else if (n.includes("thumbstick-domes") || n.includes("thumbstick-toppers") || n.includes("triggers")) {
            child.material = satinBlackMat;
          } else if (n.includes("abxy-buttons-exterior") || n.includes("view-menu-share")) {
            child.material = glossyWhiteBtnMat;
          } else if (n.includes("abxy-buttons-trans")) {
            child.material = decalDarkMat;
          } else if (n.includes("lights")) {
            child.material = ledGlowMat;
          } else if (n.includes("interposer")) {
            child.material = liquidChromeMat;
          } else {
            child.material = satinBlackMat;
          }
        });

        // Auto-center & normalize scale to match hero proportions (~3.35 units wide)
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const targetSize = 3.35;
        const sc = targetSize / maxDim;
        model.scale.setScalar(sc);
        model.position.set(-center.x * sc, -center.y * sc, -center.z * sc);

        // Keep triggers at TOP, grips at BOTTOM, and tilt the FRONT faceplate (+Y in Blender) directly toward the viewer (+Z)!
        const orientGroup = new THREE.Group();
        orientGroup.add(model);
        orientGroup.rotation.y = 0;
        if (size.z > size.y * 1.15) {
          orientGroup.rotation.x = Math.PI * 0.36;
        } else {
          orientGroup.rotation.x = -0.14;
        }
        padPivot.add(orientGroup);
      })
      .catch((err) => {
        console.error("[About 3D] Failed to load xbox-elite-2.glb:", err);
      });
    pendingAssets.push(xboxAttachPromise);

    // 6 Orbiting Beveled 3D Glossy Gaming Platform Tiles + Color-Matched GLSL Flowing Comet Trails!
    function makePlatformRoundedSquare(size, r) {
      const h = size / 2;
      const s = new THREE.Shape();
      s.moveTo(-h + r, -h);
      s.lineTo(h - r, -h);
      s.quadraticCurveTo(h, -h, h, -h + r);
      s.lineTo(h, h - r);
      s.quadraticCurveTo(h, h, h - r, h);
      s.lineTo(-h + r, h);
      s.quadraticCurveTo(-h, h, -h, h - r);
      s.lineTo(-h, -h + r);
      s.quadraticCurveTo(-h, -h, -h + r, -h);
      return s;
    }

    const platFrameGeo = new THREE.ExtrudeGeometry(makePlatformRoundedSquare(0.58, 0.13), {
      depth: 0.052,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.02,
      bevelSegments: 5,
      curveSegments: 14,
    });
    platFrameGeo.translate(0, 0, -0.026);

    const pInner = 0.52;
    const pHalf = pInner / 2;
    const platFaceGeo = new THREE.ShapeGeometry(makePlatformRoundedSquare(pInner, 0.11), 14);
    const pUv = platFaceGeo.attributes.uv;
    for (let k = 0; k < pUv.count; k++) {
      pUv.setXY(k, (pUv.getX(k) + pHalf) / pInner, (pUv.getY(k) + pHalf) / pInner);
    }
    pUv.needsUpdate = true;

    // 6 Gaming Platform Tiles — Mode 4: Console Holographic Radial Carousel (Pedestal -> Stepped Weapon Wheel)
    // Overview: low horizontal pedestal ring beneath grips (zero front obstruction!);
    // Focus: lifts to waist-level tilted radial carousel with stepped 60° console detent spotlighting each platform!
    const platformSlots = [
      { img: "/about/assets/platform-steam.webp",       head: 0x66c0f4, tail: 0x1b2838, bezel: 0x1e3a5f },
      { img: "/about/assets/platform-switch.webp",      head: 0xff4b4b, tail: 0xb91c1c, bezel: 0x991b1b },
      { img: "/about/assets/platform-playstation.webp", head: 0x3b82f6, tail: 0x1d4ed8, bezel: 0x1e3a8a },
      { img: "/about/assets/platform-xbox.webp",        head: 0x22c55e, tail: 0x15803d, bezel: 0x14532d },
      { img: "/about/assets/platform-epic.webp",        head: 0xe2e8f0, tail: 0x64748b, bezel: 0x334155 },
      { img: "/about/assets/platform-taptap.webp",      head: 0x2dd4bf, tail: 0x0891b2, bezel: 0x0e7490 },
    ];

    const carouselTilt = new THREE.Group();
    const carouselSpin = new THREE.Group();
    carouselTilt.add(carouselSpin);
    group.add(carouselTilt);

    // Subtle sleek holographic turntable ring track (scales with carousel radius)
    const holoRingMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const holoRing = new THREE.Mesh(new THREE.RingGeometry(0.985, 1.015, 72), holoRingMat);
    holoRing.rotation.x = Math.PI / 2;
    carouselTilt.add(holoRing);

    const baseCarouselR = 2.02;
    const platformCarouselItems = platformSlots.map((cfg, idx) => {
      const slotAngle = (idx / platformSlots.length) * Math.PI * 2;
      const slotGroup = new THREE.Group();
      slotGroup.rotation.y = slotAngle;

      // Flowing comet ribbon trailing horizontally behind each tile along the carousel ring
      const comet = makeCircularCometRibbon(baseCarouselR, -1, cfg.head, cfg.tail, 0.88, 0.082, 0.88);
      slotGroup.add(comet);

      const tex = loadTrackedTexture(cfg.img, 0.9);
      tex.colorSpace = THREE.SRGBColorSpace;
      const tileGroup = new THREE.Group();
      const tileTilt = new THREE.Group();
      const bezelMat = makeLiquidMetalMat(0xf1f5f9, cfg.bezel, 0.22, 0.76);
      const faceMat = new THREE.MeshPhysicalMaterial({
        map: tex,
        roughness: 0.14,
        metalness: 0.03,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      });
      const frameMesh = new THREE.Mesh(platFrameGeo, bezelMat);
      const frontFace = new THREE.Mesh(platFaceGeo, faceMat);
      frontFace.position.z = 0.05;
      const backFace = new THREE.Mesh(platFaceGeo, faceMat);
      backFace.rotation.y = Math.PI;
      backFace.position.z = -0.05;
      tileTilt.add(frameMesh, frontFace, backFace);
      tileGroup.add(tileTilt);
      tileGroup.position.set(baseCarouselR, 0, 0);

      slotGroup.add(tileGroup);
      carouselSpin.add(slotGroup);
      return { slotGroup, comet, tileGroup, tileTilt, bezelMat, slotAngle, idx };
    });

    group.add(createGlowSprite("#e2e8f0", 5.8, 0.34));

    let gamesReveal = 0;
    let wheelAngle = -Math.PI / 2;
    let detentClock = 0;
    animators.push((t, motionDt, rawDt) => {
      const targetRev = getRevealTarget("games");
      const k = reduceMotion.matches ? 1 : 1 - Math.exp(-(targetRev > gamesReveal ? 6.2 : 8.0) * (rawDt || 0.016));
      gamesReveal += (targetRev - gamesReveal) * k;
      const revSmooth = smoothstep01(gamesReveal);

      // Gently sway facing the user so the front sticks, chrome D-pad & ABXY stay showcased!
      padPivot.rotation.y = Math.sin(t * 0.65) * (0.24 - 0.06 * revSmooth);
      padPivot.rotation.x = Math.cos(t * 0.48) * 0.055;
      padPivot.position.y = 0.12 + 0.04 * revSmooth;
      carouselTilt.visible = gamesReveal > 0.02;
      if (!carouselTilt.visible) return;
      carouselTilt.scale.setScalar(revSmooth);

      // Overview: slightly raised lower-waist ring around grips (y = -0.68, r = 1.66); Focus: waist-level radial wheel (y = -0.30, r = 2.02)
      const curR = THREE.MathUtils.lerp(1.66, baseCarouselR, revSmooth);
      const curY = THREE.MathUtils.lerp(-0.68, -0.30, revSmooth);
      const curTiltX = THREE.MathUtils.lerp(0.20, 0.24, revSmooth);
      carouselTilt.position.y = curY;
      carouselTilt.rotation.x = curTiltX;
      holoRing.scale.setScalar(curR);
      holoRingMat.opacity = THREE.MathUtils.lerp(0.16, 0.30, revSmooth);

      // Smooth spin in overview -> snappier stepped console 60° detent wheel when hovered/focused (1.35s per slot)!
      const slotStep = (Math.PI * 2) / platformCarouselItems.length;
      if (gamesReveal > 0.55) {
        detentClock += motionDt;
        const period = 1.35;
        const cyc = Math.floor(detentClock / period);
        const frac = (detentClock % period) / period;
        // Hold crisply on each platform for 50% of period, then snap-glide smoothly to next slot
        const glide = frac < 0.50 ? 0 : smoothstep01((frac - 0.50) / 0.50);
        const targetSpin = -Math.PI / 2 - (cyc + glide) * slotStep;
        wheelAngle += (targetSpin - wheelAngle) * (reduceMotion.matches ? 1 : 1 - Math.exp(-13 * (rawDt || 0.016)));
      } else {
        wheelAngle -= motionDt * 0.48;
        detentClock = Math.max(0, Math.round((-wheelAngle - Math.PI / 2) / slotStep)) * 1.35;
      }
      carouselSpin.rotation.y = wheelAngle;

      const rScale = curR / baseCarouselR;
      for (const item of platformCarouselItems) {
        item.comet.scale.setScalar(rScale);
        item.tileGroup.position.set(curR, 0, 0);

        // Compute how close this slot is to the front (+Z) showcase spotlight!
        // Since slot sits at (+curR, 0, 0) rotated by totalY around Y, its world Z = -curR * sin(totalY)
        const totalY = wheelAngle + item.slotAngle;
        const frontDot = Math.max(0, -Math.sin(totalY));
        const spotlight = Math.pow(frontDot, 3.0) * revSmooth;

        const baseSc = THREE.MathUtils.lerp(0.42, 0.78, revSmooth);
        item.tileGroup.scale.setScalar(baseSc * (1 + spotlight * 0.28));
        item.tileGroup.position.y = spotlight * 0.12 + Math.sin(t * 1.8 + item.idx) * 0.028 * revSmooth;
        item.bezelMat.emissiveIntensity = 0.20 + spotlight * 0.50;
        item.tileGroup.lookAt(camera.position);
        item.tileTilt.rotation.z = Math.sin(t * 1.2 + item.idx) * 0.035;
      }
    });
    return group;
  }

  /* =========================================================================
     STARFIELD, ORBITAL TRACKS & SCENE ASSEMBLY
     ========================================================================= */

  /* =========================================================================
     GLIMMER WRAP BACKGROUND — Fine 3D Glints Drifting Past & Catching Light
     (Tuned to user React Bits Pro Glimmer Wrap specs:
      Count 800 · Color A #FFFFFF · Color B #0084f0 · Size 1.25px · Var 0.30
      Spread 1.25 · Hollow 0.06 · Perspective 0.70 · Speed 0.50 · Trail 0.08
      Glitter 0.50 · Glint Size 1.00 (petite) · Twinkle 0.50 · Focus 0.62 / Ap 0.45)
     ========================================================================= */

  const glimmerCount = 800;
  const gPos = new Float32Array(glimmerCount * 3);
  const gSeed = new Float32Array(glimmerCount * 4);   // x: angle, y: radius, z: depthPhase, w: speed
  const gSpark = new Float32Array(glimmerCount * 4);  // x: size, y: tumbleFreq, z: tumblePhase, w: tintSeed
  for (let i = 0; i < glimmerCount; i++) {
    gPos[i * 3] = 0;
    gPos[i * 3 + 1] = 0;
    gPos[i * 3 + 2] = 0;

    const angle = Math.random() * Math.PI * 2;
    // Spread 1.25 with Hollow 0.06: wider, airy even spatial spread across the viewport
    const radius = 0.06 + Math.pow(Math.random(), 0.56) * 2.28;
    const depthPhase = Math.random();
    // Speed 0.50: calm, serene outward drift
    const speed = 0.024 + Math.random() * 0.036;
    gSeed[i * 4] = angle;
    gSeed[i * 4 + 1] = radius;
    gSeed[i * 4 + 2] = depthPhase;
    gSeed[i * 4 + 3] = speed;

    // Size 1.25px with Size Variance 0.30: delicate crisp pinpoint micro-stars
    const size = 1.25 * (0.70 + Math.random() * 0.60);
    const tumbleFreq = 1.1 + Math.random() * 2.4;
    const tumblePhase = Math.random() * Math.PI * 2;
    const tintSeed = Math.random();
    gSpark[i * 4] = size;
    gSpark[i * 4 + 1] = tumbleFreq;
    gSpark[i * 4 + 2] = tumblePhase;
    gSpark[i * 4 + 3] = tintSeed;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(gPos, 3));
  starGeo.setAttribute("aSeed", new THREE.BufferAttribute(gSeed, 4));
  starGeo.setAttribute("aSpark", new THREE.BufferAttribute(gSpark, 4));

  const glimmerUniforms = {
    uTime: { value: 0 },
    uDpr: { value: Math.min(window.devicePixelRatio || 1, 2) },
    uAspect: { value: 16 / 10 },
    uDark: { value: 1.0 },
    uPointer: { value: new THREE.Vector2(99.0, 99.0) },
    uPointerActive: { value: 0.0 },
    uCamDrift: { value: new THREE.Vector2(0.0, 0.0) },
    uReduced: { value: reduceMotion.matches ? 1.0 : 0.0 },
  };

  const starMat = new THREE.ShaderMaterial({
    uniforms: glimmerUniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute vec4 aSeed;
      attribute vec4 aSpark;
      uniform float uTime;
      uniform float uDpr;
      uniform float uAspect;
      uniform float uDark;
      uniform vec2 uPointer;
      uniform float uPointerActive;
      uniform vec2 uCamDrift;
      uniform float uReduced;
      varying float vAlpha;
      varying float vFlash;
      varying float vDepth;
      varying float vBlur;
      varying float vTint;
      varying vec2 vDir;
      varying float vSpin;

      void main() {
        float angle = aSeed.x;
        float baseR = aSeed.y;
        float speed = aSeed.w;
        float t = uReduced > 0.5 ? 0.0 : uTime;

        // Outward perspective drift (Perspective 0.70, Spread 1.25, Hollow 0.06)
        float z = fract(aSeed.z + t * speed);
        float proj = pow(z, 1.42);
        float r = baseR * (0.14 + proj * 1.38);

        vec2 dir = vec2(cos(angle), sin(angle));
        vec2 ndc = vec2(dir.x * r / max(0.5, uAspect), dir.y * r);
        // Parallax 0.50
        ndc += uCamDrift * (0.04 + proj * 0.22);

        float fadeIn = smoothstep(0.03, 0.30, z);
        float fadeOut = 1.0 - smoothstep(0.86, 1.0, z);
        float hollowCalm = mix(0.22, 1.0, smoothstep(0.04, 0.26, length(ndc)));
        float edgeVis = 1.0 - smoothstep(1.06, 1.24, max(abs(ndc.x), abs(ndc.y)));

        // Depth-of-field bokeh (Focus 0.62, Aperture 0.45): crisp at mid-depth, gentle blur near/far
        float dof = clamp(abs(z - 0.62) * 1.45, 0.0, 1.0) * 0.45;

        // Twinkle 0.50 + Glitter 0.50: calm shimmer with selective crisp light-catching flashes
        float tumble = sin(t * aSpark.y + aSpark.z) * 0.5 + 0.5;
        float ambientFlash = pow(tumble, 26.0);
        float rarePulse = pow(sin(t * (aSpark.y * 0.36) + aSpark.z * 2.71) * 0.5 + 0.5, 48.0);

        // Subtle cursor light-catch
        vec2 dp = (ndc - uPointer) * vec2(uAspect, 1.0);
        float cursorLight = uPointerActive * exp(-dot(dp, dp) * 9.0) * (0.20 + 0.60 * pow(tumble, 2.2));

        float flash = clamp(ambientFlash * 0.68 + rarePulse * 1.22 + cursorLight * 0.55, 0.0, 1.28);
        float baseAlpha = (0.22 + 0.52 * proj) * (0.48 + 0.52 * tumble);

        vAlpha = clamp((baseAlpha + flash * 0.72) * fadeIn * fadeOut * hollowCalm * edgeVis, 0.0, 1.0);
        vFlash = flash;
        vDepth = proj;
        vBlur = dof;
        vTint = aSpark.w;
        vDir = dir;
        vSpin = aSpark.z + t * 0.12;

        // Size 1.25px fine points + petite glint spikes (smaller & crisper per user request)
        float basePx = aSpark.x * (1.25 + proj * 1.75 + dof * 2.1);
        float flashPx = pow(flash, 1.45) * (5.2 + aSpark.x * 3.8);
        gl_PointSize = clamp((basePx + flashPx) * uDpr, 1.25, 16.5 * uDpr);
        gl_Position = vec4(ndc, 0.9999, 1.0);
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uDark;
      varying float vAlpha;
      varying float vFlash;
      varying float vDepth;
      varying float vBlur;
      varying float vTint;
      varying vec2 vDir;
      varying float vSpin;

      void main() {
        if (vAlpha <= 0.004) discard;
        vec2 p = gl_PointCoord - 0.5;

        // Very subtle Trail 0.08 radial elongation on outer moving stars
        vec2 radDir = normalize(vDir + vec2(1e-4));
        vec2 tanDir = vec2(-radDir.y, radDir.x);
        float stretch = 1.0 + vDepth * 0.24 * (1.0 - clamp(vFlash * 0.85, 0.0, 0.95));
        vec2 q = vec2(dot(p, radDir) / stretch, dot(p, tanDir));
        float dist = length(q);

        // Focus/Aperture bokeh: razor pinpoint at focus plane, soft circle when out of focus
        float coreTight = mix(96.0, 26.0, vBlur);
        float core = exp(-dist * dist * (coreTight + vFlash * 60.0));
        float halo = exp(-dist * dist * mix(22.0, 12.0, vBlur)) * (0.10 + 0.18 * vFlash);

        // Petite, ultra-fine 4-point cross sparkle for flashing stars (Glint Size 1.00, toned down)
        float spAmt = smoothstep(0.46, 1.15, vFlash);
        float ca = cos(0.05 * sin(vSpin));
        float sa = sin(0.05 * sin(vSpin));
        vec2 sp = vec2(p.x * ca - p.y * sa, p.x * sa + p.y * ca);
        float spikeH = exp(-abs(sp.y) * 74.0) * exp(-abs(sp.x) * 7.4);
        float spikeV = exp(-abs(sp.x) * 74.0) * exp(-abs(sp.y) * 7.4);
        float spikes = (spikeH + spikeV) * spAmt * 1.15;

        float lum = core + halo + spikes;
        if (lum <= 0.012) discard;

        // Exact user palette: Color A = #FFFFFF, Color B = #0084f0 (vivid azure-cobalt)
        vec3 colorA = vec3(1.0, 1.0, 1.0);
        vec3 colorB = vec3(0.0, 0.5176, 0.9412);
        // Smooth mix giving both crisp pure-white stars and vivid #0084f0 cobalt stars
        float mixT = smoothstep(0.18, 0.84, vTint);
        vec3 col = mix(colorA, colorB, mixT);
        // Hot specular core & flash spikes flash pure white
        col = mix(col, vec3(1.0), clamp(core * 0.45 + spAmt * 0.82, 0.0, 1.0));

        float themeGain = uDark > 0.5 ? 0.92 : 0.82;
        gl_FragColor = vec4(col, clamp(lum * vAlpha * themeGain, 0.0, 1.0));
      }
    `,
  });

  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  starPoints.renderOrder = -10;
  scene.add(starPoints);

  function createOrbitTrack(radius, color, opacity, yPos = -0.45) {
    const pts = [];
    for (let i = 0; i <= 128; i++) {
      const a = (i / 128) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, yPos, Math.sin(a) * radius));
    }
    const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
    mat.userData.darkColor = color;
    mat.userData.darkOpacity = opacity;
    orbitTrackMats.push(mat);
    return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  }

  function isDarkMode() {
    return document.documentElement.classList.contains("dark") || document.body.classList.contains("dark-mode");
  }

  function applySceneTheme() {
    const dark = isDarkMode();
    // Keep Dark Mode lighting untouched; brighten planets cleanly in Light Mode
    renderer.toneMappingExposure = dark ? 0.98 : 1.18;
    hemiLight.color.setHex(dark ? 0xdbeafe : 0xf0f7ff);
    hemiLight.groundColor.setHex(dark ? 0x101828 : 0x3b5280);
    hemiLight.intensity = dark ? 0.72 : 1.24;
    keyLight.intensity = dark ? 1.65 : 2.28;
    lightModeFrontFill.intensity = dark ? 0.0 : 0.72;
    rimLight.intensity = dark ? 1.05 : 1.38;
    backRim.intensity = dark ? 0.72 : 0.96;
    warmAccentLight.intensity = dark ? 0.95 : 1.18;
    coolAccentLight.intensity = dark ? 0.95 : 1.22;

    glimmerUniforms.uDark.value = dark ? 1.0 : 0.0;

    for (const mat of orbitTrackMats) {
      mat.color.setHex(dark ? mat.userData.darkColor : 0x93c5fd);
      mat.opacity = dark ? mat.userData.darkOpacity : Math.min(0.28, mat.userData.darkOpacity + 0.08);
      mat.needsUpdate = true;
    }
    for (const mat of trailMats) {
      mat.blending = THREE.AdditiveBlending;
      if (mat.uniforms && mat.uniforms.uOpacity) mat.uniforms.uOpacity.value = mat.userData.baseOpacity;
      else mat.opacity = mat.userData.baseOpacity;
      mat.needsUpdate = true;
    }
    for (const mat of glowSpriteMats) {
      mat.blending = THREE.AdditiveBlending;
      mat.opacity = dark ? mat.userData.baseOpacity * 0.82 : mat.userData.baseOpacity * 0.92;
      mat.needsUpdate = true;
    }
  }

  const themeObserver = new MutationObserver(() => applySceneTheme());
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ["class"] });

  const mainCluster = new THREE.Group();
  const MAIN_ORBIT_Y = -0.65;
  // Clean two-ring orbital floor strictly below all planets (outermost framing track + innermost center ring)
  mainCluster.add(createOrbitTrack(7.35, 0x60a5fa, 0.22, MAIN_ORBIT_Y));
  mainCluster.add(createOrbitTrack(2.65, 0x818cf8, 0.14, MAIN_ORBIT_Y));
  scene.add(mainCluster);

  const projCluster = new THREE.Group();
  projCluster.add(createOrbitTrack(5.6, 0xa855f7, 0.24));
  projCluster.add(createGlowSprite("#8b5cf6", 4.2, 0.45));
  projCluster.visible = false;
  scene.add(projCluster);

  const meshRegistry = new Map();
  const hitMeshesMain = [];
  const hitMeshesProj = [];

  function registerItem(parentCluster, hitList, item, builtGroup) {
    const wrapper = new THREE.Group();
    wrapper.position.set(item.pos[0], item.pos[1], item.pos[2]);
    const inspectPivot = new THREE.Group();
    inspectPivot.add(builtGroup);
    wrapper.add(inspectPivot);

    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(item.hitRadius, 16, 16),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitMesh.userData.itemId = item.id;
    wrapper.add(hitMesh);

    parentCluster.add(wrapper);
    hitList.push(hitMesh);
    meshRegistry.set(item.id, {
      wrapper,
      inspectPivot,
      inspectYaw: 0,
      inspectTargetYaw: 0,
      inner: builtGroup,
      hitMesh,
      item,
      baseY: item.pos[1],
      phase: Math.random() * Math.PI * 2,
    });
  }

  function resetAllInspectYaws() {
    for (const entry of meshRegistry.values()) {
      entry.inspectYaw = Math.atan2(Math.sin(entry.inspectYaw), Math.cos(entry.inspectYaw));
      entry.inspectTargetYaw = 0;
    }
  }

  const mainBuilders = {
    basic: buildBasicPlanet,
    netease: buildNetEaseLogoSculpture,
    projects: buildProjectGalaxyCluster,
    skills: buildSkillsCoreArtifact,
    games: buildXboxElite2GLB,
  };
  MAIN_ITEMS.forEach((item) => {
    registerItem(mainCluster, hitMeshesMain, item, mainBuilders[item.id]());
  });
  PROJECT_ITEMS.forEach((item) => {
    registerItem(projCluster, hitMeshesProj, item, buildProjectArtifact(item.id));
  });

  /* =========================================================================
     ZOOM-ADAPTIVE CAMERA CHOREOGRAPHY & UI STATE
     ========================================================================= */

  const state = {
    mode: "main",
    selectedId: null,
    hoveredId: null,
    digestOpen: true,
    width: 0,
    height: 0,
    activeGameCat: "全部",
    cam: { yaw: 0.0, pitch: 0.33, dist: 19.4, tx: 0, ty: -0.22, tz: 0, shiftX: 0 },
    targetCam: { yaw: 0.0, pitch: 0.33, dist: 19.4, tx: 0, ty: -0.22, tz: 0, shiftX: 0 },
    pointer: { down: false, moved: false, startX: 0, startY: 0, lastX: 0, lastY: 0, nx: 0, ny: 0 },
  };

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const projVec = new THREE.Vector3();

  function getActiveItems() {
    return state.mode === "main" ? MAIN_ITEMS : PROJECT_ITEMS;
  }

  function calcAdaptiveOverviewDist(baseDist) {
    const aspect = state.width / Math.max(1, state.height);
    const aspectScale = aspect < 1.55 ? 1.55 / Math.max(0.62, aspect) : 1.0;
    const heightScale = state.height < 640 ? 640 / Math.max(420, state.height) : 1.0;
    return baseDist * Math.max(aspectScale, Math.min(1.22, heightScale));
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => toastEl.classList.remove("is-show"), 2400);
  }

  function resetCamera(keepSelection) {
    if (!keepSelection) closeDrawer(false);
    resetAllInspectYaws();
    const yaw = state.mode === "main" ? 0 : 0.08;
    // A reset after several full rotations should take the shortest route.
    state.targetCam.yaw = yaw + Math.round((state.cam.yaw - yaw) / (2 * Math.PI)) * 2 * Math.PI;
    if (state.mode === "main") {
      state.targetCam.pitch = 0.33;
      state.targetCam.dist = calcAdaptiveOverviewDist(19.4);
      state.targetCam.tx = 0;
      state.targetCam.ty = -0.22;
      state.targetCam.tz = 0;
      state.targetCam.shiftX = 0;
    } else {
      state.targetCam.pitch = state.width < 720 ? 1.04 : 0.68;
      state.targetCam.dist = calcAdaptiveOverviewDist(22.4);
      state.targetCam.tx = 0;
      state.targetCam.ty = -0.54;
      state.targetCam.tz = 0;
      state.targetCam.shiftX = 0;
    }
  }

  const bottomSheetMq = window.matchMedia("(max-width: 560px), (max-width: 900px) and (orientation: portrait)");
  function isBottomDrawerLayout() {
    return bottomSheetMq.matches;
  }

  function focusOnItem(item) {
    const aspect = state.width / Math.max(1, state.height);
    const bottomSheet = isBottomDrawerLayout();
    state.targetCam.tx = item.pos[0];
    state.targetCam.ty = item.pos[1] + 0.12;
    state.targetCam.tz = item.pos[2];
    state.targetCam.dist = bottomSheet ? 8.8 : 9.8;
    if (item.projectData) {
      const available = !bottomSheet ? aspect * 0.43 : aspect;
      state.targetCam.dist = Math.max(8.3, 7.2 / Math.max(0.35, available));
    }
    state.targetCam.pitch = 0.2;
    // Right-side drawer on desktop & landscape foldables/phones; bottom sheet only on portrait/narrow screens.
    if (!bottomSheet) {
      const halfVisW = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * state.targetCam.dist * aspect;
      // Drawer covers ~55% on the right, so left showcase center is at -27.5% of full width
      state.targetCam.shiftX = halfVisW * 0.54;
    } else {
      state.targetCam.shiftX = 0;
      // Portrait / narrow mobile: drawer sits at the bottom (~58% height, leaving >=210px top strip).
      // Frame the focused 3D model squarely in the open showcase window ABOVE the bottom drawer!
      const drawerH = Math.min(state.height * 0.56, Math.max(240, state.height - 210));
      const drawerTop = Math.max(180, state.height - drawerH - 10);
      const hudBottom = state.width <= 768 ? 58 : 72;
      const stripH = Math.max(120, drawerTop - hudBottom);
      const stripCenterY = hudBottom + stripH * 0.44;
      const targetNdcY = 1 - (2 * stripCenterY) / Math.max(1, state.height);

      const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      const visualRV = item.projectData
        ? 2.15
        : Math.min(2.25, Math.max(1.65, (item.radius || 2.0) * 0.92));
      const visualRH = item.projectData
        ? 2.45
        : Math.max(2.15, (item.radius || 2.0) * 1.24);
      const fracH = Math.max(0.18, (stripH * 0.78) / Math.max(1, state.height));
      const distV = visualRV / (tanHalfFov * fracH);
      const distH = visualRH / (tanHalfFov * Math.max(0.38, aspect) * 0.84);
      state.targetCam.dist = THREE.MathUtils.clamp(Math.max(distV, distH), 12.5, 24.5);

      const halfVisH = tanHalfFov * state.targetCam.dist;
      const cosPitch = Math.max(0.5, Math.cos(state.targetCam.pitch));
      state.targetCam.ty = item.pos[1] - (targetNdcY * halfVisH) / cosPitch;
    }
  }

  /* =========================================================================
     FLOATING HTML PINS & BOTTOM DOCK
     ========================================================================= */

  const pinNodes = new Map();
  const pinSizes = new WeakMap();
  const pinObserver = new ResizeObserver(entries => {
    for (const { target } of entries) {
      pinSizes.set(target, { w: target.offsetWidth, h: target.offsetHeight });
    }
  });

  function rebuildPins() {
    pinObserver.disconnect();
    pinsLayer.innerHTML = "";
    pinNodes.clear();
    getActiveItems().forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = item.projectData ? "island-pin project-pin" : "island-pin";
      btn.style.setProperty("--pin-color", item.color);
      btn.dataset.id = item.id;
      const dotInner = item.iconImg
        ? `<img src="${item.iconImg}" alt="${item.name}" style="width:15px;height:15px;object-fit:contain;display:block;">`
        : `<i class="${item.icon}"></i>`;
      btn.innerHTML = `
        <span class="island-pin-dot">${dotInner}</span>
        <span class="island-pin-meta">
          <span class="island-pin-title">${item.name}</span>
          <span class="island-pin-sub">${item.sub}</span>
        </span>
        ${item.badge ? `<span class="island-pin-badge">${item.badge}</span>` : ""}
      `;
      btn.addEventListener("pointerenter", (ev) => {
        if (ev.pointerType !== "touch") state.hoveredId = item.id;
      });
      btn.addEventListener("pointerleave", () => {
        if (state.hoveredId === item.id) state.hoveredId = null;
      });
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        btn.blur();
        handleItemClick(item.id);
      });
      pinsLayer.appendChild(btn);
      pinNodes.set(item.id, btn);
      pinObserver.observe(btn);
    });
  }

  function rebuildDock() {
    // Keep focus and animate the active chip when only the selection changes.
    if (dockEl.dataset.mode === state.mode) {
      for (const chip of dockEl.children) {
        const active = chip.dataset.id === state.selectedId;
        chip.classList.toggle("is-active", active);
        chip.setAttribute("aria-pressed", active);
      }
      return;
    }
    dockEl.dataset.mode = state.mode;
    dockEl.innerHTML = "";
    getActiveItems().forEach((item) => {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.dataset.id = item.id;
      chip.setAttribute("aria-pressed", item.id === state.selectedId);
      chip.addEventListener("pointerenter", event => {
        if (event.pointerType !== "touch") state.hoveredId = item.id;
      });
      chip.addEventListener("pointerleave", () => state.hoveredId = null);
      chip.className = "dock-chip" + (state.selectedId === item.id ? " is-active" : "");
      chip.style.setProperty("--chip-color", item.color);
      chip.innerHTML = `<span class="dock-chip-dot"></span><span>${item.name}</span>`;
      chip.addEventListener("click", () => handleItemClick(item.id));
      dockEl.appendChild(chip);
    });
  }

  function updateHudChrome() {
    root.classList.toggle("in-projects", state.mode === "projects");
    if (state.mode === "projects") {
      btnBackMain.classList.remove("is-hidden");
      subBannerEl.classList.toggle("is-visible", !state.selectedId);
      const curProj = PROJECT_ITEMS.find((p) => p.id === state.selectedId);
      if (breadcrumbEl) {
        breadcrumbEl.textContent = curProj
          ? `主星系 › 项目星系 › ${curProj.fullName}`
          : "主星系 › 项目星系（6 项立体作品）";
      }
      hintEl.innerHTML =
        '<i class="fa-solid fa-cubes"></i> 拖拽旋转项目星系 · 点击任意项目造物查看详情 · 按 ESC 返回';
    } else {
      btnBackMain.classList.add("is-hidden");
      subBannerEl.classList.remove("is-visible");
      const curMain = MAIN_ITEMS.find((m) => m.id === state.selectedId);
      if (breadcrumbEl) {
        breadcrumbEl.textContent = curMain
          ? `主星系 › ${curMain.name}`
          : "主星系 · 网易互娱 技术策划";
      }
      hintEl.innerHTML =
        '<i class="fa-solid fa-hand-pointer"></i> 拖拽 360° 旋转 · 滚轮缩放 · 点击 3D 模块展开详情';
    }
    rebuildDock();
  }

  /* =========================================================================
     DETAIL DRAWER RENDERERS
     ========================================================================= */

  function renderBasicContent() {
    return `
      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-user-astronaut"></i> 个人名片 · Profile</div>
        <div class="r-grid-2">
          <div class="r-kv"><div class="r-kv-label">姓名 / ID</div><div class="r-kv-val">普典衡 · Elecmark</div></div>
          <div class="r-kv"><div class="r-kv-label">当前职业</div><div class="r-kv-val">网易互娱 · 技术策划</div></div>
          <div class="r-kv"><div class="r-kv-label">出生 / 籍贯</div><div class="r-kv-val">2003.01 · 广东深圳</div></div>
          <div class="r-kv"><div class="r-kv-label">MBTI</div><div class="r-kv-val">INFP（偏E的I，偏T的F）</div></div>
          <div class="r-kv"><div class="r-kv-label">最高学历</div><div class="r-kv-val">硕士 · 香港理工大学</div></div>
          <div class="r-kv"><div class="r-kv-label">公开邮箱</div><div class="r-kv-val">944723112@qq.com</div></div>
        </div>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-graduation-cap"></i> 教育经历 · Education</div>
        <div class="r-timeline">
          <div class="r-edu-item">
            <img class="r-school-badge" src="/about/assets/school-polyu.webp" alt="香港理工大学校徽">
            <div class="r-edu-body">
              <div class="r-edu-top">
                <div class="r-edu-school">香港理工大学 (QS 前 50)</div>
                <div class="r-edu-date">2025.09 - 2026.10</div>
              </div>
              <div class="r-edu-degree">计算机科学与技术（元宇宙方向） · 硕士</div>
              <div class="r-edu-desc">核心课程：游戏设计的理论与实践、PCG技术与AI在游戏中的应用、游戏引擎与编程、拓展现实、人机交互、数字孪生与虚拟人。</div>
            </div>
          </div>

          <div class="r-edu-item">
            <img class="r-school-badge" src="/about/assets/school-ouc.webp" alt="中国海洋大学校徽">
            <div class="r-edu-body">
              <div class="r-edu-top">
                <div class="r-edu-school">中国海洋大学 (985 &amp; 211)</div>
                <div class="r-edu-date">2021.08 - 2025.07</div>
              </div>
              <div class="r-edu-degree">软件工程 · 本科 · 曾任校媒体设计组组长</div>
              <div class="r-edu-desc">核心课程：游戏设计与开发、高级面向对象开发、数据结构与算法、操作系统、计算机网络、软件性能工程、编译原理、线性代数。</div>
              <div class="r-edu-desc">毕业设计：<a href="/2025/05/14/《基于MR的海洋塑料污染物扩散模拟与交互可视化》毕业设计/" style="color:var(--realm-accent);font-weight:700;">《基于 MR 的海洋塑料污染物扩散模拟与交互可视化》↗</a></div>
            </div>
          </div>

          <div class="r-edu-item">
            <img class="r-school-badge" src="/about/assets/school-hongling.webp" alt="深圳红岭中学校徽">
            <div class="r-edu-body">
              <div class="r-edu-top">
                <div class="r-edu-school">深圳红岭中学</div>
                <div class="r-edu-date">高中</div>
              </div>
              <div class="r-edu-degree">深圳红岭中学高中部</div>
            </div>
          </div>

          <div class="r-edu-item">
            <img class="r-school-badge" src="/about/assets/school-szsy.webp" alt="深圳实验学校校徽">
            <div class="r-edu-body">
              <div class="r-edu-top">
                <div class="r-edu-school">深圳实验学校</div>
                <div class="r-edu-date">小学 &amp; 初中</div>
              </div>
              <div class="r-edu-degree">深圳实验学校小学部 · 初中部</div>
            </div>
          </div>
        </div>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-trophy"></i> 荣誉奖项 · Honors</div>
        <ul class="r-list">
          <li><strong>CSP 计算机软件能力认证</strong> — 全国前 10%</li>
          <li><strong>蓝桥杯元宇宙创想专项赛</strong> — 国家级三等奖 <a href="/2023/12/24/竞赛——蓝桥杯大赛-元宇宙元镜杯国家级三等奖/" style="color:var(--realm-accent);font-weight:700;">[作品详情 ↗]</a></li>
          <li><strong>蓝桥杯个人省赛（软件赛）Java A 组</strong> — 省级二等奖</li>
          <li><strong>BETT 杯全国大学生英语词汇竞赛</strong> — 全国一等奖</li>
          <li><strong>中国海洋大学校级奖学金</strong> &amp; “新媒体创新奖”</li>
        </ul>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-heart"></i> 兴趣爱好 &amp; 传送门</div>
        <div class="r-tags" style="margin-bottom:11px;">
          <span class="r-tag">🎮 打游戏 &amp; 做游戏</span>
          <span class="r-tag">🎤 唱歌</span>
          <span class="r-tag">🪄 变魔术</span>
          <span class="r-tag">⚽ 踢足球</span>
          <span class="r-tag">🏓 打乒乓球</span>
          <span class="r-tag">🎨 绘画 / 手工 / 数字美术</span>
        </div>
        <div class="proj-actions">
          <a class="proj-action-btn" href="https://github.com/Elecmark" target="_blank" rel="noopener"><i class="fa-brands fa-github"></i> GitHub</a>
          <a class="proj-action-btn" href="https://steamcommunity.com/profiles/76561198167581914/" target="_blank" rel="noopener"><i class="fa-brands fa-steam"></i> Steam</a>
          <a class="proj-action-btn" href="https://blog.csdn.net/LanLinHui?type=blog" target="_blank" rel="noopener"><i class="fa-solid fa-code"></i> CSDN</a>
          <a class="proj-action-btn" href="mailto:944723112@qq.com"><i class="fa-solid fa-envelope"></i> 邮件联系</a>
        </div>
      </div>
    `;
  }

  function renderNetEaseContent() {
    return `
      <div class="netease-hero">
        <img class="netease-hero-logo" src="/about/assets/netease-logo-white.png" alt="网易互娱 Logo">
        <div>
          <div class="netease-company">网易互娱（广州）</div>
          <div class="netease-role">技术策划 · Technical Designer</div>
          <div style="font-size:12px;color:var(--realm-text-muted);margin-top:4px;">
            <i class="fa-regular fa-calendar"></i> 2026.11 - 至今
          </div>
        </div>
      </div>

      <div class="nda-box">
        <div class="nda-icon"><i class="fa-solid fa-lock"></i></div>
        <div>
          <div class="nda-text-title">保密协议保护 · NDA Protected</div>
          <div class="nda-text-desc">
            遵守公司与团队信息安全规范，本站不公开具体所属项目组名称、在研产品信息及内部具体工作内容。感谢理解！
          </div>
        </div>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-compass-drafting"></i> 技术策划个人定位 · Role Philosophy</div>
        <ul class="r-list">
          <li><strong>连接设计与工程的桥梁：</strong>立足游戏玩法设计目标与底层引擎实现之间，兼顾体验上限与技术可行性边界。</li>
          <li><strong>Unreal Engine 生态深耕：</strong>持续钻研现代 3D 游戏引擎工作流、系统架构设计与原型快速验证方法。</li>
          <li><strong>跨职能高效协同：</strong>以清晰的技术语言串联策划、程序与美术，推动方案从想法构思走向高质量稳定落地。</li>
          <li><strong>工程化与体验并重：</strong>保持 5,100+ 小时核心玩家直觉与软件工程背景的双重视角，打磨每一处可感知的交互细节。</li>
        </ul>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-rocket"></i> 想看公开作品？</div>
        <div style="font-size:12.5px;color:var(--realm-text-muted);line-height:1.6;margin-bottom:10px;">
          欢迎跃迁前往「项目星系」，近距离浏览我公开的 6 款 UE5 / Unity 游戏与混合现实项目演示及技术报告！
        </div>
        <button type="button" class="proj-action-btn is-primary" id="btn-jump-projects" style="--drawer-color:#8b5cf6;">
          <i class="fa-solid fa-cubes"></i> 跃迁至项目星系 →
        </button>
      </div>
    `;
  }

  function renderSkillsContent() {
    const bars = [
      { name: "游戏策划与系统拆解", pct: 92, c1: "#10b981", c2: "#34d399" },
      { name: "Unreal Engine 5（蓝图 / C++ / GAS）", pct: 90, c1: "#3b82f6", c2: "#8b5cf6" },
      { name: "Unity 引擎 & 2D/3D/MR 全流程", pct: 86, c1: "#06b6d4", c2: "#3b82f6" },
      { name: "C++ / Python / 数据结构与底层基础", pct: 85, c1: "#6366f1", c2: "#ec4899" },
      { name: "Blender / PS 美术协作 & AI 工具流", pct: 84, c1: "#f59e0b", c2: "#f97316" },
    ];
    return `
      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-chart-simple"></i> 能力维度雷达 · Core Matrix</div>
        <div class="skill-bar-wrap">
          ${bars
            .map(
              (b) => `
            <div>
              <div class="skill-bar-head"><span>${b.name}</span><span style="color:${b.c1};">${b.pct}%</span></div>
              <div class="skill-bar-track"><div class="skill-bar-fill" style="width:${b.pct}%;--bar-c1:${b.c1};--bar-c2:${b.c2};"></div></div>
            </div>`
            )
            .join("")}
        </div>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-chess-knight"></i> 游戏策划能力</div>
        <ul class="r-list">
          <li>具备系统拆解与体验循环分析能力，擅长从设计目标、核心规则与玩家心理维度构建玩法。</li>
          <li>熟悉游戏研发管线与跨团队协作，擅长撰写结构清晰的技术策划文档与原型演示。</li>
          <li>了解数值平衡与商业化底层原理，拥有多款项目从 0 到 1 独立及团队落地经验。</li>
        </ul>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-cubes"></i> 引擎与工程栈</div>
        <div class="r-tags">
          <span class="r-tag">Unreal Engine 5</span>
          <span class="r-tag">Gameplay &amp; GAS</span>
          <span class="r-tag">UE 蓝图 &amp; C++</span>
          <span class="r-tag">UMG UI / AI 行为树</span>
          <span class="r-tag">网络同步 &amp; 数据驱动</span>
          <span class="r-tag">对象池 &amp; 异步加载</span>
          <span class="r-tag">Unity (C# / URP)</span>
          <span class="r-tag">C++11 / STL / 模板</span>
          <span class="r-tag">Python</span>
          <span class="r-tag">HTML / CSS / JS</span>
          <span class="r-tag">OS / TCP &amp; UDP</span>
        </div>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-wand-magic-sparkles"></i> 美术、AI 与语言资质</div>
        <div class="r-tags">
          <span class="r-tag">Blender 建模与动画</span>
          <span class="r-tag">Photoshop 资产处理</span>
          <span class="r-tag">Claude Code 等 AI 工具流</span>
          <span class="r-tag">英语 CET-6：496</span>
          <span class="r-tag">IELTS 雅思：6.0</span>
        </div>
      </div>
    `;
  }

  function renderGamesContent() {
    const cats = ["全部", "FPS与动作", "RPG与魂系", "模拟与沙盒", "卡牌与捉宠"];
    return `
      <div class="game-stats-row">
        <div class="game-stat-box">
          <div class="game-stat-num">¥15,000+</div>
          <div class="game-stat-lbl">Steam 库总价值</div>
        </div>
        <div class="game-stat-box">
          <div class="game-stat-num">5,100h+</div>
          <div class="game-stat-lbl">累计深度游玩</div>
        </div>
        <div class="game-stat-box">
          <div class="game-stat-num">${GAMES_DATA.length} 款</div>
          <div class="game-stat-lbl">策划视角拆解</div>
        </div>
      </div>

      <div class="game-filter-bar" id="game-filter-bar">
        ${cats
          .map(
            (c) =>
              `<button type="button" class="game-filter-btn ${state.activeGameCat === c ? "is-active" : ""}" data-cat="${c}" aria-pressed="${state.activeGameCat === c}">${c}</button>`
          )
          .join("")}
      </div>

      <div class="game-list-grid">
        ${GAMES_DATA
          .map(
            (g) => `
          <div class="game-item-card" data-cat="${g.cat}"${state.activeGameCat !== "全部" && g.cat !== state.activeGameCat ? " hidden" : ""}>
            <div class="game-item-head">
              <div class="game-item-title">${g.name}</div>
              <span class="game-item-cat">${g.sub}</span>
            </div>
            <div class="game-item-ach"><i class="fa-solid fa-medal"></i> ${g.ach}</div>
            <div class="game-item-note">${g.note}</div>
          </div>`
          )
          .join("")}
      </div>
    `;
  }

  function renderProjectDetailContent(proj) {
    const idx = PROJECTS_DATA.findIndex((p) => p.id === proj.id);
    const prev = PROJECTS_DATA[(idx - 1 + PROJECTS_DATA.length) % PROJECTS_DATA.length];
    const next = PROJECTS_DATA[(idx + 1) % PROJECTS_DATA.length];

    // Cover banner ONLY links to the blog post (never hijacks to external video)
    const coverInner = `
      ${proj.cover ? `<img src="${proj.cover}" alt="${proj.name}">` : ""}
      <div class="proj-cover-overlay"></div>
      <span class="proj-cover-link-badge"><i class="fa-solid ${proj.blogUrl ? "fa-book-open" : "fa-pen-nib"}"></i> ${proj.blogUrl ? "查看博客帖子 ↗" : "博客帖子待补充"}</span>
      <div class="proj-cover-content">
        <div class="proj-cover-pills">
          <span class="proj-pill">${proj.badge}</span>
          <span class="proj-pill">${proj.period}</span>
        </div>
        <div class="proj-cover-sub">${proj.event} · ${proj.role}</div>
      </div>
    `;
    const coverHtml = proj.blogUrl
      ? `<a class="proj-cover" href="${encodeURI(proj.blogUrl)}" style="--proj-grad:${proj.grad};" title="打开站内博客帖子">${coverInner}</a>`
      : `<div class="proj-cover is-static" style="--proj-grad:${proj.grad};" title="站内暂无此项目帖子">${coverInner}</div>`;

    return `
      ${coverHtml}

      <div class="proj-actions">
        ${proj.blogUrl ? `<a class="proj-action-btn is-primary" href="${encodeURI(proj.blogUrl)}"><i class="fa-solid fa-book-open"></i> ${proj.blogLabel || "阅读博客帖子"}</a>` : ""}
        ${proj.videoUrl ? `<a class="proj-action-btn ${proj.blogUrl ? "" : "is-primary"}" href="${proj.videoUrl}" target="_blank" rel="noopener"><i class="fa-solid fa-play"></i> ${proj.videoLabel}</a>` : ""}
        ${proj.miniProgram ? `<button type="button" class="proj-action-btn" data-copy-mp="${proj.miniProgram}"><i class="fa-brands fa-weixin"></i> 复制小程序口令</button>` : ""}
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-tags"></i> 核心技术与设计关键词</div>
        <div class="r-tags">
          ${proj.tags.map((t) => `<span class="r-tag">${t}</span>`).join("")}
        </div>
      </div>

      <div class="r-card">
        <div class="r-section-label"><i class="fa-solid fa-sparkles"></i> 核心设计与实现亮点</div>
        <ul class="r-list">
          ${proj.bullets.map(([k, v]) => `<li><strong>${k}：</strong>${v}</li>`).join("")}
        </ul>
      </div>

      <div class="proj-nav-row">
        <button type="button" class="proj-action-btn" data-jump-proj="${prev.id}">
          <i class="fa-solid fa-arrow-left"></i> ${prev.shortName}
        </button>
        <button type="button" class="proj-action-btn" data-jump-proj="${next.id}">
          ${next.shortName} <i class="fa-solid fa-arrow-right"></i>
        </button>
      </div>
    `;
  }

  function bindDrawerInteractions() {
    const jumpProjBtn = drawerBody.querySelector("#btn-jump-projects");
    if (jumpProjBtn) jumpProjBtn.addEventListener("click", () => enterProjectsGalaxy());

    const filterBar = drawerBody.querySelector("#game-filter-bar");
    if (filterBar) {
      filterBar.querySelectorAll(".game-filter-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeGameCat = btn.dataset.cat;
          for (const control of filterBar.children) {
            control.classList.toggle("is-active", control === btn);
            control.setAttribute("aria-pressed", control === btn);
          }
          for (const card of drawerBody.querySelectorAll(".game-item-card")) {
            card.hidden = state.activeGameCat !== "全部" && card.dataset.cat !== state.activeGameCat;
          }
        });
      });
    }

    drawerBody.querySelectorAll("[data-jump-proj]").forEach((btn) => {
      btn.addEventListener("click", () => handleItemClick(btn.dataset.jumpProj));
    });

    drawerBody.querySelectorAll("[data-copy-mp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const text = btn.dataset.copyMp;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(() => showToast("已复制微信小游戏口令，粘贴到微信即可打开！"));
        } else {
          showToast(text);
        }
      });
    });
  }

  function openDrawerForItem(item) {
    resetAllInspectYaws();
    state.selectedId = item.id;
    drawer.style.setProperty("--drawer-color", item.color);
    drawerIcon.style.background = "";
    if (item.iconImg) {
      drawerIcon.innerHTML = `<img src="${item.iconImg}" alt="${item.name}">`;
    } else {
      drawerIcon.innerHTML = `<i class="${item.icon}"></i>`;
    }
    drawerKicker.textContent = item.en || "DETAIL";
    drawerTitle.textContent = item.fullName || item.name;

    if (item.id === "basic") drawerBody.innerHTML = renderBasicContent();
    else if (item.id === "netease") drawerBody.innerHTML = renderNetEaseContent();
    else if (item.id === "skills") drawerBody.innerHTML = renderSkillsContent();
    else if (item.id === "games") drawerBody.innerHTML = renderGamesContent();
    else if (item.projectData) drawerBody.innerHTML = renderProjectDetailContent(item.projectData);

    drawerBody.scrollTop = 0;
    bindDrawerInteractions();
    drawer.classList.add("is-open");
    drawer.inert = false;
    drawer.setAttribute("aria-hidden", "false");
    if (!reduceMotion.matches) drawerBody.animate(
      [{ opacity: 0.35, transform: "translateY(7px)" }, { opacity: 1, transform: "none" }],
      { duration: 240, easing: "cubic-bezier(.22,.8,.22,1)" }
    );
    focusOnItem(item);
    updateHudChrome();
  }

  function closeDrawer(recenter) {
    state.selectedId = null;
    state.hoveredId = null;
    pendingHover = null;
    canvas.classList.remove("is-hovering");
    resetAllInspectYaws();
    drawer.classList.remove("is-open");
    drawer.inert = true;
    drawer.setAttribute("aria-hidden", "true");
    if (recenter !== false) resetCamera(true);
    updateHudChrome();
  }

  function enterProjectsGalaxy() {
    state.mode = "projects";
    state.selectedId = null;
    state.hoveredId = null;
    drawer.classList.remove("is-open");
    drawer.inert = true;
    drawer.setAttribute("aria-hidden", "true");
    mainCluster.visible = false;
    projCluster.visible = true;
    state.cam.dist = Math.max(state.cam.dist, 14);
    rebuildPins();
    resetCamera(true);
    updateHudChrome();
  }

  function returnToMainGalaxy() {
    state.mode = "main";
    state.selectedId = null;
    state.hoveredId = null;
    drawer.classList.remove("is-open");
    drawer.inert = true;
    drawer.setAttribute("aria-hidden", "true");
    projCluster.visible = false;
    mainCluster.visible = true;
    state.cam.dist = Math.max(state.cam.dist, 16);
    rebuildPins();
    resetCamera(true);
    updateHudChrome();
  }

  function handleItemClick(id) {
    if (state.mode === "main" && id === "projects") {
      enterProjectsGalaxy();
      return;
    }
    const item = getActiveItems().find((it) => it.id === id);
    if (!item) return;
    if (state.selectedId === id) closeDrawer(true);
    else openDrawerForItem(item);
  }

  function renderDigest() {
    digestEl.innerHTML = `
      <div class="digest-card">
        <div class="digest-heading"><i class="fa-solid fa-earth-asia" style="color:#3b82f6;"></i> 基础信息与教育背景</div>
        ${renderBasicContent()}
      </div>
      <div class="digest-card">
        <div class="digest-heading"><i class="fa-solid fa-briefcase" style="color:#ef4444;"></i> 工作经历 · 网易互娱</div>
        ${renderNetEaseContent()}
      </div>
      <div class="digest-card is-wide">
        <div class="digest-heading"><i class="fa-solid fa-cubes" style="color:#8b5cf6;"></i> 公开项目作品集（6 项）</div>
        <div class="r-grid-2">
          ${PROJECTS_DATA.map(
            (p) => `
            <div class="r-card" style="display:flex;flex-direction:column;gap:8px;">
              ${
                p.blogUrl
                  ? `<a class="proj-cover" href="${encodeURI(p.blogUrl)}" style="height:126px;--proj-grad:${p.grad};">
                      ${p.cover ? `<img src="${p.cover}" alt="${p.name}">` : ""}
                      <div class="proj-cover-overlay"></div>
                      <span class="proj-cover-link-badge">查看博客帖子 ↗</span>
                      <div class="proj-cover-content">
                        <strong style="font-size:15px;">${p.name}</strong>
                        <div class="proj-cover-sub">${p.event} · ${p.period}</div>
                      </div>
                    </a>`
                  : `<div class="proj-cover is-static" style="height:126px;--proj-grad:${p.grad};">
                      ${p.cover ? `<img src="${p.cover}" alt="${p.name}">` : ""}
                      <div class="proj-cover-overlay"></div>
                      <span class="proj-cover-link-badge">博客帖子待补充</span>
                      <div class="proj-cover-content">
                        <strong style="font-size:15px;">${p.name}</strong>
                        <div class="proj-cover-sub">${p.event} · ${p.period}</div>
                      </div>
                    </div>`
              }
              <ul class="r-list">${p.bullets
                .slice(0, 3)
                .map(([k, v]) => `<li><strong>${k}：</strong>${v}</li>`)
                .join("")}</ul>
              <div class="proj-actions" style="margin-top:auto;padding-top:4px;">
                ${p.blogUrl ? `<a class="proj-action-btn" href="${p.blogUrl}"><i class="fa-solid fa-book-open"></i> 站内报告</a>` : ""}
                ${p.videoUrl ? `<a class="proj-action-btn" href="${p.videoUrl}" target="_blank" rel="noopener"><i class="fa-solid fa-play"></i> 演示视频</a>` : ""}
                <button type="button" class="proj-action-btn" data-digest-focus="${p.id}"><i class="fa-solid fa-cube"></i> 3D 查看</button>
              </div>
            </div>`
          ).join("")}
        </div>
      </div>
      <div class="digest-card">
        <div class="digest-heading"><i class="fa-solid fa-microchip" style="color:#10b981;"></i> 技能核心</div>
        ${renderSkillsContent()}
      </div>
      <div class="digest-card">
        <div class="digest-heading"><i class="fa-solid fa-gamepad" style="color:#f59e0b;"></i> 游戏宇宙（5,100h+）</div>
        <div style="font-size:12.5px;color:var(--realm-text-muted);line-height:1.6;">
          Steam 库总价值 15,000+ 元，总游玩时长 5,100h+，覆盖 FPS、动作竞技、开放世界 RPG、魂系/箱庭、CRPG、模拟经营与卡牌捉宠等全品类。
        </div>
        <div class="r-tags">
          ${GAMES_DATA.map((g) => `<span class="r-tag">${g.name}</span>`).join("")}
        </div>
      </div>
    `;

    digestEl.querySelectorAll("[data-digest-focus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.digestFocus;
        stage.scrollIntoView({ behavior: reduceMotion.matches ? "instant" : "smooth", block: "center" });
        if (state.mode !== "projects") enterProjectsGalaxy();
        if (state.selectedId !== pid) handleItemClick(pid);
      });
    });
    const jumpBtn = digestEl.querySelector("#btn-jump-projects");
    if (jumpBtn) {
      jumpBtn.addEventListener("click", () => {
        stage.scrollIntoView({ behavior: reduceMotion.matches ? "instant" : "smooth", block: "center" });
        enterProjectsGalaxy();
      });
    }
  }

  /* =========================================================================
     RESIZE, RAYCAST & MAIN WEBGL ANIMATION LOOP
     ========================================================================= */

  let pixelRatio = 0;

  function resize() {
    // The CSS box can change after navigation without a window resize.
    const { width, height } = canvas.getBoundingClientRect();
    if (disposed || !width || !height) return false;
    const maxDpr = isMobileAbout ? 1.25 : 2;
    const maxPx = isMobileAbout ? 1200000 : 3800000;
    const ratio = Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(maxPx / (width * height)));
    const layoutChanged = width !== state.width || height !== state.height;
    if (!layoutChanged && pixelRatio === ratio) return false;

    pixelRatio = ratio;
    renderer.setDrawingBufferSize(width, height, ratio);
    const dbW = Math.max(1, Math.round(width * ratio));
    const dbH = Math.max(1, Math.round(height * ratio));
    rtGlassBack.setSize(Math.max(128, Math.round(dbW * 0.5)), Math.max(128, Math.round(dbH * 0.5)));
    pdhGlassFrontMat.uniforms.uResolution.value.set(dbW, dbH);
    if (!layoutChanged) return true;
    state.width = width;
    state.height = height;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    if (!state.selectedId) {
      state.targetCam.dist = calcAdaptiveOverviewDist(state.mode === "main" ? 19.4 : 22.4);
    } else {
      const sel = getActiveItems().find((it) => it.id === state.selectedId);
      if (sel) focusOnItem(sel);
    }
    return true;
  }

  function pickAt(clientX, clientY, rect = canvas.getBoundingClientRect()) {
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const targets = state.mode === "main" ? hitMeshesMain : hitMeshesProj;
    const hits = raycaster.intersectObjects(targets.filter(m => m.parent.visible), false);
    if (hits.length > 0) return hits[0].object.userData.itemId;
    return null;
  }

  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  const canvasObserver = new ResizeObserver(() => {
    // A resize clears the WebGL buffer after the frame callback. Repaint before display.
    if (resize() && rafId) renderGalaxyFrame();
  });
  let pendingHover = null;
  let hoverYaw = 0, hoverPitch = 0;
  const stageObserver = new IntersectionObserver(([entry]) => {
    if (disposed) return;
    if (!root.isConnected) return cleanup();
    if (!entry.isIntersecting) {
      cancelAnimationFrame(rafId);
      rafId = lastTs = 0;
    } else if (!rafId) {
      rafId = requestAnimationFrame(tick);
    }
  });

  // Project the center and the orbit clearance in screen pixels. Try the
  // previous position first so labels don't switch sides while models bob.
  function layoutProjectPins() {
    const { width, height, selectedId } = state;
    const bodies = [];
    const labels = [];
    const focal = camera.projectionMatrix.elements[5] * height / 2;
    for (const item of PROJECT_ITEMS) {
      const entry = meshRegistry.get(item.id);
      const pin = pinNodes.get(item.id);
      const active = selectedId === item.id;
      entry.wrapper.visible = !selectedId || active;
      projVec.copy(entry.wrapper.position).applyMatrix4(camera.matrixWorldInverse);
      const scale = focal / -projVec.z;
      projVec.applyMatrix4(camera.projectionMatrix);
      const x = (1 + projVec.x) * width / 2;
      const y = (1 - projVec.y) * height / 2;
      const hidden = !entry.wrapper.visible || projVec.z >= 1 || projVec.z <= -1 ||
        (active && isBottomDrawerLayout()) || x < 0 || x > width || y < 0 || y > height;
      pin.classList.toggle("is-hidden", hidden);
      if (hidden) continue;
      pin.classList.toggle("is-hovered", state.hoveredId === item.id);
      pin.classList.toggle("is-active", active);
      const radius = item.hitRadius * scale * entry.inner.scale.x;
      bodies.push({ x, y, radius, pin, entry, active });
    }
    const overlap = (a, b) => Math.abs(a.x - b.x) < a.w + b.w + 4 && Math.abs(a.y - b.y) < a.h + b.h + 4;
    const clamp = THREE.MathUtils.clamp;
    for (const { x, y, radius, pin, entry, active } of bodies) {
      const ratio = active ? 0.95 : width < 720 ? 0.77 : 0.84;
      const size = pinSizes.get(pin) || { w: pin.offsetWidth, h: pin.offsetHeight };
      const w = size.w * ratio / 2, h = size.h * ratio / 2;
      const dx = radius + w + 7, dy = radius + h + 7;
      const outer = x < width / 2 ? -1 : 1;
      const options = [
        [0, -dy], [0, dy], [outer * dx, 0], [-outer * dx, 0],
        [outer * (w + 0.71 * radius), -h - 0.71 * radius],
        [outer * (w + 0.71 * radius), h + 0.71 * radius],
        [-outer * (w + 0.71 * radius), -h - 0.71 * radius],
        [-outer * (w + 0.71 * radius), h + 0.71 * radius],
      ];
      if (width < 720) {
        options.push([0, -1.55 * dy], [0, 1.55 * dy], [outer * 0.75 * dx, -dy], [outer * 0.75 * dx, dy]);
      }
      let best, cost = Infinity;
      for (let i = 0; i < options.length; i++) {
        const [ox, oy] = options[i];
        const box = {
          x: clamp(x + ox, w + 6, width - w - 6),
          y: clamp(y + oy, h + 65, height - h - 96), w, h,
        };
        let score = i === entry.pinSide && !active ? -6 : i;
        score += 0.18 * Math.hypot(box.x - x - ox, box.y - y - oy);
        if (box.y - h < 106 && Math.abs(box.x - width / 2) < w + 166) score += 90;
        if (labels.some(other => overlap(box, other))) score += 360;
        for (const body of bodies) {
          const gap = Math.hypot(Math.max(0, Math.abs(body.x - box.x) - w), Math.max(0, Math.abs(body.y - box.y) - h));
          score += Math.max(0, body.radius - gap) * 3;
        }
        if (score < cost) {
          best = { ...box, side: i };
          cost = score;
        }
      }
      if (!active) entry.pinSide = best.side;
      labels.push(best);
      pin.style.transform = `translate3d(${best.x.toFixed(1)}px,${best.y.toFixed(1)}px,0) translate(-50%,-50%) scale(${ratio})`;
    }
  }

  function tick(ts) {
    if (!document.body.contains(root)) {
      cleanup();
      return;
    }

    const dt = lastTs ? Math.max(0.001, Math.min(0.05, (ts - lastTs) / 1000)) : 0.016;
    lastTs = ts;
    const motionDt = reduceMotion.matches ? 0 : dt;
    elapsed += motionDt;
    if (pendingHover) {
      const { clientX, clientY } = pendingHover;
      const rect = canvas.getBoundingClientRect();
      state.hoveredId = pickAt(clientX, clientY, rect);
      canvas.classList.toggle("is-hovering", !!state.hoveredId);
      state.pointer.nx = reduceMotion.matches ? 0 : pointerNdc.x;
      state.pointer.ny = reduceMotion.matches ? 0 : -pointerNdc.y;
      pendingHover = null;
    }

    if (!state.pointer.down && !state.selectedId && !state.hoveredId) {
      state.targetCam.yaw += motionDt * 0.032;
    }

    const ease = reduceMotion.matches ? 1 : 1 - Math.exp(-(state.pointer.down ? 28 : 9) * dt);
    state.cam.yaw += (state.targetCam.yaw - state.cam.yaw) * ease;
    state.cam.pitch += (state.targetCam.pitch - state.cam.pitch) * ease;
    state.cam.dist += (state.targetCam.dist - state.cam.dist) * ease;
    state.cam.tx += (state.targetCam.tx - state.cam.tx) * ease;
    state.cam.ty += (state.targetCam.ty - state.cam.ty) * ease;
    state.cam.tz += (state.targetCam.tz - state.cam.tz) * ease;
    state.cam.shiftX += (state.targetCam.shiftX - state.cam.shiftX) * ease;

    const parallax = state.pointer.down || reduceMotion.matches ? 0 : 1;
    const follow = reduceMotion.matches ? 1 : 1 - Math.exp(-14 * dt);
    hoverYaw += (parallax * state.pointer.nx * 0.06 - hoverYaw) * follow;
    hoverPitch += (parallax * state.pointer.ny * 0.04 - hoverPitch) * follow;
    const pYaw = state.cam.yaw + hoverYaw;
    const pPitch = THREE.MathUtils.clamp(state.cam.pitch + hoverPitch, -0.15, 1.15);

    const cosP = Math.cos(pPitch);
    const camX = state.cam.tx + Math.sin(pYaw) * cosP * state.cam.dist;
    const camY = state.cam.ty + Math.sin(pPitch) * state.cam.dist;
    const camZ = state.cam.tz + Math.cos(pYaw) * cosP * state.cam.dist;

    const rightX = Math.cos(pYaw) * state.cam.shiftX;
    const rightZ = -Math.sin(pYaw) * state.cam.shiftX;

    camera.position.set(camX + rightX, camY, camZ + rightZ);
    camera.lookAt(state.cam.tx + rightX, state.cam.ty, state.cam.tz + rightZ);

    camera.updateMatrixWorld();
    glimmerUniforms.uTime.value = elapsed;
    glimmerUniforms.uAspect.value = camera.aspect || 1.6;
    glimmerUniforms.uDpr.value = renderer.getPixelRatio();
    glimmerUniforms.uReduced.value = reduceMotion.matches ? 1.0 : 0.0;
    const hasPtr = Math.abs(state.pointer.nx) > 1e-4 || Math.abs(state.pointer.ny) > 1e-4;
    glimmerUniforms.uPointer.value.set(state.pointer.nx, state.pointer.ny);
    glimmerUniforms.uPointerActive.value += ((hasPtr ? 1.0 : 0.0) - glimmerUniforms.uPointerActive.value) * Math.min(1, dt * 6);
    glimmerUniforms.uCamDrift.value.set(
      -Math.sin(pYaw) * 0.24 - hoverYaw * 1.4,
      (pPitch - 0.32) * 0.22 - hoverPitch * 1.2
    );
    for (let i = 0; i < shaderUniforms.length; i++) {
      shaderUniforms[i].uTime.value = elapsed;
    }
    // Reset inspect pivots to neutral before animators so lookAt() computes cleanly in camera space
    for (const entry of meshRegistry.values()) {
      if (entry.inspectPivot.rotation.y !== 0) {
        entry.inspectPivot.rotation.y = 0;
        entry.inspectPivot.updateMatrixWorld(true);
      }
    }

    for (let i = 0; i < animators.length; i++) animators[i](elapsed, motionDt, dt);

    // Apply smooth vertical-axis turntable spin ONLY to the focused artifact (outer view stays untouched)
    const inspectEase = reduceMotion.matches ? 1 : 1 - Math.exp(-(state.pointer.down ? 24 : 11) * dt);
    for (const entry of meshRegistry.values()) {
      const targetYaw = state.selectedId === entry.item.id ? entry.inspectTargetYaw : 0;
      if (state.selectedId !== entry.item.id && Math.abs(entry.inspectYaw) > Math.PI) {
        entry.inspectYaw = Math.atan2(Math.sin(entry.inspectYaw), Math.cos(entry.inspectYaw));
      }
      entry.inspectYaw += (targetYaw - entry.inspectYaw) * inspectEase;
      entry.inspectPivot.rotation.y = entry.inspectYaw;
    }

    const activeItems = getActiveItems();
    for (const item of activeItems) {
      const entry = meshRegistry.get(item.id);
      if (!entry) continue;
      const isHovered = state.hoveredId === item.id;
      const isSelected = state.selectedId === item.id;

      const bob = Math.sin(elapsed * 1.35 + entry.phase) * 0.14;
      entry.wrapper.position.y = entry.baseY + bob;

      const targetScale = isSelected ? 1.08 : isHovered ? 1.09 : (state.selectedId && !item.projectData ? 0.001 : 1.0);
      const nextScale = entry.inner.scale.x + (targetScale - entry.inner.scale.x) * ease;
      entry.inner.scale.setScalar(nextScale);

      if (item.projectData) continue;
      const bottomSheet = isBottomDrawerLayout();
      // Spotlight only the focused planet during focus so background planets never photobomb expanded showcase arrays!
      entry.wrapper.visible = !(state.selectedId && !isSelected && nextScale < 0.04);
      const pinEl = pinNodes.get(item.id);
      if (pinEl) {
        const yAnchor = item.pinBelow && !isSelected ? item.pinY : Math.abs(item.pinY);
        projVec.set(item.pos[0], entry.wrapper.position.y + yAnchor * nextScale, item.pos[2]);
        projVec.project(camera);
        if (projVec.z < 1 && projVec.z > -1) {
          let sx = (projVec.x * 0.5 + 0.5) * state.width;
          let sy = (-projVec.y * 0.5 + 0.5) * state.height;
          const bottomPad = item.pinBelow && !isSelected ? 128 : 96;
          sx = Math.max(85, Math.min(state.width - 85, sx));
          sy = Math.max(76, Math.min(state.height - bottomPad, sy));

          const distToCam = camera.position.distanceTo(entry.wrapper.position);
          const pinScale = Math.max(0.76, Math.min(1.04, 15.8 / Math.max(5.5, distToCam)));
          const yShift = item.pinBelow && !isSelected ? "0%" : "-100%";
          pinEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, ${yShift}) scale(${pinScale.toFixed(3)})`;
          pinEl.style.zIndex = String(Math.round(500 - distToCam * 10));
          pinEl.classList.toggle("is-hovered", isHovered);
          pinEl.classList.toggle("is-active", isSelected);
          const hideDuringFocus = state.selectedId && (state.selectedId !== item.id || bottomSheet);
          pinEl.classList.toggle("is-hidden", !!hideDuringFocus);
        } else {
          pinEl.classList.add("is-hidden");
        }
      }
    }

    // Keep every 2D backdrop glow sprite strictly behind its 3D sculpture along the camera ray (zero z-slicing!)
    scene.updateMatrixWorld(false);
    for (let i = 0; i < glowSprites.length; i++) {
      const sp = glowSprites[i];
      const parent = sp.parent;
      if (!parent) continue;
      parent.getWorldPosition(_glowParentW);
      _glowDir.subVectors(_glowParentW, camera.position);
      const dist = _glowDir.length();
      if (dist > 0.01) {
        _glowDir.divideScalar(dist);
        const pb = sp.userData.pushBack || 2.6;
        _glowTargetW.copy(_glowParentW).addScaledVector(_glowDir, pb);
        parent.worldToLocal(_glowTargetW);
        sp.position.copy(_glowTargetW);
        const sComp = sp.userData.baseScale * ((dist + pb) / dist);
        sp.scale.set(sComp, sComp, 1);
      }
    }

    if (state.mode === "projects") layoutProjectPins();
    renderGalaxyFrame();
    rafId = requestAnimationFrame(tick);
  }

  /* =========================================================================
     POINTER, PINCH-ZOOM, WHEEL & KEYBOARD HANDLERS
     ========================================================================= */

  const activePointers = new Map();
  const pinchState = { active: false, lastDist: 0, didPinch: false };

  function getPinchDistance() {
    const it = activePointers.values();
    const p1 = it.next().value;
    const p2 = it.next().value;
    if (!p1 || !p2) return 0;
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
  }

  function preventSafariGesture(e) {
    e.preventDefault();
  }

  function onPointerDown(e) {
    if (e.pointerType !== "touch" && e.button !== undefined && e.button !== 0) return;
    if (e.pointerType !== "touch" && !e.isPrimary) return;
    pendingHover = null;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 1) {
      pinchState.active = false;
      pinchState.didPinch = false;
      pinchState.lastDist = 0;
      state.pointer.id = e.pointerId;
      state.pointer.down = true;
      state.pointer.moved = false;
      state.pointer.startX = e.clientX;
      state.pointer.startY = e.clientY;
      state.pointer.lastX = e.clientX;
      state.pointer.lastY = e.clientY;
      canvas.classList.add("is-dragging");
    } else if (activePointers.size === 2) {
      pinchState.active = true;
      pinchState.didPinch = true;
      pinchState.lastDist = getPinchDistance();
      state.pointer.moved = true;
      state.pointer.down = true;
      canvas.classList.add("is-dragging");
    }
  }

  function onPointerMove(e) {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePointers.size >= 2) {
        const dist = getPinchDistance();
        if (pinchState.lastDist > 4 && dist > 4) {
          const limit = Math.max(30, calcAdaptiveOverviewDist(state.mode === "main" ? 19.4 : 22.4));
          const ratio = pinchState.lastDist / dist;
          state.targetCam.dist = THREE.MathUtils.clamp(state.targetCam.dist * ratio, 5.8, limit);
        }
        pinchState.lastDist = dist;
        return;
      }
    }

    if (state.pointer.down && !pinchState.active) {
      if (e.pointerId !== state.pointer.id) return;
      const dx = e.clientX - state.pointer.lastX;
      const dy = e.clientY - state.pointer.lastY;
      state.pointer.lastX = e.clientX;
      state.pointer.lastY = e.clientY;
      if (Math.hypot(e.clientX - state.pointer.startX, e.clientY - state.pointer.startY) > 6) {
        state.pointer.moved = true;
      }
      if (state.selectedId) {
        const selEntry = meshRegistry.get(state.selectedId);
        if (selEntry) {
          selEntry.inspectTargetYaw += dx * 0.0105;
        }
      } else {
        state.targetCam.yaw -= dx * 0.0068;
        state.targetCam.pitch = Math.max(-0.08, Math.min(1.08, state.targetCam.pitch + dy * 0.0052));
      }
    } else if (e.pointerType !== "touch" && e.isPrimary) {
      pendingHover = e;
    }
  }

  function clearHover() {
    pendingHover = null;
    state.pointer.nx = state.pointer.ny = 0;
    state.hoveredId = null;
    canvas.classList.remove("is-hovering");
  }

  function releasePointer(e, allowClick) {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);

    if (activePointers.size >= 2) {
      pinchState.lastDist = getPinchDistance();
      return;
    }

    if (activePointers.size === 1) {
      // One finger remains after pinch: smoothly hand off to 1-finger drag with zero jump
      const [remId, remPos] = activePointers.entries().next().value;
      pinchState.active = false;
      pinchState.lastDist = 0;
      state.pointer.id = remId;
      state.pointer.lastX = remPos.x;
      state.pointer.lastY = remPos.y;
      state.pointer.moved = true;
      return;
    }

    const wasClick = allowClick && !pinchState.didPinch && !state.pointer.moved;
    pinchState.active = false;
    pinchState.didPinch = false;
    pinchState.lastDist = 0;
    state.pointer.down = false;
    canvas.classList.remove("is-dragging");
    clearHover();

    if (wasClick) {
      const hit = pickAt(e.clientX, e.clientY);
      if (hit) handleItemClick(hit);
      else if (state.selectedId) closeDrawer(true);
    }
  }

  function cancelDrag(e) {
    releasePointer(e, false);
  }

  function onPointerUp(e) {
    releasePointer(e, true);
  }

  function onWheel(e) {
    if (e.metaKey || !e.deltaY) return;
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? state.height : 1);
    const limit = Math.max(30, calcAdaptiveOverviewDist(state.mode === "main" ? 19.4 : 22.4));
    const speed = e.ctrlKey ? 0.032 : 0.01;
    const next = THREE.MathUtils.clamp(state.targetCam.dist + delta * speed, 5.8, limit);
    if (next === state.targetCam.dist) return;
    e.preventDefault();
    state.targetCam.dist = next;
  }

  function onKeyDown(e) {
    if (e.key === "Escape" && !e.defaultPrevented) {
      if (state.selectedId) closeDrawer(true);
      else if (state.mode === "projects") returnToMainGalaxy();
    }
  }

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerleave", clearHover);
  canvas.addEventListener("lostpointercapture", cancelDrag);
  canvas.addEventListener("pointercancel", cancelDrag);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("gesturestart", preventSafariGesture, { passive: false });
  canvas.addEventListener("gesturechange", preventSafariGesture, { passive: false });
  canvas.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("resize", resize);

  drawerClose.addEventListener("click", () => closeDrawer(true));
  btnBackMain.addEventListener("click", () => returnToMainGalaxy());
  btnResetCam.addEventListener("click", () => resetCamera(false));
  btnToggleDigest.addEventListener("click", () => {
    if (!digestEl.children.length) renderDigest();
    digestEl.classList.add("is-visible");
    digestEl.scrollIntoView({ behavior: reduceMotion.matches ? "instant" : "smooth", block: "start" });
  });

  function cleanupIfDetached() {
    if (!root.isConnected) cleanup();
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    loaderDone = true;
    cancelAnimationFrame(loaderRaf);
    canvasObserver.disconnect();
    stageObserver.disconnect();
    pinObserver.disconnect();
    themeObserver.disconnect();
    document.removeEventListener("swup:content:replace", cleanupIfDetached);
    clearTimeout(showToast._t);
    cancelAnimationFrame(rafId);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerleave", clearHover);
    canvas.removeEventListener("lostpointercapture", cancelDrag);
    canvas.removeEventListener("pointercancel", cancelDrag);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("gesturestart", preventSafariGesture);
    canvas.removeEventListener("gesturechange", preventSafariGesture);
    canvas.removeEventListener("wheel", onWheel);
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("resize", resize);
    scene.traverse((obj) => {
      if (obj.isSkinnedMesh) obj.skeleton.dispose();
      if (obj.geometry && !(obj.geometry.userData && obj.geometry.userData.keepAlive)) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          m.map?.dispose();
          m.bumpMap?.dispose();
          m.roughnessMap?.dispose();
          m.emissiveMap?.dispose();
          m.dispose();
        });
      }
    });
    rtGlassBack.dispose();
    pdhGlassFrontMat.dispose();
    envRT.dispose();
    renderer.dispose();
    window.__ELECMARK_ABOUT_CLEANUP__ = null;
  }

  window.__ELECMARK_ABOUT_CLEANUP__ = cleanup;

  // Boot: wait until EVERY GLB 3D model, icon texture & shader compilation is ready before revealing at 100%!
  applySceneTheme();
  document.addEventListener("swup:content:replace", cleanupIfDetached);
  drawer.inert = true;
  canvasObserver.observe(canvas);
  resize();
  rebuildPins();
  resetCamera(true);
  updateHudChrome();
  digestEl.classList.add("is-visible");

  await Promise.race([
    Promise.allSettled(pendingAssets),
    new Promise((res) => setTimeout(res, 20000)),
  ]);
  if (disposed || !document.body.contains(root)) return;

  // Warm up GPU shaders & paint clean initial frame before lifting the loader veil
  resize();
  try { renderer.compile(scene, camera); } catch (_) {}
  setProgressTask("compile", 1);
  tick(performance.now());
  cancelAnimationFrame(rafId);
  rafId = 0;
  lastTs = 0;

  loaderDone = true;
  cancelAnimationFrame(loaderRaf);
  renderLoaderUi(100, "星际宇宙已就绪");
  await new Promise((res) => setTimeout(res, reduceMotion.matches ? 20 : 120));
  if (disposed || !document.body.contains(root)) return;

  root.classList.add("is-ready");
  if (loaderEl) loaderEl.classList.add("is-done");
  stageObserver.observe(stage);
  rafId = requestAnimationFrame(tick);
  // Populate below-the-fold digest right after the 3D scene reveals so its images never block startup
  setTimeout(() => {
    if (!disposed && document.body.contains(root) && !digestEl.children.length) renderDigest();
  }, 40);
})();
