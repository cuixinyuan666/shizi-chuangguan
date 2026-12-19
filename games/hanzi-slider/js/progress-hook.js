/* 进度钩子：把游戏当前的 UI 状态存到 localStorage，供主 APP 读取/续玩 */
(function () {
  var KEY = "hanzi_slider_progress";
  var structureSel = document.getElementById('structure-select');
  var setSel = document.getElementById('set-select');

  function save() {
    try {
      var st = {
        structure: structureSel ? structureSel.value : '',
        setIndex: setSel ? setSel.value : '',
        updated: Date.now()
      };
      localStorage.setItem(KEY, JSON.stringify(st));
      // 通知父页面
      if (window.parent && window.parent !== window) {
        try { window.parent.postMessage({ type: 'gameProgress', game: 'hanzi-slider', state: st }, '*'); } catch (e) {}
      }
    } catch (e) {}
  }

  function restore() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var st = JSON.parse(raw);
      if (structureSel && st.structure) {
        structureSel.value = st.structure;
        structureSel.dispatchEvent(new Event('change'));
      }
      setTimeout(function () {
        if (setSel && st.setIndex) {
          setSel.value = st.setIndex;
          setSel.dispatchEvent(new Event('change'));
        }
      }, 100);
    } catch (e) {}
  }

  // 监听用户操作
  if (structureSel) structureSel.addEventListener('change', save);
  if (setSel) setSel.addEventListener('change', save);
  var randomBtn = document.getElementById('random-btn');
  if (randomBtn) randomBtn.addEventListener('click', function () { setTimeout(save, 50); });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('.char-unit')) setTimeout(save, 50);
  });

  window.addEventListener('DOMContentLoaded', restore);
  if (document.readyState !== 'loading') restore();
})();
