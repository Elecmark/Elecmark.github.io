export default function imageViewer(signal) {
  const mask = document.querySelector(".image-viewer-container");
  const image = mask?.querySelector("img");
  if (!image) return;
  const images = [...document.querySelectorAll(
    ".markdown-body img, .masonry-item img, #shuoshuo-content img",
  )].filter(img => !img.closest("#about-3d-realm, a, button"));
  if (!images.length) return;

  let index, frame, scale, x, y, drag, moved, previousOverflow;
  function render() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      image.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
    });
  }
  function show(i) {
    index = (i + images.length) % images.length;
    const source = images[index];
    image.src = source.hasAttribute("lazyload") ? source.dataset.src : source.currentSrc || source.src;
    image.alt = source.alt;
    scale = 1;
    x = y = 0;
    moved = false;
    drag = null;
    render();
  }
  function close() {
    if (!mask.classList.contains("active")) return;
    mask.classList.remove("active");
    document.body.style.overflow = previousOverflow;
    cancelAnimationFrame(frame);
    frame = 0;
    drag = null;
  }
  images.forEach((img, i) => {
    img.addEventListener("click", () => {
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      mask.classList.add("active");
      show(i);
    });
  });
  image.draggable = false;
  image.addEventListener("wheel", event => {
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    const next = Math.max(.8, Math.min(4, scale * Math.exp(-delta * .0016)));
    const factor = 1 - next / scale;
    x += (event.clientX - innerWidth / 2 - x) * factor;
    y += (event.clientY - innerHeight / 2 - y) * factor;
    scale = next;
    render();
  }, { passive: false });

  image.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    moved = false;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, startX: x, startY: y };
    image.setPointerCapture(drag.id);
    image.style.cursor = "grabbing";
  });
  image.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    x = drag.startX + dx;
    y = drag.startY + dy;
    render();
  });
  image.addEventListener("lostpointercapture", () => {
    drag = null;
    image.style.cursor = "";
  });
  mask.addEventListener("click", event => {
    if (!moved || event.target === mask) close();
    moved = false;
  });
  document.addEventListener("keydown", event => {
    if (!mask.classList.contains("active")) return;
    if (event.key === "Escape") close();
    else if (["ArrowUp", "ArrowLeft"].includes(event.key)) show(index - 1);
    else if (["ArrowDown", "ArrowRight"].includes(event.key)) show(index + 1);
    else return;
    event.preventDefault();
    event.stopPropagation();
  }, { signal });
  signal.addEventListener("abort", close, { once: true });
}
