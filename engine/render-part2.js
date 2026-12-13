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
  ctx.arcTo(x + w, y, x + w + y, w + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y + h, r);
  ctx.arcTo(x, y, x, y, r);
  ctx.closePath();
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.closePath();
}

// 敌人精灵参数 (与 content/enemies.js 保持一致即可)
import { ENEMIES } from '../content/enemies.js';
const ENEMY_SPRITE = Object.fromEntries(Object.entries(ENEMIES).map(([k, v]) => [k, v.sprite]));
const FALLBACK = { shape: 'blob', color: '#888', accent: '#CCC', eyes: 'spiral' };