/**
 * NEON TETRIS - ゲームエンジン（7-Bag / ゴースト / ホールド / ウォールキック / タッチ対応）
 */

import { sound } from './sound.js';

const COLS = 10;
const ROWS = 20;
const BEST_KEY = 'neon_tetris_best_v1';

const SHAPES = {
  I: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  J: [[1,0,0],[1,1,1],[0,0,0]],
  L: [[0,0,1],[1,1,1],[0,0,0]],
  O: [[1,1],[1,1]],
  S: [[0,1,1],[1,1,0],[0,0,0]],
  T: [[0,1,0],[1,1,1],[0,0,0]],
  Z: [[1,1,0],[0,1,1],[0,0,0]],
};

const COLORS = {
  I: '#00e5ff',
  J: '#3b82f6',
  L: '#fb923c',
  O: '#facc15',
  S: '#4ade80',
  T: '#c084fc',
  Z: '#f43f5e',
};

const PIECE_TYPES = Object.keys(SHAPES);

const boardCanvas = document.getElementById('canvas-board');
const bCtx = boardCanvas.getContext('2d');
const holdCanvas = document.getElementById('canvas-hold');
const hCtx = holdCanvas.getContext('2d');
const nextCanvas = document.getElementById('canvas-next');
const nCtx = nextCanvas.getContext('2d');

const state = {
  grid: [],
  bag: [],
  nextQueue: [],
  current: null,
  holdType: null,
  holdUsed: false,
  score: 0,
  best: parseInt(localStorage.getItem(BEST_KEY) || '0', 10),
  lines: 0,
  level: 1,
  combo: -1,
  running: false,
  paused: false,
  gameOver: false,
  dropCounter: 0,
  lastTime: 0,
  cellSize: 24,
  particles: [],
};

/* ==================== ボードリサイズ ==================== */
function resizeBoard() {
  const wrap = boardCanvas.parentElement;
  const maxW = wrap.clientWidth - 4;
  const maxH = wrap.clientHeight - 4;
  const cell = Math.max(14, Math.floor(Math.min(maxW / COLS, maxH / ROWS)));
  state.cellSize = cell;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  boardCanvas.style.width = `${cell * COLS}px`;
  boardCanvas.style.height = `${cell * ROWS}px`;
  boardCanvas.width = cell * COLS * dpr;
  boardCanvas.height = cell * ROWS * dpr;
  bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/* ==================== 7-Bag ピース生成 ==================== */
function refillBag() {
  const bag = [...PIECE_TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  state.bag.push(...bag);
}

function pullPieceType() {
  while (state.bag.length < 7) refillBag();
  return state.bag.shift();
}

function createPiece(type) {
  const matrix = SHAPES[type].map((r) => [...r]);
  return {
    type,
    matrix,
    x: Math.floor((COLS - matrix[0].length) / 2),
    y: type === 'I' ? -1 : 0,
  };
}

function spawnNextPiece() {
  while (state.nextQueue.length < 4) {
    state.nextQueue.push(pullPieceType());
  }
  const type = state.nextQueue.shift();
  state.nextQueue.push(pullPieceType());
  state.current = createPiece(type);
  state.holdUsed = false;
  drawPreviews();

  if (collides(state.current.matrix, state.current.x, state.current.y)) {
    triggerGameOver();
  }
}

/* ==================== 衝突・回転 ==================== */
function collides(matrix, offsetX, offsetY) {
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < matrix[y].length; x++) {
      if (!matrix[y][x]) continue;
      const nx = offsetX + x;
      const ny = offsetY + y;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && state.grid[ny][nx]) return true;
    }
  }
  return false;
}

function rotateMatrix(matrix, dir = 1) {
  const N = matrix.length;
  const res = Array.from({ length: N }, () => Array(N).fill(0));
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (dir > 0) res[x][N - 1 - y] = matrix[y][x];
      else res[N - 1 - x][y] = matrix[y][x];
    }
  }
  return res;
}

function tryMove(dx, dy) {
  if (!state.running || state.paused || !state.current) return false;
  if (!collides(state.current.matrix, state.current.x + dx, state.current.y + dy)) {
    state.current.x += dx;
    state.current.y += dy;
    if (dx !== 0) sound.move();
    return true;
  }
  return false;
}

function tryRotate(dir = 1) {
  if (!state.running || state.paused || !state.current) return;
  const rotated = rotateMatrix(state.current.matrix, dir);
  const kicks = [0, -1, 1, -2, 2];
  for (const offset of kicks) {
    if (!collides(rotated, state.current.x + offset, state.current.y)) {
      state.current.matrix = rotated;
      state.current.x += offset;
      sound.rotate();
      return;
    }
  }
  // 床際キック
  if (!collides(rotated, state.current.x, state.current.y - 1)) {
    state.current.matrix = rotated;
    state.current.y -= 1;
    sound.rotate();
  }
}

function hardDrop() {
  if (!state.running || state.paused || !state.current) return;
  let dropped = 0;
  while (!collides(state.current.matrix, state.current.x, state.current.y + 1)) {
    state.current.y++;
    dropped++;
  }
  state.score += dropped * 2;
  sound.drop();
  lockPiece();
}

function doHold() {
  if (!state.running || state.paused || !state.current || state.holdUsed) return;
  sound.hold();
  const curType = state.current.type;
  if (state.holdType) {
    state.current = createPiece(state.holdType);
    state.holdType = curType;
  } else {
    state.holdType = curType;
    spawnNextPiece();
  }
  state.holdUsed = true;
  drawPreviews();
}

/* ==================== 固定・ライン消去 ==================== */
function spawnLineParticles(rowY) {
  const cs = state.cellSize;
  for (let x = 0; x < COLS; x++) {
    const color = state.grid[rowY][x] ? COLORS[state.grid[rowY][x]] : '#ffffff';
    for (let i = 0; i < 3; i++) {
      state.particles.push({
        x: (x + 0.5) * cs,
        y: (rowY + 0.5) * cs,
        vx: (Math.random() - 0.5) * 4.5,
        vy: (Math.random() - 0.8) * 4.5,
        life: 1,
        color,
        size: 2.5 + Math.random() * 2.5,
      });
    }
  }
}

function lockPiece() {
  const p = state.current;
  for (let y = 0; y < p.matrix.length; y++) {
    for (let x = 0; x < p.matrix[y].length; x++) {
      if (!p.matrix[y][x]) continue;
      const ny = p.y + y;
      const nx = p.x + x;
      if (ny < 0) {
        triggerGameOver();
        return;
      }
      state.grid[ny][nx] = p.type;
    }
  }

  // ライン消去チェック
  let cleared = 0;
  for (let y = ROWS - 1; y >= 0; y--) {
    if (state.grid[y].every((cell) => cell !== null)) {
      spawnLineParticles(y);
      state.grid.splice(y, 1);
      state.grid.unshift(Array(COLS).fill(null));
      cleared++;
      y++;
    }
  }

  if (cleared > 0) {
    state.combo++;
    const basePoints = [0, 100, 300, 500, 800][cleared] || 800;
    const comboBonus = state.combo > 0 ? state.combo * 50 * state.level : 0;
    state.score += basePoints * state.level + comboBonus;
    state.lines += cleared;
    state.level = Math.floor(state.lines / 10) + 1;
    sound.clear(cleared);

    const labels = ['', 'SINGLE!', 'DOUBLE!', 'TRIPLE!', 'TETRIS!!'];
    const text = state.combo > 0 ? `${labels[cleared]} ${state.combo} REN` : labels[cleared];
    if (cleared >= 2 || state.combo > 0) showBanner(text);
  } else {
    state.combo = -1;
  }

  updateHUD();
  spawnNextPiece();
}

/* ==================== HUD & バナー ==================== */
function updateHUD() {
  if (state.score > state.best) {
    state.best = state.score;
    localStorage.setItem(BEST_KEY, String(state.best));
  }
  document.getElementById('hud-score').textContent = state.score.toLocaleString();
  document.getElementById('hud-best').textContent = state.best.toLocaleString();
  document.getElementById('hud-level').textContent = state.level;
  document.getElementById('hud-lines').textContent = state.lines;
}

function showBanner(text) {
  const el = document.getElementById('action-banner');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(showBanner.timer);
  showBanner.timer = setTimeout(() => el.classList.add('hidden'), 900);
}

/* ==================== ゲーム開始・ポーズ・終了 ==================== */
function startGame() {
  sound.init();
  state.grid = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  state.bag = [];
  state.nextQueue = [];
  state.holdType = null;
  state.holdUsed = false;
  state.score = 0;
  state.lines = 0;
  state.level = 1;
  state.combo = -1;
  state.running = true;
  state.paused = false;
  state.gameOver = false;
  state.dropCounter = 0;
  state.particles = [];

  document.getElementById('overlay').classList.add('hidden');
  document.getElementById('btn-pause').textContent = '⏸';
  updateHUD();
  spawnNextPiece();
  sound.startBGM();
}

function togglePause() {
  if (!state.running || state.gameOver) return;
  state.paused = !state.paused;
  const ov = document.getElementById('overlay');
  if (state.paused) {
    sound.stopBGM();
    document.getElementById('overlay-title').textContent = 'PAUSED';
    document.getElementById('overlay-desc').textContent = '一時停止中';
    document.getElementById('overlay-score').classList.add('hidden');
    document.getElementById('btn-start').textContent = '▶ さいかいする';
    document.getElementById('btn-pause').textContent = '▶';
    ov.classList.remove('hidden');
  } else {
    ov.classList.add('hidden');
    document.getElementById('btn-pause').textContent = '⏸';
    sound.startBGM();
  }
}

function triggerGameOver() {
  state.running = false;
  state.gameOver = true;
  sound.stopBGM();
  sound.gameOver();
  updateHUD();

  document.getElementById('overlay-title').textContent = 'GAME OVER';
  document.getElementById('overlay-desc').textContent = `到達レベル: Lv.${state.level} / 消したライン: ${state.lines}`;
  const scEl = document.getElementById('overlay-score');
  scEl.textContent = `SCORE: ${state.score.toLocaleString()}`;
  scEl.classList.remove('hidden');
  document.getElementById('btn-start').textContent = '↺ もう一度あそぶ';
  document.getElementById('overlay').classList.remove('hidden');
}

/* ==================== 描画 ==================== */
function drawBlock(ctx, x, y, size, color, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const pad = 1;
  ctx.fillStyle = color;
  ctx.fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);

  // ハイライト
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(x + pad, y + pad, size - pad * 2, 3);
  ctx.fillRect(x + pad, y + pad, 3, size - pad * 2);

  // 影
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(x + pad, y + size - pad - 3, size - pad * 2, 3);
  ctx.restore();
}

function drawMiniPiece(ctx, type, centerX, centerY, cellSize) {
  if (!type) return;
  const mat = SHAPES[type];
  let minX = 9, maxX = -1, minY = 9, maxY = -1;
  mat.forEach((row, y) => {
    row.forEach((v, x) => {
      if (v) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    });
  });
  const w = (maxX - minX + 1) * cellSize;
  const h = (maxY - minY + 1) * cellSize;
  const ox = centerX - w / 2 - minX * cellSize;
  const oy = centerY - h / 2 - minY * cellSize;

  mat.forEach((row, y) => {
    row.forEach((v, x) => {
      if (v) drawBlock(ctx, ox + x * cellSize, oy + y * cellSize, cellSize, COLORS[type]);
    });
  });
}

function drawPreviews() {
  hCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
  if (state.holdType) {
    drawMiniPiece(hCtx, state.holdType, holdCanvas.width / 2, holdCanvas.height / 2, 13);
  }

  nCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  state.nextQueue.slice(0, 3).forEach((type, idx) => {
    drawMiniPiece(nCtx, type, nextCanvas.width / 2, 30 + idx * 58, 13);
  });
}

function drawBoard() {
  const cs = state.cellSize;
  bCtx.clearRect(0, 0, COLS * cs, ROWS * cs);

  // 背景グリッド
  bCtx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  bCtx.lineWidth = 1;
  for (let x = 1; x < COLS; x++) {
    bCtx.beginPath(); bCtx.moveTo(x * cs, 0); bCtx.lineTo(x * cs, ROWS * cs); bCtx.stroke();
  }
  for (let y = 1; y < ROWS; y++) {
    bCtx.beginPath(); bCtx.moveTo(0, y * cs); bCtx.lineTo(COLS * cs, y * cs); bCtx.stroke();
  }

  // 固定ブロック
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const type = state.grid[y]?.[x];
      if (type) drawBlock(bCtx, x * cs, y * cs, cs, COLORS[type]);
    }
  }

  // ゴースト＆現在ピース
  if (state.current) {
    const p = state.current;
    let ghostY = p.y;
    while (!collides(p.matrix, p.x, ghostY + 1)) ghostY++;

    for (let y = 0; y < p.matrix.length; y++) {
      for (let x = 0; x < p.matrix[y].length; x++) {
        if (!p.matrix[y][x]) continue;
        if (ghostY + y >= 0) {
          drawBlock(bCtx, (p.x + x) * cs, (ghostY + y) * cs, cs, COLORS[p.type], 0.22);
        }
        if (p.y + y >= 0) {
          drawBlock(bCtx, (p.x + x) * cs, (p.y + y) * cs, cs, COLORS[p.type], 1);
        }
      }
    }
  }

  // パーティクル
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const pt = state.particles[i];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.14;
    pt.life -= 0.03;
    if (pt.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    bCtx.globalAlpha = pt.life;
    bCtx.fillStyle = pt.color;
    bCtx.fillRect(pt.x, pt.y, pt.size, pt.size);
  }
  bCtx.globalAlpha = 1;
}

/* ==================== メインループ ==================== */
function getDropInterval() {
  return Math.max(90, 820 - (state.level - 1) * 70);
}

function update(time = 0) {
  const dt = time - state.lastTime;
  state.lastTime = time;

  if (state.running && !state.paused) {
    state.dropCounter += dt;
    if (state.dropCounter >= getDropInterval()) {
      if (!tryMove(0, 1)) {
        lockPiece();
      }
      state.dropCounter = 0;
    }
  }

  drawBoard();
  requestAnimationFrame(update);
}

/* ==================== 操作イベント ==================== */
function bindRepeatButton(id, fn, intervalMs = 85) {
  const btn = document.getElementById(id);
  let timer = null;
  let delayTimer = null;

  const stop = () => {
    clearTimeout(delayTimer);
    clearInterval(timer);
    delayTimer = null;
    timer = null;
  };

  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    fn();
    stop();
    delayTimer = setTimeout(() => {
      timer = setInterval(fn, intervalMs);
    }, 170);
  });
  btn.addEventListener('pointerup', stop);
  btn.addEventListener('pointerleave', stop);
  btn.addEventListener('pointercancel', stop);
}

bindRepeatButton('btn-left', () => tryMove(-1, 0));
bindRepeatButton('btn-right', () => tryMove(1, 0));
bindRepeatButton('btn-down', () => {
  if (tryMove(0, 1)) {
    state.score += 1;
    updateHUD();
  }
}, 55);

document.getElementById('btn-rotate').addEventListener('pointerdown', (e) => { e.preventDefault(); tryRotate(1); });
document.getElementById('btn-drop').addEventListener('pointerdown', (e) => { e.preventDefault(); hardDrop(); });
document.getElementById('btn-hold').addEventListener('pointerdown', (e) => { e.preventDefault(); doHold(); });
document.getElementById('box-hold').addEventListener('pointerdown', (e) => { e.preventDefault(); doHold(); });

// 盤面スワイプ＆タップ操作
let touchStartX = 0, touchStartY = 0, touchMoved = false;
boardCanvas.addEventListener('pointerdown', (e) => {
  if (!state.running || state.paused) return;
  touchStartX = e.clientX;
  touchStartY = e.clientY;
  touchMoved = false;
});
boardCanvas.addEventListener('pointermove', (e) => {
  if (!state.running || state.paused || !touchStartX) return;
  const dx = e.clientX - touchStartX;
  const dy = e.clientY - touchStartY;
  if (Math.abs(dx) >= state.cellSize * 0.9) {
    tryMove(dx > 0 ? 1 : -1, 0);
    touchStartX = e.clientX;
    touchMoved = true;
  } else if (dy >= state.cellSize * 1.3) {
    if (tryMove(0, 1)) { state.score += 1; updateHUD(); }
    touchStartY = e.clientY;
    touchMoved = true;
  }
});
boardCanvas.addEventListener('pointerup', (e) => {
  if (!state.running || state.paused) return;
  const dy = e.clientY - touchStartY;
  if (!touchMoved && Math.abs(dy) < 12) {
    tryRotate(1);
  }
  touchStartX = 0;
});

// キーボード操作
window.addEventListener('keydown', (e) => {
  if (!state.running && e.code === 'Space') {
    startGame();
    return;
  }
  if (e.code === 'KeyP') {
    togglePause();
    return;
  }
  if (!state.running || state.paused) return;
  switch (e.code) {
    case 'ArrowLeft': tryMove(-1, 0); break;
    case 'ArrowRight': tryMove(1, 0); break;
    case 'ArrowDown':
      if (tryMove(0, 1)) { state.score += 1; updateHUD(); }
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate(1); break;
    case 'KeyZ':
      tryRotate(-1); break;
    case 'Space':
      e.preventDefault();
      hardDrop(); break;
    case 'KeyC':
    case 'ShiftLeft':
    case 'ShiftRight':
      doHold(); break;
  }
});

// スタート・再開・BGM・ポーズボタン
document.getElementById('btn-start').addEventListener('click', () => {
  if (state.paused) togglePause();
  else startGame();
});
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-bgm').addEventListener('click', () => {
  sound.init();
  sound.bgmEnabled = !sound.bgmEnabled;
  document.getElementById('btn-bgm').textContent = sound.bgmEnabled ? '🎵' : '🔇';
  if (sound.bgmEnabled && state.running && !state.paused) sound.startBGM();
  else sound.stopBGM();
});

window.addEventListener('resize', resizeBoard);
resizeBoard();
updateHUD();
requestAnimationFrame(update);
