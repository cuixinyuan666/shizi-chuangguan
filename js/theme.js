/* 主题模式：浅色 / 护眼 / 夜晚，持久化保存 */
(function () {
  "use strict";
  var KEY = "shizi_theme";
  var current = "light";

  function load() {
    try { var v = localStorage.getItem(KEY); if (v && ["light","eye","night"].indexOf(v) >= 0) current = v; } catch (e) {}
  }
  function set(t) {
    if (["light","eye","night"].indexOf(t) < 0) return;
    current = t;
    try { localStorage.setItem(KEY, current); } catch (e) {}
  }
  function get() { return current; }
  function apply() {
    try { document.body.setAttribute("data-theme", current); } catch (e) {}
    // 同步系统状态栏颜色（可选）
    try {
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", current === "night" ? "#1a1a24" : (current === "eye" ? "#e8edd8" : "#ff8a3d"));
    } catch (e) {}
  }

  load();
  // 尽早在 DOM 就绪时应用，避免闪屏
  if (document.body) apply();
  else document.addEventListener("DOMContentLoaded", apply);

  window.Theme = { set: set, get: get, apply: apply };
})();
