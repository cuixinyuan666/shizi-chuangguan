/* 推箱子：地图数据来自 shunyue1320/sokoban（MIT，100 关），渲染与遥控器交互改写为电视/手机适配版 */
(function () {
  'use strict';
  var canvas = document.getElementById('cv'), ctx = canvas.getContext('2d');
  var stage = document.getElementById('stage');
  var lvText = document.getElementById('lvText'), lvTotal = document.getElementById('lvTotal');
  var stepText = document.getElementById('stepText');
  var overlay = document.getElementById('overlay'), ovEmoji = document.getElementById('ovEmoji');
  var ovTitle = document.getElementById('ovTitle'), ovDesc = document.getElementById('ovDesc'), ovBtn = document.getElementById('ovBtn');
  var toastEl = document.getElementById('toast');
  var KEY = 'sokoban_level_v1';

  var levelIndex = 0, steps = 0;
  var state = 'ready'; // ready | playing | solved
  var walls = null, goals = null, boxes = [], player = { x: 0, y: 0 };
  var bbox = { x0: 0, y0: 0, w: 16, h: 16 };
  var cell = 32, dpr = 1, toastTimer = null, audioCtx = null;
  var TOTAL = (typeof levels !== 'undefined' && levels.length) ? levels.length : 1;
  lvTotal.textContent = String(TOTAL);

  function isTVMode() { try { return !!(window.__TV_MODE__ || (window.parent && window.parent.__TV_MODE__)); } catch (e) { return false; } }
  var TV = isTVMode();

  function soundOn() { try { return localStorage.getItem('shizi_sound_on') !== '0'; } catch (e) { return true; } }
  function tone(freq, dur, type, vol) {
    if (!soundOn()) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var t0 = audioCtx.currentTime;
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(vol || 0.08, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }

  function loadLevel(idx) {
    idx = Math.max(0, Math.min(TOTAL - 1, idx));
    levelIndex = idx;
    var raw = levels[levelIndex];
    var rows = raw.length, cols = raw[0].length;
    walls = []; goals = [];
    boxes = [];
    var minX = cols, maxX = 0, minY = rows, maxY = 0;
    for (var y = 0; y < rows; y++) {
      walls[y] = []; goals[y] = [];
      for (var x = 0; x < cols; x++) {
        var v = raw[y][x];
        walls[y][x] = v === 1;
        goals[y][x] = v === 2 || v === 5;
        if (v !== 0) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
        if (v === 3 || v === 5) boxes.push({ x: x, y: y });
        if (v === 4) player = { x: x, y: y };
      }
    }
    if (minX > maxX) { minX = 0; maxX = cols - 1; minY = 0; maxY = rows - 1; }
    bbox = { x0: minX, y0: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
    steps = 0;
    updateHud();
    resize();
    draw();
  }

  function updateHud() {
    lvText.textContent = String(levelIndex + 1);
    stepText.textContent = String(steps);
  }

  function boxAt(x, y) {
    for (var i = 0; i < boxes.length; i++) if (boxes[i].x === x && boxes[i].y === y) return i;
    return -1;
  }
  function isWall(x, y) {
    if (y < 0 || x < 0 || y >= walls.length || x >= walls[0].length) return true;
    return walls[y][x];
  }

  function showToast(text, ms) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, ms || 1200);
  }

  function checkSolved() {
    for (var i = 0; i < boxes.length; i++) {
      if (!goals[boxes[i].y][boxes[i].x]) return false;
    }
    return true;
  }

  function move(dx, dy) {
    if (state === 'ready') { startPlay(); return; }
    if (state === 'solved') { nextLevel(); return; }
    if (state !== 'playing') return;
    var nx = player.x + dx, ny = player.y + dy;
    if (isWall(nx, ny)) { tone(160, 0.06, 'square', 0.04); return; }
    var bi = boxAt(nx, ny);
    if (bi >= 0) {
      var bx = nx + dx, by = ny + dy;
      if (isWall(bx, by) || boxAt(bx, by) >= 0) { tone(160, 0.06, 'square', 0.04); return; }
      boxes[bi].x = bx; boxes[bi].y = by;
      steps++;
      tone(goals[by][bx] ? 620 : 330, 0.07, 'triangle', 0.07);
    } else {
      steps++;
      tone(420, 0.035, 'sine', 0.035);
    }
    player.x = nx; player.y = ny;
    updateHud();
    draw();
    if (checkSolved()) solveLevel();
  }

  function startPlay() {
    state = 'playing';
    overlay.classList.add('hidden');
    loadLevel(levelIndex);
    showToast(TV ? '用方向键移动小人，把箱子推到金圈上' : '滑动屏幕或按方向键移动小人', 1600);
  }

  function solveLevel() {
    state = 'solved';
    try { localStorage.setItem(KEY, String(Math.min(TOTAL - 1, levelIndex + 1))); } catch (e) {}
    soundOn() && (tone(523, 0.1, 'sine', 0.1), tone(659, 0.1, 'sine', 0.1), tone(784, 0.15, 'sine', 0.11));
    ovEmoji.textContent = '🎉';
    ovTitle.textContent = levelIndex + 1 >= TOTAL ? '全部通关啦！' : '过关啦！';
    ovDesc.textContent = '第 ' + (levelIndex + 1) + ' 关完成，一共走了 ' + steps + ' 步～' + (levelIndex + 1 >= TOTAL ? '你太厉害了，要再从第 1 关玩一遍吗？' : '按 OK 进入下一关');
    ovBtn.textContent = levelIndex + 1 >= TOTAL ? '从头再玩' : '下一关';
    overlay.classList.remove('hidden');
    try { ovBtn.focus({ preventScroll: true }); } catch (e) {}
    draw();
  }

  function nextLevel() {
    if (state !== 'solved') return;
    var next = levelIndex + 1 >= TOTAL ? 0 : levelIndex + 1;
    state = 'playing';
    overlay.classList.add('hidden');
    loadLevel(next);
    try { localStorage.setItem(KEY, String(levelIndex)); } catch (e) {}
    showToast('第 ' + (levelIndex + 1) + ' 关，加油！', 1200);
  }

  function restartLevel() {
    if (state === 'ready') return;
    state = 'playing';
    overlay.classList.add('hidden');
    loadLevel(levelIndex);
    showToast('已重玩本关', 1000);
  }

  function resize() {
    var rect = stage.getBoundingClientRect();
    var sw = Math.max(200, rect.width), sh = Math.max(200, rect.height);
    cell = Math.floor(Math.min((sw - 12) / bbox.w, (sh - 12) / bbox.h));
    cell = Math.max(20, Math.min(TV ? 92 : 76, cell));
    var cw = cell * bbox.w, ch = cell * bbox.h;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.style.width = cw + 'px';
    canvas.style.height = ch + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function roundRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    if (!walls) return;
    var W = cell * bbox.w, H = cell * bbox.h;
    ctx.clearRect(0, 0, W, H);
    // 底板
    ctx.fillStyle = '#f7edd7';
    roundRect(0, 0, W, H, Math.min(18, cell * 0.4)); ctx.fill();
    // 地板格子
    for (var vy = 0; vy < bbox.h; vy++) {
      for (var vx = 0; vx < bbox.w; vx++) {
        var x = bbox.x0 + vx, y = bbox.y0 + vy;
        var px = vx * cell, py = vy * cell;
        ctx.fillStyle = ((vx + vy) % 2 === 0) ? '#f9f0dc' : '#f2e5c9';
        ctx.fillRect(px, py, cell, cell);
        if (goals[y][x]) {
          var gx = px + cell / 2, gy = py + cell / 2;
          ctx.beginPath(); ctx.arc(gx, gy, cell * 0.28, 0, Math.PI * 2);
          ctx.fillStyle = '#ffd166'; ctx.fill();
          ctx.lineWidth = Math.max(2, cell * 0.06); ctx.strokeStyle = '#e69b00'; ctx.stroke();
          ctx.beginPath(); ctx.arc(gx, gy, cell * 0.11, 0, Math.PI * 2);
          ctx.fillStyle = '#fff6d8'; ctx.fill();
        }
        if (walls[y][x]) {
          var m = cell * 0.04, r = Math.max(4, cell * 0.16);
          ctx.fillStyle = '#5d6f86';
          roundRect(px + m, py + m, cell - m * 2, cell - m * 2, r); ctx.fill();
          ctx.fillStyle = '#7d91aa';
          roundRect(px + m * 2, py + m * 2, cell - m * 4, cell * 0.22, r * 0.6); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.16)';
          ctx.fillRect(px + m * 2.4, py + cell * 0.55, cell - m * 4.8, Math.max(1, cell * 0.05));
        }
      }
    }
    // 箱子
    for (var i = 0; i < boxes.length; i++) {
      var b = boxes[i];
      var bx = (b.x - bbox.x0) * cell, by = (b.y - bbox.y0) * cell;
      var onGoal = goals[b.y][b.x];
      var pad = cell * 0.11, rad = Math.max(4, cell * 0.15);
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      roundRect(bx + pad, by + pad + cell * 0.05, cell - pad * 2, cell - pad * 2, rad); ctx.fill();
      ctx.fillStyle = onGoal ? '#2fbf6b' : '#f39c12';
      roundRect(bx + pad, by + pad, cell - pad * 2, cell - pad * 2, rad); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.65)';
      ctx.lineWidth = Math.max(1.5, cell * 0.055);
      roundRect(bx + pad * 1.35, by + pad * 1.35, cell - pad * 2.7, cell - pad * 2.7, rad * 0.7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx + pad * 1.9, by + pad * 1.9);
      ctx.lineTo(bx + cell - pad * 1.9, by + cell - pad * 1.9);
      ctx.moveTo(bx + cell - pad * 1.9, by + pad * 1.9);
      ctx.lineTo(bx + pad * 1.9, by + cell - pad * 1.9);
      ctx.stroke();
      if (onGoal) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(bx + cell * 0.5, by + cell * 0.5, cell * 0.17, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#2fbf6b'; ctx.lineWidth = Math.max(2, cell * 0.07);
        ctx.beginPath();
        ctx.moveTo(bx + cell * 0.42, by + cell * 0.51);
        ctx.lineTo(bx + cell * 0.48, by + cell * 0.58);
        ctx.lineTo(bx + cell * 0.59, by + cell * 0.43);
        ctx.stroke();
      }
    }
    // 小人
    var px = (player.x - bbox.x0) * cell, py = (player.y - bbox.y0) * cell;
    ctx.fillStyle = 'rgba(0,0,0,.15)';
    ctx.beginPath(); ctx.ellipse(px + cell * 0.5, py + cell * 0.84, cell * 0.28, cell * 0.09, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2f80ed';
    roundRect(px + cell * 0.24, py + cell * 0.48, cell * 0.52, cell * 0.34, cell * 0.16); ctx.fill();
    ctx.fillStyle = '#ffd8a8';
    ctx.beginPath(); ctx.arc(px + cell * 0.5, py + cell * 0.36, cell * 0.23, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1f4f93';
    ctx.beginPath(); ctx.arc(px + cell * 0.5, py + cell * 0.25, cell * 0.24, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#23364f';
    ctx.beginPath(); ctx.arc(px + cell * 0.42, py + cell * 0.38, cell * 0.035, 0, Math.PI * 2);
    ctx.arc(px + cell * 0.58, py + cell * 0.38, cell * 0.035, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#23364f'; ctx.lineWidth = Math.max(1, cell * 0.028);
    ctx.beginPath(); ctx.arc(px + cell * 0.5, py + cell * 0.42, cell * 0.075, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }

  function handleDir(dir) {
    if (dir === 'up') move(0, -1);
    else if (dir === 'down') move(0, 1);
    else if (dir === 'left') move(-1, 0);
    else if (dir === 'right') move(1, 0);
  }

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowUp' || k === 'w' || k === 'W') { e.preventDefault(); handleDir('up'); }
    else if (k === 'ArrowDown' || k === 's' || k === 'S') { e.preventDefault(); handleDir('down'); }
    else if (k === 'ArrowLeft' || k === 'a' || k === 'A') { e.preventDefault(); handleDir('left'); }
    else if (k === 'ArrowRight' || k === 'd' || k === 'D') { e.preventDefault(); handleDir('right'); }
    else if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      if (state === 'ready') startPlay();
      else if (state === 'solved') nextLevel();
      else if (state === 'playing') restartLevel();
    } else if (k === 'r' || k === 'R') {
      e.preventDefault(); restartLevel();
    }
  });
  ovBtn.addEventListener('click', function () {
    if (state === 'ready') startPlay();
    else if (state === 'solved') nextLevel();
  });
  document.getElementById('restartPad').addEventListener('click', restartLevel);
  Array.prototype.forEach.call(document.querySelectorAll('.sk-btn[data-dir]'), function (btn) {
    btn.addEventListener('click', function () { handleDir(btn.getAttribute('data-dir')); });
  });
  // 触屏滑动
  var touchStart = null;
  stage.addEventListener('touchstart', function (e) {
    if (e.touches.length !== 1) return;
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  stage.addEventListener('touchend', function (e) {
    if (!touchStart || !e.changedTouches.length) { touchStart = null; return; }
    var dx = e.changedTouches[0].clientX - touchStart.x, dy = e.changedTouches[0].clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) handleDir(dx > 0 ? 'right' : 'left');
    else handleDir(dy > 0 ? 'down' : 'up');
  }, { passive: true });

  window.addEventListener('resize', function () { resize(); });
  window.addEventListener('blur', function () {});

  // 读取上次进度
  var saved = 0;
  try { saved = parseInt(localStorage.getItem(KEY) || '0', 10) || 0; } catch (e) { saved = 0; }
  saved = Math.max(0, Math.min(TOTAL - 1, saved));
  loadLevel(saved);
  if (TV) {
    ovDesc.innerHTML = '遥控器方向键移动小人，把箱子推到金色圆圈上！<br>按 OK 开始 / 重玩本关，过关后按 OK 进入下一关～';
  }
  overlay.classList.remove('hidden');

  window.__sokoban = {
    getState: function () { return { state: state, level: levelIndex + 1, steps: steps, player: { x: player.x, y: player.y }, boxes: boxes.map(function (b) { return { x: b.x, y: b.y }; }) }; },
    move: handleDir,
    start: startPlay,
    next: nextLevel,
    restart: restartLevel
  };
})();
