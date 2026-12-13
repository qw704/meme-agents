// 程序化二次元精灵绘制: 所有角色/敌人/Boss 都由这套矢量画法现场画出来,
// 不依赖任何图片文件 (日后若配置了图像服务商生成的美术资源, 也可无缝替换)。
import { mulberry32 } from '../ai/nn.js';

const TAU = Math.PI * 2;

function outline(ctx, width = 2.4, color = 'rgba(30,25,45,0.85)') {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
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

/// 竖直渐变填充 (受光的上半 → 背光的下半), 立刻提升「精致感」的核心 helper
function fillV(ctx, path, y0, y1, top, bottom) {
  const grad = ctx.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fill(path);
}

function lighten(hex, amount = 0.35) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 255 * amount);
  const g = Math.min(255, ((n >> 8) & 255) + 255 * amount);
  const b = Math.min(255, (n & 255) + 255 * amount);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function darken(hex, amount = 0.25) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, ((n >> 16) & 255) * (1 - amount));
  const g = Math.max(0, ((n >> 8) & 255) * (1 - amount));
  const b = Math.max(0, (n & 255) * (1 - amount));
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

/// 软阴影
export function shadow(ctx, x, y, r) {
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.32, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/// 眼睛: 二次元高光大眼 (彩色虹膜 + 双高光)
function eyes(ctx, cx, cy, style, look = 0, iris = '#3FA9F5') {
  const dx = 6.6;
  const drawEye = (ex) => {
    // 眼白
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(ex, cy, 4.1, 5.2, 0, 0, TAU);
    ctx.fill();
    outline(ctx, 1.1, 'rgba(40,30,60,0.6)');
    if (style === 'glasses') {
      ctx.strokeStyle = 'rgba(40,30,60,0.9)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(ex, cy, 5.4, 6.4, 0, 0, TAU);
      ctx.stroke();
    }
    // 虹膜 (上亮下深的竖向渐变)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex + look, cy + 0.6, 2.5, 3.3, 0, 0, TAU);
    ctx.clip();
    const irisTop = lighten(iris, 0.15);
    const irisBottom = darken(iris, 0.4);
    const irisGrad = ctx.createLinearGradient(0, cy - 2.7, 0, cy + 3.9);
    irisGrad.addColorStop(0, irisTop);
    irisGrad.addColorStop(1, irisBottom);
    ctx.fillStyle = irisGrad;
    ctx.fillRect(ex + look - 2.5, cy - 2.7, 5, 6.6);
    ctx.restore();
    ctx.fillStyle = 'rgba(20,14,36,0.9)';
    ctx.beginPath();
    ctx.ellipse(ex + look, cy + 1.2, 1.3, 1.7, 0, 0, TAU);
    ctx.fill();
    // 双高光
    ctx.fillStyle = 'rgba(255,255,255,0.98)';
    ctx.beginPath();
    ctx.ellipse(ex + look - 0.9, cy - 1.3, 1.1, 1.5, -0.4, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(ex + look + 1.4, cy + 1.6, 0.7, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  drawEye(cx - dx);
  drawEye(cx + dx);
  if (style === 'glasses') {
    ctx.strokeStyle = 'rgba(40,30,60,0.9)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx - dx + 5.4, cy);
    ctx.lineTo(cx + dx - 5.4, cy);
    ctx.stroke();
  }
}

function blush(ctx, cx, cy, color = 'rgba(255,120,150,0.5)') {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx - 11, cy + 5, 3.4, 1.9, 0, 0, TAU);
  ctx.ellipse(cx + 11, cy + 5, 3.4, 1.9, 0, 0, TAU);
  ctx.fill();
}

/// 角色立绘 (战斗中 ~48px 高, 选界面用同一画法放大) —— 精致版: 渐变+高光+轮廓光
export function drawCharacter(ctx, sprite, t, moving) {
  const bob = Math.sin(t * 3.1) * (moving ? 1.8 : 0.7);
  const iris = sprite.iris || '#3FA9F5';
  ctx.save();
  shadow(ctx, 0, 20, 15);
  // 腿 (渐变)
  ctx.save();
  rr(ctx, -7, 16 + bob, 5.5, 8, 2.4);
  const legGrad = ctx.createLinearGradient(0, 16 + bob, 0, 24 + bob);
  legGrad.addColorStop(0, lighten(sprite.skin, 0.05));
  legGrad.addColorStop(1, darken(sprite.skin, 0.18));
  ctx.fillStyle = legGrad;
  ctx.fill();
  rr(ctx, 1.5, 16 + bob, 5.5, 8, 2.4);
  ctx.fill();
  outline(ctx, 1.6);
  ctx.restore();
  // 身体 (上亮下暗渐变 + 褶皱 + 轮廓光)
  ctx.save();
  rr(ctx, -11, -4 + bob, 22, 24, 7);
  const bodyGrad = ctx.createLinearGradient(0, -4 + bob, 0, 20 + bob);
  bodyGrad.addColorStop(0, lighten(sprite.body, 0.22));
  bodyGrad.addColorStop(0.55, sprite.body);
  bodyGrad.addColorStop(1, darken(sprite.body, 0.22));
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  // 布料褶皱
  ctx.strokeStyle = darken(sprite.body, 0.3);
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-5, -1 + bob);
  ctx.quadraticCurveTo(-3.4, 7 + bob, -5.4, 14 + bob);
  ctx.moveTo(5, -1 + bob);
  ctx.quadraticCurveTo(3.4, 7 + bob, 5.4, 14 + bob);
  ctx.stroke();
  // 轮廓光 (右上)
  ctx.strokeStyle = lighten(sprite.body, 0.4);
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-4.5, -2.6 + bob);
  ctx.quadraticCurveTo(-11, 3 + bob, -8.5, 14 + bob);
  ctx.stroke();
  ctx.restore();
  // 胸前装饰 (围巾/领结)
  ctx.fillStyle = sprite.accent;
  rr(ctx, -11, -2 + bob, 22, 5, 2.5);
  ctx.fill();
  outline(ctx, 1.2, 'rgba(30,25,45,0.5)');
  // 头 (渐变皮肤)
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -13 + bob, 14, 13.4, 0, 0, TAU);
  const skinGrad = ctx.createLinearGradient(0, -26 + bob, 0, 1 + bob);
  skinGrad.addColorStop(0, lighten(sprite.skin, 0.2));
  skinGrad.addColorStop(1, darken(sprite.skin, 0.12));
  ctx.fillStyle = skinGrad;
  ctx.fill();
  outline(ctx, 2.4);
  // 脸颊红润
  blush(ctx, 0, -11 + bob, 'rgba(255,120,150,0.55)');
  ctx.restore();
  // 头发 (渐变 + 高光发丝)
  ctx.save();
  ctx.fillStyle = sprite.hair;
  const hairGrad = ctx.createLinearGradient(0, -30 + bob, 0, -4 + bob);
  hairGrad.addColorStop(0, lighten(sprite.hair, 0.25));
  hairGrad.addColorStop(1, darken(sprite.hair, 0.2));
  ctx.fillStyle = hairGrad;
  if (sprite.hairStyle === 'twin') {
    ctx.beginPath();
    ctx.ellipse(-15, -8 + bob, 5.4, 10, 0.25, 0, TAU);
    ctx.ellipse(15, -8 + bob, 5.4, 10, -0.25, 0, TAU);
    ctx.fill();
    outline(ctx, 2);
    ctx.beginPath();
    ctx.ellipse(0, -20 + bob, 14.4, 10.5, 0, Math.PI, TAU);
    ctx.fill();
    outline(ctx, 2);
    // 发丝高光
    ctx.strokeStyle = lighten(sprite.hair, 0.45);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, -20 + bob, 10.5, Math.PI * 1.15, Math.PI * 1.75);
    ctx.stroke();
    // 双马尾根部发圈
    ctx.fillStyle = sprite.accent;
    ctx.beginPath();
    ctx.arc(-14.6, -12.5 + bob, 2.1, 0, TAU);
    ctx.arc(14.6, -12.5 + bob, 2.1, 0, TAU);
    ctx.fill();
  } else if (sprite.hairStyle === 'long') {
    ctx.beginPath();
    ctx.ellipse(0, -17 + bob, 16.4, 12.5, 0, Math.PI, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-13, -2 + bob, 4.4, 13, 0.1, 0, TAU);
    ctx.ellipse(13, -2 + bob, 4.4, 13, -0.1, 0, TAU);
    ctx.fill();
    outline(ctx, 2);
    ctx.strokeStyle = lighten(sprite.hair, 0.45);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, -17 + bob, 12.5, Math.PI * 1.12, Math.PI * 1.8);
    ctx.stroke();
    // 侧发垂落高光
    ctx.beginPath();
    ctx.moveTo(-11, -4 + bob);
    ctx.quadraticCurveTo(-12.6, 6 + bob, -10.6, 16 + bob);
    ctx.moveTo(11, -4 + bob);
    ctx.quadraticCurveTo(12.6, 6 + bob, 10.6, 16 + bob);
    ctx.stroke();
  } else if (sprite.hairStyle === 'hat') {
    rr(ctx, -16, -26 + bob, 32, 7, 3);
    ctx.fill();
    outline(ctx, 2);
    ctx.fillStyle = '#FF7043';
    rr(ctx, -10, -33 + bob, 20, 8, 3.4);
    ctx.fill();
    outline(ctx, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = 'bold 7px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('梗', 0, -27.6 + bob);
  } else {
    ctx.beginPath();
    ctx.ellipse(0, -19 + bob, 14.2, 10, 0, Math.PI, TAU);
    ctx.fill();
    outline(ctx, 2);
    ctx.strokeStyle = lighten(sprite.hair, 0.45);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, -19 + bob, 10, Math.PI * 1.12, Math.PI * 1.8);
    ctx.stroke();
  }
  ctx.restore();
  // 眼睛 + 嘴
  eyes(ctx, 0, -11 + bob, sprite.eyes || 'bright', Math.sin(t * 0.9) * 0.8, iris);
  ctx.strokeStyle = 'rgba(60,40,50,0.8)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, -6.4 + bob, 2.6, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  // 配件
  drawAccessory(ctx, sprite, t, bob);
  ctx.restore();
}

function drawAccessory(ctx, sprite, t, bob) {
  ctx.save();
  if (sprite.accessory === 'backpack') {
    ctx.fillStyle = '#FFD54F';
    ctx.beginPath();
    ctx.ellipse(0, 1 + bob, 13, 12, 0, 0, TAU);
    ctx.fill();
    outline(ctx, 2.4, '#E0A800');
    ctx.fillStyle = '#FFF8E1';
    rr(ctx, -5, -1 + bob, 10, 6, 2);
    ctx.fill();
  } else if (sprite.accessory === 'gauntlet') {
    ctx.fillStyle = '#546E7A';
    rr(ctx, 10, 6 + bob, 9, 13, 3);
    ctx.fill();
    outline(ctx, 2.2);
    ctx.fillStyle = '#FF5252';
    ctx.beginPath();
    ctx.arc(14.5, 8 + bob, 2.6, 0, TAU);
    ctx.fill();
  } else if (sprite.accessory === 'books') {
    for (let i = 0; i < 3; i++) {
      const a = t * 1.4 + i * 2.1;
      const bx = Math.cos(a) * 17;
      const by = -2 + bob + Math.sin(a) * 4;
      ctx.fillStyle = ['#7E57C2', '#4FC3F7', '#FFB300'][i];
      rr(ctx, bx - 4, by - 6, 8, 12, 1.6);
      ctx.fill();
      outline(ctx, 1.4);
    }
  } else if (sprite.accessory === 'clapper') {
    ctx.fillStyle = '#37474F';
    rr(ctx, -17, -8 + bob, 11, 14, 2);
    ctx.fill();
    outline(ctx, 2);
    ctx.fillStyle = '#FFF';
    for (let i = 0; i < 3; i++) {
      ctx.fillRect(-16 + i * 3.6, -7 + bob, 2.6, 12);
    }
    ctx.strokeStyle = '#FFF';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-16.4 + i * 3.6, -7 + bob);
      ctx.lineTo(-17.6 + i * 3.6, -10.4 + bob);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/// 统一光照: 用 source-atop 给已画的实体刷一层「上亮下暗 + 底部反光」
function shade(ctx, y0, y1, w = 34) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const grad = ctx.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, 'rgba(255,255,255,0.30)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.02)');
  grad.addColorStop(1, 'rgba(10,6,30,0.30)');
  ctx.fillStyle = grad;
  ctx.fillRect(-w, y0, w * 2, y1 - y0);
  ctx.restore();
}

/// 敌人绘制
export function drawEnemy(ctx, sprite, t, elite, bossScale = 1) {
  const s = sprite;
  ctx.save();
  shadow(ctx, 0, 22, 13);
  if (elite) {
    ctx.shadowColor = '#FFD54F';
    ctx.shadowBlur = 14;
  }
  if (s.crown) {
    ctx.fillStyle = '#FFD54F';
    ctx.beginPath();
    ctx.moveTo(-10, -18 * bossScale);
    ctx.lineTo(-6, -27 * bossScale);
    ctx.lineTo(-2, -20 * bossScale);
    ctx.lineTo(2, -27 * bossScale);
    ctx.lineTo(6, -20 * bossScale);
    ctx.lineTo(10, -18 * bossScale);
    ctx.closePath();
    ctx.fill();
    outline(ctx, 1.6, '#B8860B');
  }
  const wob = Math.sin(t * 4) * 0.06;
  if (s.shape === 'blob') {
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 13, 12 * (1 + wob), 0, 0, TAU);
    ctx.fill();
    outline(ctx, 2.4);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-4, -4, 4.4, 3.2, -0.5, 0, TAU);
    ctx.fill();
    // 触角
    ctx.strokeStyle = s.accent;
    ctx.lineWidth = 1.6;
    for (const dx of [-6, 6]) {
      ctx.beginPath();
      ctx.moveTo(dx, -11);
      ctx.lineTo(dx * 1.3, -19);
      ctx.stroke();
    }
  } else if (s.shape === 'bird') {
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.ellipse(0, 2, 11, 9, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -7, 8, 7, 0, 0, TAU);
    ctx.fill();
    outline(ctx, 2.2);
    // 嘴 (喇叭)
    ctx.fillStyle = '#455A64';
    ctx.beginPath();
    ctx.moveTo(6, -7);
    ctx.lineTo(20 + Math.sin(t * 12) * 3, -4);
    ctx.lineTo(20 + Math.sin(t * 12) * 3, -11);
    ctx.closePath();
    ctx.fill();
    outline(ctx, 1.6);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-8, -4, 2, 3, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2A2140';
    ctx.beginPath();
    ctx.arc(-8, -4, 1.1, 0, TAU);
    ctx.fill();
  } else if (s.shape === 'armadillo') {
    ctx.fillStyle = s.color;
    rr(ctx, -15, -10, 30, 20, 8);
    ctx.fill();
    outline(ctx, 2.6);
    ctx.strokeStyle = s.accent;
    ctx.lineWidth = 1.5;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5, -8);
      ctx.lineTo(i * 5, 8);
      ctx.stroke();
    }
    // 怒眉
    ctx.fillStyle = '#2A2140';
    ctx.beginPath();
    ctx.moveTo(-9, -6);
    ctx.lineTo(-2, -1);
    ctx.lineTo(-8, -2);
    ctx.moveTo(9, -6);
    ctx.lineTo(2, -1);
    ctx.lineTo(8, -2);
    ctx.fill();
  } else if (s.shape === 'jellyfish') {
    const pulse = 1 + Math.sin(t * 3) * 0.05;
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.ellipse(0, -4 * pulse, 15 * pulse, 12, 0, Math.PI, TAU);
    ctx.fill();
    outline(ctx, 2.4);
    ctx.strokeStyle = s.accent;
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 7, 7);
      ctx.quadraticCurveTo(i * 9 + Math.sin(t * 4 + i) * 4, 14, i * 7, 21);
      ctx.stroke();
    }
    for (const [ex, ey, r] of [[-6, -7, 2.4], [0, -9, 2.6], [6, -7, 2.4], [-3, -3, 1.6], [3, -3, 1.6]]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#2A2140';
      ctx.beginPath();
      ctx.arc(ex, ey, r * 0.5, 0, TAU);
      ctx.fill();
    }
  } else if (s.shape === 'drone') {
    ctx.rotate(Math.sin(t * 2) * 0.08);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU - Math.PI / 2;
      const px = Math.cos(a) * 13;
      const py = Math.sin(a) * 13;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    outline(ctx, 2.4);
    ctx.strokeStyle = s.accent;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(0, -21);
    ctx.stroke();
    // 单眼
    ctx.fillStyle = '#FF1744';
    ctx.beginPath();
    ctx.arc(0, -1, 5.4, 0, TAU);
    ctx.fill();
    outline(ctx, 1.6, '#7F0000');
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(-1.6, -2.6, 1.6, 0, TAU);
    ctx.fill();
  }
  // 统一光照
  shade(ctx, -26, 22, 22);
  ctx.restore();
}

/// Boss 绘制 (大头身比 + 装饰)
export function drawBoss(ctx, def, t) {
  const s = def.sprite;
  const scale = def === undefined ? 1 : 1;
  ctx.save();
  // 光环
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.strokeStyle = s.color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 46 + Math.sin(t * 2) * 3, 0, TAU);
  ctx.stroke();
  ctx.restore();
  shadow(ctx, 0, 46, 26);
  if (s.shape === 'monitor') {
    // 风纪委员: 制服 + 印章盾 +  clipboard 剑
    ctx.fillStyle = s.color;
    rr(ctx, -26, -14, 52, 60, 10);
    ctx.fill();
    outline(ctx, 3);
    ctx.fillStyle = s.accent;
    rr(ctx, -26, -14, 52, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#FFF';
    rr(ctx, -7, 6, 14, 10, 3);
    ctx.fill();
    outline(ctx, 1.8);
    // 头
    ctx.fillStyle = '#FFD9B3';
    ctx.beginPath();
    ctx.ellipse(0, -26, 18, 17, 0, 0, TAU);
    ctx.fill();
    outline(ctx, 2.6);
    eyes(ctx, 0, -28, 'angry');
    ctx.strokeStyle = 'rgba(60,40,50,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -21, 3, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
    // 印章盾
    ctx.fillStyle = s.trim;
    rr(ctx, 18, 6, 22, 26, 4);
    ctx.fill();
    outline(ctx, 2.4);
    ctx.fillStyle = '#FFF';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('批', 29, 23);
    //  clipboard 剑
    ctx.fillStyle = '#8D6E63';
    rr(ctx, -40, -34, 12, 20, 2);
    ctx.fill();
    outline(ctx, 2);
    ctx.fillStyle = '#ECEFF1';
    rr(ctx, -38, -52, 8, 20, 2);
    ctx.fill();
    outline(ctx, 2);
  } else {
    // 热榜之主: 屏幕王座 + 火焰王冠 + 弹幕披风
    ctx.fillStyle = s.trim;
    ctx.beginPath();
    ctx.moveTo(-40, 30);
    ctx.lineTo(-16, -34);
    ctx.lineTo(0, -6);
    ctx.lineTo(16, -34);
    ctx.lineTo(40, 30);
    ctx.closePath();
    ctx.fill();
    outline(ctx, 3);
    // 屏幕
    ctx.fillStyle = '#101828';
    for (let i = 0; i < 3; i++) {
      rr(ctx, -34 + i * 24, -20 + i * 4, 20, 14, 2);
      ctx.fill();
    }
    ctx.fillStyle = ['#4FC3F7', '#FFD54F', '#FF5252'][Math.floor(t * 2) % 3];
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('热', -24, -9);
    ctx.fillText('榜', 0, -3);
    ctx.fillText('TOP', 24, 3);
    // 头
    ctx.fillStyle = '#FFD9B3';
    ctx.beginPath();
    ctx.ellipse(0, -40, 19, 18, 0, 0, TAU);
    ctx.fill();
    outline(ctx, 2.8);
    eyes(ctx, 0, -42, 'bright');
    ctx.strokeStyle = 'rgba(60,40,50,0.85)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -33, 4.4, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // 王冠
    ctx.fillStyle = '#FFD54F';
    ctx.beginPath();
    ctx.moveTo(-16, -54);
    ctx.lineTo(-11, -68);
    ctx.lineTo(-5, -58);
    ctx.lineTo(0, -70);
    ctx.lineTo(5, -58);
    ctx.lineTo(11, -68);
    ctx.lineTo(16, -54);
    ctx.closePath();
    ctx.fill();
    outline(ctx, 2.2, '#B8860B');
  }
  shade(ctx, -80, 62, 52);
  ctx.restore();
}

/// 玩家武器环绕球
export function drawOrb(ctx, color, kind, t) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(kind === 'book' ? '📖' : '👍', 0, 0.5);
  ctx.textBaseline = 'alphabetic';
}

/// 生成一张稳定的装饰星座 (标题页背景)
export function starfield(count, seed) {
  const rng = mulberry32(seed);
  return Array.from({ length: count }, () => ({
    x: rng(), y: rng(), r: rng() * 1.6 + 0.4, speed: rng() * 0.6 + 0.2, phase: rng() * TAU,
  }));
}
