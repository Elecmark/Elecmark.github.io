/* main function */

import { initTocToggle } from "../tools/tocToggle.js";
import { main } from "../main.js";
export function initTOC() {
  const utils = {
    links: [...document.querySelectorAll(".post-toc li a.nav-link")],

    updateActiveTOCLink() {
      if (!this.sections?.length) return;
      // Section positions can shift as images load. Binary search the live layout.
      let low = 0, high = this.sections.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (this.sections[mid].heading.getBoundingClientRect().top <= 100) low = mid + 1;
        else high = mid;
      }
      this.activateTOCLink(this.sections[Math.max(0, low - 1)].link);
    },

    registerTOCScroll() {
      this.sections = this.links.map(link => ({
        link,
        heading: document.getElementById(decodeURIComponent(link.hash.slice(1))),
      })).filter(section => section.heading);
    },

    activateTOCLink(target) {
      if (!target || target.classList.contains("active-current")) {
        return;
      }

      document.querySelectorAll(".post-toc .active").forEach((element) => {
        element.classList.remove("active", "active-current");
      });
      target.classList.add("active", "active-current");
      // Scroll to the active TOC item
      const tocElement = document.querySelector(".toc-content-container");
      if (!tocElement || tocElement.scrollHeight <= tocElement.clientHeight) return;
      const tocTop = tocElement.getBoundingClientRect().top;
      const scrollTopOffset =
        tocElement.offsetHeight > window.innerHeight
          ? (tocElement.offsetHeight - window.innerHeight) / 2
          : 0;
      const targetTop = target.getBoundingClientRect().top - tocTop;
      const viewportHeight = Math.max(
        document.documentElement.clientHeight,
        window.innerHeight || 0,
      );
      const distanceToCenter =
        targetTop -
        viewportHeight / 2 +
        target.offsetHeight / 2 -
        scrollTopOffset;
      const scrollTop = tocElement.scrollTop + distanceToCenter;

      tocElement.scrollTo({
        top: scrollTop,
        behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    },

    showTOCAside() {
      const openHandle = () => {
        const styleStatus = main.getStyleStatus();
        const key = "isOpenPageAside";
        if (styleStatus && styleStatus.hasOwnProperty(key)) {
          initTocToggle().pageAsideHandleOfTOC(styleStatus[key]);
        } else {
          initTocToggle().pageAsideHandleOfTOC(true);
        }
      };

      const initOpenKey = "init_open";

      if (theme.articles.toc.hasOwnProperty(initOpenKey)) {
        theme.articles.toc[initOpenKey]
          ? openHandle()
          : initTocToggle().pageAsideHandleOfTOC(false);
      } else {
        openHandle();
      }
    },
  };

  if (utils.links.length > 0) {
    utils.showTOCAside();
    utils.registerTOCScroll();
  } else {
    document
      .querySelectorAll(".toc-content-container, .toc-marker")
      .forEach((elem) => {
        elem.remove();
      });
  }

  return utils;
}
