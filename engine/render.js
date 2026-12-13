// Canvas 渲染器: 程序化视差背景 + 实体 + 粒子 + 飘字 + 伤害特效。
// 画布世界坐标以玩家为中心; 背景三层不同速度滚动。
import { drawCharacter, drawEnemy, drawBoss, drawOrb, shadow, starfield } from './sprites.js';

const TAU = Math.PI * 2;

// 无限地图: 每 600px 一个格子, 按坐标哈希确定性生成「热梗地标」——走过的地方永远一致
const LANDMARK_CELL = 600;
const LANDMARK_NAMES = [
  ['弹幕广场', '💬'], ['鬼畜区', '🎭'], ['生活区', '🍜'], ['游戏区', '🎮'], ['知识区', '📖'],
  ['动画区', '🎬'], ['音乐区', '🎵'], ['舞蹈区', '💃'], ['美食区', '🍲'], ['科技区', '🔬'],
  ['数码区', '📱'], ['评论区', '🗨️'], ['三连神殿', '🔗'], ['充电基地', '🔋'], ['梗博物馆', '🏛️'],
  ['热搜榜', '🔥'], ['二创工坊', '✂️'], ['鬼畜音频', '🎚️'], ['一键守护', '🛡️'], ['币厂', '🪙'],
];

function hash2(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/// 某格子里的地标 (没有则 null)。确定性: 同一坐标永远是同一个地标。
export function landmarkAt(cx, cy) {
  if (hash2(cx, cy) > 0.34) return null;
  const pick = LANDMARK_NAMES[Math.floor(hash2(cx + 91, cy + 57) * LANDMARK_NAMES.length) % LANDMARK_NAMES.length];
  const angle = hash2(cx + 13, cy + 29) * Math.PI * 2;
  const dist = 90 + hash2(cx + 7, cy + 3) * 300;
  return {
    x: cx * LANDMARK_CELL + Math.cos(angle) * dist,
    y: cy * LANDMARK_CELL + Math.sin(angle) * dist,
    name: pick[0],
    emoji: pick[1],
    size: 0.8 + hash2(cx + 5, cy + 11) * 0.9,
  };
}

/// 视野内的地标列表 (小地图与背景共用)
export function landmarksNear(x, y, radius, out = []) {
  out.length = 0;
  const cx0 = Math.floor((x - radius) / LANDMARK_CELL);
  const cx1 = Math.floor((x + radius) / LANDMARK_CELL);
  const cy0 = Math.floor((y - radius) / LANDMARK_CELL);
  const cy1 = Math.floor((y + radius) / LANDMARK_CELL);
  for (let cx = cx0; cx <= cx1; cx++) {
    for (let cy = cy0; cy <= cy1; cy++) {
      const mark = landmarkAt(cx, cy);
      if (mark) out.push(mark);
    }
  }
  return out;
}

const IMAGE_SOURCES = {
  // OpenGameArt CC0: Technopeasant 的眼球簇 (opengameart.org/content/eyeball-boss)
  stare: './art/stare.png',
};

const BG_THEMES = [
  { sky: ['#1A1A3E', '#3D2A6D', '#0E0B24'], city: '#241B4D', windows: '#FFD54F', accent: '#FF80AB', name: '深夜热榜城' },
  { sky: ['#0E2A3E', '#1F5F7A', '#0B1F2E'], city: '#173A4E', windows: '#80D8FF', accent: '#FFB300', name: '二次元学院街' },
  { sky: ['#3A1030', '#7B1E57', '#150518'], city: '#3D1240', windows: '#FF80AB', accent: '#B388FF', name: '多巴胺舞台' },
];

export class Renderer {
  constructor(canvas, themeIndex = 0) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.theme = BG_THEMES[themeIndex % BG_THEMES.length];
    this.stars = starfield(90, 7 + themeIndex * 31);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.quality = 1;
    this.frames = 0;
    this.fpsTime = 0;
    this.fps = 60;
    // 开源素材图片 (OpenGameArt CC0), 加载失败自动回落到程序化矢量画法
    this.images = {};
    for (const [key, src] of Object.entries(IMAGE_SOURCES)) {
      const img = new Image();
      img.onload = () => { this.images[key] = img; };
      img.onerror = () => { this.images[key] = null; };
      img.src = src;
    }
    this.resize();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(240, rect.width || window.innerWidth);
    this.height = Math.max(360, rect.height || window.innerHeight);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.skyGradient = null;
  }

  /// 自适应画质: 掉帧时降采样粒子
  sampleFps(dt) {
    this.frames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 1) {
      this.fps = this.frames / this.fpsTime;
      this.frames = 0;
      this.fpsTime = 0;
      if (this.fps < 42 && this.quality > 0.55) this.quality = 0.55;
      else if (this.fps > 57 && this.quality < 1) this.quality = 1;
    }
  }

  draw(game, dt) {
    const ctx = this.ctx;
    const s = game.computeStats();
    const p = game.player;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    // 屏幕震动
    const shake = game.shake;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;
    ctx.translate(this.width / 2 + sx, this.height / 2 + sy);

    this.drawBackground(ctx, game);
    this.drawMarkers(ctx, game);
    this.drawPickups(ctx, game);
    this.drawOrbs(ctx, game, s);
    this.drawEnemies(ctx, game);
    this.drawPlayer(ctx, game);
    this.drawWaves(ctx, game);
    this.drawBullets(ctx, game);
    this.drawEnemyBullets(ctx, game);
    this.drawParticles(ctx, game);
    this.drawFloaters(ctx, game);
    ctx.restore();
    this.drawVignette(ctx, game);
  }

  drawBackground(ctx, game) {
    const w = this.width;
    const h = this.height;
    const t = game.time;
    const theme = this.theme;
    // 天空渐变 (缓存, 避免每帧重建)
    if (!this.skyGradient) {
      const grad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
      grad.addColorStop(0, theme.sky[0]);
      grad.addColorStop(0.55, theme.sky[1]);
      grad.addColorStop(1, theme.sky[2]);
      this.skyGradient = grad;
    }
    ctx.fillStyle = this.skyGradient;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    // 星空
    ctx.save();
    for (const st of this.stars) {
      const x = ((st.x * w - p_scroll(this, game, 0.08)) % w + w) % w - w / 2;
      const y = ((st.y * h - p_scroll(this, game, 0.05)) % h + h) % h - h / 2;
      const twinkle = 0.4 + 0.6 * Math.abs(Math.sin(t * st.speed + st.phase));
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, st.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    // 远景建筑
    ctx.save();
    const offset1 = p_scroll(this, game, 0.16);
    ctx.fillStyle = theme.city;
    ctx.globalAlpha = 0.9;
    for (let i = -2; i < 10; i++) {
      const bx = ((i * 90 - offset1) % (w + 180) + w + 180) % (w + 180) - 90;
      const bh = 90 + ((i * 37) % 120);
      ctx.fillRect(bx, h / 2 - bh + 30, 64, bh);
      // 亮窗
      ctx.fillStyle = theme.windows;
      ctx.globalAlpha = 0.7;
      for (let k = 0; k < 4; k++) {
        for (let j = 0; j < Math.floor(bh / 26); j++) {
          if ((i * 13 + k * 7 + j * 3) % 5 < 2) {
            ctx.fillRect(bx + 8 + k * 14, h / 2 - bh + 42 + j * 26, 8, 12);
          }
        }
      }
      ctx.fillStyle = theme.city;
      ctx.globalAlpha = 0.9;
    }
    ctx.restore();
    // 近景霓虹条 (地面网格感)
    ctx.save();
    const offset2 = p_scroll(this, game, 0.42);
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 2;
    for (let i = -4; i < 16; i++) {
      const bx = ((i * 120 - offset2) % (w + 480) + w + 480) % (w + 480) - 240;
      ctx.beginPath();
      ctx.moveTo(bx, h / 2 - 10);
      ctx.lineTo(bx + 40, h / 2 - 10);
      ctx.stroke();
    }
    // 地面光带
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(-w / 2, h / 2 - 14, w, 14);
    // 无限地图地标 (背景层)
    this.drawLandmarks(ctx, game);
    // 地平线辉光 + 雾带 (氛围)
    const glow = ctx.createRadialGradient(0, h / 2 - 10, 10, 0, h / 2 - 10, w * 0.6);
    glow.addColorStop(0, `${theme.accent}55`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = glow;
    ctx.fillRect(-w / 2, h / 2 - 120, w, 130);
    const fog = ctx.createLinearGradient(0, h / 2 - 90, 0, h / 2 - 10);
    fog.addColorStop(0, 'rgba(20,14,44,0)');
    fog.addColorStop(1, 'rgba(20,14,44,0.55)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = fog;
    ctx.fillRect(-w / 2, h / 2 - 90, w, 80);
    ctx.restore();
  }

  drawLandmarks(ctx, game) {
    const marks = this._marks || (this._marks = []);
    landmarksNear(game.player.x, game.player.y, Math.max(this.width, this.height), marks);
    for (const m of marks) {
      const sx = m.x - game.player.x;
      const sy = m.y - game.player.y;
      if (Math.abs(sx) > this.width * 0.75 || Math.abs(sy) > this.height * 0.75) continue;
      ctx.save();
      ctx.translate(sx, sy);
      const scale = m.size;
      // 立柱
      ctx.fillStyle = 'rgba(18,14,40,0.85)';
      ctx.fillRect(-3.5 * scale, -52 * scale, 7 * scale, 52 * scale);
      // 招牌
      const panelW = 74 * scale;
      ctx.fillStyle = 'rgba(20,16,48,0.92)';
      rr(ctx, -panelW / 2, -74 * scale, panelW, 26 * scale, 5);
      ctx.fill();
      ctx.strokeStyle = this.theme.accent;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // 招牌内容
      ctx.font = `${Math.round(15 * scale)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.emoji, -panelW / 2 + 14 * scale, -61 * scale);
      ctx.fillStyle = '#F3EEFF';
      ctx.font = `bold ${Math.round(11 * scale)}px -apple-system, system-ui, sans-serif`;
      ctx.fillText(m.name, 8 * scale, -61 * scale);
      ctx.textBaseline = 'alphabetic';
      // 底座光
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = this.theme.accent;
      ctx.beginPath();
      ctx.ellipse(0, 0, 22 * scale, 5 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawMarkers(ctx, game) {
    for (const m of game.markers) {
      const progress = 1 - m.t / m.delay;
      ctx.save();
      ctx.globalAlpha = 0.35 + progress * 0.35;
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * (0.3 + progress * 0.7), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.18 + progress * 0.2;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  drawPickups(ctx, game) {
    for (const g of game.pickups) {
      const bob = Math.sin(g.t * 5) * 2;
      ctx.save();
      ctx.translate(g.x, g.y + bob);
      if (g.kind === 'xp') {
        ctx.shadowColor = '#4FC3F7';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#4FC3F7';
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#E1F5FE';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (g.kind === 'heal') {
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🌶️', 0, 5);
      } else if (g.kind === 'shield') {
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🧱', 0, 6);
      } else if (g.kind === 'chest') {
        const pulse = 1 + Math.sin(g.t * 6) * 0.08;
        ctx.scale(pulse, pulse);
        ctx.font = '26px sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#FFD54F';
        ctx.shadowBlur = 18;
        ctx.fillText('🎁', 0, 9);
      }
      ctx.restore();
    }
  }

  drawOrbs(ctx, game, s) {
    const p = game.player;
    for (const w of p.weapons) {
      const def = game.weaponStat(w.id, w.level);
      if (def.count === undefined || def.radius === undefined) continue;
      if (w.id !== 'sanlian' && w.id !== 'liuxue') continue;
      const count = def.count;
      const radius = def.radius * s.area;
      const spin = def.speed * (w.evolved ? 1.5 : 1);
      for (let i = 0; i < count; i++) {
        const a = game.time * spin + (i / count) * Math.PI * 2;
        ctx.save();
        ctx.translate(p.x + Math.cos(a) * radius, p.y + Math.sin(a) * radius);
        drawOrb(ctx, w.evolved ? '#FFD54F' : '#4FC3F7', w.id === 'liuxue' ? 'book' : 'thumb', game.time);
        ctx.restore();
      }
    }
  }

  drawEnemies(ctx, game) {
    const q = this.quality;
    for (const e of game.enemies) {
      ctx.save();
      ctx.translate(e.x, e.y);
      const flip = e.x > game.player.x ? -1 : 1;
      ctx.scale(flip, 1);
      if (e.boss) {
        drawBoss(ctx, e.def, game.time + e.t);
      } else {
        const sprite = ENEMY_SPRITE[e.type] || FALLBACK;
        const image = sprite.image ? this.images[Object.keys(IMAGE_SOURCES).find((k) => IMAGE_SOURCES[k] === sprite.image)] : null;
        const ready = image && image.complete && image.naturalWidth > 0;
        if (ready) {
          const size = e.r * 2.6;
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(image, -size / 2, -size / 2, size, size);
        } else {
          drawEnemy(ctx, sprite, e.t + e.born, e.elite, 1);
        }
        if (q < 1) ctx.globalAlpha = 0.95;
      }
      // 受击闪白
      if (e.hitFlash > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.7, e.hitFlash * 5);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.9, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      // 血条 (精英以上)
      if (!e.boss && (e.elite || e.hp < e.maxHp) && e.maxHp > 60) {
        const w = Math.max(24, e.r * 2);
        ctx.save();
        ctx.translate(e.x, e.y - e.r - 10);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(-w / 2, 0, w, 4);
        ctx.fillStyle = e.elite ? '#FFD54F' : '#FF5252';
        ctx.fillRect(-w / 2, 0, w * Math.max(0, e.hp / e.maxHp), 4);
        ctx.restore();
      }
    }
  }

  drawPlayer(ctx, game) {
    const p = game.player;
    const s = game.computeStats();
    ctx.save();
    ctx.translate(p.x, p.y);
    // 静止增伤光环 (i人)
    if (p.staticBuff > 0) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = '#80D8FF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + Math.sin(game.time * 6) * 2, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // 无敌帧光圈
    if (p.iframe > 0.05) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.6, p.iframe);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // 护盾
    if (p.shield > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#82B1FF';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 20 + Math.sin(game.time * 4) * 1.5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // 多巴胺霓虹拖尾
    if (game.flags.neon) {
      ctx.save();
      ctx.globalAlpha = 0.55;
      const hue = (game.time * 220) % 360;
      ctx.fillStyle = `hsla(${hue},100%,60%,0.5)`;
      ctx.beginPath();
      ctx.ellipse(0, 8, 16, 12, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    const moving = Math.hypot(p.vx || 0, p.vy || 0) > 1;
    drawCharacter(ctx, game.character.sprite, game.time, moving);
    // 受击红闪
    if (p.hurtFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(0.6, p.hurtFlash * 3);
      ctx.fillStyle = '#FF5252';
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  drawWaves(ctx, game) {
    for (const w of game.waves) {
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = w.whip || w.dash ? 10 : 5;
      if (w.whip || w.dash) {
        const dir = w.whip?.dir ?? w.dash.dir;
        const len = w.whip?.len ?? w.r;
        const width = w.whip?.width ?? w.dash.width;
        ctx.translate(game.player.x, game.player.y);
        ctx.rotate(dir);
        ctx.globalAlpha = 0.5 + Math.min(0.5, w.t * 2);
        ctx.fillStyle = w.color;
        rr2(ctx, 0, -width / 2, len, width, width / 2.4);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.r, 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 0.25;
        ctx.lineWidth = 12;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawBullets(ctx, game) {
    for (const b of game.bullets) {
      ctx.save();
      ctx.translate(b.x, b.y);
      if (b.kind === 'boomerang') {
        ctx.rotate(Math.atan2(b.dy, b.dx) + game.time * 8);
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(10, 0);
        ctx.lineTo(0, 10);
        ctx.lineTo(-10, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (b.kind === 'danmu') {
        // 热路径: 不用 shadowBlur, 靠颜色亮度表现弹幕
        if (b.text) {
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = 'rgba(10,20,40,0.85)';
          ctx.strokeText(b.text, 0, 4);
          ctx.fillStyle = '#E1F5FE';
          ctx.fillText(b.text, 0, 4);
        } else {
          ctx.fillStyle = b.color;
          ctx.beginPath();
          ctx.arc(0, 0, b.size * 0.6, 0, TAU);
          ctx.fill();
        }
      } else if (b.kind === 'shard') {
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(4, 4);
        ctx.lineTo(-4, 4);
        ctx.closePath();
        ctx.fill();
      } else if (b.kind === 'beam') {
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 4;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-b.dx * 16, -b.dy * 16);
        ctx.stroke();
      } else {
        ctx.rotate(Math.atan2(b.dy, b.dx));
        ctx.font = `${b.size + 4}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const icon = b.kind === 'split' ? '🐶' : b.kind === 'homing' ? '🌶️' : '✨';
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(10,20,40,0.8)';
        ctx.strokeText(icon, 0, 0);
        ctx.fillStyle = b.color;
        ctx.fillText(icon, 0, 0);
        ctx.textBaseline = 'alphabetic';
      }
      ctx.restore();
    }
  }

  drawEnemyBullets(ctx, game) {
    for (const b of game.enemyBullets) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = '#FF5252';
      ctx.shadowColor = '#FF5252';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  drawParticles(ctx, game) {
    const q = this.quality;
    for (const particle of game.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, particle.life / particle.maxLife);
      ctx.fillStyle = particle.color;
      if (particle.shape === 'burst') {
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.life * 6);
        ctx.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size);
      } else {
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * q, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawFloaters(ctx, game) {
    for (const f of game.floaters) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.4));
      ctx.font = `bold ${f.size}px -apple-system, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(20,16,40,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
  }

  drawVignette(ctx, game) {
    const p = game.player;
    const s = game.computeStats();
    const hpFrac = p.hp / s.maxHp;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (hpFrac < 0.35) {
      const grad = ctx.createRadialGradient(this.width / 2, this.height / 2, this.height * 0.32, this.width / 2, this.height / 2, this.height * 0.72);
      grad.addColorStop(0, 'rgba(255,0,60,0)');
      grad.addColorStop(1, `rgba(255,0,60,${(0.35 - hpFrac) * 1.4})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
    }
    ctx.restore();
  }
}

function p_scroll(renderer, game, factor) {
  return (game.player.x * factor) ;
}

function rr2(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 敌人精灵参数 (与 content/enemies.js 保持一致即可)
import { ENEMIES } from '../content/enemies.js';
const ENEMY_SPRITE = Object.fromEntries(Object.entries(ENEMIES).map(([k, v]) => [k, v.sprite]));
const FALLBACK = { shape: 'blob', color: '#888', accent: '#CCC', eyes: 'spiral' };