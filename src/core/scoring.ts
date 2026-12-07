import {
  DIMENSION_KEYS,
  type AnomalyTag,
  type BiosphereProfile,
  type CelestialCategory,
  type CelestialSubtypeId,
  type DimensionKey,
  type DimensionScore,
  type PhysicsData,
  type Rarity,
} from '../types/celestial';
import { SUBTYPE_MAP, tx } from '../data/taxonomy';
import { BIOCHEMISTRY_LABELS, SOLVENT_LABELS } from '../data/biosphere';
import { clamp, exp, ln, log10, pow10, significant } from './prng';

export interface ScoreContext {
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  anomalies?: readonly AnomalyTag[];
  biosphere?: BiosphereProfile;
  isFictional?: boolean;
  prominenceRank?: number;
  omitLongevityInScore?: boolean;
  peakPowerWatts?: number;
  shockPressureGPa?: number;
}
const UNIVERSE = 1e24;
const R_RANK = 1e20;
export function scoreToRarity(score: number): Rarity {
  return score >= 160 ? 'UR' : score >= 140 ? 'SSR' : score >= 120 ? 'SR' : score >= 100 ? 'R' : 'N';
}
/** Whole points for cards, grid tiles and exports, respecting the exact tier boundary. */
export function displayScore(score: number): number {
  const rounded = Math.round(score);
  return scoreToRarity(rounded) === scoreToRarity(score) ? rounded : rounded - 1;
}

export function floorAdjustedScore(raw: number, floor: number): number {
  if (!floor) return raw;
  // Extend the original under-floor progression until the natural score overtakes it.
  return Math.max(raw, floor + 4.9 * (raw / floor));
}

export function rankToScore(rank: number): number {
  if (rank >= UNIVERSE) return 0;
  const x = log10(clamp(rank, 1, UNIVERSE));
  if (rank <= R_RANK) return significant(100 + 10 * (20 - x));
  const fraction = clamp((24 - x) / 4);
  return Math.min(99.99999999999999, significant(100 * fraction * (0.65 + 0.35 * fraction)));
}

type Knot = readonly [number, number];
function interpolate(x: number, knots: readonly Knot[]): number {
  if (x <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) {
    const [b, y] = knots[i],
      [a, z] = knots[i - 1];
    if (x <= b) return z + ((y - z) * (x - a)) / (b - a);
  }
  return knots[knots.length - 1][1];
}
// Piecewise log survival functions of the game's reference population. The knots
// are model parameters, not measured counts or a table of card rarities.
const MASS: Knot[] = [
  [6, 24],
  [18, 23.8],
  [22, 23],
  [25, 22],
  [28, 21],
  [29.2, 20.8],
  [30.3, 16],
  [31.5, 15],
  [33, 11],
  [36, 9],
  [41, 2],
  [43, 0],
];
const LIGHT: Knot[] = [
  [-40, 24],
  [-16, 23.9],
  [-10, 23],
  [-5, 22.7],
  [-3, 22.2],
  [-1.3, 21],
  [0, 14.8],
  [4, 13],
  [6, 9],
  [12, 3],
  [16, 0],
];
const STABLE: Knot[] = [
  [-10, 24],
  [-2, 24],
  [-1, 23.8],
  [0, 22],
  [0.6, 19],
  [1, 14.6],
  [2, 13.5],
  [4, 12],
  [10, 6],
  [60, 0],
];
const MEASURE = (n: number) => n.toExponential(2);
const chemicalBase: Partial<Record<CelestialSubtypeId, number>> = {
  long_period_comet: 2,
  kuiper_object: 2,
  jovian_giant: 6,
  ringed_super_saturn: 7.5,
  hot_jupiter: 6,
  ice_giant: 5.5,
  carbonaceous_asteroid: 4,
  metallic_asteroid: 7.5,
  interstellar_visitor: 3,
  ice_moon: 11,
  sub_neptune: 4,
  ocean_world: 9,
  eyeball_planet: 8,
  temperate_terrestrial: 8,
  carbon_diamond_planet: 5,
  desert_planet: 4,
  lava_world: 2,
};
const anomalyStrength: Record<Rarity, number> = { N: 0.3, R: 1.8, SR: 5, SSR: 11, UR: 20 };
export function evaluateDimensions(p: PhysicsData, context: ScoreContext): Record<DimensionKey, DimensionScore> {
  const { category, subtype, anomalies = [] } = context;
  const has = (id: string) => anomalies.some((a) => a.id === id);
  const tagStrength = anomalies.reduce((n, a) => Math.max(n, anomalyStrength[a.rarity]), 0);
  const sizeMass = 4.18879020478639e12 * p.radiusKm ** 3; // mass of an equal-sized 1 g/cm³ sphere
  const scale = 0.9 * interpolate(log10(p.massKg), MASS) + 0.1 * interpolate(log10(sizeMass), MASS);
  const transient = context.peakPowerWatts ?? (has('impact_flash') ? p.massKg * 2e6 : 0);
  const power = Math.max(p.luminositySolar, transient / 3.828e26, 1e-40);
  const energy = interpolate(log10(power), LIGHT);
  const shock = context.shockPressureGPa ?? (has('impact_flash') ? 300 : 0);
  const extremes = Math.max(
    1.22 * log10(1 + p.densityGcm3 / 4),
    2.0 * log10(1 + p.magneticFieldTesla / 0.00001),
    9 * log10(1 + 36 / p.rotationPeriodHours),
    6.5 * log10(1 + p.surfaceGravityG),
    2.9 * log10(1 + 0.002 / p.densityGcm3),
    category === 'star' ? 15 * clamp(power / (32000 * p.massSolar)) : 0,
    5 * log10(1 + p.tidalGradientGPerM),
    8 * log10(1 + shock),
    has('void_core') ? 16 : 0,
    has('tidal_stream') ? 12 : 0,
    subtype === 'interstellar_visitor' ? 14 : 0,
  );
  const chemistry = chemicalBase[subtype] ?? (category === 'terrestrial' ? 2 : 0);
  const solvent = p.surfaceTempK >= 250 && p.surfaceTempK <= 335 && p.atmosphereAtm > 0.006 ? 2 : 0;
  const shield = clamp(p.magneticFieldTesla / 0.00003),
    pressure = p.atmosphereAtm > 0 ? clamp(1 - Math.abs(log10(p.atmosphereAtm)) / 2) : 0;
  const bio = context.biosphere;
  const isDyson = Boolean(bio?.hasLife && bio.solvent === 'stellar_megastructure');
  const isTranscendentPlanet = Boolean(
    context.prominenceRank === undefined && bio?.hasLife && bio.complexityLevel === 6 && !isDyson,
  );
  const bioComplexityBoost =
    context.prominenceRank === undefined && bio?.hasLife
      ? [0, 1.2, 2.6, 4.4, 6.4, 8.8, 16.5][bio.complexityLevel]
      : 0;
  const complexity =
    ['star', 'compact', 'black_hole'].includes(category) && !isDyson
      ? 24
      : isDyson
        ? clamp(5.5 - (bio?.dysonCoverage ?? 0.5) * 4.5, 0.4, 6.0)
        : isTranscendentPlanet
          ? clamp(1.4 - ((bio?.kardashev ?? 1.8) - 1.6) * 1.2, 0.25, 1.6)
          : Math.max(
              1 - p.esi,
              24 -
                clamp(
                  chemistry +
                    13 * p.esi +
                    solvent +
                    pressure +
                    shield +
                    bioComplexityBoost +
                    (anomalies.some((a) => a.isCivilization) ? 8 : 0),
                  0,
                  24,
                ),
            );
  // A luminous stellar binary remains fed for roughly its donor phase. Magnetars
  // lose their intense magnetic activity long before their remnant disappears.
  const stableGyr =
    subtype === 'stellar_black_hole' && power > 1
      ? Math.min(p.totalLifespanGyr, 0.01)
      : subtype === 'magnetar'
        ? Math.min(0.0001, p.totalLifespanGyr)
        : p.totalLifespanGyr;
  const stable = interpolate(log10(Math.max(1e-12, stableGyr)), STABLE);
  // Apparent flux, proximity, rarity of subtype and exceptional events define visibility.
  const flux = log10(Math.max(1e-40, power) / (1 + p.distanceLy * p.distanceLy));
  const dysonPromBoost = isDyson ? 7.5 : isTranscendentPlanet ? 11.5 : 0;
  const spatial = clamp(
    23.9 -
      0.18 * clamp(flux + 9, 0, 35) -
      0.13 * (24 - log10(SUBTYPE_MAP[subtype].baseCosmicAbundance)) -
      1.5 * clamp(-log10(Math.max(0.000001, p.distanceLy)), 0, 6) -
      tagStrength -
      dysonPromBoost,
    0,
    24,
  );
  const ranks: Record<DimensionKey, number> = {
    mass: pow10(scale),
    energy: pow10(isTranscendentPlanet ? Math.min(energy, 11.5) : energy),
    extremity: pow10(clamp(24 - Math.max(extremes, isTranscendentPlanet ? 13.5 : 0), 0, 24)),
    complexity: pow10(complexity),
    longevity: pow10(stable),
    prominence: context.prominenceRank ?? pow10(spatial),
  };
  const measures = {
    mass: tx(
      MEASURE(p.massKg) + ' 千克 · ' + MEASURE(p.radiusKm) + ' 公里',
      MEASURE(p.massKg) + ' kg · ' + MEASURE(p.radiusKm) + ' km',
    ),
    energy: tx(MEASURE(power) + ' 倍太阳光度（含瞬变）', MEASURE(power) + ' L☉ including transients'),
    extremity: tx(
      MEASURE(p.surfaceGravityG) + ' G · ' + MEASURE(p.magneticFieldTesla) + ' 特斯拉',
      MEASURE(p.surfaceGravityG) + ' g · ' + MEASURE(p.magneticFieldTesla) + ' T',
    ),
    complexity:
      bio && bio.hasLife
        ? tx(
            '类地指数 ' +
              p.esi.toFixed(3) +
              ' · ' +
              SOLVENT_LABELS[bio.solvent].name.zh +
              ' · ' +
              BIOCHEMISTRY_LABELS[bio.biochemistry].short.zh +
              ' (L' +
              bio.complexityLevel +
              ')',
            'ESI ' +
              p.esi.toFixed(3) +
              ' · ' +
              SOLVENT_LABELS[bio.solvent].name.en +
              ' · ' +
              BIOCHEMISTRY_LABELS[bio.biochemistry].short.en +
              ' (L' +
              bio.complexityLevel +
              ')',
          )
        : tx(
            '类地指数 ' + p.esi.toFixed(3) + ' · ' + p.atmosphereAtm.toPrecision(3) + ' 标准大气压',
            'ESI ' + p.esi.toFixed(3) + ' · ' + p.atmosphereAtm.toPrecision(3) + ' atm',
          ),
    longevity: tx(MEASURE(stableGyr) + ' 十亿年稳定期', MEASURE(stableGyr) + ' Gyr stable interval'),
    prominence: tx(
      context.prominenceRank !== undefined ? '星表历史知名度' : '视亮度与奇观显著度',
      context.prominenceRank !== undefined
        ? 'Catalog historical prominence'
        : 'Apparent flux and anomaly visibility',
    ),
  };
  const result = {} as Record<DimensionKey, DimensionScore>;
  for (const key of DIMENSION_KEYS) {
    const rank = significant(clamp(ranks[key], 1, UNIVERSE));
    const score = rankToScore(rank);
    result[key] = {
      key,
      rank,
      score,
      rarity: scoreToRarity(score),
      percentile: significant(100 * (1 - (rank - 1) / (UNIVERSE - 1))),
      measurement: measures[key],
    };
  }
  return result;
}
export function computeCelestialScore(physics: PhysicsData, context: ScoreContext) {
  const dimensions = evaluateDimensions(physics, context);
  const keys = DIMENSION_KEYS.filter((k) => k !== 'longevity' || !context.omitLongevityInScore);
  let combinedRank = significant(exp(keys.reduce((sum, k) => sum + ln(dimensions[k].rank), 0) / keys.length));
  let score = rankToScore(combinedRank);

  // Guaranteed rarity floors: fictional worlds start at SSR (140+), life-bearing worlds start at SR (120+).
  const floorScore = context.isFictional ? 140 : context.biosphere?.hasLife ? 120 : 0;
  const mappedScore = floorAdjustedScore(score, floorScore);
  if (mappedScore !== score) {
    combinedRank = significant(pow10(20 - (mappedScore - 100) / 10));
    score = rankToScore(combinedRank);
  }

  return { dimensions, combinedRank, score, rarity: scoreToRarity(score) };
}
