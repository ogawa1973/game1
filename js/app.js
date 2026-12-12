/**
 * かえりみちクエスト - メインアプリケーションコントローラ
 */

import { INITIAL_HERO, ITEMS, EQUIPS, MONSTERS, BOSS_MONSTER, RANDOM_EVENTS } from './gameData.js';
import { createMapProvider, haversineDistance } from './mapProvider.js';
import { BattleController } from './battle.js';
import { audio } from './audio.js';

const SAVE_KEY = 'kaerimichi_quest_save_v1';

const state = {
  mapMode: 'osm',
  gmapsKey: '',
  provider: null,
  startLabel: '',
  endLabel: '',
  routePoints: [],
  totalDistance: 0,
  stepIndex: 0,
  spots: [], // { stepIndex, eventId, icon, title, triggered }
  hero: structuredClone(INITIAL_HERO),
  stats: { steps: 0, wins: 0 },
  gpsWatchId: null,
  bossDefeated: false,
  inModal: false,
};

const battle = new BattleController({
  getHero: () => state.hero,
  updateHUD: () => updateHUD(),
  onBattleEnd: (res) => handleBattleEnd(res),
});

/* ==================== 画面切り替え ==================== */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach((el) => el.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

function setFieldLog(msg) {
  document.getElementById('field-log').textContent = msg;
}

/* ==================== HUD更新 ==================== */
function updateHUD() {
  const h = state.hero;
  document.getElementById('hud-lv').textContent = h.lv;
  document.getElementById('hud-gold').textContent = h.gold;

  const hpPct = Math.max(0, Math.round((h.hp / h.maxHp) * 100));
  const mpPct = Math.max(0, Math.round((h.mp / h.maxMp) * 100));
  const hpBar = document.getElementById('hud-hp-bar');
  hpBar.style.width = `${hpPct}%`;
  hpBar.style.background = hpPct <= 25 ? 'var(--hp-low)' : 'var(--hp-color)';

  document.getElementById('hud-hp-text').textContent = `${h.hp}/${h.maxHp}`;
  document.getElementById('hud-mp-bar').style.width = `${mpPct}%`;
  document.getElementById('hud-mp-text').textContent = `${h.mp}/${h.maxMp}`;

  const totalSteps = Math.max(1, state.routePoints.length - 1);
  const progressPct = Math.min(100, Math.round((state.stepIndex / totalSteps) * 100));
  const walkedDist = state.routePoints[state.stepIndex]?.distFromStart || 0;
  const distLeft = Math.max(0, state.totalDistance - walkedDist);

  document.getElementById('hud-route-name').textContent = `${state.startLabel} ➔ ${state.endLabel}`;
  document.getElementById('hud-dist-left').textContent = `残り 約${distLeft}m (${progressPct}%)`;
  document.getElementById('hud-route-bar').style.width = `${progressPct}%`;
}

/* ==================== セーブ / ロード ==================== */
function saveGame() {
  try {
    const payload = {
      mapMode: state.mapMode,
      startLabel: state.startLabel,
      endLabel: state.endLabel,
      routePoints: state.routePoints,
      totalDistance: state.totalDistance,
      stepIndex: state.stepIndex,
      spots: state.spots,
      hero: state.hero,
      stats: state.stats,
      bossDefeated: state.bossDefeated,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // ストレージ制限時は無視
  }
}

function loadSavedGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/* ==================== クエスト開始 ==================== */
async function startNewQuest() {
  const startQuery = document.getElementById('input-station').value.trim();
  const endQuery = document.getElementById('input-home').value.trim();
  const gmapsKey = document.getElementById('input-gmaps-key').value.trim();

  if (!startQuery || !endQuery) {
    alert('出発地（最寄駅）と目的地（自宅など）を入力してください。');
    return;
  }

  audio.init();
  audio.playSE('click');

  const btn = document.getElementById('btn-start-quest');
  const origText = btn.textContent;
  btn.disabled = true;
  btn.textContent = '🗺️ ルートを検索中...';

  try {
    state.gmapsKey = gmapsKey;
    state.provider = createMapProvider(state.mapMode, gmapsKey);

    const startLoc = await state.provider.geocode(startQuery);
    const endLoc = await state.provider.geocode(endQuery);
    const route = await state.provider.getWalkingRoute(startLoc, endLoc);

    state.startLabel = startLoc.label || startQuery;
    state.endLabel = endLoc.label || endQuery;
    state.routePoints = route.points;
    state.totalDistance = route.totalDistance;
    state.stepIndex = 0;
    state.hero = structuredClone(INITIAL_HERO);
    state.stats = { steps: 0, wins: 0 };
    state.bossDefeated = false;
    state.spots = generateRouteSpots(route.points.length);

    enterFieldScreen();
    if (route.isFallback) {
      setFieldLog('ルート検索が混み合っていたため直線ルートを生成した！自宅を目指そう！');
    } else {
      setFieldLog(`${state.startLabel} から ${state.endLabel} へのルートを発見！いざ帰宅の旅へ！`);
    }
    saveGame();
  } catch (err) {
    alert(err.message || 'ルートの取得に失敗しました。');
  } finally {
    btn.disabled = false;
    btn.textContent = origText;
  }
}

function continueSavedQuest() {
  const saved = loadSavedGame();
  if (!saved) return;
  audio.init();
  audio.playSE('click');

  state.mapMode = saved.mapMode || 'osm';
  state.gmapsKey = document.getElementById('input-gmaps-key').value.trim();
  state.provider = createMapProvider(state.mapMode, state.gmapsKey);
  state.startLabel = saved.startLabel;
  state.endLabel = saved.endLabel;
  state.routePoints = saved.routePoints;
  state.totalDistance = saved.totalDistance;
  state.stepIndex = saved.stepIndex || 0;
  state.spots = saved.spots || [];
  state.hero = saved.hero;
  state.stats = saved.stats || { steps: 0, wins: 0 };
  state.bossDefeated = !!saved.bossDefeated;

  enterFieldScreen();
  setFieldLog('冒険を再開した！自宅まであと少し！');
}

function generateRouteSpots(len) {
  if (len < 6) return [];
  const ratios = [0.22, 0.48, 0.74];
  const spots = [];
  ratios.forEach((r, idx) => {
    const stepIndex = Math.max(1, Math.min(len - 2, Math.floor(len * r)));
    const ev = RANDOM_EVENTS[idx % RANDOM_EVENTS.length];
    spots.push({
      stepIndex,
      eventId: ev.id,
      icon: ev.icon,
      title: ev.title,
      triggered: false,
    });
  });
  return spots;
}

function enterFieldScreen() {
  showScreen('screen-field');
  const container = document.getElementById('map-container');
  state.provider.initMap(container, state.routePoints, state.startLabel, state.endLabel, state.spots);
  state.provider.updateHeroPosition(state.routePoints, state.stepIndex);
  updateHUD();
  audio.playBGM('field');
}

/* ==================== 歩行・GPS移動 ==================== */
function stepRoute(delta) {
  if (state.inModal) return;
  const maxIdx = state.routePoints.length - 1;
  const nextIdx = Math.max(0, Math.min(maxIdx, state.stepIndex + delta));
  if (nextIdx === state.stepIndex) {
    if (nextIdx === 0) setFieldLog('ここは出発地の駅だ！先へ進もう。');
    return;
  }

  state.stepIndex = nextIdx;
  if (delta > 0) state.stats.steps += delta;

  audio.playSE('step');
  state.provider.updateHeroPosition(state.routePoints, state.stepIndex);
  updateHUD();
  saveGame();

  checkTileTrigger();
}

function toggleGPS() {
  const btn = document.getElementById('btn-gps-toggle');
  if (state.gpsWatchId !== null) {
    navigator.geolocation.clearWatch(state.gpsWatchId);
    state.gpsWatchId = null;
    btn.dataset.gps = 'off';
    btn.textContent = '📡 GPS連動: OFF';
    setFieldLog('GPS連動をオフにしました。ボタン操作で歩けます。');
    return;
  }

  if (!navigator.geolocation) {
    alert('この端末・ブラウザはGPS位置情報に対応していません。');
    return;
  }

  btn.dataset.gps = 'on';
  btn.textContent = '📡 GPS連動: ON';
  setFieldLog('GPS連動中！実際に歩くとルート上を自動で進みます。');

  state.gpsWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      let bestIdx = state.stepIndex;
      let bestDist = Infinity;
      state.routePoints.forEach((pt, idx) => {
        const d = haversineDistance(latitude, longitude, pt.lat, pt.lng);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });

      if (bestIdx > state.stepIndex) {
        state.stats.steps += bestIdx - state.stepIndex;
        state.stepIndex = bestIdx;
        state.provider.updateHeroPosition(state.routePoints, state.stepIndex);
        updateHUD();
        saveGame();
        checkTileTrigger();
      }
    },
    () => {
      setFieldLog('GPS信号を取得できませんでした。手動ボタンで進めます。');
    },
    { enableHighAccuracy: true, maximumAge: 3000 }
  );
}

/* ==================== マスイベント・エンカウント判定 ==================== */
function checkTileTrigger() {
  const maxIdx = state.routePoints.length - 1;

  // ゴール判定 (自宅前ボス戦 → クリア)
  if (state.stepIndex >= maxIdx) {
    if (!state.bossDefeated) {
      setFieldLog('自宅の目の前だ！しかし 巨大な影が立ちはだかる！');
      startBattle(BOSS_MONSTER);
      return;
    }
    showResultModal(true);
    return;
  }

  // 配置されたイベントスポット判定
  const spot = state.spots.find((s) => !s.triggered && Math.abs(s.stepIndex - state.stepIndex) <= 1);
  if (spot) {
    spot.triggered = true;
    const ev = RANDOM_EVENTS.find((e) => e.id === spot.eventId) || RANDOM_EVENTS[0];
    openEventModal(ev);
    return;
  }

  // ランダムエンカウント (約24%) or 道端の小イベント (約10%)
  const roll = Math.random();
  if (roll < 0.24) {
    const pool = MONSTERS.filter((m) => m.minLv <= state.hero.lv + 1);
    const mon = pool[Math.floor(Math.random() * pool.length)] || MONSTERS[0];
    startBattle(mon);
  } else if (roll < 0.34) {
    const ev = RANDOM_EVENTS[Math.floor(Math.random() * RANDOM_EVENTS.length)];
    openEventModal(ev);
  } else {
    const flavor = [
      '夜風が心地よい。自宅まであと少し！',
      '街灯の下をてくてく歩いている…。',
      '遠くから電車の音が聞こえる。',
      'おなかが空いてきた。早く帰ろう！',
    ];
    setFieldLog(flavor[Math.floor(Math.random() * flavor.length)]);
  }
}

/* ==================== バトル遷移・終了 ==================== */
function startBattle(monster) {
  showScreen('screen-battle');
  battle.start(monster);
}

function handleBattleEnd({ outcome, isBoss }) {
  if (outcome === 'lose') {
    showResultModal(false);
    return;
  }

  if (outcome === 'win') {
    state.stats.wins += 1;
    if (isBoss) {
      state.bossDefeated = true;
      saveGame();
      showResultModal(true);
      return;
    }
  }

  showScreen('screen-field');
  updateHUD();
  audio.playBGM('field');
  setFieldLog(outcome === 'win' ? 'バトルに勝利した！先へ進もう！' : 'なんとか逃げ切った！');
  saveGame();
}

/* ==================== 道中イベントモーダル ==================== */
function openEventModal(ev) {
  state.inModal = true;
  audio.playSE('click');
  document.getElementById('event-icon').textContent = ev.icon;
  document.getElementById('event-title').textContent = ev.title;
  document.getElementById('event-desc').textContent = ev.desc;

  const choicesEl = document.getElementById('event-choices');
  choicesEl.innerHTML = '';
  ev.choices.forEach((ch) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rpg-btn primary full-width';
    btn.textContent = ch.label;
    btn.onclick = () => resolveEventAction(ch.action);
    choicesEl.appendChild(btn);
  });

  document.getElementById('modal-event').classList.remove('hidden');
}

function resolveEventAction(action) {
  const h = state.hero;
  let msg = '';

  switch (action) {
    case 'buy_tea':
      if (h.gold >= 50) {
        h.gold -= 50;
        h.items.tea = (h.items.tea || 0) + 1;
        h.hp = Math.min(h.maxHp, h.hp + 15);
        audio.playSE('heal');
        msg = 'あったかいお茶を買って飲んだ！お茶を1個手に入れ、HPも15回復！';
      } else {
        msg = 'お金が足りなかった…！しょんぼりして店を出た。';
      }
      break;
    case 'rest_free':
      h.hp = Math.min(h.maxHp, h.hp + 10);
      audio.playSE('heal');
      msg = 'コンビニの明かりに癒されて HPが10回復した！';
      break;
    case 'wait_signal':
      h.mp = Math.min(h.maxMp, h.mp + 4);
      audio.playSE('heal');
      msg = '安全第一で信号待ち！MPが4回復した！';
      break;
    case 'stretch':
      h.hp = Math.min(h.maxHp, h.hp + 5);
      audio.playSE('heal');
      msg = 'しっかりストレッチ！HPが5回復し、足取りが軽くなった！';
      break;
    case 'check_vending': {
      const found = 30 + Math.floor(Math.random() * 80);
      h.gold += found;
      audio.playSE('levelup');
      msg = `なんと ${found} G 見つけた！ラッキー！`;
      break;
    }
    case 'buy_energy':
      if (h.gold >= 120) {
        h.gold -= 120;
        h.items.energy = (h.items.energy || 0) + 1;
        audio.playSE('heal');
        msg = 'エナジードリンクを購入した！どうぐに追加された！';
      } else {
        msg = 'お金が足りなかった…！';
      }
      break;
    case 'pet_cat':
      h.hp = Math.min(h.maxHp, h.hp + 12);
      h.mp = Math.min(h.maxMp, h.mp + 4);
      audio.playSE('heal');
      msg = 'もふもふに癒された！HPが12、MPが4回復！';
      break;
    case 'leave_cat':
      h.gold += 20;
      msg = '猫が「ニャー」とお礼を言った気がした。20G拾った！';
      break;
    case 'pick_equip': {
      const unowned = Object.values(EQUIPS).filter((e) => !h.ownedEquips.includes(e.id));
      if (unowned.length > 0) {
        const eq = unowned[Math.floor(Math.random() * unowned.length)];
        h.ownedEquips.push(eq.id);
        if (eq.slot === 'weapon' && (!h.weapon || EQUIPS[h.weapon].atk < eq.atk)) h.weapon = eq.id;
        if (eq.slot === 'armor' && (!h.armor || EQUIPS[h.armor].def < eq.def)) h.armor = eq.id;
        audio.playSE('levelup');
        msg = `「${eq.name}」を見つけて装備した！`;
      } else {
        h.items.nikuman = (h.items.nikuman || 0) + 1;
        audio.playSE('heal');
        msg = '「ほかほか肉まん」を手に入れた！';
      }
      break;
    }
  }

  document.getElementById('modal-event').classList.add('hidden');
  state.inModal = false;
  updateHUD();
  setFieldLog(msg);
  saveGame();
}

/* ==================== ステータス・そうびモーダル ==================== */
function openStatusModal() {
  state.inModal = true;
  audio.playSE('click');
  const h = state.hero;
  const totalAtk = h.baseAtk + (h.weapon ? EQUIPS[h.weapon].atk : 0);
  const totalDef = h.baseDef + (h.armor ? EQUIPS[h.armor].def : 0);

  document.getElementById('status-details').innerHTML = `
    <div>レベル: Lv.${h.lv}</div>
    <div>次のLvまで: ${Math.max(0, h.nextExp - h.exp)} EXP</div>
    <div>HP: ${h.hp} / ${h.maxHp}</div>
    <div>MP: ${h.mp} / ${h.maxMp}</div>
    <div>こうげき: ${totalAtk}</div>
    <div>ぼうぎょ: ${totalDef}</div>
    <div>ぶき: ${h.weapon ? EQUIPS[h.weapon].name : 'なし'}</div>
    <div>ぼうぐ: ${h.armor ? EQUIPS[h.armor].name : '普段着'}</div>
  `;

  const invEl = document.getElementById('inventory-list');
  invEl.innerHTML = '';

  Object.entries(h.items).forEach(([id, count]) => {
    if (count <= 0) return;
    const item = ITEMS[id];
    const row = document.createElement('div');
    row.className = 'inv-row';
    row.innerHTML = `<span>${item.name} x${count} (${item.desc})</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-mini';
    btn.textContent = 'つかう';
    btn.onclick = () => {
      h.items[id]--;
      h.hp = Math.min(h.maxHp, h.hp + item.hp);
      h.mp = Math.min(h.maxMp, h.mp + item.mp);
      audio.playSE('heal');
      updateHUD();
      openStatusModal();
    };
    row.appendChild(btn);
    invEl.appendChild(row);
  });

  h.ownedEquips.forEach((eqId) => {
    const eq = EQUIPS[eqId];
    const isEquipped = h.weapon === eqId || h.armor === eqId;
    const row = document.createElement('div');
    row.className = 'inv-row';
    row.innerHTML = `<span>${eq.slot === 'weapon' ? '⚔️' : '🛡️'} ${eq.name} (+${eq.atk || eq.def})</span>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-mini';
    btn.textContent = isEquipped ? 'そうび中' : 'そうび';
    btn.disabled = isEquipped;
    btn.onclick = () => {
      if (eq.slot === 'weapon') h.weapon = eqId;
      else h.armor = eqId;
      audio.playSE('click');
      openStatusModal();
    };
    row.appendChild(btn);
    invEl.appendChild(row);
  });

  document.getElementById('modal-status').classList.remove('hidden');
}

/* ==================== クリア / ゲームオーバーモーダル ==================== */
function showResultModal(isVictory) {
  state.inModal = true;
  audio.stopBGM();
  if (state.gpsWatchId !== null) {
    navigator.geolocation.clearWatch(state.gpsWatchId);
    state.gpsWatchId = null;
  }

  if (isVictory) {
    audio.playSE('victory');
    localStorage.removeItem(SAVE_KEY);
    document.getElementById('result-icon').textContent = '🏠✨';
    document.getElementById('result-title').textContent = 'ただいま！自宅に到着！';
    document.getElementById('result-desc').textContent =
      `寝落ち魔王を打ち倒し、${state.startLabel} から ${state.endLabel} まで無事に帰り着いた！おつかれさま！`;
  } else {
    audio.playSE('flee');
    document.getElementById('result-icon').textContent = '💤';
    document.getElementById('result-title').textContent = '力尽きてしまった…';
    document.getElementById('result-desc').textContent =
      '帰り道で眠気に負けてしまった…。もう一度駅前からやり直そう！';
  }

  document.getElementById('result-stats').innerHTML = `
    <div>最終レベル: Lv.${state.hero.lv}</div>
    <div>歩いた歩数: ${state.stats.steps} 歩</div>
    <div>たおした敵: ${state.stats.wins} 体</div>
    <div>所持ゴールド: ${state.hero.gold} G</div>
  `;

  document.getElementById('modal-result').classList.remove('hidden');
}

/* ==================== 初期化・イベントバインド ==================== */
function bindEvents() {
  // 地図モード切替
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.mapMode = btn.dataset.mapMode;
      document.getElementById('google-api-box').classList.toggle('hidden', state.mapMode !== 'google');
    });
  });

  // 現在地ボタン
  document.getElementById('btn-use-current-loc').addEventListener('click', () => {
    if (!navigator.geolocation) {
      alert('このブラウザでは位置情報が使えません。');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        document.getElementById('input-home').value = `${latitude.toFixed(5)},${longitude.toFixed(5)}`;
      },
      () => alert('現在地を取得できませんでした。')
    );
  });

  document.getElementById('btn-start-quest').addEventListener('click', startNewQuest);
  document.getElementById('btn-continue-quest').addEventListener('click', continueSavedQuest);

  // サウンド切替
  const toggleSound = () => {
    audio.init();
    audio.setEnabled(!audio.enabled);
    const label = audio.enabled ? '🔊' : '🔇';
    document.getElementById('btn-sound').textContent = label;
    document.getElementById('btn-toggle-sound-setup').textContent = `🔊 サウンド: ${audio.enabled ? 'ON' : 'OFF'}`;
  };
  document.getElementById('btn-sound').addEventListener('click', toggleSound);
  document.getElementById('btn-toggle-sound-setup').addEventListener('click', toggleSound);

  // フィールド移動・アクション
  document.getElementById('btn-step-forward').addEventListener('click', () => stepRoute(1));
  document.getElementById('btn-step-back').addEventListener('click', () => stepRoute(-1));
  document.getElementById('btn-gps-toggle').addEventListener('click', toggleGPS);
  document.getElementById('btn-recenter').addEventListener('click', () => {
    state.provider?.panToHero(state.routePoints, state.stepIndex);
  });

  document.getElementById('btn-rest-check').addEventListener('click', () => {
    const h = state.hero;
    if (h.hp >= h.maxHp) {
      setFieldLog('HPは まんたんだ！');
      return;
    }
    if (h.mp >= 5) {
      h.mp -= 5;
      const heal = Math.round(h.maxHp * 0.5);
      h.hp = Math.min(h.maxHp, h.hp + heal);
      audio.playSE('heal');
      updateHUD();
      setFieldLog(`深呼吸して HPが ${heal} かいふくした！`);
    } else if (h.items.tea > 0) {
      h.items.tea--;
      h.hp = Math.min(h.maxHp, h.hp + ITEMS.tea.hp);
      audio.playSE('heal');
      updateHUD();
      setFieldLog('あったかいお茶を飲んで HPが回復した！');
    } else {
      setFieldLog('MPも回復アイテムも足りない！コンビニを探そう。');
    }
  });

  document.getElementById('btn-status-open').addEventListener('click', openStatusModal);
  document.getElementById('btn-menu').addEventListener('click', openStatusModal);
  document.getElementById('btn-close-status').addEventListener('click', () => {
    document.getElementById('modal-status').classList.add('hidden');
    state.inModal = false;
  });

  document.getElementById('btn-quit-open').addEventListener('click', () => {
    if (confirm('タイトル画面にもどりますか？（進行状況は自動セーブされています）')) {
      audio.stopBGM();
      state.provider?.destroy();
      showScreen('screen-setup');
      checkSavedButton();
    }
  });

  // バトルコマンド
  document.querySelectorAll('.cmd-btn').forEach((btn) => {
    btn.addEventListener('click', () => battle.handleCommand(btn.dataset.cmd));
  });
  document.getElementById('btn-submenu-back').addEventListener('click', () => battle.hideSubmenu());

  document.getElementById('btn-result-restart').addEventListener('click', () => {
    document.getElementById('modal-result').classList.add('hidden');
    state.inModal = false;
    state.provider?.destroy();
    showScreen('screen-setup');
    checkSavedButton();
  });
}

function checkSavedButton() {
  const saved = loadSavedGame();
  document.getElementById('btn-continue-quest').classList.toggle('hidden', !saved);
}

bindEvents();
checkSavedButton();
