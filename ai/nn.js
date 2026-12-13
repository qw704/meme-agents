// 端侧微型神经网络库: 无 DOM 依赖, Node 与 WebKit 通用。
// 提供: MLP (带 Adam 的反向传播)、softmax 采样、神经进化用的变异/交叉。
// 这是「热梗特工队」AI 导演、敌人行为网络、梗名生成器的公共底座。

const TAU = Math.PI * 2;

/// 确定性伪随机数: mulberry32 + 高斯/区间/取一 工具。
export function mulberry32(seed) {
  let a = seed >>> 0;
  const rng = function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.normal = () => {
    let u = 0;
    let v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
  };
  rng.range = (lo, hi) => lo + rng() * (hi - lo);
  rng.pick = (list) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
  return rng;
}

export function softmax(z, temperature = 1) {
  let max = -Infinity;
  for (let i = 0; i < z.length; i++) if (z[i] > max) max = z[i];
  let sum = 0;
  const out = new Float32Array(z.length);
  const t = Math.max(0.05, temperature);
  for (let i = 0; i < z.length; i++) {
    out[i] = Math.exp((z[i] - max) / t);
    sum += out[i];
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum;
  return out;
}

export function argmax(v) {
  let best = 0;
  for (let i = 1; i < v.length; i++) if (v[i] > v[best]) best = i;
  return best;
}

/// 按概率分布采样 (带温度), 返回索引。
export function sampleFrom(probs, rng, temperature = 1) {
  const t = Math.max(0.05, temperature);
  let roll = rng();
  // 重归一化到温度后的累积分布
  let acc = 0;
  const total = probs.reduce((s, p) => s + Math.pow(p, t), 0);
  for (let i = 0; i < probs.length; i++) {
    acc += Math.pow(probs[i], t) / total;
    if (roll <= acc) return i;
  }
  return probs.length - 1;
}

/// 全连接多层感知机。sizes = 每层神经元数; 默认隐藏层 tanh, 输出层 linear。
/// output: 'softmax' 时配合 logitsGradient 使用 (交叉熵)。
export class MLP {
  constructor(sizes, options = {}) {
    this.sizes = sizes.slice();
    this.kind = options.kind || 'mlp';
    this.hiddenAct = options.hidden || 'tanh';
    this.outputAct = options.output || 'linear';
    this.rng = options.rng || mulberry32(options.seed == null ? 1234 : options.seed);
    this.act = [];
    this.W = [];
    this.b = [];
    for (let i = 0; i < sizes.length - 1; i++) {
      const last = i === sizes.length - 2;
      const a = last ? this.outputAct : this.hiddenAct;
      const fanIn = sizes[i];
      const fanOut = sizes[i + 1];
      const scale = a === 'relu' ? Math.sqrt(2 / fanIn) : Math.sqrt(1 / fanIn);
      const w = new Float32Array(fanIn * fanOut);
      for (let k = 0; k < w.length; k++) w[k] = this.rng.normal() * scale;
      this.W.push(w);
      this.b.push(new Float32Array(fanOut));
      this.act.push(a);
    }
    // Adam 状态
    this.mW = this.W.map((w) => new Float32Array(w.length));
    this.vW = this.W.map((w) => new Float32Array(w.length));
    this.mb = this.b.map((b) => new Float32Array(b.length));
    this.vb = this.b.map((b) => new Float32Array(b.length));
    this.step = 0;
    this.learningRate = options.learningRate || 0.01;
    this.decay = options.decay == null ? 1e-4 : options.decay;
  }

  get parameterCount() {
    let n = 0;
    for (const w of this.W) n += w.length;
    for (const b of this.b) n += b.length;
    return n;
  }

  /// 全部参数是否都是有限数 (用于拒绝被 NaN 污染的反序列化结果)。
  isFinite() {
    for (const w of this.W) for (const v of w) if (!Number.isFinite(v)) return false;
    for (const b of this.b) for (const v of b) if (!Number.isFinite(v)) return false;
    return true;
  }

  forward(x) {
    this.xs = [x];
    this.zs = [];
    let h = x;
    for (let i = 0; i < this.W.length; i++) {
      const fanOut = this.sizes[i + 1];
      const z = new Float32Array(fanOut);
      for (let j = 0; j < fanOut; j++) {
        let s = this.b[i][j];
        for (let k = 0; k < h.length; k++) s += h[k] * this.W[i][k * fanOut + j];
        z[j] = s;
      }
      this.zs.push(z);
      if (this.act[i] === 'softmax') h = softmax(z);
      else if (this.act[i] === 'tanh') h = Array.from(z, Math.tanh);
      else if (this.act[i] === 'relu') h = Array.from(z, (v) => Math.max(0, v));
      else h = Array.from(z, (v) => v);
      this.xs.push(h);
    }
    return h;
  }

  /// dOut 是损失对「输出层激活值」的梯度; softmax 层传入的是 dLogits。
  /// 返回输入梯度, 并按 Adam 更新一次参数。
  backward(dOut) {
    let g = dOut;
    const step = this.step + 1;
    const bc1 = 1 - Math.pow(0.9, step);
    const bc2 = 1 - Math.pow(0.999, step);
    for (let i = this.W.length - 1; i >= 0; i--) {
      const act = this.act[i];
      const fanOut = this.sizes[i + 1];
      const x = this.xs[i];
      const W = this.W[i];
      const b = this.b[i];
      const mW = this.mW[i];
      const vW = this.vW[i];
      const mb = this.mb[i];
      const vb = this.vb[i];
      let dz;
      if (act === 'softmax') {
        dz = g;
      } else if (act === 'relu') {
        const z = this.zs[i];
        dz = g.map((v, j) => (z[j] > 0 ? v : 0));
      } else if (act === 'tanh') {
        const y = this.xs[i + 1];
        dz = g.map((v, j) => v * (1 - y[j] * y[j]));
      } else dz = g;
      for (let j = 0; j < fanOut; j++) {
        let m = mb[j];
        let v = vb[j];
        let current = b[j];
        const db = dz[j] + this.decay * current;
        m = 0.9 * m + 0.1 * db;
        v = 0.999 * v + 0.001 * db * db;
        mb[j] = m;
        vb[j] = v;
        current -= (this.learningRate * (m / bc1)) / (Math.sqrt(v / bc2) + 1e-8);
        b[j] = current;
        for (let k = 0; k < x.length; k++) {
          const wi = k * fanOut + j;
          const dW = x[k] * dz[j] + this.decay * W[wi];
          let mk = mW[wi];
          let vk = vW[wi];
          mk = 0.9 * mk + 0.1 * dW;
          vk = 0.999 * vk + 0.001 * dW * dW;
          mW[wi] = mk;
          vW[wi] = vk;
          W[wi] -= (this.learningRate * (mk / bc1)) / (Math.sqrt(vk / bc2) + 1e-8);
        }
      }
      const dx = new Float32Array(x.length);
      for (let k = 0; k < x.length; k++) {
        let s = 0;
        for (let j = 0; j < fanOut; j++) s += W[k * fanOut + j] * dz[j];
        dx[k] = s;
      }
      g = Array.from(dx);
    }
    this.step++;
    return g;
  }

  toJSON() {
    return {
      kind: this.kind,
      sizes: this.sizes,
      hidden: this.hiddenAct,
      output: this.outputAct,
      W: this.W.map((w) => Array.from(w, (v) => Math.round(v * 1e4) / 1e4)),
      b: this.b.map((b) => Array.from(b, (v) => Math.round(v * 1e4) / 1e4)),
    };
  }

  static fromJSON(data) {
    const net = new MLP(data.sizes, { hidden: data.hidden, output: data.output, kind: data.kind });
    for (let i = 0; i < net.W.length; i++) {
      net.W[i].set(data.W[i]);
      net.b[i].set(data.b[i]);
    }
    return net;
  }
}

/// 神经进化: 高斯变异。
export function mutateVector(v, rng, options = {}) {
  const rate = options.rate == null ? 0.25 : options.rate;
  const scale = options.scale == null ? 0.35 : options.scale;
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) {
    if (rng() < rate) out[i] = v[i] + rng.normal() * scale;
    else out[i] = v[i];
    out[i] = Math.max(-4, Math.min(4, out[i]));
  }
  return out;
}

/// 神经进化: 均匀交叉。
export function crossoverVectors(a, b, rng) {
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = rng() < 0.5 ? a[i] : b[i];
  return out;
}