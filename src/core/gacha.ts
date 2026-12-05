import {
  RARITY_ORDER,
  type CelestialBody,
  type CelestialSubtypeId,
  type PackDefinition,
  type PackId,
  type Rarity,
} from '../types/celestial';
import { SUBTYPE_MAP, tx } from '../data/taxonomy';
import { createRng, exp, lerp, ln, pickWeighted, randInt, type RandomSource } from './prng';
import { generateBodyForTargetRarity } from './generator';

const deep: PackDefinition['accentGradient'] = ['#112841', '#205881', '#75c8e6'];
const gold: PackDefinition['accentGradient'] = ['#432d3a', '#9d6844', '#fbd88e'];
const green: PackDefinition['accentGradient'] = ['#173b42', '#22776e', '#a2dbaf'];
const violet: PackDefinition['accentGradient'] = ['#292242', '#574483', '#bea2f1'];
const extreme: CelestialSubtypeId[] = [
  'blue_giant_ob',
  'red_supergiant',
  'blue_supergiant',
  'white_dwarf',
  'neutron_star',
  'millisecond_pulsar',
  'magnetar',
  'xray_pulsar',
  'stellar_black_hole',
  'intermediate_black_hole',
  'supermassive_black_hole',
];
const habitable: CelestialSubtypeId[] = [
  'temperate_terrestrial',
  'ice_moon',
  'ocean_world',
  'eyeball_planet',
  'desert_planet',
];
function pack(
  id: PackId,
  level: number,
  subtype: CelestialSubtypeId,
  colors: PackDefinition['accentGradient'],
  name: [string, string],
  subtitle: [string, string],
  desc: [string, string],
  options: Partial<PackDefinition> = {},
): PackDefinition {
  return {
    id,
    name: tx(...name),
    subtitle: tx(...subtitle),
    description: tx(...desc),
    unlockLevel: level,
    cardCount: 1,
    allowTenPull: true,
    accentGradient: colors,
    foilTint: colors[2],
    previewCategory: SUBTYPE_MAP[subtype].category,
    previewSubtype: subtype,
    realChanceBoost: 1,
    ...options,
  };
}
const market = { isMarketOnly: true, cardCount: 3, allowTenPull: false };
export const PACK_CATALOG: Record<PackId, PackDefinition> = {
  deep_basic: pack(
    'deep_basic',
    1,
    'yellow_dwarf_g',
    deep,
    ['深空基础巡天包', 'Deep Sky Survey'],
    ['全天巡天', 'All-sky survey'],
    ['全波段巡天，涵盖全部 36 种亚型。', 'An all-sky survey covering all 36 subtypes.'],
  ),
  solar_nostalgia: pack(
    'solar_nostalgia',
    3,
    'jovian_giant',
    gold,
    ['真实星表典藏包', 'Real Cosmos Archive'],
    ['实测天体星表', 'Real Astronomy Catalog'],
    [
      '每张必出人类真实观测到的宇宙天体（太阳系行星卫星与系外名星全收录）。',
      'Every card is guaranteed to be a real observed celestial body from our Solar System and beyond.',
    ],
    { realOnly: true },
  ),
  deep_rare: pack(
    'deep_rare',
    5,
    'blue_giant_ob',
    violet,
    ['深空稀有包', 'Deep Rarities'],
    ['R 级起步', 'R and above'],
    ['滤去最常见的信号，每张卡至少为 R。', 'Common signals are filtered out. Every observation is at least R.'],
    { minRarity: 'R', guaranteedMinRarity: 'R' },
  ),
  goldilocks_habitable: pack(
    'goldilocks_habitable',
    10,
    'ocean_world',
    green,
    ['黄金宜居与奇异生命包', 'Exotic Biosphere Survey'],
    ['多元生命 · SR 起步', 'Exotic life · SR+'],
    [
      '每张卡必有活跃生物圈且 SR 级起步。探索水、甲烷、氨、CO₂、液氮与超临界海洋及云层生态，从 L1 微生物到 L6 超越级文明。',
      'Every card hosts an active biosphere, SR and above. Discover water, methane, ammonia, CO₂, nitrogen and supercritical seas or cloud ecosystems, from L1 microbes to L6 civilizations.',
    ],
    {
      allowedSubtypes: [
        ...habitable,
        'carbon_diamond_planet',
        'sub_neptune',
        'jovian_giant',
      ],
      minRarity: 'SR',
      guaranteedMinRarity: 'SR',
      civilizationBoost: 12,
      guaranteeLife: true,
      realChanceBoost: 1.25,
    },
  ),
  fictional_multiverse: pack(
    'fictional_multiverse', 12, 'temperate_terrestrial', ['#2d1444', '#862b7e', '#f5b0ff'],
    ['幻想星界典藏包', 'Fictional Multiverse'],
    ['跨次元星图 · SSR 起步', 'Sci-Fi & Mythic · SSR+'],
    [
      '每张必出虚构作品中的经典星球或天体（收录 120 个知名星界，如塔卫二、沙丘、三体、初代死星、04 号光环等），SSR 级起步。',
      'Every card reveals an iconic world from sci-fi, games, and anime (120 worlds including Talos-II, Arrakis, Trisolaris, Death Star I, Halo & more), SSR and above.',
    ],
    { minRarity: 'SSR', guaranteedMinRarity: 'SSR', fictionalOnly: true },
  ),
  compact_abyss: pack(
    'compact_abyss',
    15,
    'magnetar',
    violet,
    ['高能致密深渊包', 'Compact Abyss'],
    ['脉冲与视界', 'Pulses and horizons'],
    [
      '观测高质量恒星、白矮星、中子星与黑洞。',
      'Resolve massive stars, white dwarfs, neutron stars and black holes.',
    ],
    { allowedSubtypes: extreme, realChanceBoost: 1.5 },
  ),
  legendary_gravwave: pack(
    'legendary_gravwave',
    20,
    'supermassive_black_hole',
    gold,
    ['传奇引力波金包', 'Legendary GravWave'],
    ['SSR 级起步', 'SSR and above'],
    ['每个捕获的信号都达到 SSR 或 UR。', 'Every captured signal resolves to an SSR or UR observation.'],
    { minRarity: 'SSR', guaranteedMinRarity: 'SSR', realChanceBoost: 2 },
  ),
  market_orion: pack(
    'market_orion',
    1,
    'blue_supergiant',
    violet,
    ['猎户旋臂', 'Orion Arm'],
    ['恒星诞生地', 'Stellar nurseries'],
    ['追踪旋臂中的恒星与新生星云附近的岩质邻居。', 'Track arm stars and rocky neighbours near stellar nurseries.'],
    { ...market, allowedCategories: ['star', 'terrestrial'] },
  ),
  market_exoplanet: pack(
    'market_exoplanet',
    1,
    'hot_jupiter',
    green,
    ['系外凌星带', 'Transit Corridor'],
    ['行星剪影', 'Planet silhouettes'],
    ['从恒星光变中寻找岩质行星和气态巨星。', 'Look for terrestrial and giant planets in changing starlight.'],
    { ...market, allowedCategories: ['terrestrial', 'gas_giant'], realChanceBoost: 1.7 },
  ),
  market_remnant: pack(
    'market_remnant',
    1,
    'white_dwarf',
    violet,
    ['遗骸巡天区', 'Remnant Fields'],
    ['恒星晚年', 'Late stellar lives'],
    ['沿巨星到致密遗骸的演化路径巡天。', 'Follow late giants into the compact-remnant population.'],
    { ...market, allowedSubtypes: ['red_giant', ...extreme] },
  ),
  market_local_group: pack(
    'market_local_group',
    1,
    'red_dwarf_m',
    deep,
    ['本星系群', 'Local Group'],
    ['邻域光谱', 'Neighbourhood spectra'],
    [
      '巡查近邻星系里的恒星、岩质行星与小天体。',
      'Survey stars, planets and minor bodies in neighbouring galaxies.',
    ],
    { ...market, allowedCategories: ['star', 'terrestrial', 'small_body'], realChanceBoost: 2.5 },
  ),
  market_comet_swarm: pack(
    'market_comet_swarm',
    1,
    'long_period_comet',
    deep,
    ['彗星群过境', 'Comet Swarm'],
    ['冰尘与遗核', 'Ice, dust and exposed cores'],
    [
      '在小天体带分辨彗核、碎片和过境的星际来客。',
      'Resolve comet nuclei, fragments and interstellar visitors in a small-body stream.',
    ],
    { ...market, allowedCategories: ['small_body'] },
  ),
  market_ancient_giants: pack(
    'market_ancient_giants',
    1,
    'red_supergiant',
    gold,
    ['古老巨星区', 'Ancient Giants'],
    ['膨胀的光球', 'Swollen photospheres'],
    [
      '在巨星与超巨星的外层寻找对流、尘幕与最后的耀发。',
      'Search giant and supergiant envelopes for convection, dust veils and late flares.',
    ],
    { ...market, allowedSubtypes: ['red_giant', 'red_supergiant', 'blue_supergiant', 'blue_giant_ob'] },
  ),
};

type Weights = Record<Rarity, number>;
const FIRST: Weights = { N: 40000, R: 10000, SR: 400, SSR: 20, UR: 1 };
const HUNDRED: Weights = { N: 1000, R: 500, SR: 100, SSR: 10, UR: 1 };
const XP: Weights = { N: 1, R: 2, SR: 5, SSR: 10, UR: 25 };
export function getLevelWeights(level: number, packId: PackId = 'deep_basic'): Weights {
  const l = Math.max(1, Number.isNaN(level) ? 1 : level),
    late = 24;
  const t = l <= 100 ? (l - 1) / 99 : 1 + (late / 99) * (1 - exp(-(Math.min(l, 10000) - 100) / late));
  const floor = RARITY_ORDER.indexOf(PACK_CATALOG[packId].minRarity ?? 'N');
  const weights = { ...FIRST };
  RARITY_ORDER.forEach((r, i) => {
    weights[r] =
      i < floor ? 0 : l === 1 ? FIRST[r] : l === 100 ? HUNDRED[r] : exp(lerp(ln(FIRST[r]), ln(HUNDRED[r]), t));
  });
  return weights;
}
export function getLevelProbabilities(level: number, packId?: PackId): Weights {
  const w = getLevelWeights(level, packId),
    total = RARITY_ORDER.reduce((n, r) => n + w[r], 0);
  RARITY_ORDER.forEach((r) => {
    w[r] /= total;
  });
  return w;
}
export const getXpForRarity = (rarity: Rarity): number => XP[rarity];
export function getXpRequiredForLevel(level: number): number {
  const l = Math.max(1, Math.floor(level));
  return Math.round(10 * Math.sqrt(l) + 1.8 * (l - 1));
}
export interface PityState {
  sinceSR: number;
  sinceSSR: number;
  sinceUR: number;
}
export const INITIAL_PITY: Readonly<PityState> = { sinceSR: 0, sinceSSR: 0, sinceUR: 0 };
export const PITY_LIMITS: Readonly<PityState> = { sinceSR: 10, sinceSSR: 90, sinceUR: 360 };
export const rollWeightedRarity = (rng: RandomSource, weights: Weights): Rarity =>
  pickWeighted(rng, RARITY_ORDER, (r) => weights[r]);
function drawRarity(rng: RandomSource, base: Weights, pity: PityState): Rarity {
  if (pity.sinceUR >= PITY_LIMITS.sinceUR - 1) return 'UR';
  const w = { ...base };
  w.SR *= 1 + Math.max(0, pity.sinceSR - 5) * 0.8;
  w.SSR *= 1 + Math.max(0, pity.sinceSSR - 59) * 0.55;
  w.UR *= 1 + Math.max(0, pity.sinceUR - 239) * 0.4;
  if (pity.sinceSSR >= PITY_LIMITS.sinceSSR - 1) w.N = w.R = w.SR = 0;
  else if (pity.sinceSR >= PITY_LIMITS.sinceSR - 1) w.N = w.R = 0;
  return rollWeightedRarity(rng, w);
}
export function rollPack(
  packId: PackId,
  count: number,
  level: number,
  pityState: PityState,
  entropySeed?: number,
  access: 'level' | 'granted' = 'level',
): { bodies: CelestialBody[]; nextPity: PityState } {
  const pack = PACK_CATALOG[packId];
  if (!pack || (access === 'level' && level < pack.unlockLevel)) throw new RangeError('Pack is locked or unknown');
  if (!Number.isSafeInteger(count) || count < 0) throw new RangeError('Invalid pull count');
  const seed = entropySeed ?? crypto.getRandomValues(new Uint32Array(1))[0];
  const rng = createRng(seed, 0x87652, 0x6aca),
    weights = getLevelWeights(level, packId);
  const tally = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0);
  const nextPity = {
    sinceSR: tally(pityState.sinceSR),
    sinceSSR: tally(pityState.sinceSSR),
    sinceUR: tally(pityState.sinceUR),
  };
  const bodies: CelestialBody[] = [];
  for (let i = 0; i < count; i++) {
    const target = drawRarity(rng, weights, nextPity),
      index = RARITY_ORDER.indexOf(target);
    bodies.push(generateBodyForTargetRarity(target, pack, randInt(rng, 0, 0xffffffff)));
    nextPity.sinceSR = index >= 2 ? 0 : nextPity.sinceSR + 1;
    nextPity.sinceSSR = index >= 3 ? 0 : nextPity.sinceSSR + 1;
    nextPity.sinceUR = index >= 4 ? 0 : nextPity.sinceUR + 1;
  }
  return { bodies, nextPity };
}

const WINDOW_MS = 5 * 60 * 1000;
const sectors = Object.values(PACK_CATALOG).filter((p) => p.isMarketOnly);
const featuredRotation = [
  ['goldilocks_habitable', 2], ['solar_nostalgia', 1], ['deep_rare', 3],
  ['goldilocks_habitable', 2], ['fictional_multiverse', 1],
] as const;
export function getCurrentMarketSlot(nowMs = Date.now()) {
  if (!Number.isFinite(nowMs)) throw new RangeError('Invalid market timestamp');
  const slotIndex = Math.floor(nowMs / WINDOW_MS),
    rng = createRng(Math.floor(slotIndex / 0x100000000), slotIndex, 0x51ec);
  const start = ((slotIndex % 6) + 6) % 6;
  const packs = Array.from({ length: 5 }, (_, i) => ({
    ...sectors[(i + start) % sectors.length], cardCount: randInt(rng, 3, 5),
  }));
  const [featured, cardCount] = featuredRotation[((slotIndex % 5) + 5) % 5];
  packs.push({ ...PACK_CATALOG[featured], cardCount });
  return { slotKey: '5m#' + slotIndex, slotIndex, msUntilRefresh: (slotIndex + 1) * WINDOW_MS - nowMs, packs };
}
