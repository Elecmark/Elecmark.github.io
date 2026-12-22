(function() {
  const audioList = [];
  const isFixed = theme.plugins.aplayer.type === "fixed";
  const isMini = theme.plugins.aplayer.type === "mini";

  for (const audio of theme.plugins.aplayer.audios) {
    const audioObj = {
      name: audio.name,
      artist: audio.artist,
      url: audio.url,
      cover: audio.cover,
      lrc: audio.lrc,
      theme: audio.theme,
    };
    audioList.push(audioObj);
  }

  const hasLrc = audioList.some((a) => Boolean(a.lrc));

  if (isMini) {
    new APlayer({
      container: document.getElementById("aplayer"),
      mini: true,
      preload: "none",
      audio: audioList,
    });
  } else if (isFixed) {
    new APlayer({
      container: document.getElementById("aplayer"),
      fixed: true,
      preload: "none",
      lrcType: hasLrc ? 3 : 0,
      audio: audioList,
    });
    if (hasLrc) {
      const lrcBtn = document.querySelector(".aplayer-icon-lrc");
      if (lrcBtn) lrcBtn.click();
    }
  }
})();