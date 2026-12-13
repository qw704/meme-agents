// 主动技测试: 四个角色都能放、有特效、冷却正确
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
import { Game } from '../engine/sim.js';
import { CHARACTERS } from '../content/characters.js';

let fail = 0;
for (const c of CHARACTERS) {
  const g = new Game({ characterId: c.id, director: null, pool: null, seed: 5, onLevelUp: () => {}, onEnd: () => {} });
  for (let i = 0; i < 600; i++) g.update(1 / 60, { x: 1, y: 0 });
  const bullets0 = g.bullets.length;
  const markers0 = g.markers.length;
  const waves0 = g.waves.length;
  const ok = g.castUltimate();
  const spawned = g.bullets.length - bullets0 + g.markers.length - markers0 + g.waves.length - waves0 + (g.berserk > 0 ? 1 : 0);
  const good = ok && spawned > 0 && g.ult.cd > 0 && g.hitstop > 0;
  if (!good) fail++;
  const again = g.castUltimate();
  if (again) fail++;
  console.log(`${good && !again ? '✅' : '❌'} ${c.name} → ${c.ultimate.name} (特效 +${spawned}, 冷却 ${g.ult.cd}s)`);
}
const g = new Game({ characterId: 'shell', director: null, pool: null, seed: 5, onLevelUp: () => {}, onEnd: () => {} });
g.castUltimate();
g.ult.cd = 0;
const second = g.castUltimate();
console.log(second ? '✅ 冷却结束后可再次释放' : '❌ 冷却结束后无法释放');
// 连杀 K.O. 与金币 (带升级的自动玩家)
const g2 = new Game({ characterId: 'shell', director: null, pool: null, seed: 3, onLevelUp: () => {}, onEnd: () => {} });
const order = { evolve: 0, weapon: 1, weaponLevel: 2, passive: 3, passiveLevel: 4 };
for (let i = 0; i < 90 * 60; i++) {
  if (g2.pendingLevel) {
    const cards = g2.offerCards();
    if (cards.length) {
      cards.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
      g2.applyCard(cards[0]);
    } else g2.pendingLevel = false;
  }
  g2.update(1 / 60, { x: Math.cos(i / 50), y: Math.sin(i / 50) });
  if (g2.over) break;
  // 每隔一段放一次主动技
  if (i % 900 === 0) g2.castUltimate();
}
console.log(`${g2.kills > 20 ? '✅' : '❌'} 爽感系统: ${g2.kills} 击杀, 金币 ${g2.coins}, 连杀 ${g2.combo}`);
console.log(fail || !second ? '❌ 有失败项' : '✅ 主动技全部通过');
process.exit(fail || !second ? 1 : 0);