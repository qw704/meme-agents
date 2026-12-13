// 敌人神经进化: 每种敌人由一组「行为基因」驱动 (5 输入 × 4 输出的线性网络 + 偏置)。
// 每局种群 8 个基因组同场竞技, 局末按适应度 (造成伤害 + 存活) 择优交叉变异, 逐代变强。
import { mulberry32, mutateVector, crossoverVectors } from './nn.js';

const KEY = 'meme-agents.genomes';
export const GENE_SIZE = 24; // 5×4 权重 + 4 偏置
export const POPULATION = 8;

export function randomGenome(seed) {
  const rng = mulberry32(seed);
  const g = new Float32Array(GENE_SIZE);
  for (let i = 0; i < g.length; i++) g[i] = rng.normal() * 0.5;
  return Array.from(g, (v) => Math.round(v * 1e4) / 1e4);
}

/// 5 输入 (距离, 夹角cos, 自身血量, 邻居密度, 相位) → 4 输出 (速度/侧移/攻击性/撤退)。
function readout(genome, inputs) {
  const out = [0, 0, 0, 0];
  for (let j = 0; j < 4; j++) {
    let s = genome[20 + j];
    for (let k = 0; k < 5; k++) s += inputs[k] * genome[k * 4 + j];
    out[j] = Math.tanh(s);
  }
  return out;
}

export class GenePool {
  constructor(saved) {
    this.generation = saved?.generation || 1;
    const ok = saved?.population?.length === POPULATION && saved.population.every((g) => Array.isArray(g) && g.length === GENE_SIZE);
    if (ok) this.population = saved.population.map((g) => Array.from(g));
    else this.population = Array.from({ length: POPULATION }, (_, i) => randomGenome(1000 + i * 37));
    this.rng = mulberry32(0xBEEF + this.generation * 97);
    this.fit = new Array(POPULATION).fill(0);
    this.roundRobin = 0;
  }

  static load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.population) || data.population.length !== POPULATION) return null;
      return data;
    } catch {
      return null;
    }
  }

  save() {
    try {
      const plain = this.population.map((g) => Array.from(g, (v) => Math.round(v * 1e4) / 1e4));
      localStorage.setItem(KEY, JSON.stringify({ generation: this.generation, population: plain }));
    } catch {}
  }

  /// 轮换取用: 让 8 个基因组都能上场刷经验。
  nextGenome() {
    const genome = this.population[this.roundRobin % POPULATION];
    this.roundRobin++;
    return genome;
  }

  /// 每局结束: 适应度 = 造成伤害/120 + 存活时间/60, 保留前 2 名, 交叉变异出新种群。
  evolve(damages, times) {
    this.fit = damages.map((d, i) => d / 120 + times[i] / 60);
    const ranked = this.population.map((g, i) => ({ g, f: this.fit[i] })).sort((a, b) => b.f - a.f);
    const next = [Array.from(ranked[0].g), Array.from(ranked[1].g)];
    while (next.length < POPULATION) {
      const child = this.rng() < 0.5
        ? crossoverVectors(ranked[0].g, ranked[1].g, this.rng)
        : mutateVector(next[this.rng() < 0.5 ? 0 : 1], this.rng, { rate: 0.3, scale: 0.4 });
      next.push(Array.from(child, (v) => Math.round(v * 1e4) / 1e4));
    }
    this.population = next;
    this.generation++;
    this.save();
    return this.generation;
  }

  best() {
    let bestIndex = 0;
    for (let i = 1; i < this.fit.length; i++) if (this.fit[i] > this.fit[bestIndex]) bestIndex = i;
    return { index: bestIndex, fitness: this.fit[bestIndex] };
  }
}

export class Behavior {
  constructor(genome) {
    this.genome = genome;
  }

  /// 返回调节后的速度倍率与侧移方向。
  drive(dist, angleCos, hpFrac, density, t) {
    const inputs = [
      Math.min(1, dist / 520),
      angleCos,
      hpFrac,
      Math.min(1, density / 6),
      Math.sin(t * 0.37),
    ];
    const o = readout(this.genome, inputs);
    return {
      speed: 0.72 + o[0] * 0.34,          // 0.38 ~ 1.06 倍
      strafe: o[1],                        // 横向绕行
      aggression: 0.5 + o[2] * 0.5,
      retreat: 0.5 + o[3] * 0.5,
    };
  }
}