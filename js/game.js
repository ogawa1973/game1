/**
 * てとらびふう - ツムツム風 物理落下＆なぞり消しパズルエンジン
 */

import { sound } from './sound.js';

const BEST_KEY = 'tetorabifu_best_v1';
const GAME_DURATION = 60;
const SKILL_COST = 12;
const FEVER_COST = 24;
const TARGET_TSUMS = 42;

const DOGS = [
  {
    id: 0,
    name: 'てとら',
    breed: 'ポメラニアン',
    skillName: 'もふもふバースト',
    desc: '中央のツムをまるごとふわふわ大消去！',
    imgSrc: 'assets/dog1.jpg',
    ringColor: '#ffd166',
    bgColor: '#fff3c4',
  },
  {
    id: 1,
    name: 'らびぃ',
    breed: 'パピヨン',
    skillName: 'バタフライ変身',
    desc: 'まわりのツムを「らびぃ」に変身させて大チャンス！',
    imgSrc: 'assets/dog3.jpg',
    ringColor: '#ff7597',
    bgColor: '#ffd6e0',
  },
  {
    id: 2,
    name: 'ふうか',
    breed: 'ミニチュアダックスフント',
    skillName: 'ロングダッシュ',
    desc: '横2列を一気に駆け抜けてドカンと消去！',
    imgSrc: 'assets/dog2.jpg',
    ringColor: '#8e7dff',
    bgColor: '#d8d4ff',
  },
];

// 5種類のツム定義 (0: てとら, 1: らびぃ, 2: ふうか, 3: ハイビスカス, 4: おやつボーン)
const TSUM_META = [
  { ring: '#ffd166', bg: '#fff3c4', imgIndex: 0 },
  { ring: '#ff7597', bg: '#ffd6e0', imgIndex: 1 },
  { ring: '#8e7dff', bg: '#d8d4ff', imgIndex: 2 },
  { ring: '#ff9f1c', bg: '#fff0d6', symbol: 'hibiscus' },
  { ring: '#4cc9f0', bg: '#dff7ff', symbol: 'bone' },
];

const dogImages = DOGS.map((d) => {
  const img = new Image();
  img.src = d.imgSrc;
  return img;
});

const canvas = document.getElementById('puzzle-canvas');
const ctx = canvas.getContext('2d');

const state = {
  selectedDog: 0,
  best: parseInt(localStorage.getItem(BEST_KEY) || '0', 10),
  running: false,
  paused: false,
  timeLeft: GAME_DURATION,
  score: 0,
  combo: 0,
  comboTimer: 0,
  skillCharge: 0,
  feverCharge: 0,
  feverTime: 0,
  tsums: [],
  chain: [],
  dragging: false,
  particles: [],
  floatTexts: [],
  nextId: 1,
  w: 360,
  h: 480,
  radius: 25,
  lastFrame: 0,
};

/* ==================== キャンバスリサイズ ==================== */
function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  state.w = rect.width;
  state.h = rect.height;
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // 盤面サイズに合わせてツム半径を自動調整（横6〜7個並ぶサイズ）
  state.radius = Math.max(21, Math.min(29, Math.floor(Math.min(state.w / 13.4, state.h / 17.5))));
}

/* ==================== ツム生成 ==================== */
function spawnTsum(forcedType = null, xPos = null, yPos = null, isBomb = false) {
  const r = state.radius;
  const type = forcedType !== null ? forcedType : Math.floor(Math.random() * TSUM_META.length);
  const x = xPos !== null ? xPos : r + 8 + Math.random() * (state.w - (r + 8) * 2);
  const y = yPos !== null ? yPos : -r - Math.random() * 140;
  state.tsums.push({
    id: state.nextId++,
    type,
    isBomb,
    x,
    y,
    vx: (Math.random() - 0.5) * 1.4,
    vy: 0,
    r: isBomb ? r * 1.08 : r,
    rot: (Math.random() - 0.5) * 0.35,
    scale: 1,
  });
}

function refillTsums() {
  const nonBombs = state.tsums.filter((t) => !t.isBomb).length;
  const missing = TARGET_TSUMS - nonBombs;
  for (let i = 0; i < missing; i++) {
    spawnTsum();
  }
}

/* ==================== ゲーム開始 / 終了 ==================== */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function startGame() {
  sound.init();
  showScreen('screen-play');
  resizeCanvas();

  state.running = true;
  state.paused = false;
  state.timeLeft = GAME_DURATION;
  state.score = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.skillCharge = 0;
  state.feverCharge = 0;
  state.feverTime = 0;
  state.tsums = [];
  state.chain = [];
  state.dragging = false;
  state.particles = [];
  state.floatTexts = [];

  document.getElementById('game-shell').classList.remove('fever');
  document.getElementById('modal-overlay').classList.add('hidden');
  document.getElementById('btn-pause').textContent = '⏸';

  const dog = DOGS[state.selectedDog];
  document.getElementById('skill-dog-img').src = dog.imgSrc;
  document.getElementById('skill-btn-name').textContent = dog.skillName;

  refillTsums();
  updateHUD();
  sound.startBGM(false);
}

function endGame() {
  state.running = false;
  state.dragging = false;
  state.chain = [];
  sound.stopBGM();
  sound.timeUp();
  document.getElementById('game-shell').classList.remove('fever');

  const isNewRecord = state.score > state.best;
  if (isNewRecord) {
    state.best = state.score;
    localStorage.setItem(BEST_KEY, String(state.best));
  }
  document.getElementById('title-best').textContent = state.best.toLocaleString();

  document.getElementById('modal-title').textContent = isNewRecord ? '🎉 NEW RECORD!!' : 'TIME UP!';
  document.getElementById('modal-score').textContent = `${state.score.toLocaleString()} pts`;
  document.getElementById('modal-sub').textContent = `ハイスコア: ${state.best.toLocaleString()} pts`;
  document.getElementById('btn-modal-retry').textContent = '🐾 もう一度あそぶ';
  document.getElementById('modal-overlay').classList.remove('hidden');
}

function togglePause() {
  if (!state.running) return;
  state.paused = !state.paused;
  const modal = document.getElementById('modal-overlay');
  if (state.paused) {
    sound.stopBGM();
    document.getElementById('modal-title').textContent = 'PAUSED';
    document.getElementById('modal-score').textContent = `${state.score.toLocaleString()} pts`;
    document.getElementById('modal-sub').textContent = `残り時間: ${Math.ceil(state.timeLeft)}秒`;
    document.getElementById('btn-modal-retry').textContent = '▶ つづける';
    document.getElementById('btn-pause').textContent = '▶';
    modal.classList.remove('hidden');
  } else {
    modal.classList.add('hidden');
    document.getElementById('btn-pause').textContent = '⏸';
    sound.startBGM(state.feverTime > 0);
  }
}

/* ==================== HUD & 演出 ==================== */
function updateHUD() {
  document.getElementById('hud-time').textContent = Math.max(0, Math.ceil(state.timeLeft));
  document.getElementById('hud-score').textContent = state.score.toLocaleString();

  const feverPct = state.feverTime > 0
    ? Math.round((state.feverTime / 10) * 100)
    : Math.min(100, Math.round((state.feverCharge / FEVER_COST) * 100));
  document.getElementById('fever-bar').style.width = `${feverPct}%`;
  document.getElementById('fever-label').textContent = state.feverTime > 0 ? 'FEVER!!' : 'FEVER';

  const skillBtn = document.getElementById('btn-skill');
  const ratio = Math.min(1, state.skillCharge / SKILL_COST);
  const ready = ratio >= 1;
  skillBtn.disabled = !ready;
  skillBtn.classList.toggle('ready', ready);
  document.getElementById('skill-gauge-overlay').style.height = `${Math.round((1 - ratio) * 100)}%`;
  document.getElementById('skill-btn-status').textContent = ready
    ? 'タップではつどう！✨'
    : `${state.skillCharge} / ${SKILL_COST}`;

  const comboEl = document.getElementById('combo-badge');
  if (state.combo >= 2 && state.comboTimer > 0) {
    document.getElementById('combo-num').textContent = state.combo;
    comboEl.classList.remove('hidden');
  } else {
    comboEl.classList.add('hidden');
  }
}

function showCallout(text) {
  const el = document.getElementById('callout-banner');
  el.textContent = text;
  el.classList.remove('hidden');
  clearTimeout(showCallout.timer);
  showCallout.timer = setTimeout(() => el.classList.add('hidden'), 1100);
}

function spawnParticles(x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 1.5 + Math.random() * 3.5;
    state.particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 0.8,
      life: 1,
      color,
      size: 3 + Math.random() * 3.5,
    });
  }
}

function spawnFloatText(x, y, text, color = '#ff5d8f') {
  state.floatTexts.push({ x, y, text, color, life: 1 });
}

/* ==================== 消去・ボム・スキル ==================== */
function removeTsums(list, source = 'chain') {
  if (!list || list.length === 0) return;
  const ids = new Set(list.map((t) => t.id));
  const count = list.length;

  let avgX = 0, avgY = 0;
  let myDogCleared = 0;
  list.forEach((t) => {
    avgX += t.x;
    avgY += t.y;
    if (!t.isBomb && t.type === state.selectedDog) myDogCleared++;
    const color = t.isBomb ? '#ffbe0b' : TSUM_META[t.type].ring;
    spawnParticles(t.x, t.y, color, 6);
  });
  avgX /= count;
  avgY /= count;

  state.tsums = state.tsums.filter((t) => !ids.has(t.id));

  // コンボ & スコア計算
  state.combo += 1;
  state.comboTimer = 3.2;
  const feverMult = state.feverTime > 0 ? 3 : 1;
  const comboMult = 1 + Math.min(2, (state.combo - 1) * 0.1);
  const pts = Math.round(count * count * 35 * feverMult * comboMult);
  state.score += pts;

  spawnFloatText(avgX, avgY, `+${pts}`, state.feverTime > 0 ? '#ffbe0b' : '#ff5d8f');

  // スキルゲージ加算（スキル自体で消した分は半分加算）
  if (source !== 'skill') {
    state.skillCharge = Math.min(SKILL_COST, state.skillCharge + myDogCleared);
  } else {
    state.skillCharge = Math.min(SKILL_COST, state.skillCharge + Math.floor(myDogCleared * 0.4));
  }

  // フィーバーゲージ加算
  if (state.feverTime <= 0) {
    state.feverCharge += count;
    if (state.feverCharge >= FEVER_COST) {
      state.feverCharge = 0;
      state.feverTime = 10;
      state.timeLeft += 5;
      document.getElementById('game-shell').classList.add('fever');
      sound.fever();
      sound.startBGM(true);
      showCallout('FEVER!! +5秒 ✨');
    }
  }

  // 6個以上チェーンでにきゅうボム生成
  if (source === 'chain' && count >= 6) {
    spawnTsum(0, avgX, avgY, true);
    showCallout(`${count} CHAIN!! 🐾ボム`);
  }

  refillTsums();
  updateHUD();
}

function explodeBomb(bomb) {
  sound.bomb();
  const blastR = state.radius * 4.4;
  const victims = state.tsums.filter(
    (t) => t.id === bomb.id || Math.hypot(t.x - bomb.x, t.y - bomb.y) <= blastR
  );
  removeTsums(victims, 'bomb');
}

function activateSkill() {
  if (!state.running || state.paused || state.skillCharge < SKILL_COST) return;
  state.skillCharge = 0;
  sound.skill();

  const dog = DOGS[state.selectedDog];
  showCallout(`${dog.name}の ${dog.skillName}!!`);

  if (state.selectedDog === 0) {
    // てとら（ポメラニアン）: 中央まるごと消去
    const cx = state.w / 2;
    const cy = state.h * 0.56;
    const blastR = Math.min(state.w, state.h) * 0.36;
    const victims = state.tsums.filter((t) => !t.isBomb && Math.hypot(t.x - cx, t.y - cy) <= blastR);
    removeTsums(victims, 'skill');
  } else if (state.selectedDog === 1) {
    // らびぃ（パピヨン）: ランダムな別ツムを最大10個「らびぃ」に変身
    const others = state.tsums.filter((t) => !t.isBomb && t.type !== 1);
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    others.slice(0, 10).forEach((t) => {
      t.type = 1;
      spawnParticles(t.x, t.y, '#ff7597', 6);
    });
    updateHUD();
  } else {
    // ふうか（ミニチュアダックス）: 横2列ダッシュ消去
    const y1 = state.h * 0.42;
    const y2 = state.h * 0.72;
    const band = state.radius * 2.1;
    const victims = state.tsums.filter(
      (t) => !t.isBomb && (Math.abs(t.y - y1) <= band || Math.abs(t.y - y2) <= band)
    );
    removeTsums(victims, 'skill');
  }
}

function shuffleTsums() {
  if (!state.running || state.paused) return;
  sound.shuffle();
  state.tsums.forEach((t) => {
    t.vx += (Math.random() - 0.5) * 14;
    t.vy -= 8 + Math.random() * 7;
  });
}

/* ==================== 物理シミュレーション ==================== */
function stepPhysics(dt) {
  const gravity = 0.52;
  const damping = 0.985;

  // 移動
  for (const t of state.tsums) {
    t.vy += gravity;
    t.vx *= damping;
    t.vy *= damping;
    t.x += t.vx;
    t.y += t.vy;
    t.rot += t.vx * 0.012;

    if (t.x < t.r + 4) {
      t.x = t.r + 4;
      t.vx = Math.abs(t.vx) * 0.35;
    } else if (t.x > state.w - t.r - 4) {
      t.x = state.w - t.r - 4;
      t.vx = -Math.abs(t.vx) * 0.35;
    }
    if (t.y > state.h - t.r - 4) {
      t.y = state.h - t.r - 4;
      t.vy = -Math.abs(t.vy) * 0.18;
      t.vx *= 0.85;
    }
  }

  // 丸同士の衝突解決 (3回反復で安定して積み上がる)
  const n = state.tsums.length;
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < n; i++) {
      const a = state.tsums[i];
      for (let j = i + 1; j < n; j++) {
        const b = state.tsums[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.r + b.r - 1;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const overlap = (minDist - dist) * 0.52;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          // 軽い反発
          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const sep = rvx * nx + rvy * ny;
          if (sep < 0) {
            const imp = sep * 0.35;
            a.vx += imp * nx;
            a.vy += imp * ny;
            b.vx -= imp * nx;
            b.vy -= imp * ny;
          }
        }
      }
    }
  }

  // タイマー＆コンボ＆フィーバー更新
  if (state.running && !state.paused) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateHUD();
      endGame();
      return;
    }

    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 0;
    }

    if (state.feverTime > 0) {
      state.feverTime -= dt;
      if (state.feverTime <= 0) {
        state.feverTime = 0;
        document.getElementById('game-shell').classList.remove('fever');
        sound.startBGM(false);
      }
    }
    updateHUD();
  }

  // パーティクル＆スコア表示更新
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.12;
    p.life -= 0.03;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floatTexts.length - 1; i >= 0; i--) {
    const f = state.floatTexts[i];
    f.y -= 1.1;
    f.life -= 0.025;
    if (f.life <= 0) state.floatTexts.splice(i, 1);
  }
}

/* ==================== 描画 ==================== */
function drawTsum(t, isChained) {
  ctx.save();
  ctx.translate(t.x, t.y);
  const scale = isChained ? 1.13 : 1;
  ctx.scale(scale, scale);

  // 影
  ctx.beginPath();
  ctx.arc(0, 3, t.r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(61, 44, 46, 0.18)';
  ctx.fill();

  if (t.isBomb) {
    // にくきゅうボム
    const grad = ctx.createRadialGradient(-5, -5, 4, 0, 0, t.r);
    grad.addColorStop(0, '#fff3bf');
    grad.addColorStop(0.6, '#ffbe0b');
    grad.addColorStop(1, '#fb5607');
    ctx.beginPath();
    ctx.arc(0, 0, t.r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    ctx.font = `${Math.round(t.r * 1.05)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🐾', 0, 2);
    ctx.restore();
    return;
  }

  const meta = TSUM_META[t.type];
  ctx.rotate(t.rot);

  // 円形ベース
  ctx.beginPath();
  ctx.arc(0, 0, t.r, 0, Math.PI * 2);
  ctx.fillStyle = meta.bg;
  ctx.fill();

  if (meta.imgIndex !== undefined) {
    const img = dogImages[meta.imgIndex];
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, t.r - 2.5, 0, Math.PI * 2);
      ctx.clip();
      const s = (t.r - 2) * 2;
      ctx.drawImage(img, -s / 2, -s / 2, s, s);
      ctx.restore();
    }
  } else if (meta.symbol === 'hibiscus') {
    ctx.font = `${Math.round(t.r * 1.15)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🌺', 0, 2);
  } else if (meta.symbol === 'bone') {
    ctx.font = `${Math.round(t.r * 1.12)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🦴', 0, 2);
  }

  // 外枠リング
  ctx.beginPath();
  ctx.arc(0, 0, t.r - 1.5, 0, Math.PI * 2);
  ctx.lineWidth = isChained ? 4 : 2.8;
  ctx.strokeStyle = isChained ? '#ff5d8f' : meta.ring;
  ctx.stroke();

  // 光沢ハイライト
  ctx.beginPath();
  ctx.ellipse(-t.r * 0.28, -t.r * 0.38, t.r * 0.26, t.r * 0.13, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fill();

  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, state.w, state.h);

  const chainIds = new Set(state.chain.map((t) => t.id));
  for (const t of state.tsums) {
    drawTsum(t, chainIds.has(t.id));
  }

  // チェーン接続ライン
  if (state.chain.length >= 2) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(state.chain[0].x, state.chain[0].y);
    for (let i = 1; i < state.chain.length; i++) {
      ctx.lineTo(state.chain[i].x, state.chain[i].y);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ff5d8f';
    ctx.stroke();
    ctx.restore();
  }

  // パーティクル
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 浮き上がるスコアテキスト
  ctx.font = '900 18px sans-serif';
  ctx.textAlign = 'center';
  for (const f of state.floatTexts) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function loop(now) {
  const dt = state.lastFrame ? Math.min(0.05, (now - state.lastFrame) / 1000) : 0.016;
  state.lastFrame = now;
  if (!state.paused) stepPhysics(dt);
  draw();
  requestAnimationFrame(loop);
}

/* ==================== タッチ / マウス操作 ==================== */
function getCanvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function findTsumAt(x, y, extra = 6) {
  let best = null;
  let bestDist = Infinity;
  for (const t of state.tsums) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d <= t.r + extra && d < bestDist) {
      bestDist = d;
      best = t;
    }
  }
  return best;
}

canvas.addEventListener('pointerdown', (e) => {
  if (!state.running || state.paused) return;
  sound.init();
  const pt = getCanvasPos(e);
  const hit = findTsumAt(pt.x, pt.y);
  if (!hit) return;

  if (hit.isBomb) {
    explodeBomb(hit);
    return;
  }

  state.dragging = true;
  state.chain = [hit];
  sound.chain(1);
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!state.dragging || !state.running || state.paused) return;
  const pt = getCanvasPos(e);
  const hit = findTsumAt(pt.x, pt.y, 8);
  if (!hit || hit.isBomb) return;

  const last = state.chain[state.chain.length - 1];
  if (hit.id === last.id) return;

  // 1つ前に戻ったら選択解除
  if (state.chain.length >= 2 && hit.id === state.chain[state.chain.length - 2].id) {
    state.chain.pop();
    sound.chain(state.chain.length);
    return;
  }

  // 同じ種類 & 隣り合っているか判定
  if (
    hit.type === last.type &&
    !state.chain.some((t) => t.id === hit.id) &&
    Math.hypot(hit.x - last.x, hit.y - last.y) <= state.radius * 2.85
  ) {
    state.chain.push(hit);
    sound.chain(state.chain.length);
  }
});

function finishChain() {
  if (!state.dragging) return;
  state.dragging = false;
  if (state.chain.length >= 3) {
    sound.pop(state.chain.length);
    removeTsums([...state.chain], 'chain');
  }
  state.chain = [];
}

canvas.addEventListener('pointerup', finishChain);
canvas.addEventListener('pointercancel', finishChain);

/* ==================== UIイベント ==================== */
document.querySelectorAll('.dog-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.dog-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    state.selectedDog = parseInt(card.dataset.dog, 10);
    const dog = DOGS[state.selectedDog];
    document.getElementById('selected-skill-desc').innerHTML =
      `<strong>${dog.name}（${dog.breed}）</strong>：${dog.desc}`;
    sound.init();
    sound.chain(state.selectedDog + 2);
  });
});

document.getElementById('btn-start-game').addEventListener('click', startGame);
document.getElementById('btn-skill').addEventListener('click', activateSkill);
document.getElementById('btn-shuffle').addEventListener('click', shuffleTsums);
document.getElementById('btn-pause').addEventListener('click', togglePause);

document.getElementById('btn-modal-retry').addEventListener('click', () => {
  if (state.paused) togglePause();
  else startGame();
});
document.getElementById('btn-modal-home').addEventListener('click', () => {
  state.running = false;
  state.paused = false;
  sound.stopBGM();
  document.getElementById('modal-overlay').classList.add('hidden');
  document.getElementById('game-shell').classList.remove('fever');
  showScreen('screen-title');
});

const toggleSound = () => {
  sound.init();
  sound.enabled = !sound.enabled;
  document.getElementById('btn-sound-play').textContent = sound.enabled ? '🔊' : '🔇';
  document.getElementById('btn-sound-title').textContent = `🔊 サウンド: ${sound.enabled ? 'ON' : 'OFF'}`;
  if (sound.enabled && state.running && !state.paused) sound.startBGM(state.feverTime > 0);
  else sound.stopBGM();
};
document.getElementById('btn-sound-play').addEventListener('click', toggleSound);
document.getElementById('btn-sound-title').addEventListener('click', toggleSound);

document.getElementById('title-best').textContent = state.best.toLocaleString();
window.addEventListener('resize', resizeCanvas);
resizeCanvas();
requestAnimationFrame(loop);
