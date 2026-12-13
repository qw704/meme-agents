// 平衡性验证: 完整跑一局直到死亡或通关
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
import { Game } from '../engine/sim.js';
import { HOT_WORDS } from '../content/memes.js';
import { Director } from '../ai/director.js';
import { GenePool } from '../ai/enemyAI.js';

const director = new Director(null);
const pool = new GenePool(null);
const game = new Game({
  characterId: 'kedai',
  modifier: HOT_WORDS.find((h) => h.word === '电子榨菜'),
  director,
  pool,
  seed: 42,
  onLevelUp: () => {},
  onEnd: () => {},
});
let cardsShown = 0;
// 简单「自动玩家」: 沿李萨如曲线走位, 躲避最近的敌群方向
for (let i = 0; i < 490 * 60 && !game.over; i++) {
  const t = i / 60;
  let mx = Math.cos(t * 0.9);
  let my = Math.sin(t * 1.3);
  // 朝远离最近敌人的方向偏一点
  let nearest = null;
  let bestD = 1e9;
  for (const e of game.enemies) {
    const d = (e.x - game.player.x) ** 2 + (e.y - game.player.y) ** 2;
    if (d < bestD) {
      bestD = d;
      nearest = e;
    }
  }
  if (nearest && bestD < 130 * 130) {
    mx = (game.player.x - nearest.x) / 100;
    my = (game.player.y - nearest.y) / 100;
  }
  game.update(1 / 60, { x: mx, y: my });
  if (game.pendingLevel) {
    const cards = game.offerCards();
    if (cards.length) {
      // 优先选进化 > 新武器 > 升级 > 被动
      const order = { evolve: 0, weapon: 1, weaponLevel: 2, passive: 3, passiveLevel: 4 };
      cards.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
      game.applyCard(cards[0]);
    } else game.pendingLevel = false;
    cardsShown++;
  }
}
console.log(`结果: ${game.victory ? '通关' : game.over ? '死亡' : '超时'} @ ${Math.floor(game.time)}s | 等级 ${game.level} | 击杀 ${game.kills} | 武器 ${game.player.weapons.length} | 被动 ${Object.keys(game.player.passives).filter((k) => game.player.passives[k] > 0).length} | 升级次数 ${cardsShown}`);
const s = game.computeStats();
console.log(`属性: hp ${s.maxHp.toFixed(0)} atk ${s.atk.toFixed(2)} area ${s.area.toFixed(2)} cd ${s.cooldown.toFixed(2)} 武器列表: ${game.player.weapons.map((w) => `${w.id}${w.evolved ? '★' : w.level}`).join(', ')}`);