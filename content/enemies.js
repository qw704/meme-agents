// 敌人与 Boss 定义: 数值随游戏分钟数线性成长, sprite 字段交给 engine/sprites.js 绘制。

const scale = (m) => 1 + m * 0.145; // 每分钟 +14.5%

export const ENEMIES = {
  water: {
    name: '水军小号', emoji: '💧', kind: 'swarm',
    hp: 10, speed: 2.05, damage: 8, xp: 1, radius: 14, count: 1, color: '#4FA3F7',
    sprite: { shape: 'blob', color: '#4FA3F7', accent: '#BBDEFB', eyes: 'spiral', antenna: true },
  },
  repeat: {
    name: '复读机', emoji: '📣', kind: 'runner',
    hp: 16, speed: 3.15, damage: 10, xp: 1, radius: 15, count: 1, color: '#FF9E42',
    sprite: { shape: 'bird', color: '#FF9E42', accent: '#FFE0B2', eyes: 'megaphone' },
  },
  troll: {
    name: '硬核杠精', emoji: '🧱', kind: 'tank',
    hp: 78, speed: 1.5, damage: 16, xp: 3, radius: 22, count: 1, color: '#9AA7B4',
    sprite: { shape: 'armadillo', color: '#8C9BAA', accent: '#CFD8DC', eyes: 'angry' },
  },
  marketing: {
    name: '营销号', emoji: '🎈', kind: 'spawner',
    hp: 58, speed: 1.65, damage: 12, xp: 3, radius: 20, count: 1, color: '#B388FF',
    sprite: { shape: 'jellyfish', color: '#B388FF', accent: '#E1BEE7', eyes: 'multi' },
  },
  bot: {
    name: '全网围观', emoji: '👀', kind: 'ranged',
    hp: 30, speed: 1.4, damage: 12, xp: 2, radius: 16, count: 1, color: '#90CAF9',
    // OpenGameArt CC0 素材: eyeball cluster (Technopeasant / snoblin)
    sprite: { image: './art/stare.png', color: '#90CAF9', accent: '#E3F2FD', eyes: 'single' },
  },
  elite: {
    name: '热榜精英', emoji: '💠', kind: 'elite',
    hp: 220, speed: 2.0, damage: 22, xp: 8, radius: 27, count: 1, color: '#FFD54F',
    sprite: { shape: 'blob', color: '#FFD54F', accent: '#FFF8E1', eyes: 'star', crown: true },
  },
};

export const BOSSES = {
  janitor: {
    name: '锁评·风纪委员', emoji: '🧹', hp: 2200, speed: 1.9, damage: 22, radius: 46, xp: 60, color: '#4FC3F7',
    sprite: { shape: 'monitor', color: '#4FC3F7', accent: '#E3F2FD', trim: '#1565C0' },
    attacks: { ring: 3.4, adds: 6.5, sweep: 5.2 },
  },
  hotking: {
    name: '热榜之主', emoji: '👑', hp: 4600, speed: 2.15, damage: 28, radius: 58, xp: 200, color: '#FF7043',
    sprite: { shape: 'throne', color: '#FF7043', accent: '#FFE0B2', trim: '#BF360C' },
    attacks: { ring: 2.4, adds: 5.0, sweep: 4.2 },
  },
};

/// 按分钟数给出该敌种的成长数值 (速度单位: 像素/秒)。
export function enemyStats(type, minute) {
  const base = ENEMIES[type];
  const m = scale(minute);
  return {
    // 血量 = 基础 × 成长² × 随时间线性补强: 8 分钟时水军约 90, 不会一刀秒但也不能无视
    hp: base.hp * m * m * (0.9 + minute * 0.09),
    speed: Math.min(base.speed * 60 * (1 + minute * 0.012), base.speed * 90),
    damage: base.damage * (1 + minute * 0.085),
    xp: base.xp,
    radius: base.radius,
    color: base.color,
  };
}