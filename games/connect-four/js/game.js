/* 四子棋：在 bryanbraun/connect-four（MIT）核心逻辑基础上改造成适合电视遥控器与儿童的点按交互 */
(function () {
  'use strict';
  var boardEl = document.getElementById('board');
  var resultEl = document.getElementById('result');
  var turnText = document.getElementById('turnText');
  var turnDot = document.getElementById('turnDot');
  var scoreText = document.getElementById('scoreText');
  var resEmoji = document.getElementById('resEmoji');
  var resTitle = document.getElementById('resTitle');
  var resDesc = document.getElementById('resDesc');
  var againBtn = document.getElementById('againBtn');

  var COLS = 7, ROWS = 6;
  var colEls = [], cellEls = [];
  var selectedCol = 3;
  var state = 'playing'; // playing | over
  var wins = { red: 0, yellow: 0, draw: 0 };
  var audioCtx = null;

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
      g.gain.exponentialRampToValueAtTime(vol || 0.09, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(t0); o.stop(t0 + dur + 0.03);
    } catch (e) {}
  }

  function buildBoard() {
    boardEl.innerHTML = '';
    colEls = []; cellEls = [];
    for (var x = 0; x < COLS; x++) {
      var col = document.createElement('button');
      col.type = 'button';
      col.className = 'cf4-col';
      col.setAttribute('data-col', String(x));
      col.setAttribute('aria-label', '第 ' + (x + 1) + ' 列');
      var cells = [];
      for (var y = 0; y < ROWS; y++) {
        var c = document.createElement('span');
        c.className = 'cf4-cell';
        c.setAttribute('data-row', String(y));
        c.setAttribute('data-col', String(x));
        col.appendChild(c);
        cells.push(c);
      }
      (function (colIndex) {
        col.addEventListener('click', function () {
          if (state !== 'playing') return;
          selectedCol = colIndex;
          highlightCol();
          drop(colIndex);
        });
      })(x);
      boardEl.appendChild(col);
      colEls.push(col);
      cellEls.push(cells);
    }
  }

  function resetBoardState() {
    for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) Game.board[y][x] = 0;
    Game.currentPlayer = 'red';
  }

  function render() {
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        var v = Game.board[y][x];
        var c = cellEls[x][y];
        c.className = 'cf4-cell' + (v ? ' ' + v : '') + (wins.__cells && wins.__cells.indexOf(x + ',' + y) >= 0 ? ' win' : '');
      }
    }
    var cur = Game.currentPlayer;
    turnDot.className = 'cf4-dot ' + cur;
    turnText.textContent = state === 'playing' ? (cur === 'red' ? '红方回合' : '黄方回合') : turnText.textContent;
    scoreText.textContent = '红 ' + wins.red + ' · 黄 ' + wins.yellow + ' · 平 ' + wins.draw;
    highlightCol();
  }

  function highlightCol() {
    for (var i = 0; i < colEls.length; i++) {
      if (i === selectedCol) colEls[i].classList.add('selected');
      else colEls[i].classList.remove('selected');
    }
  }

  function findWinCells(player) {
    var dirs = [[1, 0], [0, 1], [1, 1], [1, -1]];
    for (var y = 0; y < ROWS; y++) {
      for (var x = 0; x < COLS; x++) {
        if (Game.board[y][x] !== player) continue;
        for (var d = 0; d < dirs.length; d++) {
          var dx = dirs[d][0], dy = dirs[d][1];
          var ex = x + dx * 3, ey = y + dy * 3;
          if (ex < 0 || ex >= COLS || ey < 0 || ey >= ROWS) continue;
          var line = [];
          var ok = true;
          for (var k = 0; k < 4; k++) {
            var nx = x + dx * k, ny = y + dy * k;
            if (Game.board[ny][nx] !== player) { ok = false; break; }
            line.push(nx + ',' + ny);
          }
          if (ok) return line;
        }
      }
    }
    return null;
  }

  function showResult(kind, line) {
    state = 'over';
    resultEl.classList.remove('hidden');
    if (kind === 'draw') {
      wins.draw++;
      resEmoji.textContent = '🤝';
      resTitle.textContent = '平局啦！';
      resDesc.textContent = '棋盘下满啦，再来一局分胜负吧～';
      tone(330, 0.18, 'sine', 0.08);
    } else {
      wins[kind]++;
      var name = kind === 'red' ? '红方' : '黄方';
      resEmoji.textContent = '🎉';
      resTitle.textContent = name + '获胜！';
      resDesc.textContent = '连成四子啦，真厉害～按 OK 再来一局';
      tone(523, 0.1, 'sine', 0.1); tone(659, 0.1, 'sine', 0.1); tone(784, 0.14, 'sine', 0.11);
    }
    wins.__cells = line || [];
    render();
    try { againBtn.focus({ preventScroll: true }); } catch (e) { try { againBtn.focus(); } catch (e2) {} }
  }

  function drop(x) {
    if (state !== 'playing') return false;
    var y = Game.do.dropToBottom(x, 0);
    if (Game.check.isPositionTaken(x, y)) {
      tone(180, 0.1, 'square', 0.06);
      turnText.textContent = '这一列满啦，换一列吧';
      setTimeout(function () { if (state === 'playing') render(); }, 700);
      return false;
    }
    var player = Game.currentPlayer;
    Game.do.addDiscToBoard(x, y);
    tone(player === 'red' ? 440 : 520, 0.07, 'triangle', 0.08);
    var line = findWinCells(player);
    if (line) { showResult(player, line); return true; }
    if (Game.check.isGameADraw()) { showResult('draw', null); return true; }
    Game.currentPlayer = player === 'red' ? 'yellow' : 'red';
    render();
    return true;
  }

  function resetGame() {
    resetBoardState();
    state = 'playing';
    wins.__cells = null;
    selectedCol = 3;
    resultEl.classList.add('hidden');
    render();
    try { colEls[selectedCol].focus({ preventScroll: true }); } catch (e) {}
  }

  document.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
      e.preventDefault();
      if (state === 'playing') { selectedCol = Math.max(0, selectedCol - 1); highlightCol(); tone(360, 0.04, 'sine', 0.05); }
    } else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
      e.preventDefault();
      if (state === 'playing') { selectedCol = Math.min(COLS - 1, selectedCol + 1); highlightCol(); tone(360, 0.04, 'sine', 0.05); }
    } else if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
      e.preventDefault();
      if (state === 'over') resetGame();
      else drop(selectedCol);
    } else if (k === 'r' || k === 'R') {
      e.preventDefault();
      resetGame();
    }
  });
  againBtn.addEventListener('click', resetGame);
  window.addEventListener('blur', function () {});

  buildBoard();
  resetGame();

  window.__connect4 = {
    getState: function () { return { state: state, col: selectedCol, player: Game.currentPlayer, wins: { red: wins.red, yellow: wins.yellow, draw: wins.draw }, board: JSON.parse(JSON.stringify(Game.board)) }; },
    drop: drop,
    reset: resetGame,
    setCol: function (c) { selectedCol = Math.max(0, Math.min(COLS - 1, c)); highlightCol(); }
  };
})();
