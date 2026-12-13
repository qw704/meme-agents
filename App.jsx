import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './style.css';
import { CHARACTERS } from './content/characters.js';
import { WEAPONS, PASSIVES, EVOLUTIONS } from './content/weapons.js';
import { Game, TICK } from './engine/sim.js';
import { Renderer, landmarksNear } from './engine/render.js';
import { Joystick } from './engine/input.js';
import { audio, audioStatus, retryAudio, playTestSound, switchPlaybackMode } from './audio.js';
import { Director } from './ai/director.js';
import { GenePool, POPULATION } from './ai/enemyAI.js';
import { MemeGen } from './ai/memegen.js';
import bakedWeights from './data/memegen-weights.json';
import { loadTodayHot, loadSubmissions, saveSubmission } from './hotlist.js';
import { HOT_WORDS } from './content/memes.js';
import { drawCharacter, starfield } from './engine/sprites.js';
import { mulberry32 } from './ai/nn.js';

const BEST_KEY = 'meme-agents.best';
const COINS_KEY = 'meme-agents.coins';
const UNLOCK_KEY = 'meme-agents.unlocked';

const coinsLoad = () => {
  try {
    return Number(localStorage.getItem(COINS_KEY)) || 0;
  } catch {
    return 0;
  }
};

const unlockedLoad = () => {
  try {
    const list = JSON.parse(localStorage.getItem(UNLOCK_KEY) || '["shell"]');
    return Array.isArray(list) && list.length ? list : ['shell'];
  } catch {
    return ['shell'];
  }
};

const bestLoad = () => {
  try {
    return JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    return {};
  }
};

const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const characterOf = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];

/// HUD 读取渲染帧率的桥 (避免 60fps 的 React setState)
let rendererFps = 60;
const setRendererFps = (v) => {
  rendererFps = v;
};

function sampleName(gen, rng) {
  for (let i = 0; i < 5; i++) {
    const name = gen.generate(rng, { maxWords: 4, temperature: 1.06 });
    if (name && name.length >= 2) return name;
  }
  return '热梗限定';
}

export default function App() {
  const [screen, setScreen] = useState('title');
  const [hot, setHot] = useState({ entries: [], source: '加载中…' });
  const [charId, setCharId] = useState('shell');
  const [modifier, setModifier] = useState(null);
  const [cards, setCards] = useState(null);
  const [result, setResult] = useState(null);
  const [paused, setPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(audio.on);
  const [danmaku, setDanmaku] = useState([]);
  const [toasts, setToasts] = useState([]);
  const [coins, setCoins] = useState(coinsLoad);
  const [unlocked, setUnlocked] = useState(unlockedLoad);
  const [audioHint, setAudioHint] = useState(false);

  const directorRef = useRef(null);
  const poolRef = useRef(null);
  const memegenRef = useRef(null);
  const gameRef = useRef(null);
  const rendererRef = useRef(null);
  const joyRef = useRef(null);
  const canvasRef = useRef(null);
  const surfaceRef = useRef(null);
  const rngRef = useRef(mulberry32((Date.now() % 2147483647) || 7));
  const lastToastCount = useRef(0);

  // ---- AI 模块初始化 ----
  useEffect(() => {
    if (!directorRef.current) directorRef.current = new Director(Director.load());
    if (!poolRef.current) poolRef.current = new GenePool(GenePool.load());
    if (!memegenRef.current) {
      const loaded = MemeGen.fromWeights(bakedWeights);
      if (loaded) {
        loaded.baked = true;
        memegenRef.current = loaded;
      } else {
        const fresh = MemeGen.fresh();
        fresh.baked = false;
        memegenRef.current = fresh;
      }
    }
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 600));
    const handle = idle(() => {
      const gen = memegenRef.current;
      if (gen && !gen.baked) {
        gen.train(1.2, 7);
        gen.baked = 'trained';
      }
    });
    return () => window.cancelIdleCallback ? window.cancelIdleCallback(handle) : clearTimeout(handle);
  }, []);

  // ---- 今日热点 ----
  useEffect(() => {
    let alive = true;
    loadTodayHot(new Date(), { submissions: loadSubmissions(), online: true, timeoutMs: 2200 })
      .then((data) => alive && setHot(data))
      .catch(() => alive && setHot({ entries: [], source: '内置热梗库' }));
    return () => {
      alive = false;
    };
  }, []);

  // ---- 弹幕列 ----
  useEffect(() => {
    const make = () => {
      const gen = memegenRef.current;
      const rng = rngRef.current;
      if (!gen) return;
      const lines = Array.from({ length: 12 }, () => {
        const w = HOT_WORDS[Math.floor(rng() * HOT_WORDS.length)];
        const flavor = gen.generate(rng, { maxWords: 12, temperature: 1.05 });
        const templates = [
          `${flavor || '前方高能'} —— ${w.word}`,
          `笑死, 这波${w.word}了`,
          `${flavor || '尊嘟假嘟'}`,
          `下饭视频配${w.word}, 绝了`,
          `“${w.name}” 永远的神!`,
          `一键三连了, ${w.word} yyds`,
        ];
        return templates[Math.floor(rng() * templates.length)];
      });
      setDanmaku(lines);
    };
    make();
    const timer = setInterval(make, 6000);
    return () => clearInterval(timer);
  }, []);

  // ---- 音频启动兜底: 若 AudioContext 没起来, 3 秒后提示用户再点一下 ----
  useEffect(() => {
    if (screen !== 'play') return;
    let tries = 0;
    let hintShown = false;
    const timer = setInterval(() => {
      const status = audioStatus();
      if (status.ok || status.reason === 'muted') {
        if (hintShown) {
          setAudioHint(false);
          hintShown = false;
        }
        return;
      }
      tries++;
      if (tries >= 3 && !hintShown) {
        hintShown = true;
        setAudioHint(true);
      }
    }, 900);
    return () => clearInterval(timer);
  }, [screen]);

  // ---- 音频 ----
  const toggleSound = useCallback(() => {
    const next = !audio.on;
    audio.set(next);
    setSoundOn(next);
    if (next) {
      audio.wake();
      audio.setMood(screen === 'play' ? 'battle' : 'menu', 0.4);
    }
  }, [screen]);

  // 首次交互即播放菜单音乐 (WebKit 需要手势才启动音频)
  useEffect(() => {
    const kick = () => {
      if (!audio.on) return;
      audio.wake();
      audio.setMood('menu', 0.35);
    };
    window.addEventListener('pointerdown', kick, { once: true, capture: true });
    return () => window.removeEventListener('pointerdown', kick, { capture: true });
  }, []);

  // ---- 结算 ----
  const finishRun = useCallback((victory) => {
    const game = gameRef.current;
    if (!game) return;
    const director = directorRef.current;
    const pool = poolRef.current;
    const gen = memegenRef.current;
    const report = director ? director.finishEpisode(victory, game.endlessLevel) : null;
    let generation = pool?.generation || 1;
    if (pool) {
      const damages = pool.population.map((g) => game.damageByGenome.get(g.join(',')) || 0);
      const times = pool.population.map(() => 0);
      generation = pool.evolve(damages, times);
    }
    const rng = rngRef.current;
    const stats = {
      seconds: Math.floor(game.time),
      kills: game.kills,
      level: game.level,
      weapons: game.player.weapons.map((w) => ({
        name: w.evolved ? EVOLUTIONS[`${w.id}-pro`].name : WEAPONS[w.id].name,
        level: w.evolved ? 'MAX' : w.level,
        emoji: w.evolved ? EVOLUTIONS[`${w.id}-pro`].emoji : WEAPONS[w.id].emoji,
      })),
    };
    const best = bestLoad();
    if (victory && (!best.kills || stats.kills > best.kills)) {
      localStorage.setItem(BEST_KEY, JSON.stringify({ kills: stats.kills, seconds: stats.seconds, level: stats.level }));
    }
    // 蛋壳特工队式收集: 本局金币入账
    const earned = Math.round(game.coins * 0.4 + stats.level * 5 + (victory ? 300 : 0) + (game.endlessLevel - 1) * 150);
    const totalCoins = coinsLoad() + earned;
    try {
      localStorage.setItem(COINS_KEY, String(totalCoins));
      setCoins(totalCoins);
    } catch {}
    setResult({
      victory,
      stats,
      report,
      generation,
      name: gen ? sampleName(gen, rng) : '热梗限定',
      flavor: gen ? gen.generate(rng, { maxWords: 16, temperature: 1.02 }) : '',
      character: game.character,
      modifier: game.modifier,
      earnedCoins: earned,
      totalCoins,
    });
    setScreen('result');
    audio.setMood('menu', 0.3);
  }, []);

  // ---- 开始一局 ----
  const startRun = useCallback(() => {
    const game = new Game({
      characterId: charId,
      modifier,
      audio,
      director: directorRef.current,
      pool: poolRef.current,
      seed: Math.floor(Math.random() * 1e9),
      onLevelUp: () => {
        const g = gameRef.current;
        if (!g) return;
        const gen = memegenRef.current;
        const rng = rngRef.current;
        setCards(
          g.offerCards().map((card) => ({
            ...card,
            ai: gen ? `AI 梗百科: ${gen.generate(rng, { maxWords: 10, temperature: 1.0 })}` : '',
          })),
        );
      },
      onEnd: (victory) => finishRun(victory),
    });
    directorRef.current?.newRun();
    gameRef.current = game;
    setCards(null);
    setToasts([]);
    lastToastCount.current = 0;
    setPaused(false);
    setScreen('play');
    audio.wake();
    audio.setMood('battle', 0.4);
    if (typeof window !== 'undefined') window.__game = game;
  }, [charId, modifier, finishRun]);

  // ---- 通关后无尽 ----
  const continueEndless = useCallback(() => {
    const prev = gameRef.current;
    if (prev) {
      prev.over = false;
      prev.victory = false;
      prev.endlessLevel = (prev.endlessLevel || 1) + 1;
      prev.bossKilled = ['janitor', 'hotking'];
      prev.boss = null;
      prev.spawnTimer = 0.2;
      prev.player.hp = Math.min(prev.computeStats().maxHp, prev.player.hp + 90);
      prev.player.iframe = 3;
    }
    directorRef.current?.newRun();
    setPaused(false);
    setScreen('play');
    audio.setMood('battle', 0.65);
  }, []);

  // ---- 游戏主循环 ----
  useEffect(() => {
    if (screen !== 'play') return;
    const canvas = canvasRef.current;
    const surface = surfaceRef.current;
    if (!canvas || !surface) return;
    const renderer = new Renderer(canvas);
    rendererRef.current = renderer;
    const joy = new Joystick(surface);
    joyRef.current = joy;
    const onResize = () => renderer.resize();
    window.addEventListener('resize', onResize);
    let raf = 0;
    let last = performance.now();
    let acc = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      let dt = (now - last) / 1000;
      last = now;
      if (dt > 0.06) dt = 0.06;
      const game = gameRef.current;
      if (!game) return;
      const vec = joy.vector;
      acc += dt;
      let steps = 0;
      while (acc >= TICK && steps < 6) {
        game.update(TICK, vec);
        acc -= TICK;
        steps++;
      }
      renderer.sampleFps(dt);
      renderer.draw(game, dt);
      setRendererFps(renderer.fps);
      // toast 同步
      if (game.toasts.length !== lastToastCount.current) {
        lastToastCount.current = game.toasts.length;
        setToasts(game.toasts.map((t, i) => ({ ...t, id: `${t.life.toFixed(2)}-${i}` })));
      }
      // BGM 强度跟随导演紧张度
      const localGame = game;
      const tension = localGame.director?.tension ?? 0.3;
      audio.setMood(localGame.boss ? 'boss' : 'battle', 0.25 + tension * 0.75);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      joy.base.remove();
    };
  }, [screen]);

  // ================= 标题页 =================
  if (screen === 'title') {
    return (
      <main className="screen title-screen">
        <StarfieldCanvas />
        <div className="title-block">
          <p className="title-kicker">BILIBILI HOT × 二次元 × 吸血鬼幸存者</p>
          <h1 className="title-main">
            <span className="title-egg">🥚</span>热梗特工队
          </h1>
          <p className="title-sub">端侧神经网络 × 蛋壳特工养成 × 今日 B 站热点</p>
          <div className="title-chips">
            <span>🧠 AI 导演实时控场</span>
            <span>🧬 敌人逐代进化</span>
            <span>🌶️ 热梗词条每日轮换</span>
            <span>📣 角色主动技</span>
            <span>🪙 金币收藏 <b>{coins}</b></span>
          </div>
          <div className="title-actions">
            <button className="btn primary" onClick={() => { audio.wake(); setScreen('select'); }}>开始游戏</button>
            <button className="btn ghost" onClick={() => setScreen('ai')}>🧠 AI 档案室</button>
            <button className="btn icon" onClick={toggleSound} aria-label="音效开关">{soundOn ? '🔊' : '🔇'}</button>
          </div>
          <div className="title-actions">
            <button
              className="btn small ghost"
              onClick={() => {
                if (!audio.on) {
                  audio.set(true);
                  setSoundOn(true);
                }
                playTestSound();
              }}
            >
              🔈 测个响
            </button>
            <span className="title-note small-note">听不到? 试试「测个响」或检查手机静音开关</span>
          </div>
          <p className="title-note">今日热点: {hot.entries.slice(0, 3).map((h) => h.word).join(' / ') || '电子榨菜 / 尊嘟假嘟 / 前方高能'}</p>
        </div>
      </main>
    );
  }

  // ================= 选角页 =================
  if (screen === 'select') {
    return (
      <main className="screen select-screen">
        <header className="select-head">
          <h2>选择你的特工</h2>
          <div className="coin-badge">🪙 {coins}</div>
          <button className="btn icon" onClick={toggleSound} aria-label="音效开关">{soundOn ? '🔊' : '🔇'}</button>
        </header>
        <div className="char-grid">
          {CHARACTERS.map((c) => {
            const locked = !unlocked.includes(c.id);
            return (
              <button
                key={c.id}
                className={`char-card${charId === c.id && !locked ? ' picked' : ''}${locked ? ' locked' : ''}`}
                style={{ '--theme': c.color }}
                onClick={() => {
                  if (locked) {
                    if (coins >= c.cost) {
                      const next = [...unlocked, c.id];
                      setUnlocked(next);
                      try {
                        localStorage.setItem(UNLOCK_KEY, JSON.stringify(next));
                      } catch {}
                      const left = coins - c.cost;
                      setCoins(left);
                      try {
                        localStorage.setItem(COINS_KEY, String(left));
                      } catch {}
                      audio.sfx('levelup');
                    }
                    return;
                  }
                  setCharId(c.id);
                }}
              >
                <Portrait sprite={c.sprite} color={c.color} dim={locked} />
                <b>{c.name}</b>
                <p>{c.blurb}</p>
                <div className="char-ult">{c.ultimate.emoji} {c.ultimate.name} <small>{c.ultimate.cooldown}s</small></div>
                <div className="char-stats">
                  <span>❤️ {c.hp}</span><span>👟 {c.speed.toFixed(2)}</span><span>⚔️ {c.atk.toFixed(2)}</span>
                </div>
                <div className="char-start">
                  <span>{WEAPONS[c.startWeapon].emoji} {WEAPONS[c.startWeapon].name}</span>
                  <span>{PASSIVES[c.startPassive].emoji} {PASSIVES[c.startPassive].name}</span>
                </div>
                {locked && <div className="lock-cover">🔒 {c.cost} 币解锁</div>}
              </button>
            );
          })}
        </div>
        <section className="hot-panel">
          <h3>🔥 今日热点词条 <small>{hot.source}</small></h3>
          <p className="hot-hint">开局选一个词条, 决定这局的打法 (每日自动轮换, 可投稿自己的梗)</p>
          <div className="hot-list">
            {hot.entries.map((h) => (
              <button
                key={h.word}
                className={`hot-chip${modifier?.word === h.word ? ' picked' : ''}`}
                onClick={() => setModifier(h)}
              >
                <b>{h.icon} {h.word}</b>
                <small>{h.desc}</small>
              </button>
            ))}
          </div>
          <form
            className="hot-submit"
            onSubmit={(e) => {
              e.preventDefault();
              const input = e.target.elements.word;
              const value = input.value.trim();
              if (!value) return;
              saveSubmission(value);
              input.value = '';
              loadTodayHot(new Date(), { submissions: loadSubmissions(), online: false }).then(setHot);
            }}
          >
            <input name="word" maxLength={10} placeholder="投稿你自己刷到的热梗…" enterKeyHint="done" />
            <button className="btn small" type="submit">投稿</button>
          </form>
        </section>
        <footer className="select-foot">
          <button className="btn ghost" onClick={() => setScreen('title')}>返回</button>
          <button className="btn primary big" onClick={startRun}>
            {modifier ? `携带「${modifier.word}」出击` : '不带词条直接出击'}
          </button>
        </footer>
      </main>
    );
  }

  // ================= 战斗页 =================
  if (screen === 'play') {
    return (
      <main className="screen play-screen">
        <canvas ref={canvasRef} className="game-canvas" />
        <div ref={surfaceRef} className="touch-surface" />
        <Hud
          gameRef={gameRef}
          paused={paused}
          character={characterOf(charId)}
          onPause={() => {
            setPaused(true);
            if (gameRef.current) gameRef.current.paused = true;
            audio.setMood('menu', 0.2);
          }}
          soundOn={soundOn}
          onSound={toggleSound}
          modifier={modifier}
        />
        <DanmakuColumn lines={danmaku} />
        {audioHint && (
          <div className="audio-hint">
            <span>🔇 声音没启动</span>
            <div className="hint-actions">
              <button className="btn small" onClick={() => { retryAudio(); playTestSound(); }}>重试</button>
              <button className="btn small" onClick={() => { switchPlaybackMode(); playTestSound(); setAudioHint(false); audio.setMood('battle', 0.4); }}>忽略静音开关</button>
            </div>
          </div>
        )}
        <div className="toasts">
          {toasts.map((t) => (
            <div key={t.id} className="toast" style={{ color: t.color || '#FFD54F' }}>{t.text}</div>
          ))}
        </div>
        {cards && (
          <LevelUpCards
            cards={cards}
            onPick={(card) => {
              const game = gameRef.current;
              if (!game) return;
              if (card.kind === 'heal') game.eatHealCard(card);
              else game.applyCard(card);
              setCards(null);
              audio.sfx('levelup');
            }}
          />
        )}
        {paused && (
          <div className="overlay">
            <div className="panel">
              <h2>暂停</h2>
              <p className="muted">导演还在后台继续观察你的打法…</p>
              <button className="btn primary" onClick={() => { setPaused(false); if (gameRef.current) gameRef.current.paused = false; audio.setMood('battle', 0.4); }}>继续</button>
              <button className="btn ghost" onClick={() => { setPaused(false); if (gameRef.current) gameRef.current.paused = false; setScreen('title'); audio.setMood('menu', 0.3); }}>返回标题</button>
              <button className="btn ghost" onClick={toggleSound}>{soundOn ? '🔊 音效开' : '🔇 音效关'}</button>
            </div>
          </div>
        )}
      </main>
    );
  }

  // ================= 结算页 =================
  if (screen === 'result' && result) {
    return (
      <main className="screen result-screen">
        <div className={`result-card ${result.victory ? 'win' : 'lose'}`}>
          <h1>{result.victory ? '🎉 通关! 热榜之主倒下' : '💀 被热度淹没'}</h1>
          <p className="result-sub">
            {result.character.emoji} {result.character.name} · {result.modifier ? `词条「${result.modifier.word}」` : '无词条'}
          </p>
          <div className="result-stats">
            <div><b>{fmtTime(result.stats.seconds)}</b><span>存活</span></div>
            <div><b>{result.stats.kills}</b><span>击杀</span></div>
            <div><b>{result.stats.level}</b><span>等级</span></div>
            <div><b>🪙 {result.earnedCoins}</b><span>本局金币</span></div>
          </div>
          <div className="result-weapons">
            {result.stats.weapons.map((w, i) => (
              <span key={i}>{w.emoji} {w.name} {w.level}</span>
            ))}
          </div>
          <section className="ai-report">
            <h3>🧠 AI 导演学习报告</h3>
            <p>{result.report?.note || '导演还在热身。'}</p>
            <p className="muted">参与度奖励 {(result.report?.reward ?? 0).toFixed(2)} · 累计陪你 {result.report?.episodes ?? 0} 局</p>
            <h3>🧬 敌人神经网络</h3>
            <p className="muted">已进化到第 <b>{result.generation}</b> 代 —— 下一局它们更难缠</p>
          </section>
          <section className="ai-name">
            <h3>🎲 本局 AI 命名产物</h3>
            <p className="ai-name-line">「{result.name}」</p>
            <p className="muted">{result.flavor}</p>
          </section>
          <div className="result-actions">
            <button className="btn primary" onClick={startRun}>再来一局</button>
            {result.victory && <button className="btn hot" onClick={continueEndless}>🔥 无尽模式</button>}
            <button className="btn ghost" onClick={() => setScreen('select')}>换个角色</button>
            <button className="btn ghost" onClick={() => setScreen('ai')}>AI 档案室</button>
          </div>
        </div>
      </main>
    );
  }

  // ================= AI 档案室 =================
  if (screen === 'ai') {
    return (
      <AiArchive
        directorRef={directorRef}
        poolRef={poolRef}
        memegenRef={memegenRef}
        onBack={() => setScreen('title')}
        soundOn={soundOn}
        onSound={toggleSound}
      />
    );
  }

  return null;
}

// ---------------- HUD ----------------

function Hud({ gameRef, paused, onPause, soundOn, onSound, modifier, character }) {
  const hpRef = useRef(null);
  const xpRef = useRef(null);
  const timeRef = useRef(null);
  const killRef = useRef(null);
  const levelRef = useRef(null);
  const fpsRef = useRef(null);
  const bossRef = useRef(null);
  const tensionRef = useRef(null);
  const actionRef = useRef(null);
  const ultRef = useRef(null);
  const ultFillRef = useRef(null);
  const comboRef = useRef(null);
  const mapRef = useRef(null);
  const coordRef = useRef(null);
  const historyRef = useRef([]);

  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const game = gameRef.current;
      if (!game) return;
      const s = game.computeStats();
      const hpFrac = Math.max(0, game.player.hp / s.maxHp);
      if (hpRef.current) hpRef.current.style.width = `${hpFrac * 100}%`;
      if (xpRef.current) xpRef.current.style.width = `${Math.min(100, (game.xp / game.xpNeed) * 100)}%`;
      if (timeRef.current) timeRef.current.textContent = fmtTime(game.time);
      if (killRef.current) killRef.current.textContent = game.kills;
      if (levelRef.current) levelRef.current.textContent = game.level;
      if (fpsRef.current) fpsRef.current.textContent = `${Math.round(rendererFps)} FPS`;
      if (bossRef.current) {
        const boss = game.boss;
        if (boss) {
          bossRef.current.style.display = 'block';
          bossRef.current.querySelector('.boss-name').textContent = `${boss.def.emoji} ${boss.def.name}`;
          bossRef.current.querySelector('.boss-fill').style.width = `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%`;
        } else bossRef.current.style.display = 'none';
      }
      if (actionRef.current && game.directorAction) {
        actionRef.current.textContent = `${game.directorAction.id}: ${game.directorAction.hint}`;
      }
      // 主动技冷却
      const ult = character?.ultimate;
      if (ultRef.current && ult) {
        const cd = game.ult?.cd || 0;
        const ready = cd <= 0;
        ultRef.current.classList.toggle('ready', ready);
        ultRef.current.classList.toggle('active', !!game.berserk && game.berserk > 0);
        if (ultFillRef.current) {
          ultFillRef.current.style.height = `${Math.min(100, (cd / Math.max(1, ult.cooldown)) * 100)}%`;
        }
      }
      // 连杀 K.O. 提示
      if (comboRef.current) {
        if (game.combo >= 5) {
          comboRef.current.style.opacity = '1';
          comboRef.current.textContent = `${game.combo} K.O.`;
        } else comboRef.current.style.opacity = '0';
      }
      // 小地图 (无限世界定向)
      const map = mapRef.current;
      if (map) {
        const size = map.width;
        const ctx = map.getContext('2d');
        ctx.clearRect(0, 0, size, size);
        ctx.fillStyle = 'rgba(8,6,22,0.72)';
        ctx.fillRect(0, 0, size, size);
        const range = 760;
        const toMap = (wx, wy) => ({
          x: size / 2 + ((wx - game.player.x) / range) * (size / 2),
          y: size / 2 + ((wy - game.player.y) / range) * (size / 2),
        });
        // 地标
        const marks = landmarksNear(game.player.x, game.player.y, range);
        ctx.fillStyle = 'rgba(179,136,255,0.5)';
        for (const m of marks) {
          const p = toMap(m.x, m.y);
          ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
        }
        // 敌人
        for (const e of game.enemies) {
          if (e.boss) continue;
          const p = toMap(e.x, e.y);
          if (p.x < 0 || p.x > size || p.y < 0 || p.y > size) continue;
          ctx.fillStyle = e.elite ? '#FFD54F' : 'rgba(255,82,82,0.85)';
          ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.4, 2.4);
        }
        // Boss
        if (game.boss) {
          const p = toMap(game.boss.x, game.boss.y);
          ctx.fillStyle = '#FFD54F';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - 4);
          ctx.lineTo(p.x + 4, p.y);
          ctx.lineTo(p.x, p.y + 4);
          ctx.lineTo(p.x - 4, p.y);
          ctx.closePath();
          ctx.fill();
        }
        // 玩家
        ctx.fillStyle = '#80D8FF';
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, size - 1, size - 1);
      }
      // 坐标读数 (无限地图)
      if (coordRef.current) {
        coordRef.current.textContent = `X ${Math.round(game.player.x / 10)} · Y ${Math.round(game.player.y / 10)}`;
      }
      const tension = game.director?.tension ?? 0.2;
      const history = historyRef.current;
      history.push(tension);
      if (history.length > 72) history.shift();
      const canvas = tensionRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        ctx.fillStyle = 'rgba(10,8,26,0.55)';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#FF80AB';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let i = 0; i < history.length; i++) {
          const x = (i / 72) * w;
          const y = h - history[i] * h * 0.9 - 2;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,128,171,0.16)';
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.fill();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [gameRef]);

  return (
    <div className="hud">
      <div className="hud-top">
        <div className="hud-row">
          <span className="hud-time" ref={timeRef}>08:00</span>
          <span className="hud-kill">💀 <b ref={killRef}>0</b></span>
          <span className="hud-level">Lv.<b ref={levelRef}>1</b></span>
          <span className="hud-coord" ref={coordRef}>X 0 · Y 0</span>
          <span className="hud-fps" ref={fpsRef}>60 FPS</span>
        </div>
        <div className="xp-bar"><span className="xp-label">XP</span><i ref={xpRef} /></div>
        <div className="hp-row">
          <div className="hp-bar"><i ref={hpRef} /></div>
          <span className="hp-label">HP</span>
        </div>
      </div>
      <div className="hud-side">
        {modifier && <div className="modifier-badge">{modifier.icon} {modifier.word}</div>}
        <div className="director-badge">
          <span className="director-title">🧠 AI 导演</span>
          <canvas ref={tensionRef} width={92} height={30} className="tension-canvas" />
          <span className="director-action" ref={actionRef}>持平: 弹幕密度保持</span>
        </div>
        <div className="map-badge">
          <span className="map-title">🗺️ 小地图</span>
          <canvas ref={mapRef} width={92} height={92} className="map-canvas" />
        </div>
      </div>
      <div className="boss-bar" ref={bossRef} style={{ display: 'none' }}>
        <span className="boss-name">Boss</span>
        <div className="boss-track"><i className="boss-fill" /></div>
      </div>
      <div className="combo-flag" ref={comboRef} />
      <div className="hud-buttons">
        {character?.ultimate && (
          <button
            ref={ultRef}
            className="ult-btn ready"
            aria-label={`主动技 ${character.ultimate.name}`}
            onPointerDown={(e) => {
              e.preventDefault();
              const game = gameRef.current;
              if (game) game.castUltimate();
            }}
          >
            <span className="ult-emoji">{character.ultimate.emoji}</span>
            <span className="ult-cd" ref={ultFillRef} />
          </button>
        )}
        <button className="btn icon" onClick={onPause} aria-label="暂停">⏸</button>
        <button className="btn icon" onClick={onSound} aria-label="音效">{soundOn ? '🔊' : '🔇'}</button>
      </div>
    </div>
  );
}

// ---------------- 升级卡 ----------------

function LevelUpCards({ cards, onPick }) {
  return (
    <div className="overlay">
      <div className="cards-wrap">
        <h2 className="cards-title">⚡ 升级! 三选一</h2>
        <div className="cards">
          {cards.map((card, i) => (
            <button key={i} className={`card kind-${card.kind}`} style={{ animationDelay: `${i * 0.08}s` }} onClick={() => onPick(card)}>
              <span className="card-emoji">{card.emoji}</span>
              <b>{card.name}</b>
              <p>{card.desc}</p>
              <small className="card-kind">{card.kind === 'evolve' ? '✨ 武器进化' : card.kind === 'weapon' ? '新武器' : card.kind === 'weaponLevel' ? '武器升级' : card.kind === 'heal' ? '回复' : '被动强化'}</small>
              {card.ai && <small className="card-ai">{card.ai}</small>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------- 弹幕列 ----------------

function DanmakuColumn({ lines }) {
  if (!lines.length) return null;
  return (
    <div className="danmaku-col" aria-hidden="true">
      {lines.map((line, i) => (
        <span key={`${i}-${line.slice(0, 4)}`} style={{ animationDelay: `${(i % 7) * 0.8}s` }}>{line}</span>
      ))}
    </div>
  );
}

// ---------------- 标题星空 ----------------

function StarfieldCanvas() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const stars = starfield(120, 2026);
    let raf = 0;
    const t0 = performance.now();
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      for (const st of stars) {
        const y = ((st.y + t * st.speed * 0.03) % 1) * h;
        const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(t * st.speed + st.phase));
        ctx.globalAlpha = twinkle;
        ctx.fillStyle = st.r > 1.2 ? '#FFD54F' : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(st.x * w, y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="title-canvas" />;
}

// ---------------- 角色立绘小卡 ----------------

function Portrait({ sprite, color, dim = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = 76 * dpr;
    canvas.height = 84 * dpr;
    const ctx = canvas.getContext('2d');
    let raf = 0;
    const t0 = performance.now();
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, 76, 84);
      ctx.save();
      if (dim) ctx.globalAlpha = 0.35;
      ctx.translate(38, 66);
      ctx.scale(1.5, 1.5);
      drawCharacter(ctx, sprite, t, false);
      ctx.restore();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sprite, dim]);
  return <canvas ref={ref} className="portrait" style={{ '--theme': color }} />;
}

// ---------------- AI 档案室 ----------------

function AiArchive({ directorRef, poolRef, memegenRef, onBack, soundOn, onSound }) {
  const directorCanvas = useRef(null);
  const enemyCanvas = useRef(null);
  const [memeOut, setMemeOut] = useState('');
  const [training, setTraining] = useState(null);
  const [info, setInfo] = useState({ episodes: 0, generation: 1, vocab: 0, params: 0, baked: false });

  useEffect(() => {
    const update = () => {
      const d = directorRef.current;
      const p = poolRef.current;
      const g = memegenRef.current;
      setInfo({
        episodes: d?.episodes || 0,
        generation: p?.generation || 1,
        vocab: g?.vocab.length || 0,
        params: g?.model.parameterCount || 0,
        baked: g?.baked,
      });
    };
    update();
    const timer = setInterval(update, 2000);
    return () => clearInterval(timer);
  }, [directorRef, poolRef, memegenRef]);

  useEffect(() => {
    const canvas = directorCanvas.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    let raf = 0;
    const t0 = performance.now();
    const rng = mulberry32(4242);
    const names = ['时间', '血量', '贴身敌数', '近期击杀', '近期输出', '走位活跃', '武器数', '等级'];
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const t = (now - t0) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const W = canvas.clientWidth;
      const H = canvas.clientHeight;
      ctx.clearRect(0, 0, W, H);
      // 用一组「模拟玩家状态」实时驱动导演网络, 展示可视化
      const features = Array.from({ length: 8 }, (_, i) => 0.5 + 0.45 * Math.sin(t * 0.7 + i * 0.9));
      const net = directorRef.current?.net;
      const probs = net ? net.forward(features) : null;
      // 输入层
      for (let i = 0; i < 8; i++) {
        const x = 22;
        const y = 26 + i * 22;
        ctx.fillStyle = features[i] > 0.55 ? '#80D8FF' : 'rgba(128,216,255,0.35)';
        ctx.beginPath();
        ctx.arc(x, y, 5 + features[i] * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '9px -apple-system, system-ui, sans-serif';
        ctx.fillText(names[i], 36, y + 3);
      }
      // 输出层
      const actions = ['加压', '持平', '降压', '福利', '事件'];
      for (let i = 0; i < 5; i++) {
        const outX = 196;
        const outY = 34 + i * 34;
        const value = probs ? probs[i] : 0.2;
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.font = '10px -apple-system, system-ui, sans-serif';
        ctx.fillText(actions[i], outX - 34, outY + 3);
        ctx.fillStyle = '#FF80AB';
        ctx.fillRect(outX - 4, outY - 5, Math.min(70, value * 160), 10);
      }
      // 中间脉冲
      ctx.strokeStyle = `rgba(179,136,255,${0.25 + 0.2 * Math.sin(t * 3)})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 6; i++) {
        const py = 40 + i * 26;
        ctx.beginPath();
        ctx.moveTo(150, py);
        ctx.lineTo(168, 30 + ((i * 37) % 140));
        ctx.stroke();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [directorRef]);

  useEffect(() => {
    const canvas = enemyCanvas.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    ctx.clearRect(0, 0, W, H);
    const pool = poolRef.current;
    if (!pool) return;
    const genomes = pool.population;
    const cellW = W / genomes.length;
    for (let g = 0; g < genomes.length; g++) {
      const genome = genomes[g];
      const cx = cellW * (g + 0.5);
      const cy = H / 2;
      // 输入 5 → 输出 4 的网络结构缩略图
      for (let i = 0; i < 5; i++) {
        for (let j = 0; j < 4; j++) {
          const weight = genome[i * 4 + j];
          ctx.strokeStyle = weight > 0 ? 'rgba(128,216,255,0.5)' : 'rgba(255,128,171,0.5)';
          ctx.lineWidth = Math.min(2.2, Math.abs(weight) * 1.4);
          ctx.beginPath();
          ctx.moveTo(cx - 14, cy - 22 + i * 11);
          ctx.lineTo(cx + 14, cy - 18 + j * 12);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#80D8FF';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(cx - 14, cy - 22 + i * 11, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FF80AB';
      for (let j = 0; j < 4; j++) {
        ctx.beginPath();
        ctx.arc(cx + 14, cy - 18 + j * 12, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      const fit = pool.fit?.[g] || 0;
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '9px -apple-system, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`#${g + 1} 适应度 ${fit.toFixed(2)}`, cx, H - 6);
    }
  }, [poolRef, info.generation]);

  const regen = () => {
    const gen = memegenRef.current;
    if (!gen) return;
    const name = sampleName(gen, rngRefStatic);
    setMemeOut(name);
  };

  const train = () => {
    const gen = memegenRef.current;
    if (!gen || training) return;
    setTraining(0);
    const started = Date.now();
    const timer = setInterval(() => {
      const progress = Math.min(0.99, (Date.now() - started) / 1200);
      setTraining(progress);
      if (progress >= 0.99) {
        clearInterval(timer);
        gen.train(0.1, 5);
        setTraining(null);
      }
    }, 100);
  };

  return (
    <main className="screen ai-screen">
      <header className="select-head">
        <h2>🧠 AI 档案室</h2>
        <div>
          <button className="btn icon" onClick={onSound} aria-label="音效">{soundOn ? '🔊' : '🔇'}</button>
          <button className="btn ghost" onClick={onBack}>返回</button>
        </div>
      </header>
      <p className="muted center">三个端侧神经网络在你看不见的地方工作, 全部在这台手机上运行, 不联网也能学。</p>

      <section className="ai-panel">
        <h3>① AI 导演 · 强化学习 (MLP 8→12→12→5)</h3>
        <canvas ref={directorCanvas} className="ai-canvas tall" />
        <p className="muted">
          每 1.5 秒读一次你的状态 (血量/贴身敌人/输出节奏…), 由策略网络决定「加压 / 持平 / 降压 / 福利 / 事件」。
          每局结束按参与度做一次 REINFORCE 更新 —— 你越爱贴脸作战, 它越会在残血时给你福利。
        </p>
        <div className="ai-facts">
          <span>已陪你 <b>{info.episodes}</b> 局</span>
          <span>策略参数 <b>{directorRef.current?.net?.parameterCount || 0}</b></span>
        </div>
      </section>

      <section className="ai-panel">
        <h3>② 敌人神经网络 · 神经进化 (5→4 线性层 ×8 种群)</h3>
        <canvas ref={enemyCanvas} className="ai-canvas" />
        <p className="muted">
          每种敌人的走位、绕行、撤退都由一层线性网络驱动。每局 8 个基因组同场竞技, 局末保留最会打人的两个,
          交叉变异出下一代 —— 当前第 <b>{info.generation}</b> 代。
        </p>
      </section>

      <section className="ai-panel">
        <h3>③ 梗名生成器 · 词级神经语言模型</h3>
        <div className="ai-meme">
          <button className="btn primary" onClick={regen}>🎲 生成一个新梗名</button>
          <button className="btn ghost" onClick={train} disabled={!!training}>
            {training ? `现场训练 ${Math.round(training * 100)}%` : '⚙️ 现场训练 1.2 秒'}
          </button>
        </div>
        <p className="ai-name-line">「{memeOut || '点上面按钮试试'}」</p>
        <div className="ai-facts">
          <span>词表 <b>{info.vocab}</b></span>
          <span>参数 <b>{info.params}</b></span>
          <span>权重 {info.baked === true ? '预训练' : info.baked === 'trained' ? '本地训练' : '初始化'}</span>
        </div>
      </section>

      <section className="ai-panel credits">
        <h3>🎨 开源素材与音乐 (全部免费可商用)</h3>
        <ul>
          <li>「全网围观」敌人精灵 — Technopeasant / OpenGameArt, <b>CC0</b></li>
          <li>Boss 战背景音乐 — OpenGameArt, <b>CC0</b> (audio-assets/music-boss.mp3)</li>
          <li>BGM 音序器与全部音效 — WebAudio 实时合成, 无外部依赖</li>
          <li>角色/Boss/敌人立绘 — Canvas 程序化矢量绘制</li>
          <li>热梗词库: 2023–2026 B 站/中文互联网热梗的玩法化改编</li>
        </ul>
        <p className="muted">离线可用: 除可选的 B 站热榜拉取外, 游戏不依赖任何网络请求。</p>
      </section>
    </main>
  );
}

const rngRefStatic = mulberry32(0xA11CE);
