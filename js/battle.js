/**
 * ターン制コマンドバトルシステム
 */

import { ITEMS, SKILLS, EQUIPS } from './gameData.js';
import { getEnemySpriteSVG } from './sprites.js';
import { audio } from './audio.js';

export class BattleController {
  constructor(callbacks) {
    this.cb = callbacks; // { getHero, updateHUD, onBattleEnd }
    this.enemy = null;
    this.busy = false;
  }

  getTotalAtk(hero) {
    const w = hero.weapon ? EQUIPS[hero.weapon]?.atk || 0 : 0;
    return hero.baseAtk + w;
  }

  getTotalDef(hero) {
    const a = hero.armor ? EQUIPS[hero.armor]?.def || 0 : 0;
    return hero.baseDef + a;
  }

  start(enemyTemplate) {
    this.enemy = { ...enemyTemplate, maxHp: enemyTemplate.hp };
    this.busy = false;

    const spriteBox = document.getElementById('enemy-sprite-box');
    spriteBox.innerHTML = getEnemySpriteSVG(this.enemy.sprite);
    document.getElementById('enemy-name-badge').textContent = this.enemy.isBoss
      ? `👑 ${this.enemy.name}`
      : this.enemy.name;

    this.hideSubmenu();
    this.syncUI();
    this.setLog(`${this.enemy.name} が あらわれた！`);

    audio.playSE('encounter');
    audio.playBGM(this.enemy.isBoss ? 'boss' : 'battle');
  }

  syncUI() {
    const hero = this.cb.getHero();
    document.getElementById('btl-lv').textContent = hero.lv;
    document.getElementById('btl-hp').textContent = `${hero.hp}/${hero.maxHp}`;
    document.getElementById('btl-mp').textContent = `${hero.mp}/${hero.maxMp}`;

    const pct = Math.max(0, Math.round((this.enemy.hp / this.enemy.maxHp) * 100));
    document.getElementById('enemy-hp-bar').style.width = `${pct}%`;
  }

  setLog(text) {
    document.getElementById('battle-log').textContent = text;
  }

  hideSubmenu() {
    document.getElementById('battle-submenu').classList.add('hidden');
    document.getElementById('battle-commands').classList.remove('hidden');
  }

  showSubmenu(type) {
    if (this.busy) return;
    const hero = this.cb.getHero();
    const listEl = document.getElementById('battle-submenu-list');
    listEl.innerHTML = '';

    if (type === 'skill') {
      const available = SKILLS.filter((s) => hero.lv >= s.minLv);
      available.forEach((sk) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'rpg-btn small';
        btn.disabled = hero.mp < sk.mp;
        btn.textContent = `${sk.name} (MP:${sk.mp}) - ${sk.desc}`;
        btn.onclick = () => this.useSkill(sk);
        listEl.appendChild(btn);
      });
    } else if (type === 'item') {
      const entries = Object.entries(hero.items).filter(([, count]) => count > 0);
      if (entries.length === 0) {
        const empty = document.createElement('div');
        empty.style.fontSize = '13px';
        empty.style.padding = '8px';
        empty.textContent = 'つかえる どうぐを もっていない！';
        listEl.appendChild(empty);
      } else {
        entries.forEach(([id, count]) => {
          const item = ITEMS[id];
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'rpg-btn small';
          btn.textContent = `${item.name} x${count} (${item.desc})`;
          btn.onclick = () => this.useItem(id);
          listEl.appendChild(btn);
        });
      }
    }

    document.getElementById('battle-commands').classList.add('hidden');
    document.getElementById('battle-submenu').classList.remove('hidden');
  }

  async handleCommand(cmd) {
    if (this.busy) return;
    audio.playSE('click');

    if (cmd === 'attack') {
      await this.playerAttack(1.0, 'ゆうしゃの こうげき！');
    } else if (cmd === 'skill') {
      this.showSubmenu('skill');
    } else if (cmd === 'item') {
      this.showSubmenu('item');
    } else if (cmd === 'run') {
      await this.tryRun();
    }
  }

  async playerAttack(mult, msgPrefix) {
    this.busy = true;
    this.hideSubmenu();
    const hero = this.cb.getHero();
    const raw = this.getTotalAtk(hero) * mult - this.enemy.def * 0.5;
    const variance = Math.floor(Math.random() * 4) - 1;
    const dmg = Math.max(1, Math.round(raw + variance));

    this.enemy.hp = Math.max(0, this.enemy.hp - dmg);
    audio.playSE('attack');

    const spriteBox = document.getElementById('enemy-sprite-box');
    spriteBox.classList.add('flash-hit');
    setTimeout(() => spriteBox.classList.remove('flash-hit'), 260);

    this.syncUI();
    this.setLog(`${msgPrefix} ${this.enemy.name} に ${dmg} のダメージ！`);

    await this.wait(700);
    if (this.enemy.hp <= 0) {
      await this.winBattle();
      return;
    }
    await this.enemyTurn();
  }

  async useSkill(sk) {
    if (this.busy) return;
    const hero = this.cb.getHero();
    if (hero.mp < sk.mp) return;
    hero.mp -= sk.mp;
    this.syncUI();

    if (sk.healPct) {
      this.busy = true;
      this.hideSubmenu();
      const heal = Math.max(8, Math.round(hero.maxHp * sk.healPct));
      hero.hp = Math.min(hero.maxHp, hero.hp + heal);
      audio.playSE('heal');
      this.syncUI();
      this.setLog(`ゆうしゃは ${sk.name}！ HPが ${heal} かいふくした！`);
      await this.wait(750);
      await this.enemyTurn();
    } else {
      await this.playerAttack(sk.mult, `ゆうしゃの ${sk.name}！`);
    }
  }

  async useItem(itemId) {
    if (this.busy) return;
    const hero = this.cb.getHero();
    if (!hero.items[itemId] || hero.items[itemId] <= 0) return;

    this.busy = true;
    this.hideSubmenu();
    const item = ITEMS[itemId];
    hero.items[itemId]--;
    hero.hp = Math.min(hero.maxHp, hero.hp + item.hp);
    hero.mp = Math.min(hero.maxMp, hero.mp + item.mp);
    audio.playSE('heal');
    this.syncUI();
    this.setLog(`${item.name} をつかった！ (${item.desc})`);

    await this.wait(750);
    await this.enemyTurn();
  }

  async tryRun() {
    this.busy = true;
    if (this.enemy.isBoss) {
      this.setLog('自宅の目の前だ！ここからは逃げられない！');
      await this.wait(750);
      await this.enemyTurn();
      return;
    }

    if (Math.random() < 0.7) {
      audio.playSE('flee');
      this.setLog('ゆうしゃは なんとか にげきった！');
      await this.wait(650);
      this.busy = false;
      this.cb.onBattleEnd({ outcome: 'fled', isBoss: false });
    } else {
      this.setLog('しかし まわりこまれてしまった！');
      await this.wait(650);
      await this.enemyTurn();
    }
  }

  async enemyTurn() {
    const hero = this.cb.getHero();
    const raw = this.enemy.atk - this.getTotalDef(hero) * 0.55;
    const dmg = Math.max(1, Math.round(raw + (Math.floor(Math.random() * 3) - 1)));
    hero.hp = Math.max(0, hero.hp - dmg);

    audio.playSE('hit');
    const bg = document.querySelector('.battle-bg');
    bg.classList.add('shake');
    setTimeout(() => bg.classList.remove('shake'), 320);

    this.syncUI();
    this.cb.updateHUD();
    this.setLog(`${this.enemy.name} のこうげき！ ゆうしゃは ${dmg} のダメージ！`);

    await this.wait(750);
    if (hero.hp <= 0) {
      this.busy = false;
      this.cb.onBattleEnd({ outcome: 'lose', isBoss: !!this.enemy.isBoss });
      return;
    }
    this.busy = false;
  }

  async winBattle() {
    const hero = this.cb.getHero();
    hero.exp += this.enemy.exp;
    hero.gold += this.enemy.gold;
    audio.playSE('victory');

    let msg = `${this.enemy.name} をたおした！ ${this.enemy.exp} EXP・${this.enemy.gold} G かくとく！`;

    // 装備ドロップ判定 (25%で未所持装備をドロップ)
    if (this.enemy.dropEquip && !hero.ownedEquips.includes(this.enemy.dropEquip) && Math.random() < 0.3) {
      const eq = EQUIPS[this.enemy.dropEquip];
      hero.ownedEquips.push(eq.id);
      if (eq.slot === 'weapon' && (!hero.weapon || EQUIPS[hero.weapon].atk < eq.atk)) {
        hero.weapon = eq.id;
      }
      if (eq.slot === 'armor' && (!hero.armor || EQUIPS[hero.armor].def < eq.def)) {
        hero.armor = eq.id;
      }
      msg += `\nなんと「${eq.name}」をひろって そうびした！`;
    }

    this.setLog(msg);
    await this.wait(1100);

    // レベルアップ判定
    while (hero.exp >= hero.nextExp) {
      hero.exp -= hero.nextExp;
      hero.lv += 1;
      hero.nextExp = Math.round(hero.nextExp * 1.5);
      hero.maxHp += 8;
      hero.maxMp += 3;
      hero.baseAtk += 3;
      hero.baseDef += 2;
      hero.hp = hero.maxHp;
      hero.mp = hero.maxMp;
      audio.playSE('levelup');
      this.syncUI();
      this.setLog(`✨ レベルアップ！ Lv.${hero.lv} になった！(HP/MP全回復)`);
      await this.wait(1100);
    }

    this.busy = false;
    this.cb.onBattleEnd({ outcome: 'win', isBoss: !!this.enemy.isBoss });
  }

  wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }
}
