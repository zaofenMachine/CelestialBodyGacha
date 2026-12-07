import type {
  BiochemistryType,
  BiosphereProfile,
  CelestialCategory,
  CelestialSubtypeId,
  LifeComplexity,
  PhysicsData,
  SolventType,
} from '../types/celestial';
import {
  BIOCHEMISTRY_LABELS,
  BIOSPHERE_TEMPLATES,
  DYSON_SWARM_L6_TEMPLATES,
  LIFE_COMPLEXITY_LABELS,
  SOLVENT_LABELS,
  TRANSCENDENT_L6_PLANETARY,
} from '../data/biosphere';
import { createRng, pickOne, randFloat, randRange, type RandomSource } from './prng';
import { resolveSurfaceHabitat } from './surfacePhase';

export const STERILE_BIOSPHERE: BiosphereProfile = {
  hasLife: false,
  complexity: 'none',
  complexityLevel: 0,
  solvent: 'none',
  biochemistry: 'none',
  civStatus: 'none',
  archetypeName: { zh: '静谧无生命天体', en: 'Sterile World' },
  ecologySummary: {
    zh: '目前未探测到自持复制系统或显著生物化学非平衡特征。',
    en: 'No self-sustaining replicating systems or significant biosignatures detected.',
  },
  biosignature: { zh: '未检出生物特征谱线', en: 'No biosignatures detected' },
  floraPalette: [0.2, 0.2, 0.2],
};

/** A cataloged sea can have a known solvent even on a lifeless world. */
export function effectiveSolvent(biosphere: BiosphereProfile, candidate: SolventType = 'none'): SolventType {
  return biosphere.hasLife || biosphere.solvent !== 'none' ? biosphere.solvent : candidate;
}

/**
 * Determine the planetary/moon/giant dominant solvent or exotic ocean regime —
 * applies to BOTH sterile and life-bearing worlds so players frequently see
 * non-water oceans (methane, ammonia, liquid CO2, liquid nitrogen) AND supercritical fluid oceans!
 */
function preferredHabitat(
  category: CelestialCategory,
  subtype: CelestialSubtypeId,
  p: PhysicsData,
  roll01: number,
  isReal = false,
  realCatalogId?: number,
): SolventType {
  if (isReal) {
    if (realCatalogId === 1) return 'liquid_water';
    if (realCatalogId === 16) return 'liquid_methane';
    if (realCatalogId === 15 || realCatalogId === 44 || realCatalogId === 50) return 'subsurface_water_ammonia';
    if (realCatalogId === 36) return 'sulfuric_cloud';
    return category === 'gas_giant' ? 'gas_cloud_deck' : 'none';
  }
  if (category === 'star' || category === 'black_hole') {
    return 'stellar_megastructure';
  }
  if (category === 'compact') {
    return 'none';
  }
  if (category === 'small_body') {
    return p.radiusKm > 80 && roll01 < 0.24 ? 'radiosynthetic_vacuum' : 'none';
  }

  if (category === 'gas_giant') {
    if (subtype === 'sub_neptune') {
      // Hycean / Supercritical water-hydrogen ocean worlds!
      return roll01 < 0.45 ? 'supercritical_ocean' : 'gas_cloud_deck';
    }
    if (subtype === 'brown_dwarf') {
      return p.surfaceTempK <= 850 ? 'gas_cloud_deck' : 'none';
    }
    if (subtype === 'hot_jupiter' && p.surfaceTempK > 1400) {
      return roll01 < 0.16 ? 'gas_cloud_deck' : 'none';
    }
    return 'gas_cloud_deck';
  }

  // Terrestrial / Ocean / Ice / Desert / Lava / Eyeball / Diamond worlds:
  // These subtype weights supply the seed preference; surfacePhase checks it at the observed pressure and temperature.
  if (subtype === 'ocean_world') {
    if (p.surfaceTempK >= 420) return 'supercritical_ocean';
    if (p.surfaceTempK < 235) {
      if (roll01 < 0.48) return 'subsurface_water_ammonia';
      if (roll01 < 0.72) return 'liquid_ammonia';
      if (roll01 < 0.90) return 'liquid_methane';
      return 'liquid_nitrogen';
    }
    if (roll01 < 0.48) return 'liquid_water';
    if (roll01 < 0.72) return 'supercritical_ocean';
    if (roll01 < 0.84) return 'liquid_ammonia';
    if (roll01 < 0.93) return 'liquid_methane';
    return 'liquid_co2';
  }

  // Hot terrestrial planets (>= 620 K): supercritical fluid ocean, sulfuric cloud, or molten silicate (never cryo methane/N2!)
  if (p.surfaceTempK >= 620) {
    if (subtype === 'lava_world' || p.surfaceTempK >= 780) {
      return roll01 < 0.28 ? 'supercritical_ocean' : 'magma_silicate';
    }
    if (roll01 < 0.44) return 'supercritical_ocean';
    if (roll01 < 0.72) return 'sulfuric_cloud';
    return 'magma_silicate';
  }

  if (subtype === 'temperate_terrestrial') {
    if (roll01 < 0.64) return 'liquid_water';
    if (roll01 < 0.78) return 'liquid_ammonia';
    if (roll01 < 0.90) return 'liquid_co2';
    return 'supercritical_ocean';
  }

  if (subtype === 'eyeball_planet') {
    if (roll01 < 0.52) return 'liquid_water';
    if (roll01 < 0.72) return 'supercritical_ocean';
    if (roll01 < 0.88) return 'liquid_ammonia';
    return 'liquid_methane';
  }

  if (subtype === 'ice_moon') {
    if (roll01 < 0.34) return 'subsurface_water_ammonia';
    if (roll01 < 0.62) return 'liquid_methane';
    if (roll01 < 0.82) return 'liquid_nitrogen';
    return 'liquid_ammonia';
  }

  if (subtype === 'desert_planet') {
    if (roll01 < 0.28) return 'liquid_co2';
    if (roll01 < 0.50) return 'supercritical_ocean';
    if (roll01 < 0.68) return 'liquid_methane';
    if (roll01 < 0.82) return 'sulfuric_cloud';
    return 'dry_lithic';
  }

  if (subtype === 'carbon_diamond_planet') {
    if (roll01 < 0.34) return 'supercritical_ocean';
    if (roll01 < 0.62) return 'liquid_co2';
    if (roll01 < 0.84) return 'liquid_methane';
    return 'dry_lithic';
  }

  if (subtype === 'lava_world') {
    return roll01 < 0.36 ? 'supercritical_ocean' : 'magma_silicate';
  }

  // barren_rock
  if (roll01 < 0.24) return 'liquid_nitrogen';
  if (roll01 < 0.44) return 'liquid_methane';
  if (roll01 < 0.68) return 'dry_lithic';
  return 'radiosynthetic_vacuum';
}

export function inferCandidateSolvent(
  category: CelestialCategory, subtype: CelestialSubtypeId, physics: PhysicsData,
  roll01: number, isReal = false, realCatalogId?: number,
): SolventType {
  const preferred = preferredHabitat(category, subtype, physics, roll01, isReal, realCatalogId);
  return isReal ? preferred : resolveSurfaceHabitat(category, subtype, physics, preferred);
}

export function isSurfaceOceanSolvent(solvent: SolventType): boolean {
  return (
    solvent === 'liquid_water' ||
    solvent === 'liquid_ammonia' ||
    solvent === 'liquid_methane' ||
    solvent === 'liquid_co2' ||
    solvent === 'liquid_nitrogen' ||
    solvent === 'supercritical_ocean'
  );
}

/**
 * Real catalog overrides for Earth and iconic worlds.
 */
export function getRealCatalogBiosphere(realCatalogId: number): BiosphereProfile | null {
  if (realCatalogId === 1) {
    return {
      hasLife: true,
      complexity: 'technological',
      complexityLevel: 5,
      solvent: 'liquid_water',
      biochemistry: 'carbon_water',
      civStatus: 'active',
      kardashev: 0.73,
      archetypeName: {
        zh: '人类蓝星文明 · 碳基生物圈',
        en: 'Human Terran Civilization · Carbon Biosphere',
      },
      ecologySummary: {
        zh: '已知宇宙唯一确证拥有数百万宏微观物种与航天科技文明的液态水星球，夜面大陆点亮绵密的城市灯火。',
        en: 'The only confirmed world hosting millions of macroscopic species and a spacefaring technological civilization, its night-side continents traced in warm city lights.',
      },
      biosignature: {
        zh: '21% O₂ + CH₄ 强烈非平衡 · 夜面人造城市光谱 · 宽带射电泄漏',
        en: '21% O₂ + CH₄ disequilibrium · Night city spectra · Broadband radio leakage',
      },
      floraPalette: [0.07, 0.32, 0.13],
      biolumColor: [1.0, 0.80, 0.42],
      hasCityLights: true,
    };
  }
  return null;
}

/**
 * Deterministic astrobiology + L6 Transcendent & Dyson Swarm synthesis.
 */
interface EnvironmentInputs {
  seedHi: number;
  seedLo: number;
  timeSliceIndex: number;
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  physics: PhysicsData;
  isReal: boolean;
  realCatalogId?: number;
  hasCivilizationSparkAnomaly?: boolean;
  authoredBiosphere?: BiosphereProfile;
}

export function generateBiosphere(params: EnvironmentInputs): BiosphereProfile {
  return generateEnvironment(params).biosphere;
}

export function generateEnvironment(params: EnvironmentInputs): { solvent: SolventType; biosphere: BiosphereProfile } {
  const {
    seedHi,
    seedLo,
    timeSliceIndex,
    category,
    subtype,
    physics: p,
    isReal,
    realCatalogId,
    hasCivilizationSparkAnomaly = false,
  } = params;

  // Authored worlds keep their own reference chemistry. Procedural worlds resolve
  // the observed epoch once and pass its habitat to every dossier consumer.
  const epoch = params.authoredBiosphere || isReal ? 0 : timeSliceIndex;
  const rng = createRng(seedHi ^ 0x5b105f37, seedLo ^ (epoch * 0x9e3779b9), 0x71fe);
  const preferred = preferredHabitat(category, subtype, p, randFloat(rng), isReal, realCatalogId);
  if (params.authoredBiosphere || isReal) {
    const biosphere = params.authoredBiosphere ?? getRealCatalogBiosphere(realCatalogId ?? 0) ?? {
      ...STERILE_BIOSPHERE,
      archetypeName: { zh: '生命尚未确认', en: 'Life unconfirmed' },
      ecologySummary: { zh: '目前没有经确认的地外生命观测记录。', en: 'Life beyond Earth has yet to be confirmed.' },
      biosignature: { zh: '尚无已确认的生命特征', en: 'No confirmed biosignature' },
    };
    return { biosphere, solvent: effectiveSolvent(biosphere, preferred) };
  }
  const solvent = resolveSurfaceHabitat(category, subtype, p, preferred);
  return { solvent, biosphere: rollBiosphere(rng, p, category, subtype, preferred, solvent, hasCivilizationSparkAnomaly) };
}

function rollBiosphere(
  rng: RandomSource, p: PhysicsData, category: CelestialCategory, subtype: CelestialSubtypeId,
  preferred: SolventType, solvent: SolventType, hasCivilizationSparkAnomaly: boolean,
): BiosphereProfile {
  if (solvent === 'none') {
    return STERILE_BIOSPHERE;
  }

  // ---- DYSON SWARM STARS & PENROSE BLACK HOLES (L6 Transcendent Megastructures!) ----
  if (solvent === 'stellar_megastructure') {
    const dysonRoll = randFloat(rng);
    const eligibleStar =
      category === 'star' &&
      subtype !== 'red_supergiant' &&
      subtype !== 'blue_supergiant';
    const chance = category === 'black_hole' ? 0.015 : eligibleStar ? 0.055 : 0.008;
    if (dysonRoll > chance) {
      return STERILE_BIOSPHERE;
    }

    const pool =
      category === 'black_hole'
        ? DYSON_SWARM_L6_TEMPLATES.filter((t) => t.isBlackHole)
        : DYSON_SWARM_L6_TEMPLATES.filter((t) => !t.isBlackHole);
    const choice = pickOne(rng, pool);
    const coverage = Number(randRange(rng, 0.34, 0.92).toFixed(2));
    const kardashev = Number(
      (category === 'black_hole' ? randRange(rng, 2.35, 2.96) : randRange(rng, 1.85, 2.55)).toFixed(2),
    );
    return {
      hasLife: true,
      complexity: 'transcendent',
      complexityLevel: 6,
      solvent: 'stellar_megastructure',
      biochemistry: 'photonic_computronium',
      civStatus: 'active',
      kardashev,
      dysonCoverage: coverage,
      archetypeName: choice.archetype,
      ecologySummary: choice.ecology,
      biosignature: choice.biosignature,
      floraPalette: [0.22, 0.88, 1.0],
      biolumColor: [0.32, 0.94, 1.0],
      hasCityLights: false,
    };
  }

  // Generous base life chances across water, non-water & supercritical ocean worlds!
  let baseLifeChance = 0.14;
  // Preserve the original seed's life/complexity rolls, including previously earned life-pack cards.
  // The viable solvent selects the actual ecology template below.
  switch (preferred) {
    case 'liquid_water':
      baseLifeChance = 0.62;
      break;
    case 'supercritical_ocean':
      baseLifeChance = 0.52;
      break;
    case 'liquid_ammonia':
      baseLifeChance = 0.48;
      break;
    case 'liquid_methane':
      baseLifeChance = 0.46;
      break;
    case 'liquid_co2':
      baseLifeChance = 0.42;
      break;
    case 'liquid_nitrogen':
      baseLifeChance = 0.38;
      break;
    case 'subsurface_water_ammonia':
      baseLifeChance = 0.48;
      break;
    case 'sulfuric_cloud':
      baseLifeChance = 0.28;
      break;
    case 'gas_cloud_deck':
      baseLifeChance = 0.34;
      break;
    case 'dry_lithic':
      baseLifeChance = 0.24;
      break;
    case 'radiosynthetic_vacuum':
      baseLifeChance = 0.10;
      break;
    case 'magma_silicate':
      baseLifeChance = 0.22;
      break;
  }

  if (p.ageGyr < 0.15 && preferred !== 'magma_silicate' && preferred !== 'supercritical_ocean') {
    baseLifeChance *= 0.4;
  }

  const lifeDraw = randFloat(rng);
  if (!hasCivilizationSparkAnomaly && lifeDraw > baseLifeChance) {
    return STERILE_BIOSPHERE;
  }

  // Roll Complexity Tier (L1..L6!)
  const ageMaturity = Math.min(1, p.ageGyr / 3.0);
  let compRoll = randFloat(rng);
  if (hasCivilizationSparkAnomaly) {
    compRoll = 0.72 + compRoll * 0.28;
  }

  const liquidBonus =
    isSurfaceOceanSolvent(preferred) ? 0.065 * ageMaturity : 0.025 * ageMaturity;

  if (compRoll > 0.986 - liquidBonus * 0.35) {
    // L6 Transcendent Planetary Megacivilization!
    const l6 = pickOne(rng, TRANSCENDENT_L6_PLANETARY);
    const kardashev = Number(randRange(rng, 1.65, 2.38).toFixed(2));
    return {
      hasLife: true,
      complexity: 'transcendent',
      complexityLevel: 6,
      solvent,
      biochemistry: 'photonic_computronium',
      civStatus: 'active',
      kardashev,
      archetypeName: l6.archetype,
      ecologySummary: l6.ecology,
      biosignature: l6.biosignature,
      floraPalette: [0.18, 0.80, 0.92],
      biolumColor: [0.28, 0.96, 1.0],
      hasCityLights: true,
    };
  }

  let complexity: Exclude<LifeComplexity, 'none' | 'transcendent'>;
  if (compRoll > 0.948 - liquidBonus * 0.5) {
    complexity = 'technological';
  } else if (compRoll > 0.875 - liquidBonus) {
    complexity = 'sapient';
  } else if (compRoll > 0.71 - liquidBonus * 1.2) {
    complexity = 'macroscopic';
  } else if (compRoll > 0.44 - liquidBonus) {
    complexity = 'multicellular';
  } else {
    complexity = 'unicellular';
  }

  const tpl = BIOSPHERE_TEMPLATES[solvent];
  let bio: BiochemistryType = pickOne(rng, tpl.biochemistries);
  if (bio === 'synthetic_postbio' && complexity !== 'technological') {
    bio = tpl.biochemistries[0];
  }

  return buildBiosphereFromChoice(rng, solvent, bio, complexity);
}

function buildBiosphereFromChoice(
  rng: () => number,
  solvent: Exclude<SolventType, 'none'>,
  biochemistry: BiochemistryType,
  complexity: Exclude<LifeComplexity, 'none' | 'transcendent'>,
): BiosphereProfile {
  const niche = BIOSPHERE_TEMPLATES[solvent];
  let choice = pickOne(rng, niche.templates[complexity]);
  biochemistry = choice.biochemistry ?? biochemistry;
  const bioMeta = BIOCHEMISTRY_LABELS[biochemistry];
  const compMeta = LIFE_COMPLEXITY_LABELS[complexity];

  let civStatus: BiosphereProfile['civStatus'] = 'none';
  let kardashev: number | undefined;
  let hasCityLights = false;

  if (complexity === 'technological') {
    const isExtinct = choice.relic || randFloat(rng) < 0.22;
    if (isExtinct && !choice.relic) {
      choice = { ...choice, archetype: { zh: choice.archetype.zh + '遗址', en: choice.archetype.en + ' Relics' },
        ecology: { zh: '本土生物圈仍在延续。散布各地的工业遗构记录着昔日文明的技术水平，设备已经沉寂。',
          en: 'The native biosphere persists. Silent industrial remains record the technology of a past civilization.' },
        biosignature: { zh: '老化的人造材料光谱与废弃基址', en: 'Weathered artificial materials and abandoned foundations' } };
    }
    civStatus = isExtinct ? 'extinct_relic' : 'active';
    if (civStatus === 'active') {
      kardashev = Number(randRange(rng, 0.72, 1.55).toFixed(2));
      hasCityLights = true;
    }
  }

  const baseFlora = choice.floraOverride ?? bioMeta.floraPalette;
  const shift = (randFloat(rng) - 0.5) * 0.14;
  const floraPalette: [number, number, number] = [
    Math.max(0.03, Math.min(0.95, baseFlora[0] + shift)),
    Math.max(0.03, Math.min(0.95, baseFlora[1] - shift * 0.5)),
    Math.max(0.03, Math.min(0.95, baseFlora[2] + shift * 0.7)),
  ];

  const biolumColor: [number, number, number] = hasCityLights
    ? biochemistry === 'silicon_siloxane' || biochemistry === 'synthetic_postbio'
      ? [0.35, 0.92, 1.0]
      : biochemistry === 'carbon_cryo_azotosome' || biochemistry === 'boron_nitrogen'
        ? [0.72, 0.58, 1.0]
        : [1.0, 0.78, 0.42]
    : bioMeta.biolum;

  return {
    hasLife: true,
    complexity,
    complexityLevel: compMeta.level,
    solvent,
    biochemistry,
    civStatus,
    kardashev,
    archetypeName: choice.archetype,
    ecologySummary: choice.ecology,
    biosignature: choice.biosignature,
    floraPalette,
    biolumColor,
    hasCityLights,
  };
}

export function getSolventVisuals(solvent: SolventType) {
  return SOLVENT_LABELS[solvent];
}
