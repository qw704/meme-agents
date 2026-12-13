// 武器 / 被动 / 进化库 (参考蛋壳特工队养成循环)。
// 每件武器用 stat(j) 给出该等级的数值, behavior 决定 engine/sim.js 的实现分支。

const stat = (j, base, per) => base + per * (j - 1);

export const WEAPONS = {
  sanlian: {
    name: '一键三连', emoji: '🔗', behavior: 'orbit', maxLevel: 8, evolveAt: 5,
    desc: '点赞·投币·收藏三星环绕护体',
    stat: (j) => ({ count: 2 + Math.floor(j / 2), radius: 62 + j * 6, damage: 13.5 + j * 4.8, speed: 2.6, cooldown: 0, area: 1 }),
  },
  danmu: {
    name: '弹幕幕布', emoji: '💬', behavior: 'spread', maxLevel: 8, evolveAt: 5,
    desc: '向前方扇形泼洒全屏弹幕',
    stat: (j) => ({ count: 3 + j, spread: 0.5 + j * 0.05, damage: 9 + j * 3.8, speed: 8.4 + j * 0.25, cooldown: 1.5 - j * 0.07, area: 1, pierce: 1 }),
  },
  xiayiciding: {
    name: '下次一定', emoji: '🪃', behavior: 'boomerang', maxLevel: 8, evolveAt: 5,
    desc: '回旋镖飞出去还会再回来, 鸽了但没完全鸽',
    stat: (j) => ({ count: 1 + Math.floor(j / 3), damage: 16 + j * 6.2, speed: 7.5, cooldown: 2.4 - j * 0.11, area: 1, pierce: 3 + j }),
  },
  qianfang: {
    name: '前方高能', emoji: '⚠️', behavior: 'telegraph', maxLevel: 8, evolveAt: 5,
    desc: '在敌群里标记高能, 延迟后一顿猛炸',
    stat: (j) => ({ count: 1 + Math.floor(j / 3), damage: 34 + j * 13, radius: 66 + j * 5, cooldown: 3.2 - j * 0.16, area: 1, delay: 0.85 }),
  },
  bengbu: {
    name: '绷不住了', emoji: '💥', behavior: 'aura', maxLevel: 8, evolveAt: 5,
    desc: '以自身为中心周期性爆开, 绷不住啦',
    stat: (j) => ({ damage: 8 + j * 3.4, radius: 74 + j * 6, cooldown: 2.6 - j * 0.13, area: 1, knock: 40 }),
  },
  zhacai: {
    name: '电子榨菜', emoji: '🌶️', behavior: 'homing', maxLevel: 8, evolveAt: 5,
    desc: '追踪型辣椒, 越辣越疼, 越吃越上瘾',
    stat: (j) => ({ count: 2 + Math.floor(j / 2), damage: 12 + j * 4.4, speed: 6.2, cooldown: 1.8 - j * 0.08, area: 1, pierce: 1, homing: 3.4 + j * 0.2 }),
  },
  leimu: {
    name: '泪目', emoji: '😢', behavior: 'heal', maxLevel: 8, evolveAt: 5,
    desc: '一边哭一边回血, 猛男落泪光线',
    stat: (j) => ({ damage: 6 + j * 2.6, heal: 1.6 + j * 0.7, radius: 92 + j * 7, cooldown: 3.4 - j * 0.16, area: 1 }),
  },
  zundu: {
    name: '尊嘟假嘟', emoji: '🐶', behavior: 'split', maxLevel: 8, evolveAt: 5,
    desc: '追踪弹, 命中后分裂出小狗头质问敌人',
    stat: (j) => ({ count: 2 + Math.floor(j / 3), damage: 13 + j * 4.6, speed: 6.6, cooldown: 2.1 - j * 0.1, area: 1, pierce: 2, split: 2 + Math.floor(j / 2) }),
  },
  liuxue: {
    name: '典藏·六学', emoji: '📖', behavior: 'orbit', maxLevel: 8, evolveAt: 5, variant: 'book',
    desc: '经典的圣书环绕, 句句都是名场面',
    stat: (j) => ({ count: 3 + Math.floor(j / 2), radius: 74 + j * 5, damage: 10 + j * 4.2, speed: -2.1, cooldown: 0, area: 1, knock: 25 }),
  },
  juanwang: {
    name: '卷王鞭', emoji: '🐴', behavior: 'whip', maxLevel: 8, evolveAt: 5,
    desc: '超长内卷鞭, 抽飞一路顺便带倒一片',
    stat: (j) => ({ damage: 26 + j * 9.4, range: 118 + j * 8, width: 34 + j * 3, cooldown: 2.2 - j * 0.11, area: 1, knock: 130 }),
  },
  awsl: {
    name: 'AWSL 尖叫波', emoji: '📢', behavior: 'wave', maxLevel: 8, evolveAt: 5,
    desc: '扩散的尖叫声波, 全场一起啊啊啊',
    stat: (j) => ({ damage: 20 + j * 7.6, radius: 128 + j * 9, cooldown: 3.1 - j * 0.15, area: 1 }),
  },
  xianyu: {
    name: '咸鱼突刺', emoji: '🐟', behavior: 'dash', maxLevel: 8, evolveAt: 5,
    desc: '化为一条咸鱼向前突刺, 摆烂式冲锋',
    stat: (j) => ({ damage: 17 + j * 6.2, range: 132 + j * 9, width: 40 + j * 3.4, cooldown: 2.8 - j * 0.14, area: 1 }),
  },
};

export const PASSIVES = {
  shousu: { name: '手速', emoji: '⚡', maxLevel: 5, desc: '所有武器冷却 -6%/级', per: { cooldown: 0.06 } },
  gan: { name: '肝', emoji: '🫀', maxLevel: 5, desc: '血量上限 +12/级, 回复 +0.2/级', per: { maxHp: 12, regen: 0.2 } },
  tishu: { name: '体术', emoji: '🏃', maxLevel: 5, desc: '移速 +5%/级', per: { speed: 0.05 } },
  fangyicheng: { name: '防沉迷', emoji: '🧘', maxLevel: 5, desc: '护甲 +1/级, 受击伤害 -4%/级', per: { armor: 1, takenDamage: -0.04 } },
  maoliang: { name: '猫粮', emoji: '🐟', maxLevel: 5, desc: '幸运 +12%/级, 掉落更肥', per: { luck: 0.12 } },
  danmuhushou: { name: '弹幕护体', emoji: '🛡️', maxLevel: 5, desc: '受击时反弹 12 点伤害/级', per: { reflect: 12 } },
  fuhuo: { name: '复活币', emoji: '💾', maxLevel: 5, desc: '每级获得 1 次复活 (最多 2 次)', per: { revive: 1 } },
  moyu: { name: '摸鱼', emoji: '🎣', maxLevel: 5, desc: '闪避 +5%/级', per: { dodge: 0.05 } },
  shujuxian: { name: '数据线', emoji: '🔌', maxLevel: 5, desc: '拾取范围 +18%/级', per: { pickup: 0.18 } },
  yinghe: { name: '硬核', emoji: '🎯', maxLevel: 5, desc: '暴击率 +4%/级', per: { crit: 0.04 } },
};

/// 进化配方: 武器满级 + 对应被动满足等级 → 进化形态。
export const EVOLUTIONS = {
  'sanlian-pro': { name: '一键三连 Pro', emoji: '🔗', weapon: 'sanlian', needsPassive: 'shousu', needsLevel: 2, desc: '三星环绕升级为点赞激光 + 投币自动追踪', damageScale: 2.1, extra: 'homing-beam' },
  'danmu-pro': { name: '全站弹幕', emoji: '💬', weapon: 'danmu', needsPassive: 'shousu', needsLevel: 2, desc: '弹幕数量翻倍并穿透, 全站一起发', damageScale: 2.2, extra: 'pierce8' },
  'xiayiciding-pro': { name: '鸽王之王', emoji: '🪃', weapon: 'xiayiciding', needsPassive: 'gan', needsLevel: 2, desc: '回旋镖分身三路, 下次一定一定', damageScale: 2.0, extra: 'boomerang3' },
  'qianfang-pro': { name: '持续高能', emoji: '⚠️', weapon: 'qianfang', needsPassive: 'danmuhushou', needsLevel: 1, desc: '高能标记变为连锁雷区', damageScale: 2.3, extra: 'chain' },
  'bengbu-pro': { name: '蚌埠住了', emoji: '💥', weapon: 'bengbu', needsPassive: 'fangyicheng', needsLevel: 2, desc: '光环附带击退与爆裂碎片', damageScale: 2.05, extra: 'shards' },
  'zhacai-pro': { name: '满汉全席', emoji: '🍲', weapon: 'zhacai', needsPassive: 'maoliang', needsLevel: 2, desc: '满汉全席齐飞, 全体追踪暴击辣椒', damageScale: 2.15, extra: 'crit-chili' },
  'leimu-pro': { name: '猛男落泪', emoji: '😭', weapon: 'leimu', needsPassive: 'gan', needsLevel: 2, desc: '泪目光线扩散为全场治愈之雨', damageScale: 2.0, extra: 'rain' },
  'zundu-pro': { name: '尊嘟假嘟·究极', emoji: '🐶', weapon: 'zundu', needsPassive: 'maoliang', needsLevel: 2, desc: '分裂弹×3, 每只小狗都会质问', damageScale: 2.1, extra: 'split6' },
  'liuxue-pro': { name: '六学·千古', emoji: '📖', weapon: 'liuxue', needsPassive: 'yinghe', needsLevel: 2, desc: '圣书阵列加护并概率暴击', damageScale: 2.1, extra: 'crit-book' },
  'juanwang-pro': { name: '卷王宝典', emoji: '🐴', weapon: 'juanwang', needsPassive: 'shousu', needsLevel: 2, desc: '鞭子延长并附带吸血', damageScale: 2.05, extra: 'lifesteal' },
  'awsl-pro': { name: '全场 AWSL', emoji: '📢', weapon: 'awsl', needsPassive: 'tishu', needsLevel: 2, desc: '尖叫波双向扩散并留存回响', damageScale: 2.2, extra: 'double-wave' },
  'xianyu-pro': { name: '咸鱼突刺·完全版', emoji: '🐟', weapon: 'xianyu', needsPassive: 'tishu', needsLevel: 2, desc: '咸鱼化为三条并行突击', damageScale: 2.0, extra: 'triple-dash' },
};

/// 升级卡池: 新武器 / 新被动 / 武器升级 / 被动升级 / 进化。
export function cardPool(player, rng) {
  const cards = [];
  const owned = new Set(player.weapons.map((w) => w.id));
  for (const [id, w] of Object.entries(WEAPONS)) {
    if (!owned.has(id)) cards.push({ kind: 'weapon', id, name: w.name, emoji: w.emoji, desc: w.desc, weight: 1 });
    else {
      const inst = player.weapons.find((x) => x.id === id);
      const evo = EVOLUTIONS[`${id}-pro`];
      if (inst.level < w.maxLevel && !inst.evolved) {
        cards.push({ kind: 'weaponLevel', id, name: `${w.name} Lv.${inst.level + 1}`, emoji: w.emoji, desc: w.desc, weight: inst.level >= w.evolveAt ? 1.4 : 1 });
      } else if (evo && !inst.evolved && (player.passives[evo.needsPassive] || 0) >= evo.needsLevel) {
        cards.push({ kind: 'evolve', id, evolution: `${id}-pro`, name: evo.name, emoji: evo.emoji, desc: evo.desc, weight: 4 });
      }
    }
  }
  const ownedP = new Set(Object.keys(player.passives).filter((k) => player.passives[k] > 0));
  for (const [id, p] of Object.entries(PASSIVES)) {
    if (!ownedP.has(id)) cards.push({ kind: 'passive', id, name: p.name, emoji: p.emoji, desc: p.desc, weight: 1 });
    else if (player.passives[id] < p.maxLevel) {
      cards.push({ kind: 'passiveLevel', id, name: `${p.name} Lv.${player.passives[id] + 1}`, emoji: p.emoji, desc: p.desc, weight: 1 });
    }
  }
  return cards;
}