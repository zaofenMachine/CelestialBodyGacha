import type { CelestialCategory, CelestialSubtypeId, LocalizedText } from '../types/celestial';
import { tx } from '../data/taxonomy';
import { createRng, pickOne, randInt, type RandomSource } from './prng';

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const PLANET_LETTERS = ['b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const ROMAN_NUMERALS = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'] as const;
const GREEK_BAYER = [
  'Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Theta',
  'Iota', 'Kappa', 'Lambda', 'Mu', 'Nu', 'Xi', 'Omicron', 'Pi', 'Rho',
  'Sigma', 'Tau', 'Upsilon', 'Phi', 'Chi', 'Psi', 'Omega',
] as const;

const CONSTELLATIONS_ABBR = [
  'Car', 'Vel', 'Cyg', 'Eri', 'Pav', 'Cen', 'Dra', 'Hya', 'Lyr', 'Aql',
  'Per', 'Ori', 'Cet', 'Tau', 'Cru', 'For', 'Tuc', 'Nor', 'Ind', 'Pyx',
  'Dor', 'Scl', 'Pic', 'Pup', 'Sco', 'Sgr', 'Cas', 'Cep', 'Aur', 'Gem',
] as const;

/** Crisp astronomical / Latin / sci-fi frontier roots (zero medieval/poetic clutter). */
const SCI_FI_ROOTS = [
  'Vespera', 'Aurelia', 'Kestrel', 'Helios', 'Nereid', 'Calypso', 'Hyperion', 'Aether',
  'Meridian', 'Zenith', 'Borealis', 'Zephyr', 'Halcyon', 'Elysium', 'Valhalla', 'Aegis',
  'Kronos', 'Tethys', 'Erebus', 'Nomad', 'Valkyrie', 'Sovereign', 'Altair', 'Polaris',
  'Cassini', 'Solis', 'Cygnus', 'Carina', 'Vela', 'Draco', 'Perseus', 'Aquila',
  'Hydra', 'Fornax', 'Pyxis', 'Norma', 'Tucana', 'Lyra', 'Vega', 'Rigel',
  'Deneb', 'Antlia', 'Dorado', 'Caelum', 'Circinus', 'Volans', 'Crater', 'Sextans',
  'Corvus', 'Columba', 'Mensa', 'Reticulum', 'Octans', 'Chamaeleon', 'Apus', 'Ara',
  'Cinder', 'Ferrum', 'Obsidian', 'Stratos', 'Solstice', 'Aphelion', 'Perihelion', 'Parallax',
] as const;

const EXOPLANET_SURVEYS = [
  'TOI', 'Kepler', 'K2', 'GJ', 'LHS', 'WASP', 'HAT-P', 'CoRoT', 'NGTS', 'KELT', 'HATS', 'EPIC',
] as const;

const STAR_CATALOGS = ['HD', 'HIP', 'TYC', 'GSC', 'HR', 'GJ', 'LHS'] as const;

const pad = (n: number, len: number) => String(n).padStart(len, '0');

function coordTag(rng: RandomSource, compact = false): string {
  const raH = pad(randInt(rng, 0, 23), 2);
  const raM = pad(randInt(rng, 0, 59), 2);
  const sign = rng() < 0.5 ? '+' : '-';
  const dec = pad(randInt(rng, 0, 82), 2);
  if (compact) return `J${raH}${raM}${sign}${dec}`;
  return `J${raH}${raM}${sign}${dec}${pad(randInt(rng, 0, 59), 2)}`;
}

function twoLetters(rng: RandomSource): string {
  return LETTERS[randInt(rng, 0, LETTERS.length - 1)] + LETTERS[randInt(rng, 0, LETTERS.length - 1)];
}

/** Authentic SpaceEngine procedural hierarchical address (e.g. RS 8474-1353-7-1046722-418 4). */
function spaceEngineFullCode(
  rng: RandomSource,
  category: CelestialCategory,
  subtype: CelestialSubtypeId,
): { shortStar: string; fullDesignation: string; planetIdx: number; moonIdx: number } {
  const prefix = category === 'black_hole' || category === 'compact'
    ? (rng() < 0.55 ? 'RSC' : 'RS')
    : (rng() < 0.22 ? 'RSC' : 'RS');
  const octree = randInt(rng, 1000, 9999);
  const sector = randInt(rng, 100, 3999);
  const block = randInt(rng, 0, 8);
  const cluster = randInt(rng, 10000, 1999999);
  const starNum = randInt(rng, 1, 999);
  const planetIdx = randInt(rng, 1, 9);
  const moonIdx = randInt(rng, 1, 4);
  const comp = rng() < 0.18 ? (rng() < 0.65 ? ' A' : ' B') : '';
  const shortStar = `${prefix} ${octree}-${sector}${comp}`;
  const fullStar = `${prefix} ${octree}-${sector}-${block}-${cluster}-${starNum}${comp}`;

  if (subtype === 'ice_moon') {
    return { shortStar, fullDesignation: `${fullStar} ${planetIdx}.${moonIdx}`, planetIdx, moonIdx };
  }
  if (category === 'terrestrial' || (category === 'gas_giant' && subtype !== 'brown_dwarf')) {
    return { shortStar, fullDesignation: `${fullStar} ${planetIdx}`, planetIdx, moonIdx };
  }
  if (category === 'small_body') {
    return { shortStar, fullDesignation: `${fullStar} ${planetIdx}.${randInt(rng, 10, 99)}`, planetIdx, moonIdx };
  }
  return { shortStar, fullDesignation: fullStar, planetIdx, moonIdx };
}

function generateSmallBodyName(rng: RandomSource, subtype: CelestialSubtypeId): string {
  const year = randInt(rng, 2026, 2049);
  if (subtype === 'long_period_comet') {
    const roll = rng();
    if (roll < 0.45) {
      const halfMonth = LETTERS[randInt(rng, 0, LETTERS.length - 1)];
      return `C/${year} ${halfMonth}${randInt(rng, 1, 18)}`;
    }
    if (roll < 0.78) {
      const halfMonth = LETTERS[randInt(rng, 0, LETTERS.length - 1)];
      return `C/${year} ${halfMonth}${randInt(rng, 1, 9)} (${pickOne(rng, SCI_FI_ROOTS)})`;
    }
    return `${randInt(rng, 210, 799)}P/${pickOne(rng, SCI_FI_ROOTS)}`;
  }
  if (subtype === 'interstellar_visitor') {
    const roll = rng();
    if (roll < 0.45) return `${randInt(rng, 3, 29)}I/${year} ${LETTERS[randInt(rng, 0, LETTERS.length - 1)]}${randInt(rng, 1, 9)}`;
    if (roll < 0.75) return `A/${year} ${twoLetters(rng)}${randInt(rng, 1, 24)}`;
    return `${randInt(rng, 3, 19)}I/${pickOne(rng, SCI_FI_ROOTS)}`;
  }
  if (subtype === 'kuiper_object') {
    const roll = rng();
    if (roll < 0.5) return `${year} ${twoLetters(rng)}${randInt(rng, 10, 299)}`;
    if (roll < 0.8) return `(${randInt(rng, 100000, 699999)}) ${year} ${twoLetters(rng)}${randInt(rng, 1, 99)}`;
    return `(${randInt(rng, 120000, 599999)}) ${pickOne(rng, SCI_FI_ROOTS)}`;
  }
  // Silicate, carbonaceous, and metallic asteroids
  const roll = rng();
  if (roll < 0.42) return `(${randInt(rng, 10000, 199999)}) ${year} ${twoLetters(rng)}${randInt(rng, 1, 49)}`;
  if (roll < 0.74) return `${year} ${twoLetters(rng)}${randInt(rng, 1, 199)}`;
  return `(${randInt(rng, 10000, 149999)}) ${pickOne(rng, SCI_FI_ROOTS)}`;
}

function generatePlanetOrMoonName(
  rng: RandomSource,
  subtype: CelestialSubtypeId,
  se: { shortStar: string; planetIdx: number; moonIdx: number },
): string {
  const isMoon = subtype === 'ice_moon';
  const roll = rng();

  if (isMoon) {
    if (roll < 0.36) {
      return `${se.shortStar} ${se.planetIdx}.${se.moonIdx}`;
    }
    if (roll < 0.70) {
      const survey = pickOne(rng, EXOPLANET_SURVEYS);
      const num = survey === 'EPIC' ? randInt(rng, 20001, 29999) : randInt(rng, 101, 8999);
      const pLet = pickOne(rng, PLANET_LETTERS);
      const mRom = ROMAN_NUMERALS[randInt(rng, 0, 3)];
      return `${survey}-${num} ${pLet}-${mRom}`;
    }
    const root = pickOne(rng, SCI_FI_ROOTS);
    return rng() < 0.5
      ? `${root} ${pickOne(rng, ROMAN_NUMERALS)}-${PLANET_LETTERS[randInt(rng, 0, 3)]}`
      : `${root}-${randInt(rng, 2, 99)} ${pickOne(rng, PLANET_LETTERS)}-${ROMAN_NUMERALS[randInt(rng, 0, 2)]}`;
  }

  // Style 1: SpaceEngine direct catalog designation (e.g. RS 8474-1353 4)
  if (roll < 0.30) {
    return `${se.shortStar} ${se.planetIdx}`;
  }
  // Style 2: Real exoplanet transit/RV catalog style (TOI / Kepler / KOI / HD / GJ / WASP)
  if (roll < 0.66) {
    const subRoll = rng();
    if (subRoll < 0.16) {
      return `KOI-${randInt(rng, 1000, 9999)}.0${randInt(rng, 1, 6)}`;
    }
    if (subRoll < 0.32) {
      return `HD ${randInt(rng, 10000, 299999)} ${pickOne(rng, PLANET_LETTERS)}`;
    }
    if (subRoll < 0.44) {
      return `HIP ${randInt(rng, 10000, 119999)} ${pickOne(rng, PLANET_LETTERS)}`;
    }
    const survey = pickOne(rng, EXOPLANET_SURVEYS);
    const num = survey === 'EPIC'
      ? randInt(rng, 20100, 25999)
      : survey === 'WASP' || survey === 'HAT-P' || survey === 'KELT'
        ? randInt(rng, 12, 599)
        : randInt(rng, 104, 8999);
    return `${survey}-${num} ${pickOne(rng, PLANET_LETTERS)}`;
  }
  // Style 3: Sector Bayer code (e.g. Sigma-418 Car b) OR Sci-fi frontier root + numeral/letter
  if (roll < 0.80) {
    const greek = pickOne(rng, GREEK_BAYER);
    const cons = pickOne(rng, CONSTELLATIONS_ABBR);
    const sector = randInt(rng, 12, 998);
    return rng() < 0.55
      ? `${greek}-${sector} ${cons} ${pickOne(rng, PLANET_LETTERS)}`
      : `${greek}-${sector} ${cons} ${pickOne(rng, ROMAN_NUMERALS)}`;
  }
  const root = pickOne(rng, SCI_FI_ROOTS);
  const fmt = rng();
  if (fmt < 0.45) return `${root}-${randInt(rng, 2, 799)} ${pickOne(rng, PLANET_LETTERS)}`;
  if (fmt < 0.78) return `${root} ${pickOne(rng, ROMAN_NUMERALS)}`;
  return `${root} ${LETTERS[randInt(rng, 0, LETTERS.length - 1)]}${randInt(rng, 1, 9)}-${pickOne(rng, PLANET_LETTERS)}`;
}

function generateBrownDwarfName(rng: RandomSource): string {
  const prefix = pickOne(rng, ['WISE', '2MASS', 'ULAS', 'DENIS', 'CFBDS', 'PSO', 'SDSS', 'LSR'] as const);
  return `${prefix} ${coordTag(rng, true)}`;
}

function generateStarName(
  rng: RandomSource,
  subtype: CelestialSubtypeId,
  se: { shortStar: string },
): string {
  const roll = rng();
  if (roll < 0.30) return se.shortStar;
  if (roll < 0.68) {
    const cat = pickOne(rng, STAR_CATALOGS);
    if (cat === 'TYC') return `TYC ${randInt(rng, 1000, 8999)}-${randInt(rng, 10, 999)}`;
    if (cat === 'GSC') return `GSC ${pad(randInt(rng, 100, 8999), 4)}-${randInt(rng, 100, 999)}`;
    if (cat === 'HD') return `HD ${randInt(rng, 10000, 349999)}`;
    if (cat === 'HIP') return `HIP ${randInt(rng, 1000, 118999)}`;
    if (cat === 'HR') return `HR ${randInt(rng, 1000, 9110)}`;
    return `${cat} ${randInt(rng, 100, 8999)}`;
  }
  if (roll < 0.84) {
    if ((subtype === 'blue_giant_ob' || subtype === 'blue_supergiant') && rng() < 0.45) {
      return `WR ${randInt(rng, 110, 699)}${rng() < 0.4 ? 'a' : ''}`;
    }
    return `V${randInt(rng, 300, 4999)} ${pickOne(rng, CONSTELLATIONS_ABBR)}`;
  }
  const root = pickOne(rng, SCI_FI_ROOTS);
  return rng() < 0.55
    ? `${pickOne(rng, GREEK_BAYER)}-${randInt(rng, 12, 998)} ${pickOne(rng, CONSTELLATIONS_ABBR)}`
    : `${root}-${randInt(rng, 10, 999)} ${rng() < 0.7 ? 'A' : 'B'}`;
}

function generateCompactName(rng: RandomSource, subtype: CelestialSubtypeId): string {
  if (subtype === 'white_dwarf') {
    const roll = rng();
    if (roll < 0.48) return `WD ${pad(randInt(rng, 0, 23), 2)}${pad(randInt(rng, 0, 59), 2)}${rng() < 0.5 ? '+' : '-'}${pad(randInt(rng, 0, 799), 3)}`;
    if (roll < 0.76) return `WD ${coordTag(rng, true)}`;
    return pickOne(rng, ['GD', 'LP', 'PG', 'BPM', 'EGGR'] as const) + ` ${randInt(rng, 10, 999)}-${randInt(rng, 10, 499)}`;
  }
  if (subtype === 'magnetar') {
    const roll = rng();
    if (roll < 0.45) return `SGR ${coordTag(rng, false)}`;
    if (roll < 0.75) return `1E ${pad(randInt(rng, 0, 23), 2)}${pad(randInt(rng, 0, 59), 2)}${rng() < 0.5 ? '+' : '-'}${pad(randInt(rng, 0, 79), 2)}${pad(randInt(rng, 0, 59), 2)}`;
    return `Swift ${coordTag(rng, true)}`;
  }
  if (subtype === 'xray_pulsar') {
    const roll = rng();
    if (roll < 0.42) return `XTE ${coordTag(rng, true)}`;
    if (roll < 0.72) return `${pickOne(rng, CONSTELLATIONS_ABBR)} X-${randInt(rng, 2, 49)}`;
    return `MAXI ${coordTag(rng, true)}`;
  }
  // Neutron star & millisecond pulsar
  const roll = rng();
  if (roll < 0.65) return `PSR ${coordTag(rng, false)}`;
  if (roll < 0.86) return `PSR B${pad(randInt(rng, 0, 23), 2)}${pad(randInt(rng, 0, 59), 2)}${rng() < 0.5 ? '+' : '-'}${pad(randInt(rng, 0, 79), 2)}`;
  return `NS ${coordTag(rng, true)}`;
}

function generateBlackHoleName(rng: RandomSource, subtype: CelestialSubtypeId): string {
  if (subtype === 'stellar_black_hole') {
    const roll = rng();
    if (roll < 0.30) return `XTE ${coordTag(rng, true)}`;
    if (roll < 0.55) return `GRO ${coordTag(rng, true)}`;
    if (roll < 0.78) return `MAXI ${coordTag(rng, true)}`;
    return `${pickOne(rng, CONSTELLATIONS_ABBR)} X-${randInt(rng, 3, 64)}`;
  }
  if (subtype === 'intermediate_black_hole') {
    const roll = rng();
    if (roll < 0.40) return `HLX-${randInt(rng, 10, 999)}`;
    if (roll < 0.72) return `NGC ${randInt(rng, 100, 7840)}-X${randInt(rng, 1, 6)}`;
    return `IMBH ${coordTag(rng, true)}`;
  }
  // Supermassive black holes
  const roll = rng();
  if (roll < 0.32) return `NGC ${randInt(rng, 100, 7840)}*`;
  if (roll < 0.52) return `IC ${randInt(rng, 100, 5386)}*`;
  if (roll < 0.72) return `TON ${randInt(rng, 100, 1599)}`;
  if (roll < 0.88) return `QSO ${coordTag(rng, true)}`;
  return `3C ${randInt(rng, 100, 499)}*`;
}

/**
 * Generates deterministic, epoch-invariant SpaceEngine / IAU astronomical names and
 * full hierarchical deep-space designations for procedural celestial bodies.
 */
export function generateProceduralIdentityName(
  seedHi: number,
  seedLo: number,
  category: CelestialCategory,
  subtype: CelestialSubtypeId,
): { name: LocalizedText; designation: string } {
  const rng = createRng(seedHi, seedLo, 0x5e7a1);
  const se = spaceEngineFullCode(rng, category, subtype);

  let label: string;
  if (category === 'small_body') {
    label = generateSmallBodyName(rng, subtype);
  } else if (subtype === 'brown_dwarf') {
    label = generateBrownDwarfName(rng);
  } else if (category === 'terrestrial' || category === 'gas_giant') {
    label = generatePlanetOrMoonName(rng, subtype, se);
  } else if (category === 'star') {
    label = generateStarName(rng, subtype, se);
  } else if (category === 'compact') {
    label = generateCompactName(rng, subtype);
  } else {
    label = generateBlackHoleName(rng, subtype);
  }

  return {
    name: tx(label, label),
    designation: se.fullDesignation,
  };
}
