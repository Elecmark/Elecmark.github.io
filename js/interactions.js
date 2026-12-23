const surfaces = [
  ".home-article-item:not(.kr-post)", ".kr-right", ".friends-link-container li > a > div", ".all-category-list > li",
  ".right-bottom-tools", ".paginator a", ".markdown-body a.button", ".r-card",
  ".game-item-card", ".digest-card", ".realm-btn", ".dock-chip", ".proj-action-btn", ".game-filter-btn",
].join(",");

const labels = {
  ".tool-font-adjust-plus": "放大字号",
  ".tool-font-adjust-minus": "缩小字号",
  ".tool-dark-light-toggle": "切换明暗模式",
  ".tool-scroll-to-top": "回到顶部",
  ".tool-scroll-to-bottom": "前往底部",
  ".toggle-tools-list": "更多工具",
  ".page-aside-toggle": "切换目录",
  ".go-comment": "前往评论",
  ".copy-button": "复制代码",
  ".fold-button": "折叠或展开代码",
  ".navbar-bar": "导航菜单",
  ".search-popup-trigger": "搜索",
  ".search-input-field-pre": "清空搜索",
  ".popup-btn-close": "关闭搜索",
  "[navbar-data-toggle]": "",
};

export default function initInteractions(signal) {
  const root = document.getElementById("swup");
  if (!root) return;
  // The theme uses divs and list items for a number of icon controls.
  for (const [selector, label] of Object.entries(labels)) {
    root.querySelectorAll(selector).forEach(el => {
      if (el.matches("a,button")) return;
      el.setAttribute("role", "button");
      if (label) el.setAttribute("aria-label", label);
      el.tabIndex = 0;
      el.addEventListener("keydown", event => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) el.click();
      }, { signal });
    });
  }

  const fine = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
  let surface, frame, x, y, active;
  const timers = new Map();
  function fade(el) {
    if (!el) return;
    el.classList.add("glass-leaving");
    timers.set(el, setTimeout(() => {
      el.classList.remove("glass-lit", "glass-leaving");
      timers.delete(el);
    }, 210));
  }

  function draw() {
    frame = 0;
    if (active !== surface) {
      fade(active);
      active = surface;
      if (!active) return;
      clearTimeout(timers.get(active));
      timers.delete(active);
      active.classList.remove("glass-leaving");
    }
    if (!active) return;
    const rect = active.getBoundingClientRect();
    active.style.setProperty("--gx", Math.round(x - rect.left) + "px");
    active.style.setProperty("--gy", Math.round(y - rect.top) + "px");
    active.classList.add("glass-lit");
  }

  function leave() {
    surface = null;
    if (active && !frame) frame = requestAnimationFrame(draw);
  }

  root.addEventListener("pointermove", event => {
    if (!fine.matches || event.pointerType === "touch" || event.buttons) return;
    surface = event.target.closest(surfaces);
    if (!surface && !active) return;
    x = event.clientX;
    y = event.clientY;
    if (!frame) frame = requestAnimationFrame(draw);
  }, { passive: true, signal });
  root.addEventListener("pointerleave", leave, { signal });
  window.addEventListener("scroll", leave, { passive: true, signal });
  window.addEventListener("blur", leave, { signal });
  signal.addEventListener("abort", () => {
    cancelAnimationFrame(frame);
    for (const timer of timers.values()) clearTimeout(timer);
  }, { once: true });
}
