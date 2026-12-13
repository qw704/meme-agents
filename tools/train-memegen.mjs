// 构建期训练: 生成 data/memegen-weights.json (启动即用的预训练权重)。
// 用法: node tools/train-memegen.mjs [steps]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemeGen, buildVocab, samples } from '../ai/memegen.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const steps = Number(process.argv[2] || 40000);
const seed = 20261213;

const gen = MemeGen.fresh(seed, 0.012);
const vocab = buildVocab();
if (gen.vocab.length !== vocab.length) throw new Error('vocab mismatch: run from the app folder');
const baseLr = gen.model.learningRate;

const set = samples();
let seedState = 12345;
const rnd = () => {
  seedState = (seedState * 1103515245 + 12345) & 0x7fffffff;
  return seedState / 0x7fffffff;
};

let last = 0;
const started = Date.now();
for (let s = 0; s < steps; s++) {
  const sample = set[Math.floor(rnd() * set.length)];
  last = gen.trainStep(sample);
  // 学习率衰减: 每个 1/3 周期降为 70%
  const third = Math.floor(s / Math.max(1, steps / 3));
  gen.model.learningRate = baseLr * Math.pow(0.6, third);
  if (s % 8000 === 0) console.log(`step ${s}  loss ${last.toFixed(3)}  lr ${gen.model.learningRate.toFixed(4)}  ${((Date.now() - started) / 1000).toFixed(1)}s`);
}
console.log(`done: ${steps} steps, final loss ${last.toFixed(3)}, ${((Date.now() - started) / 1000).toFixed(1)}s`);

const out = path.join(here, '..', 'data', 'memegen-weights.json');
fs.writeFileSync(out, JSON.stringify(gen.toWeights()));
const size = fs.statSync(out).size;
console.log(`wrote ${out} (${(size / 1024).toFixed(1)} KB, vocab ${gen.vocab.length})`);

// 抽几个样本看看效果
import { mulberry32 } from '../ai/nn.js';
const rng = mulberry32(99);
for (let i = 0; i < 8; i++) console.log('sample:', gen.generate(rng, { maxWords: 6, temperature: 0.9 }));