import type {
  AnomalyTag,
  BiosphereProfile,
  CelestialBody,
  CelestialCategory,
  CelestialSubtypeId,
  NightGlowMode,
  PackDefinition,
  PhysicsData,
  PlanetBiomeStyle,
  Rarity,
  TimeSliceInfo,
  VisualParams,
  SolventType,
  OrbitalDetail,
} from '../types/celestial';
import { RARITY_ORDER } from '../types/celestial';
import { CIVILIZATION_SPARKS, PHYSICAL_ANOMALIES, type AnomalyDefinition } from '../data/anomalies';
import { REAL_CATALOG, REAL_CATALOG_MAP, type RealCatalogEntry } from '../data/realCatalog';
import { FICTIONAL_CATALOG, FICTIONAL_CATALOG_MAP } from '../data/fictionalCatalog';
import { SOLVENT_LABELS } from '../data/biosphere';
import { generateEnvironment, inferCandidateSolvent, STERILE_BIOSPHERE } from './biosphere';
import { resolveSurfaceHabitat, supportsMagmaSea } from './surfacePhase';
import {
  generateAtmosphereDetail,
  generateCompanionSystem,
  generateOceanDetail,
  generateOrbitalDetail,
  constrainMoons,
  escapeSpeedKmS,
  minimumSpinHours,
  type OrbitReference,
  REAL_SOLAR_TEXTURES,
  selectRingGeometry,
} from './planetaryData';
import {
  EARTH_MASS,
  SOLAR_MASS,
  SOLAR_RADIUS_KM,
  SUBTYPES,
  SUBTYPE_MAP,
  tx,
  type SubtypeDefinition,
} from '../data/taxonomy';
import {
  clamp,
  createRng,
  exp,
  hashStringToSeed64,
  idHex,
  lerp,
  ln,
  log10,
  pickOne,
  pickWeighted,
  pow10,
  randFloat,
  randInt,
  randLogRange,
  randRange,
  seedInteger,
  significant,
  type RandomSource,
} from './prng';
import { computeCelestialScore } from './scoring';
import { calculateSurvival } from './survival';
import { generateProceduralIdentityName } from './naming';
import type { BodyIdentity } from './shareCode';

const thermal = (r: number, t: number) => (r / SOLAR_RADIUS_KM) ** 2 * (t / 5772) ** 4;
const volumeFactor = (4e12 * Math.PI) / 3;
const radiusFor = (mass: number, rho: number) => exp(ln(mass / (volumeFactor * rho)) / 3);
type PrimaryPhysics = Pick<
  PhysicsData,
  | 'massKg'
  | 'radiusKm'
  | 'surfaceTempK'
  | 'luminositySolar'
  | 'rotationPeriodHours'
  | 'magneticFieldTesla'
  | 'atmosphereAtm'
  | 'esi'
  | 'distanceLy'
  | 'ageGyr'
  | 'totalLifespanGyr'
  | 'spectralClass'
  | 'hasSolidSurface'
>;

function physicalState(base: PrimaryPhysics, category: CelestialCategory, realId?: number): PhysicsData {
  const massKg = significant(base.massKg),
    radiusKm = significant(base.radiusKm),
    surfaceTempK = significant(base.surfaceTempK);
  const g = (6.6743e-11 * massKg) / ((radiusKm * 1000) ** 2 * 9.80665);
  const stellar = category === 'star' || category === 'compact' || category === 'black_hole';
  const dose = stellar
    ? 1e3 + base.magneticFieldTesla * 1e4 + surfaceTempK * 0.04
    : realId === 15
      ? 0.225
      : 0.00012 / (1 + 12 * base.atmosphereAtm + 2e4 * base.magneticFieldTesla);
  const totalLifespanGyr = significant(base.totalLifespanGyr),
    ageGyr = significant(clamp(base.ageGyr, 0, totalLifespanGyr));
  return {
    massKg,
    massEarth: significant(massKg / EARTH_MASS),
    massSolar: significant(massKg / SOLAR_MASS),
    radiusKm,
    surfaceTempK,
    luminositySolar: significant(base.luminositySolar),
    densityGcm3: significant(massKg / (volumeFactor * radiusKm ** 3)),
    surfaceGravityG: significant(g),
    rotationPeriodHours: significant(base.rotationPeriodHours),
    magneticFieldTesla: significant(base.magneticFieldTesla),
    atmosphereAtm: significant(base.atmosphereAtm),
    esi: significant(clamp(base.esi)),
    distanceLy: significant(base.distanceLy),
    ageGyr,
    totalLifespanGyr,
    remainingLifeGyr: significant(Math.max(0, base.totalLifespanGyr - base.ageGyr)),
    lifeProgress: significant(clamp(base.ageGyr / base.totalLifespanGyr)),
    ...(base.spectralClass ? { spectralClass: base.spectralClass } : {}),
    hasSolidSurface: base.hasSolidSurface,
    radiationSvPerHr: significant(
      realId === 1
        ? (2.7e-7 * (1 + 12 + 2e4 * 0.000031)) / (1 + 12 * base.atmosphereAtm + 2e4 * base.magneticFieldTesla)
        : dose,
    ),
    tidalGradientGPerM: significant((2 * g) / (radiusKm * 1000)),
  };
}

// Each low-byte interval is an addressable subtype stratum. Flattened abundance
// models a survey biased toward detectable objects; even the rarest gets a slot.
const strata: SubtypeDefinition[] = [...SUBTYPES];
const surveyWeight = (d: SubtypeDefinition) => pow10(0.12 * (log10(d.baseCosmicAbundance) - 20));
const weights = SUBTYPES.map(surveyWeight);
const weightSum = weights.reduce((a, b) => a + b, 0);
let cumulative = 0;
for (let i = 0; i < SUBTYPES.length; i++) {
  cumulative += weights[i];
  const end = SUBTYPES.length + Math.round(((256 - SUBTYPES.length) * cumulative) / weightSum);
  while (strata.length < end) strata.push(SUBTYPES[i]);
}
const addresses = new Map(SUBTYPES.map((d) => [d.id, strata.flatMap((value, i) => (value === d ? [i] : []))]));
const starSpectral = (t: number, lumClass: string) => {
  const bands: [number, number, string][] = [
    [30000, 60000, 'O'],
    [10000, 30000, 'B'],
    [7500, 10000, 'A'],
    [6000, 7500, 'F'],
    [5200, 6000, 'G'],
    [3700, 5200, 'K'],
    [2200, 3700, 'M'],
  ];
  const [low, high, type] = bands.find(([lo]) => t >= lo) ?? bands[bands.length - 1];
  return type + Math.floor(clamp((high - t) / (high - low), 0, 0.999) * 10) + ' ' + lumClass;
};

function sampleReference(d: SubtypeDefinition, rng: RandomSource): PrimaryPhysics {
  const u = rng(),
    isStar = d.category === 'star',
    isHole = d.category === 'black_hole';
  let massKg = randLogRange(rng, ...d.massKgRange),
    radiusKm: number;
  if (isHole) {
    radiusKm = (2.95325 * massKg) / SOLAR_MASS;
  } else {
    const rho = randLogRange(rng, ...d.densityRange);
    const low = Math.max(d.radiusKmRange[0], radiusFor(d.massKgRange[0], rho));
    const high = Math.min(d.radiusKmRange[1], radiusFor(d.massKgRange[1], rho));
    const fraction = isStar ? clamp(0.8 * u + 0.2 * rng()) : rng();
    radiusKm = exp(lerp(ln(low), ln(Math.max(low, high)), fraction));
    massKg = clamp(volumeFactor * rho * radiusKm ** 3, ...d.massKgRange);
  }
  const fraction = isStar ? clamp(0.85 * u + 0.15 * rng()) : rng();
  const surfaceTempK = exp(lerp(ln(d.tempKRange[0]), ln(d.tempKRange[1]), fraction));
  const temperatureFit = clamp(1 - Math.abs(surfaceTempK - 287) / 320);
  const esi = lerp(d.esiRange[0], d.esiRange[1], 0.62 * temperatureFit + 0.38 * rng());
  const luminositySolar = isHole
    ? (massKg / SOLAR_MASS) * 32000 * randLogRange(rng, 1e-11, 0.8)
    : thermal(radiusKm, surfaceTempK);
  let spectralClass: string | undefined;
  if (d.id === 'white_dwarf') spectralClass = pickOne(rng, d.spectralClasses!);
  else if (isStar)
    spectralClass = starSpectral(
      surfaceTempK,
      d.id.includes('supergiant') ? 'Ia' : d.id.includes('giant') ? 'III' : 'V',
    );
  const totalLifespanGyr = isHole ? 2e58 * (massKg / SOLAR_MASS) ** 3 : randLogRange(rng, ...d.lifespanGyrRange);
  return {
    massKg,
    radiusKm,
    surfaceTempK,
    luminositySolar,
    esi,
    rotationPeriodHours: isHole ? (0.000455 * massKg) / SOLAR_MASS / 3600 : randLogRange(rng, ...d.spinHoursRange),
    magneticFieldTesla: randLogRange(rng, ...d.magneticTeslaRange),
    atmosphereAtm: randLogRange(rng, ...d.atmRange),
    distanceLy: randLogRange(rng, ...d.distanceLyRange),
    ageGyr: 0,
    totalLifespanGyr,
    spectralClass,
    hasSolidSurface: d.hasSolidSurface,
  };
}

function proceduralReference(d: SubtypeDefinition, hi: number, lo: number): PrimaryPhysics {
  const base = sampleReference(d, createRng((hi & 0xfff000ff) >>> 0, lo, 0xface));
  // Twelve address bits resolve neighbours within a structural survey field.
  // They retain independent photometry, spin, distance, names and shader seeds.
  const detail = createRng(hi, lo, 0x5eed);
  base.distanceLy = clamp(base.distanceLy * randRange(detail, 0.97, 1.03), ...d.distanceLyRange);
  if (d.category !== 'black_hole') {
    base.surfaceTempK = clamp(base.surfaceTempK * randRange(detail, 0.99, 1.01), ...d.tempKRange);
    base.rotationPeriodHours = clamp(
      base.rotationPeriodHours * randRange(detail, 0.98, 1.02),
      ...d.spinHoursRange,
    );
    base.luminositySolar = thermal(base.radiusKm, base.surfaceTempK);
  }
  return base;
}

function modifiers(d: SubtypeDefinition, progress: number) {
  const n = clamp(progress) * 15,
    left = Math.floor(n),
    f = n - left;
  const a = d.timeSlices[left],
    b = d.timeSlices[Math.min(left + 1, 15)];
  return {
    tempMultiplier: lerp(a.tempMultiplier, b.tempMultiplier, f),
    radiusMultiplier: lerp(a.radiusMultiplier, b.radiusMultiplier, f),
    luminosityMultiplier: lerp(a.luminosityMultiplier, b.luminosityMultiplier, f),
  };
}
type Modifiers = Pick<TimeSliceInfo, 'tempMultiplier' | 'radiusMultiplier' | 'luminosityMultiplier'>;
const unity: Modifiers = { tempMultiplier: 1, radiusMultiplier: 1, luminosityMultiplier: 1 };
const orbitTrackBounds = new Map(SUBTYPES.map(d => [d.id, {
  cold: Math.min(1, ...d.timeSlices.map(stage => stage.tempMultiplier)),
  radius: Math.max(...d.timeSlices.map(stage => stage.radiusMultiplier)),
}]));
const dwarfTemperatures: Partial<Record<CelestialSubtypeId, readonly [number, number]>> = {
  red_dwarf_m: [2200, 3700], orange_dwarf_k: [3700, 5200], yellow_dwarf_g: [5200, 6000], white_main_seq_af: [6000, 10000],
};

function evolve(
  base: PrimaryPhysics,
  d: SubtypeDefinition,
  to: Modifiers,
  from: Modifiers,
  ageGyr: number,
  realId?: number,
  mainSequence = false,
) {
  const t = to.tempMultiplier / from.tempMultiplier,
    r = to.radiusMultiplier / from.radiusMultiplier;
  const unconstrainedTemp = base.surfaceTempK * t;
  let temp = unconstrainedTemp;
  if (mainSequence) {
    const band = dwarfTemperatures[d.id];
    if (band) temp = clamp(temp, band[0], band[1] - 0.001);
  }
  const hole = d.category === 'black_hole';
  const thermalRatio = temp === unconstrainedTemp ? t : temp / base.surfaceTempK;
  const surface = d.category === 'terrestrial' || d.category === 'small_body';
  let spectralClass = base.spectralClass;
  if (d.id === 'brown_dwarf') {
    spectralClass = temp >= 2400 ? 'M' : temp >= 1300 ? 'L' : temp >= 500 ? 'T' : 'Y';
  } else if (!realId && d.category === 'star' && d.id !== 'white_dwarf') {
    spectralClass = starSpectral(temp, d.id.includes('supergiant') ? 'Ia' : d.id.includes('giant') ? 'III' : 'V');
  }
  return physicalState(
    {
      ...base,
      spectralClass,
      ageGyr,
      radiusKm: base.radiusKm * r,
      surfaceTempK: temp,
      massKg: hole ? base.massKg * r : base.massKg,
      luminositySolar:
        base.luminositySolar * (hole ? to.luminosityMultiplier / from.luminosityMultiplier : r * r * thermalRatio ** 4),
      rotationPeriodHours: base.rotationPeriodHours * (hole ? r : r * r),
      magneticFieldTesla: base.magneticFieldTesla / (r * r),
      atmosphereAtm: base.atmosphereAtm * (surface ? clamp(t, 0.1, 5) / (r * r) : 1),
      esi: surface
        ? clamp(
            base.esi * exp((Math.abs(base.surfaceTempK - 288) - Math.abs(temp - 288)) / 220),
            0,
            realId === 1 ? 1 : 0.999,
          )
        : base.esi,
    },
    d.category,
    realId,
  );
}

function ageAtSlice(d: SubtypeDefinition, life: number, i: number) {
  if (d.category === 'terrestrial' && i <= 1) {
    const young = Math.min(0.012, life / 15);
    return i === 1 ? young : Math.min(life * 0.0001, young / 2);
  }
  if (i === 15 && d.id === 'hot_jupiter') return Math.max(0, life - 3 / 365.25e9);
  if (i === 15 && ['red_supergiant', 'blue_giant_ob', 'blue_supergiant'].includes(d.id))
    return Math.max(0, life - 420 / 1e9);
  // Accretion episodes and cooling sequences can finish long before evaporation.
  const span = d.category === 'black_hole' ? Math.min(life, 12) : life;
  return span * lerp(0.0001, 0.999, i / 15);
}
function phaseAtAge(d: SubtypeDefinition, life: number, age: number): number {
  let left = ageAtSlice(d, life, 0);
  for (let i = 1; i < 16; i++) {
    const right = ageAtSlice(d, life, i);
    if (age <= right) return (i - 1 + clamp((age - left) / (right - left))) / 15;
    left = right;
  }
  return 1;
}
function ageText(age: number) {
  if (age < 0.001) return tx((age * 1e9).toFixed(0) + ' 年', (age * 1e9).toFixed(0) + ' yr');
  if (age < 0.1) return tx((age * 1e3).toFixed(1) + ' 百万年', (age * 1e3).toFixed(1) + ' Myr');
  return tx((age * 10).toFixed(1) + ' 亿年', age.toFixed(2) + ' Gyr');
}

const anomalyWeight: Record<Rarity, number> = { N: 24, R: 13, SR: 5, SSR: 2, UR: 0.6 };
const physicalTags = [...PHYSICAL_ANOMALIES].sort(
  (a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity),
);
function plainTag({ id, name, description, rarity, isCivilization }: AnomalyDefinition): AnomalyTag {
  return {
    id,
    name: { ...name },
    description: { ...description },
    rarity,
    ...(isCivilization ? { isCivilization: true } : {}),
  };
}
function discover(d: SubtypeDefinition, p: PhysicsData, lo: number, i: number): AnomalyTag[] {
  // Independent uniform quantiles in the identity are rotated by epoch. A pack
  // may condition a proposal on one of these quantiles without changing a card.
  const physicalQ = ((lo + 7919 * i) & 65535) / 65536;
  const sparkQ = (((lo >>> 16) + 3571 * i) & 65535) / 65536;
  const tags: AnomalyTag[] = [];
  if (physicalQ < 0.15) {
    const pool = physicalTags.filter((a) => a.eligible(d.category, d.id, p));
    if (pool.length)
      tags.push(
        plainTag(
          pickWeighted(
            () => physicalQ / 0.15,
            pool,
            (a) => anomalyWeight[a.rarity],
          ),
        ),
      );
  }
  if (sparkQ < 0.003) {
    const pool = CIVILIZATION_SPARKS.filter((a) => a.eligible(d.category, d.id, p));
    if (pool.length) tags.push(plainTag(pickWeighted(createRng(lo, i, 77), pool, (a) => anomalyWeight[a.rarity])));
  }
  return tags;
}

type RGB = VisualParams['primaryColor'];
/** sRGB blackbody approximation from a Planckian-locus chromaticity fit. */
export function blackbodyRgb(kelvin: number): RGB {
  const t = clamp(kelvin, 1000, 40000) / 100;
  const red = t <= 66 ? 255 : 329.698727446 * exp(-0.1332047592 * ln(t - 60));
  const green =
    t <= 66 ? 99.4708025861 * ln(t) - 161.1195681661 : 288.1221695283 * exp(-0.0755148492 * ln(t - 60));
  const blue = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * ln(t - 10) - 305.0447927307;
  return [red, green, blue].map((v) => significant(clamp(v / 255))) as RGB;
}

export function computeVisualParams(
  physics: PhysicsData,
  subtype: CelestialSubtypeId,
  seedHi: number,
  seedLo: number,
  overrides: Partial<VisualParams> = {},
  anomalies: readonly AnomalyTag[] = [],
  biosphere: BiosphereProfile = STERILE_BIOSPHERE,
  realCatalogId?: number,
  resolvedSolvent?: SolventType,
  authored = realCatalogId !== undefined,
): VisualParams {
  const d = SUBTYPE_MAP[subtype],
    c = d.category,
    rng = createRng(seedHi, seedLo, 0x51a7);
  const paint = (color: RGB): RGB =>
    color.map((channel) => significant(clamp(channel * randRange(rng, 0.9, 1.1)))) as RGB;
  const stellar = c === 'star',
    gas = c === 'gas_giant',
    solid = c === 'terrestrial',
    small = c === 'small_body',
    hole = c === 'black_hole',
    compact = c === 'compact';
  const t = physics.surfaceTempK,
    pressure = physics.atmosphereAtm;
  const realHasRing =
    realCatalogId === 14 || realCatalogId === 47 || realCatalogId === 48 || realCatalogId === 13 || realCatalogId === 25;
  const baseRingChance = solid ? d.ringChance * 0.45 : d.ringChance;
  const hasRings =
    realCatalogId !== undefined
      ? realHasRing || Boolean(overrides.hasRings)
      : rng() < baseRingChance || anomalies.some((a) => a.id === 'tidal_stream');
  const ringGeom = selectRingGeometry({
    subtype,
    category: c,
    realCatalogId,
    hasRings,
    rng,
  });
  const atmo = clamp(log10(1 + pressure * 12) * 0.62, 0, 1.35);
  const primary = stellar ? blackbodyRgb(t) : paint(d.basePrimary);

  // Standalone render callers can supply only a visual seed or a known biosphere.
  // The normal generation path passes the already-resolved environment.
  const effSolvent = resolvedSolvent ?? (biosphere.solvent === 'none'
    ? inferCandidateSolvent(c, subtype, physics, randFloat(createRng(seedHi ^ 0x5b105f37, seedLo, 0x71fe)), realCatalogId !== undefined, realCatalogId)
    : authored ? biosphere.solvent : resolveSurfaceHabitat(c, subtype, physics, biosphere.solvent));
  const solventMeta = SOLVENT_LABELS[effSolvent];
  const isSupercritical = effSolvent === 'supercritical_ocean';
  const hasExoticSurfaceSea =
    solid &&
    (effSolvent === 'liquid_methane' ||
      effSolvent === 'liquid_ammonia' ||
      effSolvent === 'liquid_co2' ||
      effSolvent === 'liquid_nitrogen' ||
      isSupercritical);
  const hasWaterSea =
    solid &&
    effSolvent === 'liquid_water' &&
    (!authored || (subtype === 'ocean_world' && t >= 235 && t < 420) ||
      (pressure > 0.006 && t > 245 && t < 375) ||
      (biosphere.hasLife && biosphere.solvent === 'liquid_water' && t >= 235 && t < 420));

  const oceanLevel = isSupercritical
    ? clamp(randRange(rng, 0.76, 0.96))
    : hasExoticSurfaceSea
      ? clamp(randRange(rng, subtype === 'ocean_world' ? 0.68 : 0.48, subtype === 'ocean_world' ? 0.94 : 0.82))
      : hasWaterSea
        ? subtype === 'ocean_world'
          ? 0.92
          : clamp(Math.max(0.34, physics.esi * 0.76))
        : authored && solid && subtype === 'ice_moon' && t >= 84 && t <= 118 && pressure >= 0.5
          ? 0.36
          : 0;

  // NEVER render glowing magma lava fissures on a world that carries a surface liquid/supercritical ocean!
  const vaporized = !authored && solid && t >= 1200 && !supportsMagmaSea(t, pressure);
  const hasMelt = authored ? t > 830 : effSolvent === 'magma_silicate';
  const lavaLevel = solid && hasMelt && !vaporized && !isSupercritical && oceanLevel < 0.08 ? clamp((t - 830) / 700) : 0;
  const iceLevel = solid || small ? clamp((265 - t) / 100) : 0;

  // Choose SpaceEngineG geological biome style
  let biomeStyle: PlanetBiomeStyle = 'barren';
  if (solid) {
    if (isSupercritical || hasExoticSurfaceSea) biomeStyle = 'exotic_sea';
    else if (subtype === 'ocean_world' && t < 235) biomeStyle = 'ice';
    else if (!vaporized && ((authored && subtype === 'lava_world') || lavaLevel > 0.35)) biomeStyle = 'lava';
    else if (subtype === 'eyeball_planet') biomeStyle = 'eyeball';
    else if (subtype === 'ice_moon' || (iceLevel > 0.68 && oceanLevel < 0.25)) biomeStyle = 'ice';
    else if (oceanLevel > 0.25 || subtype === 'temperate_terrestrial' || subtype === 'ocean_world')
      biomeStyle = 'temperate';
    else if (subtype === 'desert_planet' || subtype === 'carbon_diamond_planet') biomeStyle = 'desert';
    else biomeStyle = 'barren';
  }

  const oceanColor: RGB = hasExoticSurfaceSea
    ? solventMeta.oceanColor
    : subtype === 'ice_moon' && t >= 84 && t <= 118 && pressure >= 0.5
      ? SOLVENT_LABELS.liquid_methane.oceanColor
      : SOLVENT_LABELS.liquid_water.oceanColor;

  const shallowOceanColor: RGB = hasExoticSurfaceSea
    ? solventMeta.shallowColor
    : subtype === 'ice_moon' && t >= 84 && t <= 118 && pressure >= 0.5
      ? SOLVENT_LABELS.liquid_methane.shallowColor
      : SOLVENT_LABELS.liquid_water.shallowColor;

  const atmoBase: RGB = stellar
    ? primary
    : solventMeta.atmoTint && !gas
      ? paint(solventMeta.atmoTint)
      : paint(d.baseAtmo);

  const cloudColor: RGB =
    isSupercritical
      ? [0.74, 0.96, 0.92]
      : effSolvent === 'sulfuric_cloud' || (solid && pressure > 20 && t > 420)
        ? [0.96, 0.85, 0.56]
        : effSolvent === 'liquid_methane' || (subtype === 'ice_moon' && pressure > 0.5)
          ? [0.92, 0.72, 0.42]
          : effSolvent === 'liquid_ammonia'
            ? [0.84, 0.88, 1.0]
            : effSolvent === 'liquid_co2'
              ? [0.88, 0.96, 0.93]
              : effSolvent === 'liquid_nitrogen'
                ? [0.85, 0.90, 1.0]
                : [0.96, 0.97, 1.0];

  const biosphereCoverage = biosphere.hasLife
    ? [0, 0.24, 0.48, 0.76, 0.84, 0.90, 0.96][biosphere.complexityLevel]
    : 0;

  let nightGlowMode: NightGlowMode = 'none';
  let nightGlowColor: RGB = [1.0, 0.78, 0.42];
  let nightGlowIntensity = 0;

  if (biosphere.complexity === 'transcendent' && biosphere.solvent !== 'stellar_megastructure') {
    nightGlowMode = 'ecumenopolis';
    nightGlowColor = [0.28, 0.96, 1.0];
    nightGlowIntensity = 1.4;
  } else if (biosphere.hasCityLights) {
    nightGlowMode = 'cities';
    nightGlowColor = biosphere.biolumColor ?? [1.0, 0.78, 0.42];
    nightGlowIntensity = 1.15;
  } else if (biosphere.hasLife && biosphere.complexityLevel >= 2) {
    nightGlowMode = 'biolum';
    nightGlowColor = biosphere.biolumColor ?? [0.18, 0.92, 0.78];
    nightGlowIntensity = biosphere.complexityLevel >= 3 ? 0.88 : 0.5;
  } else if (lavaLevel > 0.12) {
    nightGlowMode = 'lava_vents';
    nightGlowColor = [1.0, 0.36, 0.06];
    nightGlowIntensity = clamp(lavaLevel * 1.1, 0, 1.2);
  }

  const dysonSwarmIntensity =
    biosphere.solvent === 'stellar_megastructure' ? clamp(biosphere.dysonCoverage ?? 0.6, 0.25, 1.0) : 0;
  const supercriticalSheen = isSupercritical ? clamp(0.75 + randRange(rng, 0.05, 0.25)) : 0;

  // Polar aurora curtains on magnetized worlds with atmospheres
  const magScore = log10(1 + physics.magneticFieldTesla / 1e-5);
  const auroraIntensity =
    (solid || gas) && atmo > 0.15 && magScore > 0.35
      ? clamp((magScore * 0.28) * clamp(atmo, 0.2, 1), 0, 1.05)
      : 0;
  const auroraColor: RGB = gas
    ? [0.68, 0.32, 1.0] // Hydrogen-UV magenta-violet aurora on giants
    : biosphere.solvent === 'liquid_methane' || biosphere.solvent === 'liquid_nitrogen'
      ? [0.48, 0.62, 1.0]
      : [0.18, 0.96, 0.62]; // Oxygen emerald-cyan aurora

  const iceLineaeStrength =
    solid && (subtype === 'ice_moon' || biomeStyle === 'ice')
      ? clamp(0.45 + randRange(rng, 0.2, 0.55))
      : 0;

  const rayleighStrength = solid || gas ? clamp(atmo * 1.25, 0, 1.85) : 0;

  const solarTex = realCatalogId !== undefined ? REAL_SOLAR_TEXTURES[realCatalogId] : undefined;

  return {
    shaderType: c,
    primaryColor: primary,
    secondaryColor: stellar ? (primary.map((v) => v * 0.65) as RGB) : paint(d.baseSecondary),
    accentColor: stellar ? blackbodyRgb(t * 1.25) : paint(d.baseAccent),
    atmosphereColor: atmoBase,
    atmosphereIntensity: stellar ? 0.8 : atmo,
    hasRings,
    ringTilt: randRange(rng, -0.58, 0.58),
    ringInner: ringGeom.ringInner,
    ringOuter: ringGeom.ringOuter,
    ringDensity: ringGeom.ringDensity,
    ringStyle: ringGeom.ringStyle,
    cloudCover: gas ? randRange(rng, 0.6, 1) : solid ? clamp(atmo * randRange(rng, 0.22, 0.85)) : 0,
    oceanLevel,
    lavaLevel,
    iceLevel,
    craterDepth: small ? randRange(rng, 0.36, 0.94) : solid ? clamp(0.48 - atmo * 0.28) : 0,
    deformAmount: small ? randRange(rng, 0.09, 0.44) : 0,
    cometTailIntensity:
      subtype === 'long_period_comet' || subtype === 'interstellar_visitor' ? clamp((t - 30) / 220) : 0,
    spinSpeed: significant(clamp((2 * Math.PI) / (3600 * physics.rotationPeriodHours), 1e-10, 20)),
    axialTilt: randRange(rng, 0, 1.5),
    noiseFreq: randRange(rng, 1.7, 8.2),
    bandIntensity: gas ? randRange(rng, 0.4, 1) : 0,
    stormSpotIntensity: gas ? randRange(rng, 0.15, 0.95) : 0,
    coronaIntensity: stellar ? clamp(0.25 + t / 32000) : 0,
    surfaceTempK: t,
    jetIntensity: compact ? randRange(rng, 0.55, 1) : hole ? 0.32 : 0,
    dipoleIntensity: compact ? clamp(0.3 + log10(1 + physics.magneticFieldTesla) / 16) : 0,
    accretionIntensity: hole && (authored || physics.luminositySolar > Math.max(1, physics.massSolar) * 1e-12) ? clamp(0.13 + log10(1 + physics.luminositySolar) / 16) : 0,
    dopplerStrength: hole ? randRange(rng, 0.55, 0.97) : 0,
    seedFloat: rng() * 1000,
    biomeStyle,
    oceanColor,
    shallowOceanColor,
    floraColor: biosphere.floraPalette,
    biosphereCoverage,
    cloudColor,
    nightGlowMode,
    nightGlowColor,
    nightGlowIntensity,
    auroraIntensity,
    auroraColor,
    iceLineaeStrength,
    rayleighStrength: isSupercritical ? Math.max(1.35, rayleighStrength) : rayleighStrength,
    dysonSwarmIntensity,
    supercriticalSheen,
    ...(solarTex
      ? {
          surfaceTextureKey: solarTex.surface,
          nightTextureKey: solarTex.night,
          auxTextureKey: solarTex.aux,
        }
      : {}),
    ...(Object.keys(overrides).length ? structuredClone(overrides) : overrides),
  };
}

function constrainRotation(p: PhysicsData, category: CelestialCategory, orbit: OrbitalDetail) {
  if (orbit.synchronousRotationHours !== undefined) p.rotationPeriodHours = orbit.synchronousRotationHours;
  else if (category !== 'black_hole' && category !== 'small_body')
    p.rotationPeriodHours = Math.max(p.rotationPeriodHours, significant(minimumSpinHours(p.massKg, p.radiusKm)));
}

function constrainRingExtent(visual: VisualParams, orbit: OrbitalDetail, p: PhysicsData) {
  if (!visual.hasRings || orbit.stableSatelliteOuterKm === undefined) return;
  visual.ringOuter = Math.min(visual.ringOuter, orbit.stableSatelliteOuterKm / p.radiusKm);
  if (visual.ringOuter < visual.ringInner + 0.08) {
    visual.hasRings = false;
    visual.ringDensity = 0;
  }
}

/** customName is the optional local display alias stored with a collection record. */
export function generateBodyFromIdentity(params: BodyIdentity & { customName?: string }): CelestialBody {
  const { isReal, isFictional, timeSliceIndex: i } = params,
    hi = params.seedHi,
    lo = (isReal ? params.realCatalogId : isFictional ? params.fictionalCatalogId : undefined) ?? params.seedLo;
  if (
    (isReal && isFictional) ||
    ![hi, lo, params.seedLo].every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff) ||
    !Number.isInteger(i) ||
    i < 0 ||
    i > 15
  )
    throw new RangeError('Invalid celestial identity');
  const real = isReal ? REAL_CATALOG_MAP.get(lo) : undefined;
  if (isReal && !real) throw new RangeError('Unknown real catalog ID: ' + lo);
  const fictional = isFictional ? FICTIONAL_CATALOG_MAP.get(lo) : undefined;
  if (isFictional && !fictional) throw new RangeError('Unknown fictional catalog ID: ' + lo);
  const catalog = real ?? fictional;
  const d = catalog ? SUBTYPE_MAP[catalog.subtype] : strata[hi & 255];
  const hex = idHex(hi, lo),
    number = seedInteger(hi, lo);
  const proceduralIdentity = catalog ? null : generateProceduralIdentityName(hi, lo, d.category, d.id);
  const name = params.customName?.trim()
    ? tx(params.customName, params.customName)
    : catalog
      ? { ...catalog.name }
      : proceduralIdentity!.name;
  let physics: PhysicsData, timeSlice: TimeSliceInfo;
  let reference: OrbitReference | undefined;
  if (catalog) {
    // Epoch zero is the published reference. Subsequent archival slices model a
    // short interval near it; the scrubber spans the entire evolutionary track.
    physics = physicalState({
      ...catalog, distanceLy: real?.distanceLy ?? 0, hasSolidSurface: fictional?.hasSolidSurface ?? d.hasSolidSurface,
    }, d.category, real?.catalogId);
    const age = ageText(physics.ageGyr);
    timeSlice = {
      index: i,
      stageLabel: fictional ? tx('虚构星界参考历元', 'Fictional reference epoch') : tx('星表观测历元', 'Catalog epoch'),
      narrative: { ...catalog.lore },
      cosmicMomentLabel: tx('观测年龄 ' + age.zh, 'Observed age ' + age.en),
      ...unity,
    };
    if (i > 0) {
      const windowYears = Math.min(12000, catalog.ageGyr * 1e7, (catalog.totalLifespanGyr - catalog.ageGyr) * 1e7);
      const years = (windowYears * i) / 15;
      if (years > 0) {
        const phase = d.category === 'black_hole' ? 0.5 : physics.lifeProgress;
        const phaseSpan = d.category === 'black_hole' ? 0.01 : catalog.totalLifespanGyr;
        const from = modifiers(d, phase),
          to = modifiers(d, clamp(phase + years / (1e9 * phaseSpan)));
        physics = evolve(physics, d, to, from, catalog.ageGyr + years / 1e9, real?.catalogId);
        const elapsed = Number(years.toPrecision(4));
        timeSlice = {
          index: i,
          stageLabel: tx('近历元推演', 'Near-epoch projection'),
          narrative: tx(
            '从星表观测历元向后推演 ' + elapsed + ' 年。' + catalog.lore.zh,
            'Modelled ' + elapsed + ' years after the catalog epoch. ' + catalog.lore.en,
          ),
          cosmicMomentLabel: tx('参考历元 +' + elapsed + ' 年', 'Catalog epoch +' + elapsed + ' yr'),
          tempMultiplier: to.tempMultiplier / from.tempMultiplier,
          radiusMultiplier: to.radiusMultiplier / from.radiusMultiplier,
          luminosityMultiplier: catalog.luminositySolar ? physics.luminositySolar / catalog.luminositySolar : 1,
        };
      } else if (real) {
        const seconds = 16 - i;
        timeSlice = {
          ...timeSlice,
          stageLabel: tx('撞击前的最后时刻', 'Final approach'),
          cosmicMomentLabel: tx('撞击前 ' + seconds + ' 秒', seconds + ' s before impact'),
          narrative: tx(
            '距撞击只剩 ' + seconds + ' 秒，冲击参数来自陨坑重建。',
            'Only ' +
              seconds +
              ' seconds remain until impact. Shock parameters are reconstructed from the crater.',
          ),
        };
      }
    }
    if (real?.catalogId === 2 && i === 0) {
      timeSlice.stageLabel = tx('主序中年', 'Mid-main sequence');
      timeSlice.narrative = tx(
        '太阳已平静燃烧约 46 亿年，核心中的氢仍在转化为氦。',
        'The Sun has burned steadily for about 4.6 billion years. Hydrogen still fuses into helium in its core.',
      );
    }
  } else {
    const base = proceduralReference(d, hi, lo),
      stage = d.timeSlices[i];
    // Use the same external heating budget and clearance at every encoded epoch.
    const bounds = orbitTrackBounds.get(d.id)!;
    const irradiationTempK = base.surfaceTempK * bounds.cold;
    const maxRadiusKm = base.radiusKm * bounds.radius;
    reference = { irradiationTempK, maxRadiusKm, wandering: irradiationTempK < 150 &&
      d.id !== 'ice_moon' && d.id !== 'eyeball_planet' && d.id !== 'hot_jupiter' && createRng(hi, lo, 0x726f6775)() < 0.012 };
    physics = evolve(base, d, stage, unity, ageAtSlice(d, base.totalLifespanGyr, i), undefined, i >= 3);
    const age = ageText(physics.ageGyr);
    const ageLabel =
      physics.ageGyr > 13.8
        ? tx('未来推演 · 年龄 ' + age.zh, 'Future projection · age ' + age.en)
        : tx('年龄 ' + age.zh, 'Age ' + age.en);
    timeSlice = {
      ...stage,
      stageLabel: { ...stage.stageLabel },
      narrative: { ...stage.narrative },
      cosmicMomentLabel: ageLabel,
      ...(physics.ageGyr > 13.8 ? { futureProjection: true } : {}),
    };
    if (i === 1 && d.category === 'terrestrial' && physics.ageGyr !== 0.012) {
      timeSlice.narrative = tx('形成约 ' + age.zh + '，撞击余热仍影响地表。', 'At about ' + age.en + ', impact heat still affects the young surface.');
    }
    if (i === 8 && d.category === 'star' && d.id.includes('dwarf') && d.id !== 'white_dwarf')
      timeSlice.narrative = tx(
        '主序中年，已平静燃烧 ' + age.zh + '。',
        'At mid-main sequence, it has burned steadily for ' + age.en + '.',
      );
  }
  let anomalies = catalog
    ? structuredClone(real?.specialAnomalies ?? fictional?.anomalies ?? [])
    : discover(d, physics, lo, i);
  const observed = { seedHi: hi, seedLo: lo, category: d.category, subtype: d.id, physics, isReal, isFictional, realCatalogId: real?.catalogId };
  let baseCompanions = fictional?.companions ? structuredClone(fictional.companions) : generateCompanionSystem(observed);
  const orbitalDetail = generateOrbitalDetail({ ...observed, companions: baseCompanions, anomalies, reference });
  if (fictional?.orbitalDetail) Object.assign(orbitalDetail, structuredClone(fictional.orbitalDetail));
  if (!catalog) constrainRotation(physics, d.category, orbitalDetail);
  if (!catalog) baseCompanions = constrainMoons(baseCompanions, orbitalDetail, physics);
  const { biosphere, solvent: candidateSolvent } = generateEnvironment({
    ...observed, timeSliceIndex: i, authoredBiosphere: fictional && structuredClone(fictional.biosphere),
    hasCivilizationSparkAnomaly: anomalies.some((a) => a.isCivilization),
  });
  const visual = computeVisualParams(physics, d.id, hi, lo, catalog?.visualOverrides, anomalies,
    biosphere, real?.catalogId, candidateSolvent, Boolean(catalog));
  const atmosphereDetail = fictional?.atmosphereDetail ? structuredClone(fictional.atmosphereDetail)
    : generateAtmosphereDetail({ ...observed, biosphere, candidateSolvent });
  const oceanDetail = fictional?.oceanDetail ? structuredClone(fictional.oceanDetail)
    : generateOceanDetail({ ...observed, biosphere, candidateSolvent, oceanLevelVisual: visual.oceanLevel });
  if (!catalog) {
    constrainRingExtent(visual, orbitalDetail, physics);
    anomalies = anomalies.filter(tag => {
      switch (tag.id) {
        case 'magma_lock': return orbitalDetail.synchronousRotationHours !== undefined && !oceanDetail.isSubsurface && oceanDetail.composition[0]?.formula === 'SiO₂';
        case 'subglacial': return oceanDetail.hasOcean && oceanDetail.isSubsurface;
        case 'rogue_dark': return orbitalDetail.kind === 'rogue';
        case 'ring_spokes':
        case 'tidal_stream': return visual.hasRings;
        case 'ice_jets': return visual.iceLevel > 0;
        case 'doppler_disk':
        case 'tidal_flare': return visual.accretionIntensity > 0;
        case 'vent_replicators': return oceanDetail.hasOcean && oceanDetail.isSubsurface;
        case 'night_gardens': return orbitalDetail.synchronousRotationHours !== undefined;
        case 'terminator': return orbitalDetail.synchronousRotationHours !== undefined && visual.iceLevel > 0;
        default: return true;
      }
    });
  }
  const result = computeCelestialScore(physics, {
    category: d.category,
    subtype: d.id,
    anomalies,
    biosphere,
    isFictional: Boolean(fictional),
    prominenceRank: catalog?.prominenceRank,
    omitLongevityInScore: catalog?.omitLongevityInScore,
    shockPressureGPa: real?.shockPressureGPa,
    peakPowerWatts: real?.peakPowerWatts ?? fictional?.peakPowerWatts,
  });
  const companions =
    !fictional?.companions && biosphere.solvent === 'stellar_megastructure'
      ? {
          ...baseCompanions,
          note: tx(
            `原行星系物质已改建为戴森云光能采集阵列（恒星遮蔽率 ${Math.round((biosphere.dysonCoverage ?? 0.5) * 100)}%）`,
            `Former planetary mass converted into a Dyson Swarm megastructure (${Math.round((biosphere.dysonCoverage ?? 0.5) * 100)}% stellar capture)`,
          ),
        }
      : baseCompanions;
  if (isReal && visual.hasRings) visual.ringTilt = 0;
  if ((!catalog || orbitalDetail.kind !== 'stellar_hz') && fictional?.visualOverrides.axialTilt === undefined)
    visual.axialTilt = orbitalDetail.axialTiltDeg * Math.PI / 180;
  return {
    uid: (real ? 'R' : fictional ? 'F' : 'P') + '-' + hex + '-' + i,
    idHex: hex,
    serialDisplay: 'NO. ' + number.multiply('1000000000000000000000000').shiftRight(64).next().toString(),
    seedHi: hi,
    seedLo: lo,
    isReal,
    ...(real ? { realCatalogId: lo, catalogCandidate: real.candidate, catalogClass: real.catalogClass, parameterNotes: real.parameterNotes, lore: { ...real.lore } } : {}),
    ...(fictional ? {
      isFictional: true, fictionalCatalogId: lo, fictionalWork: { ...fictional.workTitle },
      fictionalMedium: { ...fictional.mediumTag }, lore: { ...fictional.lore },
    } : {}),
    timeSliceIndex: i,
    name,
    designation: catalog?.designation ?? proceduralIdentity!.designation,
    category: d.category,
    subtype: d.id,
    ...result,
    physics,
    timeSlice,
    survival: fictional?.survivalOverride && i === 0 ? structuredClone(fictional.survivalOverride) : calculateSurvival(
      physics,
      d.category,
      d.id,
      anomalies,
      isReal,
      real?.catalogId,
      biosphere,
      atmosphereDetail,
      oceanDetail,
    ),
    biosphere,
    atmosphereDetail,
    oceanDetail,
    orbitalDetail,
    companions,
    anomalies,
    visual,
  };
}

export function generateNamingPackBody(promptText: string): CelestialBody {
  const { seedHi, seedLo } = hashStringToSeed64(promptText),
    start = (seedHi >>> 16) & 15;
  let best = generateBodyFromIdentity({ isReal: false, seedHi, seedLo, timeSliceIndex: start });
  const interest = (b: CelestialBody) =>
    b.score / 300 + b.anomalies.reduce((n, a) => n + 1 + Number(!!a.isCivilization) * 4, 0);
  // Survey four epochs of the full 64-bit hash. The winning epoch is on the wire,
  // so sharing a named observation requires neither its private text nor a source flag.
  for (let n = 1; n < 4; n++) {
    const candidate = generateBodyFromIdentity({
      isReal: false,
      seedHi,
      seedLo,
      timeSliceIndex: (start + n * 5) & 15,
    });
    if (interest(candidate) > interest(best)) best = candidate;
  }
  return best;
}

export function previewBodyAtEvolutionProgress(body: CelestialBody, progress01: number) {
  const progress = clamp(Number.isFinite(progress01) ? progress01 : body.physics.lifeProgress);
  const identity = body.isFictional ? { isFictional: true, fictionalCatalogId: body.fictionalCatalogId } : {};
  const d = SUBTYPE_MAP[body.subtype];
  const fictional = body.isFictional ? FICTIONAL_CATALOG_MAP.get(body.fictionalCatalogId!) : undefined;
  const catalog = body.isReal ? REAL_CATALOG_MAP.get(body.realCatalogId!) : fictional;
  const observed = body.physics.lifeProgress;
  const phaseAtObservation = catalog
    ? d.category === 'black_hole'
      ? 0.5
      : observed
    : body.timeSliceIndex / 15;
  const phase = !catalog ? phaseAtAge(d, body.physics.totalLifespanGyr, progress * body.physics.totalLifespanGyr) :
    progress < observed
      ? (phaseAtObservation * progress) / observed
      : lerp(phaseAtObservation, 1, (progress - observed) / (1 - observed));
  const targetSlice = Math.round(phase * 15);
  if (!catalog && progress !== observed && targetSlice !== body.timeSliceIndex)
    body = generateBodyFromIdentity({ ...body, timeSliceIndex: targetSlice });
  if (progress === body.physics.lifeProgress)
    return structuredClone({
      ...identity,
      physics: body.physics,
      visual: body.visual,
      survival: body.survival,
      orbitalDetail: body.orbitalDetail,
      stageLabel: body.timeSlice.stageLabel,
    });
  const physics = evolve(
    catalog ? body.physics : proceduralReference(d, body.seedHi, body.seedLo),
    d,
    modifiers(d, phase),
    catalog ? modifiers(d, phaseAtObservation) : unity,
    progress * body.physics.totalLifespanGyr,
    body.realCatalogId,
    !catalog && phase >= 3 / 15,
  );
  const orbitalDetail = catalog ? generateOrbitalDetail({ ...body, physics })
    : { ...body.orbitalDetail, escapeVelocityKmS: escapeSpeedKmS(physics) };
  if (fictional?.orbitalDetail) Object.assign(orbitalDetail, structuredClone(fictional.orbitalDetail));
  if (!catalog) constrainRotation(physics, d.category, orbitalDetail);
  const { biosphere, solvent: candidateSolvent } = generateEnvironment({
    ...body, physics, authoredBiosphere: fictional?.biosphere,
    hasCivilizationSparkAnomaly: body.anomalies.some(a => a.isCivilization),
  });
  const visual = computeVisualParams(
    physics,
    d.id,
    body.seedHi,
    body.seedLo,
    catalog?.visualOverrides,
    body.anomalies,
    biosphere,
    body.realCatalogId,
    candidateSolvent,
    Boolean(catalog),
  );
  if (catalog) {
    // Archive paint is calibrated at the observed epoch. Reapply its offset to
    // the evolved model so water can freeze, clouds disperse and crust melt.
    const reference = generateEnvironment({ ...body, authoredBiosphere: fictional?.biosphere });
    const atRest = computeVisualParams(body.physics, d.id, body.seedHi, body.seedLo, {}, body.anomalies,
      reference.biosphere, body.realCatalogId, reference.solvent, true);
    const atEpoch = computeVisualParams(physics, d.id, body.seedHi, body.seedLo, {}, body.anomalies, biosphere, body.realCatalogId, candidateSolvent, true);
    const fields = ['oceanLevel', 'iceLevel', 'lavaLevel', 'atmosphereIntensity', 'cloudCover'] as const;
    for (const key of fields) {
      if (catalog.visualOverrides[key] === undefined) continue;
      const adjusted =
        atRest[key] > 0
          ? (atEpoch[key] * body.visual[key]) / atRest[key]
          : body.visual[key] + atEpoch[key] - atRest[key];
      visual[key] = clamp(adjusted, 0, key === 'atmosphereIntensity' ? 1.5 : 1);
    }
  }
  const evolved = { ...body, physics, biosphere, candidateSolvent };
  const evoAtmo = fictional?.atmosphereDetail
    ? { ...fictional.atmosphereDetail, pressureAtm: physics.atmosphereAtm }
    : generateAtmosphereDetail(evolved);
  const ocean = fictional?.oceanDetail;
  const evoOcean = ocean && (!ocean.hasOcean || ocean.isSubsurface || visual.oceanLevel > 0 || visual.lavaLevel > 0)
    ? ocean : generateOceanDetail({ ...evolved, oceanLevelVisual: visual.oceanLevel });
  if (!catalog) constrainRingExtent(visual, orbitalDetail, physics);
  if (body.isReal && visual.hasRings) visual.ringTilt = 0;
  if ((!catalog || orbitalDetail.kind !== 'stellar_hz') && fictional?.visualOverrides.axialTilt === undefined)
    visual.axialTilt = orbitalDetail.axialTiltDeg * Math.PI / 180;
  return {
    ...identity,
    physics,
    visual,
    orbitalDetail,
    survival: calculateSurvival(
      physics,
      d.category,
      d.id,
      body.anomalies,
      body.isReal,
      body.realCatalogId,
      biosphere,
      evoAtmo,
      evoOcean,
    ),
    stageLabel: d.timeSlices[targetSlice].stageLabel,
  };
}

function allowed(d: Pick<SubtypeDefinition, 'category' | 'id'>, pack: PackDefinition) {
  return (
    (!pack.allowedCategories || pack.allowedCategories.includes(d.category)) &&
    (!pack.allowedSubtypes || pack.allowedSubtypes.includes(d.id))
  );
}
// Survey time allocated to each family. Choose the family before testing rarity so that
// intrinsically common pebbles (or intrinsically rare remnants) cannot crowd out planets.
const surveyShare: Record<CelestialCategory, number> = {
  terrestrial: 62, gas_giant: 22, star: 8, small_body: 3.5, compact: 3, black_hole: 1.5,
};
const subtypeInterest: Partial<Record<CelestialSubtypeId, number>> = {
  barren_rock: 0.35, lava_world: 0.55, temperate_terrestrial: 2, ocean_world: 2.6,
  eyeball_planet: 1.6, ice_moon: 1.4, sub_neptune: 2.4, brown_dwarf: 0.35,
};
const interest = (d: SubtypeDefinition) => subtypeInterest[d.id] ?? 1;
const familyTotals = new Map<CelestialCategory, number>();
for (const d of SUBTYPES) familyTotals.set(d.category, (familyTotals.get(d.category) ?? 0) + interest(d));
const isGeneralSurvey = (pack: PackDefinition) =>
  !pack.solarSystemOnly && !['market_comet_swarm', 'compact_abyss', 'market_remnant', 'market_ancient_giants'].includes(pack.id);

function weightByPack(d: SubtypeDefinition, pack: PackDefinition, target: Rarity) {
  if (!isGeneralSurvey(pack)) return surveyWeight(d) * (pack.solarSystemOnly && d.category === 'small_body' ? 5 : 1);
  let share = surveyShare[d.category];
  // Remnant scores have a physical floor. Allocate their survey time at attainable rarities.
  if (d.category === 'compact') share = target === 'N' ? 0 : !pack.minRarity ? 9 : share;
  if (d.category === 'black_hole') share = target === 'N' || target === 'R' ? 0 : !pack.minRarity ? 10 : share;
  return share * interest(d) / familyTotals.get(d.category)!;
}
function proposal(rng: RandomSource, d: SubtypeDefinition, pack: PackDefinition, target: Rarity): BodyIdentity {
  const i = randInt(rng, 0, 15),
    high = randInt(rng, 0, 0xffffff) * 256 + pickOne(rng, addresses.get(d.id)!);
  let low = randInt(rng, 0, 65535),
    upper = randInt(rng, 0, 65535);
  if ((target === 'SSR' || target === 'UR') && rng() < 0.8) {
    // Stratify uncommon observations in the high tail of the physical-event CDF.
    const quantile = rng() < 0.6 ? randRange(rng, 0.85, 1) : rng();
    low = (Math.floor(quantile * 0.15 * 65536) - 7919 * i) & 65535;
  }
  if (pack.civilizationBoost && rng() < 0.003 * (pack.civilizationBoost - 1))
    upper = (randInt(rng, 0, 195) - 3571 * i) & 65535;
  return { isReal: false, seedHi: high, seedLo: upper * 65536 + low, timeSliceIndex: i };
}

// Reference fields found by surveying the v1 identity space. Each triple is just
// an ordinary (high word, low word, epoch). Twelve neighbouring address bits
// remain free. Every candidate, including the original field, is scored again.
const referenceFields: Record<Rarity, readonly (readonly [number, number, number])[]> = {
  N: [
    [783274988, 1225662091, 7],
    [4168122349, 1051129508, 5], // blue giants
    [1148787271, 1373750304, 7],
    [1903308359, 1191895968, 12], // minor bodies
    [2095633810, 1870989085, 3],
  ],
  R: [
    [645272856, 33610944, 15],
    [1668965605, 3280158819, 15], // blue giants
    [3187758389, 1605402937, 0],
    [500094032, 2036100240, 13], // minor bodies
    [1148787341, 1373750304, 7],
  ],
  SR: [
    [981233133, 270074368, 2],
    [4038834459, 805749635, 6], // blue giants
    [963628104, 114594214, 13],
    [425105208, 1958326694, 12], // minor bodies
    [2216537610, 3147653280, 10],
    [3118945413, 2051711076, 12], // potentially habitable worlds
    [2305737354, 4013930596, 7], // living eyeball planet
  ],
  SSR: [
    [2260543256, 2761756607, 9],
    [2673272804, 726824064, 14], // blue giants
    [1116439121, 1375062202, 3],
    [3510315600, 3889893220, 9], // minor bodies
    [4183379586, 2216528433, 5],
    [1913539462, 2671227133, 12], // potentially habitable worlds
    [3561409929, 714846552, 12], // living eyeball planet
  ],
  UR: [
    [1888068891, 2628488018, 5],
    [3510315757, 3889893220, 9], // blue giants
    [2989392973, 1825566776, 10],
    [1425905482, 3619759607, 0], // minor bodies
    [1116439191, 1375062202, 3],
    [1080294022, 1516524705, 15], // potentially habitable worlds
    [1235958660, 1265079331, 13], // living ocean world
  ],
};

export function generateBodyForTargetRarity(
  targetRarity: Rarity,
  pack: PackDefinition,
  rngSeed: number,
): CelestialBody {
  const floor = pack.minRarity ?? pack.guaranteedMinRarity ?? 'N';
  const rng = createRng(rngSeed >>> 0, (rngSeed ^ 0x82c0433b) >>> 0, 0x5ca1e);
  if (pack.fictionalOnly) {
    const eligible = FICTIONAL_CATALOG.filter(entry => RARITY_ORDER.indexOf(entry.targetRarity) >= RARITY_ORDER.indexOf(floor));
    const rarity = eligible.some(entry => entry.targetRarity === targetRarity) ? targetRarity
      : RARITY_ORDER.find(tier => eligible.some(entry => entry.targetRarity === tier));
    const { catalogId } = pickOne(rng, eligible.filter(entry => entry.targetRarity === rarity));
    return generateBodyFromIdentity({
      isReal: false, isFictional: true, fictionalCatalogId: catalogId, seedHi: 0, seedLo: catalogId, timeSliceIndex: 0,
    });
  }
  if (RARITY_ORDER.indexOf(targetRarity) < RARITY_ORDER.indexOf(floor))
    throw new RangeError('Target below pack minimum');
  const realBody = (entry: RealCatalogEntry) => generateBodyFromIdentity({
    isReal: true, realCatalogId: entry.catalogId, seedHi: 0, seedLo: entry.catalogId, timeSliceIndex: 0,
  });
  if (pack.realOnly) {
    const entries = REAL_CATALOG.filter(entry => entry.targetRarity === targetRarity && (!pack.solarSystemOnly || entry.isSolarSystem));
    return realBody(pickOne(rng, entries));
  }
  const pool = SUBTYPES.filter((d) => allowed(d, pack));
  const matches = (b: CelestialBody) =>
    b.rarity === targetRarity && (!pack.guaranteeLife || b.biosphere.hasLife) &&
    (pack.id !== 'market_local_group' || b.physics.distanceLy <= 1e7);
  const weights = new Map(pool.map(d => [d, weightByPack(d, pack, targetRarity)]));
  const weight = (d: SubtypeDefinition) => weights.get(d)!;
  let searchPool = pool;
  if (isGeneralSurvey(pack) && !pack.guaranteeLife) {
    const family = pickWeighted(rng, pool, weight).category;
    searchPool = pool.filter(d => d.category === family);
    if (family === 'star' && targetRarity === 'N') searchPool = searchPool.filter(d => d.id === 'red_giant' || d.id === 'blue_giant_ob');
  }
  if (rng() < Math.min(1, 0.055 * pack.realChanceBoost)) {
    const candidates = REAL_CATALOG.filter(entry =>
      entry.targetRarity === targetRarity &&
      (!pack.solarSystemOnly || entry.isSolarSystem) &&
      (pack.id !== 'market_local_group' || entry.distanceLy <= 1e7) &&
      searchPool.includes(SUBTYPE_MAP[entry.subtype]) &&
      (!pack.guaranteeLife || realBody(entry).biosphere.hasLife)
    );
    if (candidates.length) {
      const real = realBody(pickOne(rng, candidates));
      if (real.rarity !== targetRarity) throw new Error('Catalog calibration mismatch: ' + real.designation);
      return real;
    }
  }
  // The life survey seeks some rare habitats among physically viable identities.
  // Limit the extra search on phones, then resume the ordinary rarity/life search.
  if (pack.guaranteeLife) {
    const habitatRoll = rng();
    if (habitatRoll < 0.45) {
      const seekSupercritical = habitatRoll < 0.14;
      const habitats = searchPool.filter(d => seekSupercritical ? d.id === 'sub_neptune' : d.category === 'terrestrial');
      for (let attempt = 0; habitats.length && attempt < 48; attempt++) {
        const d = pickWeighted(rng, habitats, weight);
        const body = generateBodyFromIdentity(proposal(rng, d, pack, targetRarity));
        const ocean = body.oceanDetail;
        if (matches(body) && ocean.hasOcean && !ocean.isSubsurface &&
          (seekSupercritical ? body.biosphere.solvent === 'supercritical_ocean' : ocean.composition[0]?.formula !== 'H₂O')) return body;
      }
    }
  }
  const attempts = pack.guaranteeLife ? 180 : 64;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const d = pickWeighted(rng, searchPool, weight);
    const body = generateBodyFromIdentity(proposal(rng, d, pack, targetRarity));
    if (matches(body)) return body;
  }
  if (pack.guaranteeLife) {
    // Survey every eligible subtype on a repeatable path. The reference fields below
    // also contain a verified, ordinary living identity at each rarity.
    const scan = createRng(0x11fe, RARITY_ORDER.indexOf(targetRarity), 0x51a);
    for (let round = 0; round < 16; round++) {
      for (const d of pool) {
        const candidate = generateBodyFromIdentity(proposal(scan, d, pack, targetRarity));
        if (matches(candidate)) return candidate;
      }
    }
  }
  const fields = referenceFields[targetRarity].filter(([hi]) => allowed(strata[hi & 255], pack));
  const start = fields.length ? randInt(rng, 0, fields.length - 1) : 0;
  for (let k = 0; k < fields.length; k++) {
    const [hi, lo, i] = fields[(k + start) % fields.length];
    const neighbour = ((hi & 0xfff000ff) | (randInt(rng, 0, 4095) << 8)) >>> 0;
    for (const word of [neighbour, hi]) {
      const body = generateBodyFromIdentity({ isReal: false, seedHi: word, seedLo: lo, timeSliceIndex: i });
      if (matches(body)) return body;
    }
  }
  throw new RangeError('No ' + targetRarity + ' candidate found in ' + pack.id);
}
