import type { CelestialCategory, DimensionKey, Language, LocalizedText, Rarity, RecordKey } from '../types/celestial';

export function pickText(text: LocalizedText, lang: Language): string {
  return lang === 'zh' ? text.zh : text.en;
}

export const UI_STRINGS = {
  appTitle: { zh: '10²⁴ 分之一', en: 'One in 10²⁴' },
  appSubtitle: {
    zh: '从可观测宇宙的 10²⁴ 颗天体中，捕获属于你的那一颗',
    en: 'Draw one celestial body from the 10²⁴ worlds of the observable universe',
  },
  nav: {
    stage: { zh: '观测台', en: 'Stage' },
    market: { zh: '星域市场', en: 'Market' },
    collection: { zh: '天体图鉴', en: 'Binder' },
    hr: { zh: '赫罗图', en: 'H-R Map' },
    records: { zh: '宇宙之最', en: 'Records' },
  },
  level: { zh: '观测等级', en: 'Observatory Lv.' },
  packsOpened: { zh: '已观测', en: 'Observed' },
  packsUnit: { zh: '次', en: 'pulls' },
  singlePull: { zh: '单次观测', en: 'Observe ×1' },
  tenPull: { zh: '十连巡天', en: 'Survey ×10' },
  tearHint: { zh: '向右撕开封口，或点击直接开启', en: 'Drag right to tear foil seal, or click to open' },
  skipAnim: { zh: '跳过动画 / 展开星阵', en: 'Skip / Expand Grid' },
  nextCard: { zh: '下一张', en: 'Next Card' },
  nextPack: { zh: '下一包', en: 'Next Pack' },
  backToStage: { zh: '返回观测台', en: 'Back to Stage' },
  namingPackBtn: { zh: '私人命名包', en: 'Naming Pack' },
  oddsInfo: { zh: '概率与升级', en: 'Odds & Upgrades' },
  newBadge: { zh: '新发现', en: 'NEW' },
  recordBadge: { zh: '破纪录!', en: 'RECORD!' },
  realBadge: { zh: '真实天体', en: 'REAL' },
  sharedBadge: { zh: '观测共享', en: 'SHARED' },
  namingBadge: { zh: '专属命名', en: 'NAMED' },
  civilizationBadge: { zh: '文明火花', en: 'CIV SPARK' },
  survivalTitle: { zh: '人类空降生存测算', en: 'Human Drop-In Survival' },
  estSurvival: { zh: '预估存活', en: 'Est. Survival' },
  timeSliceTitle: { zh: '演化时间切片', en: 'Evolution Time Slice' },
  evolutionScrubber: { zh: '演化推演预览', en: 'Evolution Preview' },
  resetSlice: { zh: '还原观测切片', en: 'Reset Observed Slice' },
  scaleComparator: { zh: '尺度透视对比', en: 'Cosmic Scale Comparator' },
  anomaliesTitle: { zh: '物理奇观与词条', en: 'Anomalies & Traits' },
  radarHint: { zh: '点击任意维度查看全宇宙排名', en: 'Click any axis for cosmic rank' },
  shareCard: { zh: '分享天体', en: 'Share' },
  favorite: { zh: '收藏', en: 'Favorite' },
  close: { zh: '关闭', en: 'Close' },
  copyCode: { zh: '复制 25 位分享码', en: 'Copy 25-Char Share Code' },
  copied: { zh: '已复制！', en: 'Copied!' },
  downloadPng: { zh: '保存标本卡 PNG', en: 'Save Specimen PNG' },
  importCodePlaceholder: { zh: '输入 25 位分享码 (如 C7M4P-...)', en: 'Enter 25-char share code (e.g. C7M4P-...)' },
  importBtn: { zh: '导入观测', en: 'Import' },
  chestReady: { zh: '观测补给箱已就绪！点击领取', en: 'Supply Chest Ready! Click to Claim' },
  levelUpTitle: { zh: '望远镜升级！', en: 'Telescope Upgraded!' },
  levelUpSubtitle: { zh: '高稀有度天体发现概率永久提升', en: 'High-rarity discovery odds permanently improved' },
  marketSubtitle: { zh: '每 15 分钟自动切换巡天星域，完全免费领取', en: 'Free sector packs rotate every 15 minutes' },
  claimFree: { zh: '免费领取', en: 'Claim Free' },
  claimed: { zh: '已领取', en: 'Claimed' },
  lockedAtLevel: { zh: '级解锁', en: 'Lv. Unlock' },
  saveExport: { zh: '导出存档 JSON', en: 'Export Save JSON' },
  saveImport: { zh: '导入存档 JSON', en: 'Import Save JSON' },
  saveReset: { zh: '重置存档', en: 'Reset Save' },
} as const;

export const CATEGORY_LABELS: Record<CelestialCategory, LocalizedText> = {
  small_body: { zh: '小天体与彗星', en: 'Small Bodies & Comets' },
  terrestrial: { zh: '岩质与海洋行星', en: 'Terrestrial & Ocean Worlds' },
  gas_giant: { zh: '气态巨星与褐矮星', en: 'Gas Giants & Brown Dwarfs' },
  star: { zh: '恒星', en: 'Stars' },
  compact: { zh: '致密中子天体', en: 'Compact Neutron Stars' },
  black_hole: { zh: '黑洞', en: 'Black Holes' },
};

export const DIMENSION_LABELS: Record<DimensionKey, LocalizedText> = {
  mass: { zh: '体量', en: 'Scale' },
  energy: { zh: '能量', en: 'Energy' },
  extremity: { zh: '极端', en: 'Extremity' },
  complexity: { zh: '复杂', en: 'Complexity' },
  longevity: { zh: '寿命', en: 'Longevity' },
  prominence: { zh: '显眼', en: 'Prominence' },
};

export const RECORD_LABELS: Record<RecordKey, { title: LocalizedText; desc: LocalizedText }> = {
  maxMass: {
    title: { zh: '质量之巅', en: 'Heaviest Titan' },
    desc: { zh: '观测到的最大质量天体', en: 'Most massive celestial body observed' },
  },
  minRadius: {
    title: { zh: '微尘极限', en: 'Smallest Speck' },
    desc: { zh: '观测到的最小物理半径', en: 'Smallest physical radius observed' },
  },
  maxTemp: {
    title: { zh: '炽热炼炉', en: 'Hottest Furnace' },
    desc: { zh: '观测到的最高表面温度', en: 'Highest surface temperature observed' },
  },
  minTemp: {
    title: { zh: '绝对极寒', en: 'Deepest Freeze' },
    desc: { zh: '观测到的最低表面温度', en: 'Lowest surface temperature observed' },
  },
  maxDensity: {
    title: { zh: '极致坍缩', en: 'Densest Matter' },
    desc: { zh: '观测到的最高平均密度', en: 'Highest bulk density observed' },
  },
  fastestSpin: {
    title: { zh: '疾风陀螺', en: 'Fastest Spinner' },
    desc: { zh: '自转周期最短的天体', en: 'Shortest rotation period observed' },
  },
  highestEsi: {
    title: { zh: '第二家园', en: 'Second Earth' },
    desc: { zh: '最高类地相似指数 (ESI)', en: 'Highest Earth Similarity Index' },
  },
  farthestDistance: {
    title: { zh: '宇宙边缘', en: 'Farthest Horizon' },
    desc: { zh: '距离地球最遥远的观测目标', en: 'Farthest distance from Earth' },
  },
};

export const RARITY_COLORS: Record<
  Rarity,
  { hex: string; glow: string; bg: string; label: LocalizedText }
> = {
  N: {
    hex: '#cbd5e1',
    glow: 'rgba(203, 213, 225, 0.35)',
    bg: 'from-slate-600/30 to-slate-800/40',
    label: { zh: '普通', en: 'Common' },
  },
  R: {
    hex: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.45)',
    bg: 'from-sky-500/30 to-blue-700/40',
    label: { zh: '稀有', en: 'Rare' },
  },
  SR: {
    hex: '#c084fc',
    glow: 'rgba(192, 132, 252, 0.55)',
    bg: 'from-purple-500/35 to-fuchsia-700/45',
    label: { zh: '超稀有', en: 'Super Rare' },
  },
  SSR: {
    hex: '#fbbf24',
    glow: 'rgba(251, 191, 36, 0.65)',
    bg: 'from-amber-400/40 to-orange-600/50',
    label: { zh: '传说', en: 'Legendary' },
  },
  UR: {
    hex: '#f472b6',
    glow: 'rgba(244, 114, 182, 0.78)',
    bg: 'from-cyan-400/40 via-fuchsia-400/40 to-amber-300/45',
    label: { zh: '终极神话', en: 'Ultra Rare' },
  },
};

export function formatMass(massKg: number, massEarth: number, massSolar: number, lang: Language): string {
  if (massSolar >= 0.05) {
    if (massSolar >= 1e6) return `${(massSolar / 1e6).toFixed(2)}M M☉`;
    if (massSolar >= 1e3) return `${(massSolar / 1e3).toFixed(2)}k M☉`;
    return `${massSolar.toFixed(2)} M☉`;
  }
  if (massEarth >= 0.001) {
    return `${massEarth >= 100 ? massEarth.toFixed(0) : massEarth.toFixed(2)} M⊕`;
  }
  const exp = Math.floor(Math.log10(Math.max(1, massKg)));
  const mant = massKg / Math.pow(10, exp);
  return lang === 'zh' ? `${mant.toFixed(2)}×10^${exp} kg` : `${mant.toFixed(2)}e${exp} kg`;
}

export function formatRadius(radiusKm: number, lang: Language): string {
  const AU_KM = 149_597_870.7;
  const R_SUN = 696_340;
  if (radiusKm >= AU_KM * 0.5) {
    return `${(radiusKm / AU_KM).toFixed(2)} AU`;
  }
  if (radiusKm >= R_SUN * 0.4) {
    return `${(radiusKm / R_SUN).toFixed(2)} R☉`;
  }
  if (radiusKm >= 1000) {
    return `${Math.round(radiusKm).toLocaleString()} km`;
  }
  if (radiusKm >= 1) {
    return `${radiusKm.toFixed(2)} km`;
  }
  return lang === 'zh' ? `${Math.round(radiusKm * 1000)} 米` : `${Math.round(radiusKm * 1000)} m`;
}

export function formatTemp(tempK: number): string {
  if (tempK >= 1e6) return `${(tempK / 1e6).toFixed(2)} MK`;
  if (tempK >= 10000) return `${Math.round(tempK).toLocaleString()} K`;
  if (tempK >= 100) return `${Math.round(tempK)} K (${Math.round(tempK - 273.15)}°C)`;
  return `${tempK.toFixed(1)} K (${(tempK - 273.15).toFixed(1)}°C)`;
}

export function formatDistance(ly: number, lang: Language): string {
  if (ly === 0) return lang === 'zh' ? '0 光年 (家园)' : '0 ly (Home)';
  if (ly < 0.001) {
    const au = ly * 63241.077;
    if (au < 0.01) {
      return `${Math.round(au * 149_597_870.7).toLocaleString()} km`;
    }
    return `${au.toFixed(2)} AU`;
  }
  if (ly < 1000) return lang === 'zh' ? `${ly.toFixed(1)} 光年` : `${ly.toFixed(1)} ly`;
  if (ly < 1e6) return lang === 'zh' ? `${(ly / 1e3).toFixed(1)} 千光年` : `${(ly / 1e3).toFixed(1)} kly`;
  if (ly < 1e9) return lang === 'zh' ? `${(ly / 1e6).toFixed(2)} 百万光年` : `${(ly / 1e6).toFixed(2)} Mly`;
  return lang === 'zh' ? `${(ly / 1e9).toFixed(2)} 亿光年` : `${(ly / 1e9).toFixed(2)} Gly`;
}

export function formatTimeGyr(gyr: number, lang: Language): string {
  if (gyr >= 1000) {
    const exp = Math.floor(Math.log10(gyr));
    const mant = gyr / Math.pow(10, exp);
    return lang === 'zh' ? `${mant.toFixed(1)}×10^${exp + 9} 年` : `${mant.toFixed(1)}e${exp + 9} yr`;
  }
  if (gyr >= 1) return lang === 'zh' ? `${gyr.toFixed(2)} 亿年`.replace('亿年', '十亿年') : `${gyr.toFixed(2)} Gyr`;
  if (gyr >= 0.001) return lang === 'zh' ? `${(gyr * 1000).toFixed(1)} 百万年` : `${(gyr * 1000).toFixed(1)} Myr`;
  const yrs = gyr * 1e9;
  if (yrs >= 1000) return lang === 'zh' ? `${(yrs / 1000).toFixed(1)} 千年` : `${(yrs / 1000).toFixed(1)} kyr`;
  if (yrs >= 1) return lang === 'zh' ? `${Math.round(yrs)} 年` : `${Math.round(yrs)} yr`;
  return lang === 'zh' ? `${Math.max(1, Math.round(yrs * 365))} 天` : `${Math.max(1, Math.round(yrs * 365))} d`;
}

export function formatTimeGyrCN(gyr: number, lang: Language): string {
  if (lang === 'en') return formatTimeGyr(gyr, 'en');
  if (gyr >= 1000) {
    const exp = Math.floor(Math.log10(gyr));
    const mant = gyr / Math.pow(10, exp);
    return `${mant.toFixed(1)}×10^${exp + 9} 年`;
  }
  if (gyr >= 0.1) return `${(gyr * 10).toFixed(1)} 亿年`;
  if (gyr >= 0.001) return `${(gyr * 1000).toFixed(0)} 万年`.replace('万年', '百万年');
  const yrs = gyr * 1e9;
  if (yrs >= 10000) return `${(yrs / 10000).toFixed(1)} 万年`;
  if (yrs >= 1) return `${Math.round(yrs).toLocaleString()} 年`;
  return `${Math.max(1, Math.round(yrs * 365))} 天`;
}

export function formatCosmicRank(rank: number, lang: Language): string {
  if (rank <= 1.5) return lang === 'zh' ? '全宇宙第 1 名' : 'Rank #1 in Universe';
  if (rank < 10000) return lang === 'zh' ? `第 ${Math.round(rank).toLocaleString()} 名` : `#${Math.round(rank).toLocaleString()}`;
  const exp = Math.floor(Math.log10(rank));
  const mant = rank / Math.pow(10, exp);
  return lang === 'zh' ? `第 ${mant.toFixed(2)}×10^${exp} 名` : `#${mant.toFixed(2)}e${exp}`;
}

export function formatSpinPeriod(hours: number, lang: Language): string {
  if (hours < 1 / 3600) {
    return `${(hours * 3600 * 1000).toFixed(2)} ms`;
  }
  if (hours < 1 / 60) {
    return `${(hours * 3600).toFixed(2)} s`;
  }
  if (hours < 48) {
    return lang === 'zh' ? `${hours.toFixed(1)} 小时` : `${hours.toFixed(1)} hr`;
  }
  return lang === 'zh' ? `${(hours / 24).toFixed(1)} 天` : `${(hours / 24).toFixed(1)} d`;
}

export function formatDensity(densityGcm3: number): string {
  if (densityGcm3 >= 1e6) {
    const exp = Math.floor(Math.log10(densityGcm3));
    const mant = densityGcm3 / Math.pow(10, exp);
    return `${mant.toFixed(2)}×10^${exp} g/cm³`;
  }
  return `${densityGcm3.toFixed(2)} g/cm³`;
}
