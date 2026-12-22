/*
author: @jiangwen5945 & EvanNotFound
*/
export const config = {
  usrTypeSpeed: theme.home_banner.subtitle.typing_speed,
  usrBackSpeed: theme.home_banner.subtitle.backing_speed,
  usrBackDelay: theme.home_banner.subtitle.backing_delay,
  usrStartDelay: theme.home_banner.subtitle.starting_delay,
  usrLoop: theme.home_banner.subtitle.loop,
  usrSmartBackspace: theme.home_banner.subtitle.smart_backspace,
  usrHitokotoAPI: theme.home_banner.subtitle.hitokoto.api,
};

export default function initTyped(id, signal) {
  const {
    usrTypeSpeed,
    usrBackSpeed,
    usrBackDelay,
    usrStartDelay,
    usrLoop,
    usrSmartBackspace,
    usrHitokotoAPI,
  } = config;

  function typing(strings) {
    if (signal.aborted) return;
    const subtitle = document.getElementById(id);
    if (!subtitle) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      subtitle.textContent = strings[0] || "";
      return;
    }
    const st = new Typed("#" + id, {
      strings,
      typeSpeed: usrTypeSpeed || 100,
      smartBackspace: usrSmartBackspace || false,
      backSpeed: usrBackSpeed || 80,
      backDelay: usrBackDelay || 1500,
      loop: usrLoop || false,
      startDelay: usrStartDelay || 500,
    });
    signal.addEventListener("abort", () => st.destroy(), { once: true });
  }

  if (theme.home_banner.subtitle.hitokoto.enable) {
    fetch(usrHitokotoAPI)
      .then((response) => response.json())
      .then((data) => {
        if (data.from_who && theme.home_banner.subtitle.hitokoto.show_author) {
          typing([data.hitokoto + "——" + data.from_who]);
        } else {
          typing([data.hitokoto]);
        }
      })
      .catch(console.error);
  } else {
    typing([...theme.home_banner.subtitle.text]);
  }
}
