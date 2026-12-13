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
for (let i = 0; i < 540 * 60 && !game.over; i++) {
  const t = game.time;
  // 与 numbers-test 相同的风筝 AI (普通玩家的合理基准)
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
  game.update(1 / 60, { x: mx / mag, y: my / mag });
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
console.log(`结果: ${game.victory ? '通关' : game.over ? '死亡' : '超时'} @ ${Math.floor(game.time)}s | 等级 ${game.level} | 击杀 ${game.kills} | 武器 ${game.player.weapons.length} | 被动 ${Object.keys(game.player.passives).filter((k) => game.player.passives[k] > 0).length} | Boss ${game.bossKilled.join(',') || '无'}`);
const s = game.computeStats();
console.log(`属性: hp ${s.maxHp.toFixed(0)} atk ${s.atk.toFixed(2)} area ${s.area.toFixed(2)} cd ${s.cooldown.toFixed(2)} 武器列表: ${game.player.weapons.map((w) => `${w.id}${w.evolved ? '★' : w.level}`).join(', ')}`);