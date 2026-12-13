// B 站热梗词库: 玩法词条 + 每日轮换 + 投稿词派生 + 命名语料。
// 全部本地内置 (离线可玩); 网络拉取只在 hotlist.js 里作为可选增强。

/// 今日热点: 以日期为种子的确定性抽取, 保证同一天所有玩家词条一致、跨天自动轮换。
export function dailyHotWords(date, count = 3) {
  const key = Math.floor(new Date(date).getTime() / 86400000);
  const pool = [...HOT_WORDS];
  const picked = [];
  let seed = key * 2654435761;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  while (picked.length < count && pool.length) {
    picked.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  }
  return picked;
}

/// 玩家投稿的陌生词: 无法识别的热梗, 用词自身特征哈希派生一个稳定的词条。
export function deriveEntry(word) {
  let h = 2166136261;
  for (let i = 0; i < word.length; i++) {
    h ^= word.codePointAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = (n) => Math.abs(h >> (n * 5)) % 10;
  const generic = GENERIC_FLAGS[rand(0) % GENERIC_FLAGS.length];
  return {
    word,
    icon: '🔥',
    name: `${word.slice(0, 6)}热梗`,
    desc: generic.desc,
    stats: generic.stats(),
    flags: generic.flags,
    custom: true,
  };
}

const GENERIC_FLAGS = [
  { desc: '全武器攻击力 +12%, 但拾取范围 -15%', stats: { atk: 0.12, pickup: -0.15 }, flags: {} },
  { desc: '击杀 5% 概率掉落回血包', stats: {}, flags: { dropHeal: 0.05 } },
  { desc: '子弹 15% 概率分裂, 但射速 -8%', stats: { cooldown: -0.08 }, flags: { bulletSplit: 0.15 } },
  { desc: '护甲 +2, 移速 -6%', stats: { armor: 2, speed: -0.06 }, flags: {} },
  { desc: '经验 +30%, 血量上限 -8%', stats: { exp: 0.3, maxHp: -0.08 }, flags: {} },
  { desc: '每 100 击杀掉落护盾, 幸运 +10%', stats: { luck: 0.1 }, flags: { dropShield: 0.01 } },
  { desc: '静止 2 秒后伤害 +40%', stats: {}, flags: { staticBuff: 1.4 } },
  { desc: '受伤后获得 2 秒无敌与 25% 增伤', stats: {}, flags: { guardian: 0.25 } },
  { desc: '低血量时敌人减速 30%', stats: {}, flags: { lowHpSlow: 0.7 } },
  { desc: '击杀叠伤, 受伤清零 (高风险高回报)', stats: {}, flags: { streak: 0.06 } },
];

/// 热梗词库: 2023–2026 B 站 / 中文互联网真实热梗的玩法化改编。
/// stats: 线性加成; flags: sim.js 里的特殊机制

export const HOT_WORDS = [
  { word: '电子榨菜', icon: '🌶️', name: '电子榨菜', desc: '击杀 5% 概率掉落回血包', stats: {}, flags: { dropHeal: 0.05 } },
  { word: '尊嘟假嘟', icon: '🐶', name: '尊嘟假嘟', desc: '子弹 18% 概率分裂成两颗', stats: {}, flags: { bulletSplit: 0.18 } },
  { word: '质疑理解成为', icon: '🧭', name: '质疑·理解·成为', desc: '连杀叠伤 +6%/层, 受伤清零', stats: {}, flags: { streak: 0.06 } },
  { word: '特种兵旅游', icon: '🎒', name: '特种兵旅游', desc: '移速 +18%, 受击伤害 +50%', stats: { speed: 0.18, takenDamage: 0.5 }, flags: {} },
  { word: '显眼包', icon: '🎈', name: '显眼包', desc: '敌人更爱抱团, 范围伤害全 +12%', stats: { area: 0.12 }, flags: { clump: 1 } },
  { word: 'i人e人', icon: '🔌', name: 'i 人 / e 人', desc: '静止 2 秒后伤害 +40%', stats: {}, flags: { staticBuff: 1.4 } },
  { word: '多巴胺配色', icon: '🌈', name: '多巴胺配色', desc: '全场霓虹拖尾, 幸运 +20%', stats: { luck: 0.2 }, flags: { neon: 1 } },
  { word: '命运的齿轮', icon: '⚙️', name: '命运的齿轮', desc: '每 45 秒随机强化一件武器', stats: {}, flags: { randomBuff: 1 } },
  { word: '纯爱战神', icon: '💗', name: '纯爱战神', desc: '受伤后 3 秒无敌并增伤 25%', stats: {}, flags: { guardian: 0.25 } },
  { word: '小镇做题家', icon: '📚', name: '小镇做题家', desc: '经验获取 +25%', stats: { exp: 0.25 }, flags: {} },
  { word: '鼠鼠我呀', icon: '🐭', name: '鼠鼠我呀', desc: '血量低于 30% 时敌人减速 30%', stats: {}, flags: { lowHpSlow: 0.7 } },
  { word: '打工人', icon: '🧱', name: '打工人', desc: '每 100 击杀掉落一个护盾', stats: {}, flags: { dropShield: 0.01 } },
  { word: '前方高能', icon: '⚠️', name: '前方高能', desc: '技能范围 +15%', stats: { area: 0.15 }, flags: {} },
  { word: '电子竞技', icon: '🎮', name: '电子竞技', desc: '攻击力 +18%, 反应要快', stats: { atk: 0.18 }, flags: {} },
  { word: 'AWSL', icon: '😍', name: 'AWSL', desc: '幸运 +25%, 掉落更肥', stats: { luck: 0.25 }, flags: {} },
  { word: '泪目', icon: '😢', name: '泪目', desc: '每秒回复 0.6 生命', stats: { regen: 0.6 }, flags: {} },
  { word: '手速仙人', icon: '⚡', name: '手速仙人', desc: '技能冷却 -12%', stats: { cooldown: -0.12 }, flags: {} },
  { word: '硬核玩家', icon: '🛡️', name: '硬核玩家', desc: '护甲 +2, 血量上限 +8%', stats: { armor: 2, maxHp: 0.08 }, flags: {} },
  { word: '猫猫注入', icon: '🐱', name: '猫猫注入', desc: '拾取范围 +35%', stats: { pickup: 0.35 }, flags: {} },
  { word: '我裂开了', icon: '🍳', name: '我裂开了', desc: '攻击 +10%, 血量上限 -10%', stats: { atk: 0.1, maxHp: -0.1 }, flags: {} },
  { word: '蚌埠住了', icon: '🦪', name: '蚌埠住了', desc: '攻击 +8%, 冷却 -5%', stats: { atk: 0.08, cooldown: -0.05 }, flags: {} },
  { word: '永远的神', icon: '🐐', name: '永远的神', desc: '攻击 +20%, 经验 -10%', stats: { atk: 0.2, exp: -0.1 }, flags: {} },
  { word: '精神股东', icon: '📈', name: '精神股东', desc: '每 60 秒释放一次全屏闪光伤害', stats: {}, flags: { screenFlash: 1 } },
  { word: '小丑竟是我自己', icon: '🤡', name: '小丑竟是我自己', desc: '血量上限 -12%, 暴击率 +25%', stats: { maxHp: -0.12, crit: 0.25 }, flags: {} },
  { word: '泰裤辣', icon: '🎺', name: '泰裤辣', desc: '音效更炸: 攻击 +12%, 范围 +8%', stats: { atk: 0.12, area: 0.08 }, flags: {} },
  { word: '乐子人', icon: '🎉', name: '乐子人', desc: '敌人 +15%, 掉落慷慨度 +30%', stats: {}, flags: { hotLively: 1 } },
  { word: '卷王', icon: '🐴', name: '卷王', desc: '每 30 击杀让所有武器冷却 -1 秒', stats: {}, flags: { killHaste: 0.03 } },
  { word: '摆烂', icon: '🛋️', name: '摆烂', desc: '移速 +20%, 攻击 -10%', stats: { speed: 0.2, atk: -0.1 }, flags: {} },
  { word: 'UP主认证', icon: '🔺', name: 'UP 主认证', desc: '开局获得一层护盾, 经验 +10%', stats: { exp: 0.1 }, flags: { startShield: 1 } },
  { word: '一键三连', icon: '🔗', name: '一键三连', desc: '每 12 秒自动触发一次连发爆发', stats: {}, flags: { burst: 1 } },
  { word: '抽象', icon: '🎨', name: '抽象', desc: '暴击 +12%, 幸运 +15%', stats: { crit: 0.12, luck: 0.15 }, flags: {} },
  { word: '干饭人', icon: '🍚', name: '干饭人', desc: '击杀掉落经验 +20%', stats: { exp: 0.2 }, flags: {} },
  { word: '嘴替', icon: '👄', name: '互联网嘴替', desc: '弹幕分裂 +10%, 射速 +8%', stats: { cooldown: -0.08 }, flags: { bulletSplit: 0.1 } },
  { word: '尊贵Sync', icon: '🫡', name: '尊贵的Sync', desc: '无敌帧延长 30%', stats: { iframe: 0.3 }, flags: {} },
  { word: '情绪稳定', icon: '🧘', name: '情绪稳定', desc: '受击伤害 -25%', stats: { takenDamage: -0.25 }, flags: {} },
  { word: '显丑', icon: '🪞', name: '显丑包', desc: '敌人更聚集, 但攻击 +15%', stats: { atk: 0.15 }, flags: { clump: 1 } },
];

/// 热词名后缀模板: memegen 训练语料的骨架。
const NAME_TEMPLATES = [
  '{term} · {suffix}',
  '{term} 之 {suffix}',
  '{suffix} · {term}',
  '{term} {suffix}',
  '「{term}」 · {suffix}',
  '「{term}」 {suffix}',
];
const SUFFIXES = ['尊享版', '完全版', '极', 'MAX', 'Pro', 'plus', '之神', '之王', 'pro max', '限定', '究极', 'plus版', '究极版', '全都要版', '青春版', '典藏版', '梦幻版', '完全体'];
const FLAVOR_TEMPLATES = [
  '{term} 是 {flavor} 的一种, 常用于 {scene}。',
  '{term} : 当你 {scene} 时, 请大喊 {term}。',
  '据说 {term} 的最早出处是 {scene}, 后来成为 {flavor} 的暗号。',
  '没有人知道 {term} 的真正含义, 但 {scene} 的人都懂。',
];
const FLAVORS = ['互联网黑话', '弹幕文化', '评论区文学', '赛博玄学', '电子布洛芬', '精神小零食', '赛博代糖', '抽象艺术', '赛博人参', '赛博非遗'];
const SCENES = ['深夜刷视频', '凌晨三点赶due', '地铁通勤', '早八课堂', '开黑连跪', '加班回家', '抢演唱会门票', '双十一凑单', '食堂排队', '考试周', '抽卡歪了', '周末躺平', '追更等更新', '蹲直播抢福袋'];

/// 生成 memegen 的训练语料: 名词短语 + 梗百科风味句。
export function buildCorpus(extraTerms = []) {
  const terms = [...HOT_WORDS.map((h) => h.word), ...extraTerms, '一键三连', '下次一定', '前方高能', '绷不住了', '弹幕护体', '复活币', '泪目', '卷王鞭', '咸鱼', '课代表', '肝帝', '乐子人'];
  const lines = [];
  for (const term of terms) {
    for (const tpl of NAME_TEMPLATES) {
      for (const suffix of SUFFIXES) lines.push(tpl.replace('{term}', term).replace('{suffix}', suffix));
    }
  }
  for (const term of terms.slice(0, 28)) {
    for (const tpl of FLAVOR_TEMPLATES) {
      const flavor = FLAVORS[lines.length % FLAVORS.length];
      const scene = SCENES[lines.length % SCENES.length];
      lines.push(tpl.replace('{term}', term).replace('{flavor}', flavor).replace('{scene}', scene));
    }
  }
  return lines;
}

/// 贡献词汇表: memegen 在词层面采样, 需要稳定词表。
export function corpusVocab() {
  const words = new Set();
  for (const line of buildCorpus()) for (const w of line.split(' ')) words.add(w);
  words.add('<stop>');
  return [...words];
}