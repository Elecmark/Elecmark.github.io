import { navigationState } from "../utils.js";

export const navbarShrink = {
  init() {
    const navbar = document.querySelector(".navbar-container");
    this.navbarHeight = navbar?.offsetHeight || 70;
    this.shrink(window.scrollY);

    const toggle = document.querySelector(".navbar-bar");
    const setOpen = (open) => {
      document.body.classList.toggle("navbar-drawer-show", open);
      toggle?.setAttribute("aria-expanded", open);
    };
    setOpen(false);
    toggle?.addEventListener("click", () => {
      setOpen(!document.body.classList.contains("navbar-drawer-show"));
    });
    navbar?.addEventListener("click", event => {
      if (event.target.closest(".window-mask, .navbar-drawer a, .logo-title, .tag-count-item")) setOpen(false);
    });
    for (const trigger of document.querySelectorAll(".navbar-item > a.has-dropdown")) {
      trigger.removeAttribute("onclick");
      trigger.addEventListener("click", event => event.preventDefault());
    }
    navbar?.addEventListener("keydown", event => {
      if (event.key === "Escape" && document.body.classList.contains("navbar-drawer-show")) {
        event.preventDefault();
        setOpen(false);
        toggle?.focus();
      }
    });
    for (const control of document.querySelectorAll("[navbar-data-toggle]")) {
      const id = control.getAttribute("navbar-data-toggle");
      const menu = document.querySelector(`[data-target="${CSS.escape(id)}"]`);
      if (!menu) continue;
      control.setAttribute("aria-expanded", !menu.classList.contains("hidden"));
      control.addEventListener("click", () => {
        const open = !menu.classList.toggle("hidden");
        control.setAttribute("aria-expanded", open);
        control.querySelector(".fa-chevron-right")?.classList.toggle("icon-rotated", open);
      });
    }
  },

  shrink(scrollTop) {
    document.body.classList.toggle("navbar-shrink", scrollTop > this.navbarHeight);
  },
};

window.swup?.hooks.on("page:view", () => {
  navigationState.isNavigating = false;
});
window.swup?.hooks.on("visit:start", () => {
  navigationState.isNavigating = true;
  document.body.classList.remove("navbar-shrink", "navbar-drawer-show");
});
