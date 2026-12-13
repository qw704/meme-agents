// 程序化音频: 芯片风 BGM 音序器 + 合成音效, 全部即时合成, 零音频文件, 离线可用。
// BGM 强度跟随 AI 导演的「紧张度」实时加减乐器层。

const KEY = 'meme-agents.sound';

let context = null;
let master = null;
let musicBus = null;
let sfxBus = null;
let enabled = read();

function read() {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}

try {
  if (navigator.audioSession) navigator.audioSession.type = 'ambient';
} catch {}

export function wake() {
  if (!enabled) return;
  try {
    if (!context) {
      context = new (window.AudioContext || window.webkitAudioContext)();
      master = context.createGain();
      master.gain.value = 0.9;
      const limiter = context.createDynamicsCompressor();
      limiter.threshold.value = -12;
      master.connect(limiter).connect(context.destination);
      musicBus = context.createGain();
      musicBus.gain.value = 0.62;
      musicBus.connect(master);
      sfxBus = context.createGain();
      sfxBus.gain.value = 1;
      sfxBus.connect(master);
      // 出错时 (无音频设备/被其他 App 占用) 标记异常, App 可提示用户
      context.onstatechange = () => {
        lastError = context.state === 'suspended' ? 'suspended' : null;
      };
    }
    if (context.state !== 'running') {
      // iOS: resume 是 Promise, 拒绝时不能变成 unhandled rejection
      Promise.resolve(context.resume()).catch(() => {
        lastError = 'resume-failed';
      });
    }
  } catch (error) {
    lastError = 'create-failed';
  }
}

let lastError = null;

/// 音频是否真的在响 (供 UI 提示)
export function audioStatus() {
  if (!enabled) return { ok: false, reason: 'muted' };
  if (!context) return { ok: false, reason: 'not-started' };
  if (context.state !== 'running') return { ok: false, reason: lastError || context.state };
  return { ok: true, reason: '' };
}

/// 用户再次 tap 时重试启动 (iOS 偶发需要第二次手势)
export function retryAudio() {
  wake();
  if (enabled && context && context.state === 'running') startSequencer();
}

const ready = () => enabled && context && context.state === 'running';

/// 一个振荡器音符
function tone({ type = 'square', freq = 440, at = 0, dur = 0.14, vol = 0.12, bus = sfxBus, glide = null }) {
  if (!ready()) return;
  const t = context.currentTime + at;
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (glide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, glide), t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.3));
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(bus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

let noiseBuffer = null;
function noise({ at = 0, dur = 0.1, vol = 0.1, bus = sfxBus, from = 4000, to = 400, q = 1.2 }) {
  if (!ready()) return;
  if (!noiseBuffer) {
    noiseBuffer = context.createBuffer(1, context.sampleRate * 1.2, context.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = context.currentTime + at;
  const src = context.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = context.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = q;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(Math.max(60, to), t + dur);
  const gain = context.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(filter).connect(gain).connect(bus);
  src.start(t);
  src.stop(t + dur + 0.05);
}

// ---------------- BGM 音序器 ----------------

// 开源 CC0 音乐 (OpenGameArt): Boss 战用真实芯片音乐, 其余轨用合成器音序器。
const FILE_TRACKS = {
  boss: './audio-assets/music-boss.mp3',
};
const trackBuffers = {};
let fileTrack = null; // 当前播放文件音乐的 source

async function loadTrack(name) {
  if (trackBuffers[name] !== undefined) return trackBuffers[name];
  if (!context) return null;
  try {
    const response = await fetch(FILE_TRACKS[name]);
    if (!response.ok) return (trackBuffers[name] = null);
    const data = await response.arrayBuffer();
    trackBuffers[name] = await context.decodeAudioData(data);
  } catch {
    trackBuffers[name] = null;
  }
  return trackBuffers[name];
}

function stopFileTrack() {
  if (fileTrack) {
    try {
      fileTrack.stop();
    } catch {}
    fileTrack = null;
  }
}

async function playFileTrack(name) {
  const buffer = await loadTrack(name);
  if (!buffer || !musicBus) return false;
  stopFileTrack();
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = context.createGain();
  gain.gain.value = 0.9;
  source.connect(gain).connect(musicBus);
  source.start();
  fileTrack = source;
  return true;
}

const SCALES = {
  menu: { root: 220, notes: [0, 2, 4, 7, 9, 12, 14, 16], bpm: 104 },
  battle: { root: 196, notes: [0, 3, 5, 7, 10, 12, 15, 17], bpm: 138 },
  boss: { root: 174, notes: [0, 1, 5, 7, 8, 12, 13, 17], bpm: 152 },
};

const CHORDS = {
  menu: [[0, 4, 7, 11], [5, 9, 12, 16], [-2, 2, 5, 9], [3, 7, 10, 14]],
  battle: [[0, 3, 7, 10], [5, 8, 12, 15], [-4, 0, 3, 7], [3, 7, 10, 14]],
  boss: [[0, 3, 8, 12], [1, 4, 9, 13], [-2, 3, 6, 10], [2, 5, 9, 12]],
};

const sequencer = {
  track: 'menu',
  intensity: 0.4,
  step: 0,
  nextTime: 0,
  timer: null,
  started: false,
};

function noteFreq(track, semitone) {
  const root = SCALES[track].root;
  return root * Math.pow(2, semitone / 12);
}

function scheduleStep(step, time) {
  const track = sequencer.track;
  const chords = CHORDS[track];
  const bar = Math.floor(step / 8);
  const chord = chords[bar % chords.length];
  const beat = step % 8;
  // 低音: 每拍根音
  if (beat % 2 === 0) {
    tone({ type: 'triangle', freq: noteFreq(track, chord[0] - 12), at: time - context.currentTime, dur: 0.2, vol: 0.16, bus: musicBus });
  }
  // 和弦垫 (强度 > 0.2)
  if (sequencer.intensity > 0.2 && beat === 0) {
    for (const s of chord) {
      tone({ type: 'sawtooth', freq: noteFreq(track, s), at: time - context.currentTime, dur: 0.9, vol: 0.045, bus: musicBus });
    }
  }
  // 主音琶音: 随强度增加密度
  const arpDensity = track === 'menu' ? 1 : sequencer.intensity > 0.75 ? 1 : sequencer.intensity > 0.5 ? 2 : 4;
  if (beat % arpDensity === 0) {
    const s = chord[(step + bar) % chord.length] + (track === 'menu' ? 24 : 12);
    tone({ type: 'square', freq: noteFreq(track, s), at: time - context.currentTime, dur: 0.11, vol: track === 'menu' ? 0.09 : 0.07, bus: musicBus });
  }
  // 鼓组: 强度越高加得越多
  if (beat === 0 || beat === 4) tone({ type: 'sine', freq: 120, at: time - context.currentTime, dur: 0.16, vol: 0.3, bus: musicBus, glide: 45 });
  if (sequencer.intensity > 0.35 && (beat === 2 || beat === 6)) noise({ at: time - context.currentTime, dur: 0.09, vol: 0.1, bus: musicBus, from: 3200, to: 800, q: 0.8 });
  if (sequencer.intensity > 0.6) {
    for (const b of [1, 3, 5, 7]) if (beat % 2 === 0) noise({ at: time - context.currentTime + b * 0.055, dur: 0.04, vol: 0.05, bus: musicBus, from: 6500, to: 5000, q: 2 });
  }
}

function startSequencer() {
  if (sequencer.started) return;
  sequencer.started = true;
  const tick = () => {
    if (!ready()) return;
    const track = sequencer.track;
    const stepDur = 60 / SCALES[track].bpm / 2;
    const now = context.currentTime;
    if (sequencer.nextTime < now) sequencer.nextTime = now + 0.06;
    while (sequencer.nextTime < now + 0.18) {
      scheduleStep(sequencer.step, sequencer.nextTime);
      sequencer.step = (sequencer.step + 1) % 32;
      sequencer.nextTime += stepDur;
    }
  };
  tick();
  sequencer.timer = setInterval(tick, 45);
}

// ---------------- 音效表 ----------------

const CUES = {
  shoot() { tone({ type: 'square', freq: 900, dur: 0.05, vol: 0.05, glide: 500 }); },
  shoot2() { tone({ type: 'sawtooth', freq: 620, dur: 0.09, vol: 0.06, glide: 380 }); },
  hit() { noise({ dur: 0.05, vol: 0.06, from: 5200, to: 2000, q: 0.7 }); },
  kill() { tone({ type: 'triangle', freq: 380, dur: 0.09, vol: 0.09, glide: 120 }); noise({ dur: 0.07, vol: 0.05, from: 2600, to: 700 }); },
  eliteDie() { tone({ type: 'square', freq: 520, dur: 0.14, vol: 0.09, glide: 180 }); noise({ dur: 0.14, vol: 0.07, from: 3400, to: 500 }); },
  xp() { tone({ type: 'sine', freq: 880 + Math.random() * 220, dur: 0.06, vol: 0.05 }); },
  heal() { tone({ type: 'sine', freq: 660, dur: 0.22, vol: 0.07, glide: 990 }); },
  shield() { tone({ type: 'triangle', freq: 420, dur: 0.14, vol: 0.08, glide: 700 }); },
  levelup() { [523, 659, 784, 1046].forEach((f, i) => tone({ type: 'square', freq: f, at: i * 0.07, dur: 0.12, vol: 0.09 })); },
  evolve() { [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone({ type: 'square', freq: f, at: i * 0.06, dur: 0.16, vol: 0.1 })); },
  hurt() { tone({ type: 'sawtooth', freq: 300, dur: 0.18, vol: 0.12, glide: 90 }); },
  revive() { [392, 523, 659, 880].forEach((f, i) => tone({ type: 'sine', freq: f, at: i * 0.09, dur: 0.3, vol: 0.11 })); },
  death() { [440, 349, 262, 196].forEach((f, i) => tone({ type: 'sawtooth', freq: f, at: i * 0.16, dur: 0.4, vol: 0.12, glide: f * 0.6 })); },
  // 主动技: 上升号角 + 噪声冲击
  ult() {
    [262, 330, 392, 523].forEach((f, i) => tone({ type: 'sawtooth', freq: f, at: i * 0.05, dur: 0.34, vol: 0.13 }));
    noise({ at: 0.05, dur: 0.5, vol: 0.14, from: 400, to: 5200, q: 0.6 });
    [1046, 1568].forEach((f, i) => tone({ type: 'square', freq: f, at: 0.22 + i * 0.07, dur: 0.3, vol: 0.09 }));
  },
  // 连杀 K.O.: 音高随连杀数攀升
  ko(level = 1) {
    const base = 620 + level * 130;
    [0, 0.06, 0.12].forEach((at, i) => tone({ type: 'square', freq: base * (1 + i * 0.25), at, dur: 0.09, vol: 0.1 }));
    noise({ dur: 0.12, vol: 0.08, from: 3600, to: 1200, q: 0.8 });
  },
  boss() { tone({ type: 'sawtooth', freq: 110, dur: 0.9, vol: 0.16, glide: 520 }); tone({ type: 'square', freq: 220, dur: 0.7, vol: 0.1, glide: 880 }); },
  bossRing() { noise({ dur: 0.4, vol: 0.1, from: 900, to: 4200, q: 3 }); },
  telegraph() { tone({ type: 'square', freq: 1480, dur: 0.08, vol: 0.06, glide: 900 }); },
  boom() { noise({ dur: 0.34, vol: 0.16, from: 1800, to: 90, q: 0.4 }); tone({ type: 'sine', freq: 160, dur: 0.3, vol: 0.16, glide: 40 }); },
  aura() { noise({ dur: 0.24, vol: 0.08, from: 2400, to: 300, q: 0.7 }); },
  awsl() { [1200, 1600, 2000].forEach((f, i) => tone({ type: 'sawtooth', freq: f, dur: 0.1, vol: 0.06, at: i * 0.05, glide: f * 1.6 })); },
  whip() { noise({ dur: 0.16, vol: 0.1, from: 7000, to: 900, q: 0.5 }); },
  dash() { noise({ dur: 0.2, vol: 0.09, from: 300, to: 3000, q: 0.9 }); },
  toggle() { tone({ type: 'sine', freq: 880, dur: 0.08, vol: 0.07 }); },
};

/// 声音自检: 一段明确的琶音, 用于「听不到声音」时快速定位
export function playTestSound() {
  wake();
  [523.3, 659.3, 784, 1046.5].forEach((f, i) => tone({ type: 'square', freq: f, at: i * 0.09, dur: 0.22, vol: 0.14 }));
  tone({ type: 'sine', freq: 1568, at: 0.36, dur: 0.5, vol: 0.12 });
}

/// 静音开关导致没声音时: 切换为 playback 模式 (忽略静音开关) 并重试
export function switchPlaybackMode() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {}
  lastError = null;
  if (context) {
    Promise.resolve(context.resume()).catch(() => {
      lastError = 'resume-failed';
    });
  } else {
    wake();
  }
  if (enabled) startSequencer();
  return audioStatus();
}

export const audio = {
  get on() {
    return enabled;
  },
  set(on) {
    enabled = on;
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off');
    } catch {}
    if (on) {
      wake();
      startSequencer();
    } else {
      stopFileTrack();
    }
  },
  /** 切轨: menu / battle / boss; 强度 0..1 驱动 BGM 分层。
   * boss 轨优先用 CC0 素材音乐文件 (music-boss.mp3), 加载失败则回落合成器。 */
  setMood(track, intensity = 0.4) {
    sequencer.intensity = Math.max(0, Math.min(1, intensity));
    if (!enabled) return;
    wake();
    if (track === 'boss') {
      playFileTrack('boss').then((ok) => {
        if (!ok && sequencer.track !== 'boss') {
          sequencer.track = 'boss';
          sequencer.step = 0;
          startSequencer();
        }
      });
      return;
    }
    stopFileTrack();
    if (sequencer.track !== track) {
      sequencer.track = track;
      sequencer.step = 0;
    }
    startSequencer();
  },
  sfx(name, ...args) {
    if (!ready()) return;
    try {
      CUES[name]?.(...args);
    } catch {}
  },
  wake,
  test: playTestSound,
  switchPlaybackMode,
};