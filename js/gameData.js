/**
 * ゲームデータ定義（モンスター・装備・アイテム・とくぎ・道中イベント）
 */

export const INITIAL_HERO = {
  lv: 1,
  hp: 36,
  maxHp: 36,
  mp: 12,
  maxMp: 12,
  baseAtk: 9,
  baseDef: 3,
  exp: 0,
  nextExp: 20,
  gold: 120,
  weapon: null,
  armor: null,
  items: {
    tea: 2,
    energy: 1,
    nikuman: 0,
  },
  ownedEquips: [],
};

export const ITEMS = {
  tea: { id: 'tea', name: 'あったかいお茶', desc: 'HPを22かいふく', hp: 22, mp: 0, price: 50 },
  energy: { id: 'energy', name: 'エナジードリンク', desc: 'HPを40・MPを8かいふく', hp: 40, mp: 8, price: 120 },
  nikuman: { id: 'nikuman', name: 'ほかほか肉まん', desc: 'HPをぜんかいふく', hp: 999, mp: 0, price: 180 },
};

export const EQUIPS = {
  umbrella: { id: 'umbrella', slot: 'weapon', name: '折りたたみ傘', atk: 4, def: 0 },
  selfie_sword: { id: 'selfie_sword', slot: 'weapon', name: '自撮り棒ソード', atk: 8, def: 0 },
  ic_blade: { id: 'ic_blade', slot: 'weapon', name: '光るICカード剣', atk: 14, def: 0 },
  windbreaker: { id: 'windbreaker', slot: 'armor', name: 'ウィンドブレーカー', atk: 0, def: 3 },
  reflector: { id: 'reflector', slot: 'armor', name: '反射材ジャケット', atk: 0, def: 7 },
  kitaku_cape: { id: 'kitaku_cape', slot: 'armor', name: '帰宅部マント', atk: 0, def: 12 },
};

export const SKILLS = [
  { id: 'dash_slash', name: '帰宅ダッシュ斬り', mp: 4, mult: 1.75, minLv: 1, desc: '1.75倍のダメージ！' },
  { id: 'breath', name: '深呼吸', mp: 5, healPct: 0.55, minLv: 1, desc: 'HPを55%かいふく' },
  { id: 'gate_flash', name: '改札フラッシュ', mp: 7, mult: 2.4, minLv: 3, desc: '2.4倍の電撃攻撃！(Lv3〜)' },
];

export const MONSTERS = [
  {
    id: 'slime',
    name: '終電スライム',
    sprite: 'slime',
    minLv: 1,
    hp: 20,
    atk: 6,
    def: 1,
    exp: 10,
    gold: 35,
    dropEquip: 'umbrella',
  },
  {
    id: 'bat',
    name: '夜道コウモリ',
    sprite: 'bat',
    minLv: 1,
    hp: 24,
    atk: 8,
    def: 2,
    exp: 13,
    gold: 45,
    dropEquip: 'windbreaker',
  },
  {
    id: 'goblin',
    name: '酔っ払いゴブリン',
    sprite: 'goblin',
    minLv: 2,
    hp: 38,
    atk: 11,
    def: 3,
    exp: 22,
    gold: 75,
    dropEquip: 'selfie_sword',
  },
  {
    id: 'golem',
    name: '踏切ゴーレム',
    sprite: 'golem',
    minLv: 3,
    hp: 55,
    atk: 14,
    def: 5,
    exp: 35,
    gold: 110,
    dropEquip: 'reflector',
  },
];

export const BOSS_MONSTER = {
  id: 'sleep_king',
  name: '寝落ち魔王',
  sprite: 'boss',
  isBoss: true,
  hp: 95,
  atk: 16,
  def: 5,
  exp: 100,
  gold: 500,
};

export const RANDOM_EVENTS = [
  {
    id: 'konbini',
    icon: '🏪',
    title: 'コンビニの明かりが見えた！',
    desc: '深夜のコンビニがオアシスのように輝いている。どうする？',
    choices: [
      { label: 'あったかいお茶を買う (50G)', action: 'buy_tea' },
      { label: '軒先でちょっと休憩する (HP+10)', action: 'rest_free' },
    ],
  },
  {
    id: 'signal',
    icon: '🚦',
    title: 'なが〜い赤信号！',
    desc: 'なかなか青に変わらない交差点だ。どうする？',
    choices: [
      { label: 'おとなしく待つ (MP+4かいふく)', action: 'wait_signal' },
      { label: 'ストレッチして気合を入れる (ATK一時UP気分/HP+5)', action: 'stretch' },
    ],
  },
  {
    id: 'vending',
    icon: '🥤',
    title: '光る自販機を発見！',
    desc: '道端にポツンと自販機がある。よく見るとお釣り口に何か…？',
    choices: [
      { label: 'お釣り口をのぞく', action: 'check_vending' },
      { label: 'エナジードリンクを買う (120G)', action: 'buy_energy' },
    ],
  },
  {
    id: 'cat',
    icon: '🐈',
    title: '野良猫と目が合った！',
    desc: '「ニャー」と鳴いてすり寄ってきた。とてもかわいい。',
    choices: [
      { label: 'なでなでする (HP・MP少し回復)', action: 'pet_cat' },
      { label: 'そのまま見送る (運が上がった気がする)', action: 'leave_cat' },
    ],
  },
  {
    id: 'treasure',
    icon: '🎁',
    title: '道端に忘れ物（装備）が！',
    desc: '誰かが落としたのか、使えそうなアイテムが光っている！',
    choices: [{ label: 'ひろってみる！', action: 'pick_equip' }],
  },
];
