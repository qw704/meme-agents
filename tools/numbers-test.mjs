// 数值体检: 逐分钟打印节奏关键指标 (自动玩家, 固定种子可复现)
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
import { Game } from '../engine/sim.js';
import { Director } from '../ai/director.js';
import { GenePool } from '../ai/enemyAI.js';
import { HOT_WORDS } from '../content/memes.js';
import { enemyStats } from '../content/enemies.js';

const characterId = process.argv[2] || 'kedai';
const modifierWord = process.argv[3] || '';
const director = new Director(null);
const pool = new GenePool(null);
const game = new Game({
  characterId,
  modifier: modifierWord ? HOT_WORDS.find((h) => h.word === modifierWord) || null : null,
  director,
  pool,
  seed: 2026,
  onLevelUp: () => {},
  onEnd: () => {},
});

const order = { evolve: 0, weapon: 1, weaponLevel: 2, passive: 3, passiveLevel: 4 };
const rows = [];
let lastMinute = -1;
let deaths = 0;
let frameCost = 0;
let frames = 0;
const emit = (line) => process.stdout.write(line + '\n');

for (let i = 0; i < 505 * 60; i++) {
  const minute = Math.floor(game.time / 60);
  if (game.pendingLevel) {
    const cards = game.offerCards();
    if (cards.length) {
      cards.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
      if (cards[0].kind === 'heal') game.eatHealCard(cards[0]);
      else game.applyCard(cards[0]);
    } else game.pendingLevel = false;
  }
  if (minute !== lastMinute && minute >= 0) {
    lastMinute = minute;
    const row = { minute, hp: Math.round(game.player.hp), maxHp: Math.round(game.computeStats().maxHp), level: game.level, kills: game.kills, enemies: game.enemies.length, weapons: game.player.weapons.length };
    rows.push(row);
    emit(`${String(row.minute).padStart(2)}m | hp ${String(row.hp).padStart(4)}/${String(row.maxHp).padStart(3)} | lv ${String(row.level).padStart(3)} | 击杀 ${String(row.kills).padStart(5)} | 屏敌 ${String(row.enemies).padStart(3)} | 武器 ${String(row.weapons).padStart(2)} | 帧均 ${(frameCost / Math.max(1, frames)).toFixed(2)}ms`);
    frameCost = 0;
    frames = 0;
  }
  const t = game.time;
  // 风筝 AI: 附近敌人的向量排斥 + 回中 + 轻微游走 (模拟普通玩家)
  let rx = 0;
  let ry = 0;
  for (const e of game.enemies) {
    const dx = game.player.x - e.x;
    const dy = game.player.y - e.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 210 * 210 && d2 > 1) {
      const w = 1 / d2;
      rx += (dx / Math.sqrt(d2)) * w;
      ry += (dy / Math.sqrt(d2)) * w;
    }
  }
  let mx = Math.cos(t * 0.9) * 0.35 + rx * 2600;
  let my = Math.sin(t * 1.3) * 0.35 + ry * 2600;
  const mag = Math.hypot(mx, my) || 1;
  mx /= mag;
  my /= mag;
  const t0 = performance.now();
  game.update(1 / 60, { x: mx, y: my });
  frameCost += performance.now() - t0;
  frames++;
  if (i % 900 === 0) game.castUltimate();
  if (game.over) break;
}

console.log(`角色 ${game.character.name}${game.modifier ? ' · 词条 ' + game.modifier.word : ''}`);
process.stdout.write('分 | 血量 | 等级 | 击杀 | 屏敌 | 武器 | 水军血量(参考)\n');
for (const r of rows) {
  const hpRef = Math.round(enemyStats('water', r.minute).hp);
  process.stdout.write(`${String(r.minute).padStart(2)}m | ${String(r.hp).padStart(4)}/${String(r.maxHp).padStart(3)} | ${String(r.level).padStart(3)} | ${String(r.kills).padStart(5)} | ${String(r.enemies).padStart(3)} | ${String(r.weapons).padStart(2)} | ${hpRef}\n`);
}
console.log(`结果: ${game.victory ? '通关' : game.over ? `死亡@${Math.floor(game.time)}s` : '超时'} | 等级 ${game.level} | 击杀 ${game.kills} | 金币 ${game.coins}`);