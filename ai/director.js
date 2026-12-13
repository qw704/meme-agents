// AI 导演: 强化学习 (REINFORCE) 的实时难度导演。
// 每 1.5 秒读一次玩家状态特征 → MLP 策略网络给出 5 类动作 → 游戏世界据此调节。
// 每局结束后按「参与度」奖励更新网络, 权重写入 localStorage, 越玩越懂你。
import { MLP, mulberry32, argmax } from './nn.js';

const KEY = 'meme-agents.director';

export const ACTIONS = [
  { id: '加压', spawn: 1.5, elite: 0.16, drops: 0.95, hint: '刷怪压力 ↑, 精英出现率 ↑' },
  { id: '持平', spawn: 1.0, elite: 0.05, drops: 1.0, hint: '弹幕密度保持' },
  { id: '降压', spawn: 0.7, elite: 0, drops: 1.1, hint: '刷怪放缓, 喘口气' },
  { id: '福利', spawn: 0.9, elite: 0.06, drops: 1.65, hint: '掉落慷慨, 爆金币' },
  { id: '事件', spawn: 1.15, elite: 0.12, drops: 1.1, hint: '投放热梗事件!' },
];

const FEATURE_NAMES = ['时间', '血量', '贴身敌数', '近期击杀', '近期输出', '走位活跃', '武器数', '等级'];

export class Director {
  constructor(saved) {
    this.net = saved?.weights ? MLP.fromJSON(saved.weights) : null;
    // 旧版本可能存进了 NaN 权重 (JSON 把 NaN 序列化成 null), 一律作废重建
    if (this.net && !this.net.isFinite()) this.net = null;
    if (!this.net) this.net = new MLP([8, 12, 12, 5], { seed: 4242, output: 'softmax', learningRate: 0.02 });
    this.episodes = saved?.episodes || 0;
    this.rewardHistory = saved?.rewards || [];
    this.rng = mulberry32(0xB1BE ^ this.episodes);
    this.samples = [];
    this.scratch = { bandTime: 0, kills: 0, threatSum: 0, threatN: 0, survival: 0, sudden: 0, lostFromHigh: false, started: this.net.parameterCount };
    this.lastAction = ACTIONS[1];
    this.tension = 0.35;
    this.learningNote = '导演正在读你的打法…';
  }

  static load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || typeof data.episodes !== 'number') return null;
      return data;
    } catch {
      return null;
    }
  }

  save() {
    try {
      const data = { episodes: this.episodes, rewards: this.rewardHistory.slice(-30), weights: this.net.toJSON() };
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {}
  }

  /// 8 维特征 → 全部归一化到 0..1 (NaN/Infinity 一律消毒, 防止污染持久化权重)。
  features(g) {
    const safe = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
    const near = g.enemiesNearPlayer(220);
    return [
      safe(g.time / 480),
      safe(g.player.hp / Math.max(1, g.player.maxHp)),
      safe(near / 18),
      safe(g.killsRecent(3000) / 18),
      safe(g.damageRecent(3000) / 900),
      safe(g.moveActivity()),
      safe(g.player.weapons.length / 7),
      safe((g.level || 1) / 30),
    ];
  }

  /// 每 1.5s 调用: 采样动作并记录 (features, action)。
  decide(features) {
    const probs = this.net.forward(features);
    const pick = this.rng() < 0.12 ? Math.floor(this.rng() * ACTIONS.length) : argmax(probs);
    this.samples.push({ features: features.slice(), action: pick });
    this.lastAction = ACTIONS[pick];
    return this.lastAction;
  }

  /// 每帧调用: 导演紧张度 → 驱动 BGM 强度与 HUD 曲线。
  observe(g, dt) {
    const s = this.scratch;
    s.survival += dt;
    const stats = g.computeStats();
    let hpFrac = stats.maxHp > 0 ? g.player.hp / stats.maxHp : 1;
    if (!Number.isFinite(hpFrac)) hpFrac = 1;
    if (hpFrac > 0.06 && hpFrac < 0.32) s.bandTime += dt;
    const threat = Math.min(1, g.enemiesNearPlayer(260) / 22) * 0.7 + (1 - Math.min(1, hpFrac)) * 0.3;
    s.threatSum += threat;
    s.threatN++;
    s.kills += g.kills;
    if (hpFrac < 0.05 && !g.gameOver) s.sudden += 1;
    const prev = s.lastHp ?? hpFrac;
    if (prev > 0.8 && hpFrac <= 0.02) s.lostFromHigh = true;
    s.lastHp = hpFrac;
    const target = threat * 0.7 + (g.bossActive ? 0.3 : 0);
    this.tension += (Math.min(1, target) - this.tension) * Math.min(1, dt * 2.2);
  }

  /// 本局结束: 计算参与度奖励, 做一次 REINFORCE 批量更新。
  finishEpisode(victory, endlessLevel) {
    const s = this.scratch;
    const baseline = this.rewardHistory.length ? this.rewardHistory.slice(-6).reduce((a, b) => a + b, 0) / Math.min(6, this.rewardHistory.length) : 0;
    let reward = 0;
    reward += 0.35 * Math.min(1, s.bandTime / 40);
    reward += 0.2 * Math.min(1, s.threatSum / Math.max(1, s.threatN) / 1.2);
    reward += 0.18 * Math.min(1, s.kills / 900);
    reward += 0.15 * Math.min(1, s.survival / 480);
    if (victory) reward += 0.25;
    if (s.lostFromHigh && !victory) reward -= 0.45;
    if (s.survival < 60 && !victory) reward -= 0.2;
    reward = Number.isFinite(reward) ? Math.max(-1, Math.min(1.2, reward)) : 0;

    const advantage = reward - baseline;
    const samples = this.samples.length ? this.samples : [{ features: new Array(8).fill(0.5), action: 1 }];
    for (const sample of samples.slice(-60)) {
      const probs = this.net.forward(sample.features);
      const dLogits = new Float32Array(ACTIONS.length);
      for (let i = 0; i < ACTIONS.length; i++) dLogits[i] = probs[i] - (i === sample.action ? 1 : 0);
      for (let i = 0; i < dLogits.length; i++) dLogits[i] *= advantage * 2.2;
      this.net.backward(dLogits);
    }
    this.episodes++;
    this.rewardHistory.push(Number.isFinite(reward) ? reward : 0);
    this.save();
    return this.report(victory, reward, endlessLevel);
  }

  /// 结算页里的「学习报告」: 把数值翻成人话。
  report(victory, reward, endlessLevel) {
    const s = this.scratch;
    const avg = this.rewardHistory.length ? this.rewardHistory.reduce((a, b) => a + b, 0) / this.rewardHistory.length : 0;
    const trend = this.rewardHistory.length > 2 && this.rewardHistory[this.rewardHistory.length - 1] > avg ? '上升' : '待观察';
    this.learningNote = victory
      ? `通关! 导演已陪你 ${this.episodes} 局, 平均参与度 ${avg.toFixed(2)} (${trend})。${endlessLevel > 1 ? `无尽第 ${endlessLevel - 1} 层也拿下了。` : '它越来越会在你残血时加压、安全时发福利。'}`
      : s.lostFromHigh
        ? `第 ${this.episodes + 1} 局: 你从满血瞬间消失, 导演记为一次猝死, 下次会更早减压。`
        : `第 ${this.episodes + 1} 局: 贴脸作战给了导演灵感, 它学会了在 ${s.bandTime > 30 ? '高压区' : '平稳区'} 多给你福利。`;
    return { reward, episodes: this.episodes, note: this.learningNote, trend, victory };
  }

  /// 重置本局统计 (不重置权重)。
  newRun() {
    this.samples = [];
    this.scratch = { bandTime: 0, kills: 0, threatSum: 0, threatN: 0, survival: 0, sudden: 0, lostFromHigh: false };
    this.rng = mulberry32(0xB1BE ^ (this.episodes * 7919 + Math.floor(Math.random() * 1e6)));
  }
}