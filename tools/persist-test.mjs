// 持久化往返: 基因组/导演权重存后取不炸
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
import { GenePool, POPULATION, GENE_SIZE } from '../ai/enemyAI.js';
import { Director } from '../ai/director.js';

let fail = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) fail++;
};

const pool = new GenePool(null);
pool.evolve([3, 1, 4, 1, 5, 9, 2, 6], [0, 0, 0, 0, 0, 0, 0, 0]);
const revived = new GenePool(GenePool.load());
check('基因组 JSON 往返后仍是数组', revived.population.every((g) => Array.isArray(g) && g.length === GENE_SIZE));
check('代数保留', revived.generation === pool.generation, `第 ${revived.generation} 代`);
const behavior = revived.population[0];
check('genome 可用', behavior.every((v) => typeof v === 'number' && v > -5 && v < 5));

const director = new Director(null);
const fake = {
  time: 200, level: 6, killsRecent: () => 4, damageRecent: () => 200, enemiesNearPlayer: () => 5,
  moveActivity: () => 0.5, player: { hp: 60, maxHp: 100, weapons: [1, 2] }, bossActive: false,
};
director.decide(director.features(fake));
director.finishEpisode(false, 1);
const revivedDirector = new Director(Director.load());
check('导演权重 JSON 往返', Number.isFinite(revivedDirector.net.forward(director.features(fake))[0]));
check('导演局数保留', revivedDirector.episodes === 1);

// 垃圾数据不炸
store.set('meme-agents.genomes', JSON.stringify({ generation: 9, population: [{ 0: 1 }, { 1: 2 }] }));
const healed = new GenePool(GenePool.load());
check('损坏的基因组数据自动重建', healed.population.length === POPULATION);

console.log(fail ? `\n❌ ${fail} 项失败` : '\n✅ 持久化全部通过');
process.exit(fail ? 1 : 0);