// 梗名生成器: 词级 2 层神经语言模型。
// - 构建期由 tools/train-memegen.mjs 训练好权重写入 data/memegen-weights.json (启动即用)
// - 权重缺失/损坏时, 空闲期现场训练 1 秒兜底
import { MLP, mulberry32, sampleFrom } from './nn.js';
import { buildCorpus } from '../content/memes.js';

export const PAD = '<pad>';
export const STOP = '<stop>';
const CONTEXT = 2;
const HIDDEN = 40;

export function buildVocab() {
  const words = new Set([PAD, STOP]);
  for (const line of buildCorpus()) for (const w of line.split(' ')) words.add(w);
  return [...words];
}

export function tokenizeLines() {
  return buildCorpus().map((line) => line.split(' '));
}

/// 一件训练样本: 前 CONTEXT 个词 → 下一个词。
export function samples() {
  const out = [];
  for (const line of tokenizeLines()) {
    const ctx = [PAD, PAD];
    for (const word of line) {
      out.push({ context: [...ctx], target: word });
      ctx.shift();
      ctx.push(word);
    }
    out.push({ context: [...ctx], target: STOP });
  }
  return out;
}

export class MemeGen {
  constructor(model, vocab) {
    this.model = model;
    this.vocab = vocab;
    this.index = new Map(vocab.map((w, i) => [w, i]));
  }

  /// 新模型 (零权重)。
  static fresh(seed = 7, learningRate = 0.01) {
    const vocab = buildVocab();
    const size = vocab.length;
    return new MemeGen(
      new MLP([CONTEXT * size, HIDDEN, size], { seed, output: 'softmax', learningRate, decay: 1e-4 }),
      vocab,
    );
  }

  static fromWeights(data) {
    if (!data || !data.vocab || !data.model) return null;
    try {
      const vocab = data.vocab.slice();
      const net = MLP.fromJSON(data.model);
      if (net.sizes[0] !== CONTEXT * vocab.length || net.sizes[net.sizes.length - 1] !== vocab.length) return null;
      return new MemeGen(net, vocab);
    } catch {
      return null;
    }
  }

  toWeights() {
    return { vocab: this.vocab, model: this.model.toJSON(), version: 1 };
  }

  encode(context) {
    const x = new Float32Array(CONTEXT * this.vocab.length);
    for (let i = 0; i < CONTEXT; i++) {
      const word = context[i] ?? PAD;
      const at = this.index.get(word);
      if (at != null) x[i * this.vocab.length + at] = 1;
    }
    return x;
  }

  /// 训练一步: 一条样本, 返回损失。
  trainStep(sample) {
    const probs = this.model.forward(this.encode(sample.context));
    const dLogits = new Float32Array(probs.length);
    for (let i = 0; i < probs.length; i++) {
      dLogits[i] = probs[i] - (this.vocab[i] === sample.target ? 1 : 0);
    }
    this.model.backward(dLogits);
    return -Math.log(Math.max(1e-6, probs[this.index.get(sample.target) ?? 0]));
  }

  train(seconds = 1.2, seed = 11, onProgress) {
    const set = samples();
    const rng = mulberry32(seed);
    const started = Date.now();
    let steps = 0;
    let loss = 0;
    while (Date.now() - started < seconds * 1000) {
      const s = set[Math.floor(rng() * set.length)];
      loss = this.trainStep(s) * 0.9 + loss * 0.1;
      steps++;
      if (onProgress && steps % 40 === 0) onProgress(Math.min(0.99, (Date.now() - started) / (seconds * 1000)));
    }
    return { steps, loss };
  }

  /// 采样一段文字: until <stop> 或 maxWords。
  generate(rng, options = {}) {
    const maxWords = options.maxWords ?? 6;
    const temperature = options.temperature ?? 1;
    let ctx = options.seed ? [PAD, this.index.has(options.seed) ? options.seed : PAD, ...[]].slice(-CONTEXT) : [PAD, PAD];
    const words = [];
    for (let n = 0; n < maxWords; n++) {
      const probs = this.model.forward(this.encode(ctx));
      const word = this.vocab[sampleFrom(probs, rng, temperature)];
      if (word === STOP) break;
      words.push(word);
      ctx = [ctx[1], word];
    }
    return words.join(' ').replace(/\s+/g, ' ').trim();
  }
}