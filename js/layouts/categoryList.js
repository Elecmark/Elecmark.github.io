export default function initCategoryList() {
  for (const list of document.querySelectorAll(".all-category-list-child")) {
    const item = list.parentElement;
    const link = item.querySelector(":scope > a");
    if (!link) continue;
    const control = document.createElement("button");
    control.type = "button";
    control.className = "category-toggle";
    control.innerHTML = '<i class="fa-solid fa-chevron-down" aria-hidden="true"></i>';
    control.setAttribute("aria-label", link.textContent.trim() + "子分类");
    control.setAttribute("aria-expanded", "false");
    list.inert = true;
    list.before(control);

    // Let the grid track animate its natural height, including nested categories.
    const panel = document.createElement("div");
    panel.className = "category-panel";
    list.before(panel);
    panel.append(list);
    item.addEventListener("click", event => {
      if (event.target.closest("li") !== item || event.target.closest("a")) return;
      const open = control.getAttribute("aria-expanded") !== "true";
      control.setAttribute("aria-expanded", open);
      list.inert = !open;
    });
  }
}
