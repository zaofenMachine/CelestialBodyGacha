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
  LIFE_COMPLEXITY_LABELS,
  SOLVENT_LABELS,
} from '../data/biosphere';
import { createRng, pickOne, randFloat, randRange } from './prng';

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

/**
 * Determine the most physically compelling solvent / habitat niche for a planet, moon, or gas giant.
 */
export function inferCandidateSolvent(
  category: CelestialCategory,
  subtype: CelestialSubtypeId,
  p: PhysicsData,
  roll01: number,
): SolventType {
  if (category === 'star' || category === 'compact' || category === 'black_hole') {
    return 'none';
  }
  if (category === 'small_body') {
    // Only rare large icy/metallic bodies can host vacuum/radiosynthetic biofilms
    return p.radiusKm > 80 && roll01 < 0.22 ? 'radiosynthetic_vacuum' : 'none';
  }
  if (category === 'gas_giant') {
    if (subtype === 'brown_dwarf') {
      // Cool Y/T brown dwarfs can harbor temperate cloud decks!
      return p.surfaceTempK <= 750 ? 'gas_cloud_deck' : 'none';
    }
    if (subtype === 'hot_jupiter' && p.surfaceTempK > 1300) {
      return roll01 < 0.12 ? 'gas_cloud_deck' : 'none';
    }
    return 'gas_cloud_deck';
  }

  // Terrestrial / moons / exotic worlds
  if (subtype === 'lava_world' || p.surfaceTempK >= 700) {
    return 'magma_silicate';
  }
  if (subtype === 'ice_moon') {
    if (p.surfaceTempK >= 82 && p.surfaceTempK <= 122 && p.atmosphereAtm >= 0.4) {
      return 'liquid_methane';
    }
    if (p.surfaceTempK >= 58 && p.surfaceTempK <= 81 && p.atmosphereAtm >= 0.2 && roll01 < 0.42) {
      return 'liquid_nitrogen';
    }
    return 'subsurface_water_ammonia';
  }
  if (subtype === 'temperate_terrestrial' || subtype === 'ocean_world' || subtype === 'eyeball_planet') {
    if (p.atmosphereAtm >= 6 && p.surfaceTempK >= 220 && p.surfaceTempK <= 325 && roll01 < 0.22) {
      return 'liquid_co2';
    }
    return 'liquid_water';
  }
  if (subtype === 'desert_planet') {
    if (p.atmosphereAtm >= 12 && p.surfaceTempK >= 380 && p.surfaceTempK <= 760 && roll01 < 0.35) {
      return 'sulfuric_cloud';
    }
    if (p.atmosphereAtm >= 6 && p.surfaceTempK >= 220 && p.surfaceTempK <= 315 && roll01 < 0.35) {
      return 'liquid_co2';
    }
    if (p.surfaceTempK >= 82 && p.surfaceTempK <= 120 && p.atmosphereAtm >= 0.3 && roll01 < 0.35) {
      return 'liquid_methane';
    }
    return 'dry_lithic';
  }
  if (subtype === 'carbon_diamond_planet') {
    if (p.atmosphereAtm >= 5 && p.surfaceTempK >= 215 && p.surfaceTempK <= 330 && roll01 < 0.45) {
      return 'liquid_co2';
    }
    if (p.surfaceTempK >= 80 && p.surfaceTempK <= 125 && roll01 < 0.4) {
      return 'liquid_methane';
    }
    return p.surfaceTempK >= 650 ? 'magma_silicate' : 'dry_lithic';
  }
  // barren_rock
  if (p.surfaceTempK >= 60 && p.surfaceTempK <= 82 && p.atmosphereAtm >= 0.08 && roll01 < 0.28) {
    return 'liquid_nitrogen';
  }
  if (p.surfaceTempK >= 83 && p.surfaceTempK <= 118 && p.atmosphereAtm >= 0.2 && roll01 < 0.32) {
    return 'liquid_methane';
  }
  if (p.atmosphereAtm < 0.02) {
    return roll01 < 0.55 ? 'radiosynthetic_vacuum' : 'dry_lithic';
  }
  return 'dry_lithic';
}

/**
 * Real catalog overrides for famous life-bearing or astrobiology-iconic worlds.
 */
export function getRealCatalogBiosphere(realCatalogId: number): BiosphereProfile | null {
  // 1 = Earth!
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
 * Deterministic astrobiology synthesis driven by (seedHi, seedLo, timeSliceIndex) + physical parameters.
 * Guarantees byte-identical reproduction on share-code decode!
 */
export function generateBiosphere(params: {
  seedHi: number;
  seedLo: number;
  timeSliceIndex: number;
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  physics: PhysicsData;
  isReal: boolean;
  realCatalogId?: number;
  hasCivilizationSparkAnomaly?: boolean;
}): BiosphereProfile {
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

  if (isReal && realCatalogId !== undefined) {
    const exact = getRealCatalogBiosphere(realCatalogId);
    if (exact) return exact;
  }

  const rng = createRng(seedHi ^ 0x5b105f37, seedLo ^ (timeSliceIndex * 0x9e3779b9), 0x71fe);
  const solventRoll = randFloat(rng);
  const solvent = inferCandidateSolvent(category, subtype, p, solventRoll);

  if (solvent === 'none') {
    return STERILE_BIOSPHERE;
  }

  // Real Solar System worlds other than Earth stay realistically sterile (unless iconic exoplanets or anomalies)
  if (isReal && realCatalogId !== undefined) {
    // Iconic real exoplanets with high astrobiology potential get subtle microbial/exotic candidate biospheres!
    // 9: Kepler-452b, 10: TRAPPIST-1e, 28: K2-18b, 29: Proxima b, 13: Europa, 14: Titan, 43: Enceladus
    const exoCandidateMap: Record<
      number,
      { solvent: Exclude<SolventType, 'none'>; bio: BiochemistryType; comp: Exclude<LifeComplexity, 'none'> }
    > = {
      9: { solvent: 'liquid_water', bio: 'carbon_water', comp: 'macroscopic' },
      10: { solvent: 'liquid_water', bio: 'carbon_water', comp: 'multicellular' },
      28: { solvent: 'liquid_water', bio: 'carbon_water', comp: 'unicellular' },
      29: { solvent: 'liquid_water', bio: 'carbon_water', comp: 'unicellular' },
    };
    const cand = exoCandidateMap[realCatalogId];
    if (!cand) {
      return STERILE_BIOSPHERE;
    }
    return buildBiosphereFromChoice(rng, cand.solvent, cand.bio, cand.comp, p);
  }

  // Base probability of harboring life depends on solvent & physical hospitality
  let baseLifeChance = 0.08;
  switch (solvent) {
    case 'liquid_water':
      baseLifeChance = 0.36 + p.esi * 0.34;
      break;
    case 'subsurface_water_ammonia':
      baseLifeChance = 0.24;
      break;
    case 'liquid_methane':
      baseLifeChance = 0.26;
      break;
    case 'liquid_co2':
      baseLifeChance = 0.24;
      break;
    case 'liquid_nitrogen':
      baseLifeChance = 0.16;
      break;
    case 'sulfuric_cloud':
      baseLifeChance = 0.20;
      break;
    case 'gas_cloud_deck':
      baseLifeChance = subtype === 'sub_neptune' ? 0.22 : subtype === 'brown_dwarf' ? 0.12 : 0.16;
      break;
    case 'dry_lithic':
      baseLifeChance = 0.14;
      break;
    case 'radiosynthetic_vacuum':
      baseLifeChance = 0.07;
      break;
    case 'magma_silicate':
      baseLifeChance = 0.11;
      break;
  }

  // Young molten bombardment worlds (< 0.15 Gyr) rarely reach complex life
  if (p.ageGyr < 0.15 && solvent !== 'magma_silicate') {
    baseLifeChance *= 0.35;
  }

  const lifeDraw = randFloat(rng);
  if (!hasCivilizationSparkAnomaly && lifeDraw > baseLifeChance) {
    return STERILE_BIOSPHERE;
  }

  // Roll Complexity Tier (L1..L5) with realistic evolutionary filter + age factor
  const ageMaturity = Math.min(1, p.ageGyr / 3.2);
  let compRoll = randFloat(rng);
  if (hasCivilizationSparkAnomaly) {
    // Guarantee at least macroscopic, strong tilt toward sapient/technological
    compRoll = 0.72 + compRoll * 0.28;
  }

  // Thresholds shift slightly more favorable on older liquid-solvent worlds
  const liquidBonus =
    solvent === 'liquid_water' || solvent === 'liquid_methane' || solvent === 'liquid_co2'
      ? 0.06 * ageMaturity
      : 0.02 * ageMaturity;

  let complexity: Exclude<LifeComplexity, 'none'>;
  if (compRoll > 0.965 - liquidBonus * 0.5) {
    complexity = 'technological';
  } else if (compRoll > 0.90 - liquidBonus) {
    complexity = 'sapient';
  } else if (compRoll > 0.74 - liquidBonus * 1.3) {
    complexity = 'macroscopic';
  } else if (compRoll > 0.46 - liquidBonus) {
    complexity = 'multicellular';
  } else {
    complexity = 'unicellular';
  }

  const tpl = BIOSPHERE_TEMPLATES[solvent];
  let bio: BiochemistryType = pickOne(rng, tpl.biochemistries);
  // Post-biological synthetic civs only make sense at technological tier
  if (bio === 'synthetic_postbio' && complexity !== 'technological') {
    bio = tpl.biochemistries[0];
  }

  return buildBiosphereFromChoice(rng, solvent, bio, complexity, p);
}

function buildBiosphereFromChoice(
  rng: () => number,
  solvent: Exclude<SolventType, 'none'>,
  biochemistry: BiochemistryType,
  complexity: Exclude<LifeComplexity, 'none'>,
  p: PhysicsData,
): BiosphereProfile {
  const niche = BIOSPHERE_TEMPLATES[solvent];
  const choice = pickOne(rng, niche.templates[complexity]);
  const bioMeta = BIOCHEMISTRY_LABELS[biochemistry];
  const compMeta = LIFE_COMPLEXITY_LABELS[complexity];

  // Determine whether a technological civ is active (glowing city lights) or a silent relic
  let civStatus: BiosphereProfile['civStatus'] = 'none';
  let kardashev: number | undefined;
  let hasCityLights = false;

  if (complexity === 'technological') {
    const isExtinct = choice.archetype.en.toLowerCase().includes('relic') || randFloat(rng) < 0.24;
    civStatus = isExtinct ? 'extinct_relic' : 'active';
    if (civStatus === 'active') {
      kardashev = Number(randRange(rng, 0.72, 1.85).toFixed(2));
      hasCityLights = true;
    }
  }

  // Subtle per-seed flora palette variation
  const baseFlora = choice.floraOverride ?? bioMeta.floraPalette;
  const shift = (randFloat(rng) - 0.5) * 0.14;
  const floraPalette: [number, number, number] = [
    Math.max(0.03, Math.min(0.95, baseFlora[0] + shift)),
    Math.max(0.03, Math.min(0.95, baseFlora[1] - shift * 0.5)),
    Math.max(0.03, Math.min(0.95, baseFlora[2] + shift * 0.7)),
  ];

  // Active city lights glow warm gold or cyan depending on biochemistry
  const biolumColor: [number, number, number] = hasCityLights
    ? biochemistry === 'silicon_siloxane' || biochemistry === 'synthetic_postbio'
      ? [0.35, 0.92, 1.0]
      : biochemistry === 'carbon_cryo_azotosome'
        ? [0.72, 0.58, 1.0]
        : [1.0, 0.78, 0.42]
    : bioMeta.biolum;

  // Avoid unused parameter warning while keeping p available for future refinements
  void p;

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
