// 冒烟测试: 神经网络三件套 + 战斗模拟, 无浏览器依赖。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.join(here, '..');

// localStorage 桩
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { MLP, mulberry32 } = await import('../ai/nn.js');
const { MemeGen } = await import('../ai/memegen.js');
const { Director } = await import('../ai/director.js');
const { GenePool } = await import('../ai/enemyAI.js');
const { Game } = await import('../engine/sim.js');
const { HOT_WORDS, dailyHotWords, buildCorpus } = await import('../content/memes.js');
const { WEAPONS, PASSIVES, EVOLUTIONS } = await import('../content/weapons.js');

let failures = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? '✅' : '❌'} ${name}${extra ? ' — ' + extra : ''}`);
  if (!ok) failures++;
};

// 1. MLP 学习能力: XOR
{
  const net = new MLP([2, 8, 1], { seed: 3, learningRate: 0.05 });
  const data = [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0]];
  for (let step = 0; step < 3000; step++) {
    const d = data[step % 4];
    const out = net.forward([d[0], d[1]]);
    const g = [2 * (out[0] - d[2])];
    net.backward(g);
  }
  let ok = true;
  for (const d of data) if (Math.abs(net.forward([d[0], d[1]])[0] - d[2]) > 0.2) ok = false;
  check('MLP 学会 XOR', ok);
}

// 2. 预训练权重加载 + 生成
{
  const raw = JSON.parse(fs.readFileSync(path.join(appDir, 'data', 'memegen-weights.json'), 'utf8'));
  const gen = MemeGen.fromWeights(raw);
  check('梗名生成器加载预训练权重', !!gen, `vocab ${gen?.vocab.length} 参数 ${gen?.model.parameterCount}`);
  const rng = mulberry32(7);
  const names = Array.from({ length: 6 }, () => gen.generate(rng, { maxWords: 4, temperature: 1.05 }));
  check('能采样出中文梗名', names.some((n) => n.length >= 2 && /[\u4e00-\u9fa5]/.test(n)), names.slice(0, 3).join(' | '));
}

// 3. AI 导演: 决策 + 学习
{
  const director = new Director(null);
  const fake = {
    time: 300, killsRecent: () => 8, damageRecent: () => 500,
    enemiesNearPlayer: () => 9, moveActivity: () => 0.6,
    player: { hp: 40, maxHp: 100, weapons: [1, 2, 3, 4, 5] },
    bossActive: true,
  };
  const features = director.features(fake);
  const action = director.decide(features);
  check('导演产出 5 类动作之一', ['加压', '持平', '降压', '福利', '事件'].includes(action.id), action.id);
  const report = director.finishEpisode(false, 1);
  check('导演按参与度完成 REINFORCE 更新', Number.isFinite(report.reward) && report.episodes === 1, `reward ${report.reward}`);
}

// 4. 敌人神经进化
{
  const pool = new GenePool(null);
  const before = pool.generation;
  pool.evolve([1, 2, 3, 4, 5, 6, 7, 8], [0, 0, 0, 0, 0, 0, 0, 0]);
  check('敌人生成代数递增', pool.generation === before + 1, `第 ${pool.generation} 代`);
}

// 5. 内容完整性
{
  check('武器数量 12', Object.keys(WEAPONS).length === 12);
  check('被动数量 10', Object.keys(PASSIVES).length === 10);
  check('进化数量 12', Object.keys(EVOLUTIONS).length === 12);
  check('热梗词库 30+', HOT_WORDS.length >= 30, `${HOT_WORDS.length} 条`);
  const daily = dailyHotWords(new Date(), 3);
  check('每日轮换 3 条', daily.length === 3, daily.map((d) => d.word).join('/'));
  check('命名语料非空', buildCorpus().length > 500, `${buildCorpus().length} 行`);
}

// 6. 完整战斗模拟: 带躲避的自动玩家跑 90 秒
{
  const director = new Director(null);
  const pool = new GenePool(null);
  const game = new Game({
    characterId: 'shell',
    modifier: HOT_WORDS[0],
    director,
    pool,
    seed: 12345,
    onLevelUp: () => {},
    onEnd: () => {},
  });
  const pickBest = () => {
    const cards = game.offerCards();
    if (!cards.length) {
      game.pendingLevel = false;
      return;
    }
    const order = { evolve: 0, weapon: 1, weaponLevel: 2, passive: 3, passiveLevel: 4 };
    cards.sort((a, b) => (order[a.kind] ?? 9) - (order[b.kind] ?? 9));
    if (cards[0].kind === 'heal') game.eatHealCard(cards[0]);
    else game.applyCard(cards[0]);
  };
  let steps = 0;
  let levelUps = 0;
  const startLevel = game.level;
  for (let i = 0; i < 5400 && !game.over; i++) {
    const t = i / 60;
    let mx = Math.cos(t * 0.9);
    let my = Math.sin(t * 1.3);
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
    steps++;
    if (game.pendingLevel) {
      const before = game.level;
      pickBest();
      if (game.level > before) levelUps++;
    }
  }
  check('模拟 90 秒无异常', steps > 4000, `steps ${steps}`);
  check('刷怪与击杀发生', game.kills > 30 || game.enemies.length > 10, `击杀 ${game.kills} 存活敌人 ${game.enemies.length}`);
  check('升级流程可用', game.level - startLevel >= 2, `level ${startLevel} → ${game.level}`);
  check('导演已积累样本', director.samples.length > 20, `${director.samples.length} 个决策`);
  const report = director.finishEpisode(game.victory, 1);
  check('导演学习报告可读', typeof report.note === 'string' && report.note.length > 4 && Number.isFinite(report.reward), `reward ${report.reward}`);
}

// 7. Boss 时间表触发 (无敌测试号)
{
  const game = new Game({ characterId: 'gandi', modifier: null, director: null, pool: null, seed: 7, onLevelUp: () => {}, onEnd: () => {} });
  for (let i = 0; i < 241 * 60; i++) {
    game.player.hp = 1e9;
    game.player.maxHp = 1e9;
    game.update(1 / 60, { x: Math.cos(i / 90), y: Math.sin(i / 90) });
    if (game.pendingLevel) {
      const cards = game.offerCards();
      if (cards.length) game.applyCard(cards[0]);
      else game.pendingLevel = false;
    }
    if (game.boss) break;
  }
  check('4 分钟 Boss 出现', !!game.boss || game.bossKilled.includes('janitor'), game.boss ? game.boss.def.name : game.bossKilled.join(','));
}

console.log(failures ? `\n❌ ${failures} 项失败` : '\n✅ 全部通过');
process.exit(failures ? 1 : 0);