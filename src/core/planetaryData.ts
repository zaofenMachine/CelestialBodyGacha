import type {
  AnomalyTag,
  AtmosphereDetail,
  BiosphereProfile,
  CelestialCategory,
  CelestialSubtypeId,
  ChemicalComponent,
  CompanionSystem,
  LocalizedText,
  OceanDetail,
  OrbitalDetail,
  PhysicsData,
  RingStyle,
} from '../types/celestial';
import { AU_KM, CATALOG_MOONS, CATALOG_ORBITS, DAYS_PER_YEAR } from '../data/orbits';
import { supercriticalFluid, supportsSurfaceLiquid, supportsMagmaSea } from './surfacePhase';
import { SOLAR_MASS, SOLAR_RADIUS_KM } from '../data/taxonomy';
import { REAL_CATALOG_MAP } from '../data/realCatalog';
import { clamp, createRng, pickOne, randFloat, randInt, randRange, significant } from './prng';

const tx = (zh: string, en: string): LocalizedText => ({ zh, en });

const sameText = (value: string) => tx(value, value);
const GRAVITATIONAL_CONSTANT = 6.67430e-11;
const solarHost = tx('太阳 · G2V 黄矮星', 'Sun · G2V yellow dwarf');
const localArm = tx('银河猎户旋臂', 'Milky Way · Orion Arm');
const hosts = [
  { name: tx('M3V 红矮星', 'M3V red dwarf'), mass: 0.36, luminosity: 0.016, tempK: 3400 },
  { name: tx('K5V 橙矮星', 'K5V orange dwarf'), mass: 0.70, luminosity: 0.17, tempK: 4400 },
  { name: tx('G2V 黄矮星', 'G2V yellow dwarf'), mass: 1, luminosity: 1, tempK: 5772 },
  { name: tx('F5V 黄白星', 'F5V yellow-white star'), mass: 1.33, luminosity: 3.1, tempK: 6500 },
  { name: tx('A5V 白色主序星', 'A5V white star'), mass: 1.86, luminosity: 9, tempK: 8200 },
];
const auNumber = (au: number) => au < 0.01 ? String(Number(au.toPrecision(3))) : au.toFixed(au < 0.2 ? 3 : 2);
const kmNumber = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

function periodDisplay(days: number): LocalizedText {
  if (days < 1) {
    const hours = Number((days * 24).toPrecision(3));
    return tx(hours + ' 小时', hours + ' hr');
  }
  if (days >= 2 * DAYS_PER_YEAR) {
    const years = Number((days / DAYS_PER_YEAR).toFixed(2));
    return tx(years + ' 年', years + ' yr');
  }
  const value = Number(days.toFixed(2));
  return tx(value + ' 天', value + ' d');
}

function irradiationZone(relativeAu: number) {
  if (relativeAu < 0.5) return tx('炽热近轨', 'Scorching inner orbit');
  if (relativeAu < 0.95) return tx('宜居带内侧', 'Interior to habitable zone');
  if (relativeAu <= 1.67) return tx('宜居带内', 'Within habitable zone');
  if (relativeAu >= 2.7) return tx('雪线之外', 'Beyond the snow line');
  return tx('宜居带外侧', 'Exterior to habitable zone');
}

function seasons(deg: number) {
  if (deg >= 60 && deg <= 120) return tx('侧躺极昼夜', 'Sideways polar seasons');
  if (deg > 90) return tx('逆向自转', 'Retrograde spin');
  if (deg < 10) return tx('季节温差微弱', 'Mild seasons');
  return tx('四季分明', 'Distinct seasons');
}

export interface OrbitReference {
  irradiationTempK: number;
  maxRadiusKm: number;
  wandering: boolean;
}

export function minimumSpinHours(massKg: number, radiusKm: number): number {
  // Keep the equator below centrifugal break-up for a gravitationally bound sphere.
  return 1.05 * (2 * Math.PI / 3600) * Math.sqrt((radiusKm * 1000) ** 3 / (GRAVITATIONAL_CONSTANT * massKg));
}

export function escapeSpeedKmS(p: PhysicsData): number {
  return Math.sqrt(2 * GRAVITATIONAL_CONSTANT * p.massKg / (p.radiusKm * 1000)) / 1000;
}

export function generateOrbitalDetail(params: {
  seedHi: number; seedLo: number; realCatalogId?: number;
  category: CelestialCategory; subtype: CelestialSubtypeId; physics: PhysicsData;
  companions: CompanionSystem; anomalies: AnomalyTag[]; reference?: OrbitReference; isFictional?: boolean;
}): OrbitalDetail {
  const { seedHi, seedLo, realCatalogId: id, category, subtype, physics, companions, anomalies } = params;
  const rng = createRng(seedHi, seedLo, 0x0ab17);
  const ref = CATALOG_ORBITS[id ?? -1];
  const moon = CATALOG_MOONS[id ?? -1];
  const modelTilt = Number((rng() < 0.09 ? randRange(rng, 75, 179) : randRange(rng, 0, 48)).toFixed(1));
  const escapeVelocityKmS = escapeSpeedKmS(physics);
  const orientation = (deg: number, note: LocalizedText, model = false) => ({
    axialTiltDeg: deg,
    axialTiltDisplay: tx(
      (model ? '模型 ' : '') + deg + '° · ' + note.zh,
      (model ? 'Model ' : '') + deg + '° · ' + note.en,
    ),
    escapeVelocityKmS,
  });

  if (category === 'star' || category === 'compact' || category === 'black_hole') {
    const neighborhood = id === 3 ? tx('TON 618 类星体核心', 'TON 618 quasar nucleus')
      : id === 5 ? tx('M87 星系核心', 'M87 galactic nucleus')
      : id === 11 ? tx('大麦哲伦云 · R136 星团', 'Large Magellanic Cloud · R136')
      : id === 4 || subtype === 'supermassive_black_hole' ? tx('星系核心', 'Galactic nucleus')
      : physics.distanceLy < 1000 ? localArm : tx('宿主星系恒星区', 'Host galaxy stellar field');
    const spin = id === 2 ? orientation(7.25, tx('相对黄道面', 'Relative to the ecliptic'))
      : orientation(modelTilt, tx('自转轴参考方位', 'Spin-axis orientation'), true);
    if (category === 'black_hole') {
      const radiusKm = 2 * GRAVITATIONAL_CONSTANT * physics.massKg / 299_792_458 ** 2 / 1000;
      return { ...spin, kind: 'stellar_hz', distanceLabel: tx('史瓦西半径', 'Schwarzschild radius'),
        distanceDisplay: sameText(radiusKm >= AU_KM * 0.1 ? auNumber(radiusKm / AU_KM) + ' AU' : kmNumber.format(radiusKm) + ' km'),
        hostSummary: neighborhood, zoneTag: tx('无自旋视界尺度', 'Non-spinning horizon scale') };
    }
    const scale = Math.sqrt(physics.luminositySolar);
    return { ...spin, kind: 'stellar_hz', distanceLabel: tx('恒星宜居带', 'Stellar habitable zone'),
      distanceDisplay: sameText(auNumber(scale * 0.95) + '–' + auNumber(scale * 1.67) + ' AU'),
      hostSummary: neighborhood, zoneTag: category === 'compact'
        ? tx('等辐照带 · 强辐射', 'Equivalent flux · intense radiation')
        : tx('液态水辐照范围', 'Liquid-water flux range') };
  }
  if (subtype === 'interstellar_visitor' || (params.reference?.wandering ?? anomalies.some(a => a.id === 'rogue_dark'))) {
    return { ...orientation(modelTilt, tx('无恒星季节', 'No stellar seasons'), id !== undefined),
      kind: 'rogue', distanceLabel: tx('轨道状态', 'Orbital status'), distanceDisplay: tx('星际流浪', 'Interstellar drifter'),
      hostSummary: tx('无束缚母星', 'No bound host'), zoneTag: tx('非束缚轨道', 'Unbound trajectory') };
  }
  if (companions.kind === 'satellite' && companions.parentName) {
    const parentMassKg = randRange(rng, 0.4, 3) * 1.898e27;
    const sampledKm = Math.round(randRange(rng, 220_000, 2_000_000));
    const moonRadius = params.reference?.maxRadiusKm ?? physics.radiusKm;
    const km = moon?.km ?? (params.reference
      ? Math.max(sampledKm, 71492 + moonRadius, 2.44 * moonRadius * Math.cbrt(parentMassKg / physics.massKg))
      : sampledKm);
    const days = moon?.days ?? 2 * Math.PI * Math.sqrt((km * 1000) ** 3 / (GRAVITATIONAL_CONSTANT * (parentMassKg + physics.massKg))) / 86_400;
    return { ...orientation(moon?.tilt ?? 0.1, tx('潮汐锁定 · 同面朝向主星', 'Tidally locked to primary'), !!moon && moon.tilt === undefined),
      kind: 'moon_orbit', distanceLabel: tx('距主行星距离', 'Distance to parent planet'),
      distanceDisplay: sameText(kmNumber.format(km) + ' km'), orbitalDistanceAu: km / AU_KM, orbitalPeriodDisplay: periodDisplay(days),
      synchronousRotationHours: days * 24,
      hostSummary: tx('绕行' + companions.parentName.zh, 'Orbits ' + companions.parentName.en),
      zoneTag: id === 52 ? tx('逆行卫星轨道', 'Retrograde moon orbit') : tx('卫星轨道', 'Satellite orbit') };
  }
  if (id === 6 || id === 25) {
    // The impactor's pre-impact elements and the J1407 eclipse candidate's orbit are unresolved.
    return { ...orientation(modelTilt, tx('轴向估算', 'Estimated orientation'), true),
      kind: 'planet_orbit', distanceLabel: tx('距母星距离', 'Distance to host star'),
      distanceDisplay: tx('轨道未确定', 'Orbit undetermined'), hostSummary: id === 6 ? solarHost : sameText('J1407 · K5V'),
      zoneTag: id === 6 ? tx('地球撞击轨道', 'Earth impact trajectory') : tx('候选伴星', 'Candidate companion') };
  }
  // Sample the primary from the system identity. A hot surface may also be heated by accretion.
  const procedural = id === undefined && !params.isFictional;
  const candidates = procedural ? hosts : hosts.filter(h => h.tempK > Math.SQRT2 * physics.surfaceTempK);
  const host = pickOne(rng, candidates.length ? candidates : hosts.slice(-1));
  const luminosity = ref ? ref.luminosity ?? 1 : host.luminosity;
  const irradiation = params.reference?.irradiationTempK ?? physics.surfaceTempK;
  let au = ref?.au ?? Math.sqrt(luminosity) * (278.3 / irradiation) ** 2;
  let stableSatelliteOuterKm: number | undefined;
  if (procedural) {
    const radius = params.reference?.maxRadiusKm ?? physics.radiusKm;
    const primaryRadiusKm = SOLAR_RADIUS_KM * Math.sqrt(luminosity) * (5772 / host.tempK) ** 2;
    const massRatio = physics.massKg / (host.mass * SOLAR_MASS);
    // Fluid Roche separation and clearance both use the largest radius on this track.
    au = Math.max(au, 1.01 * (primaryRadiusKm + radius) / AU_KM, 2.44 * radius / (Math.cbrt(massRatio) * AU_KM));
    au = significant(au);
    stableSatelliteOuterKm = significant(0.48 * au * AU_KM * Math.cbrt(massRatio / 3));
  }
  const days = ref?.days ?? DAYS_PER_YEAR * Math.sqrt(au ** 3 / host.mass);
  const locked = subtype === 'eyeball_planet' || au < 0.06;
  const tilt = ref?.tilt ?? (locked ? 0.1 : modelTilt);
  return { ...orientation(tilt, locked ? tx('潮汐锁定 · 永昼永夜', 'Tidally locked · permanent day/night') : seasons(tilt),
      !!ref && ref.tilt === undefined),
    kind: 'planet_orbit', distanceLabel: tx('距母星距离', 'Distance to host star'),
    distanceDisplay: sameText(auNumber(au) + ' AU'), orbitalDistanceAu: au, orbitalPeriodDisplay: periodDisplay(days),
    ...(locked ? { synchronousRotationHours: days * 24 } : {}),
    ...(procedural ? { equilibriumTempK: significant(278.3 * luminosity ** 0.25 / Math.sqrt(au)), stableSatelliteOuterKm } : {}),
    hostSummary: ref ? (ref.host ? sameText(ref.host) : solarHost) : host.name,
    zoneTag: irradiationZone(au / Math.sqrt(luminosity)) };
}

export function constrainMoons(companions: CompanionSystem, orbit: OrbitalDetail, p: PhysicsData): CompanionSystem {
  if (!companions.moonCount || orbit.stableSatelliteOuterKm === undefined) return companions;
  // A representative rocky moon must fit outside the planet and its fluid Roche limit.
  const innerKm = Math.max(p.radiusKm * 1.05, 2.44 * p.radiusKm * Math.cbrt(p.densityGcm3 / 3));
  if (orbit.stableSatelliteOuterKm > innerKm) return companions;
  return { ...companions, moonCount: 0, majorMoonsCount: 0,
    note: tx('恒星潮汐限制了卫星轨道的稳定范围。', 'Stellar tides leave no stable orbit for a model moon.') };
}

const chem = (formula: string, zh: string, en: string, percent: number, color: string): ChemicalComponent => ({
  formula,
  name: tx(zh, en),
  percent: Number(percent.toFixed(2)),
  color,
});

function normalizeComposition(items: ChemicalComponent[]): ChemicalComponent[] {
  const total = items.reduce((s, x) => s + Math.max(0, x.percent), 0);
  if (total <= 0) return [];
  return items
    .filter((x) => x.percent > 0.005)
    .map((x) => ({ ...x, percent: Number(((x.percent / total) * 100).toFixed(2)) }))
    .sort((a, b) => b.percent - a.percent);
}

/**
 * Real NASA/JPL/ESA/Cassini/New Horizons/Dawn equirectangular maps for ALL 19
 * hydrostatic-equilibrium Solar System bodies in realCatalog.ts (excluding irregular small rocks).
 */
export const REAL_SOLAR_TEXTURES: Readonly<
  Record<number, { surface: string; night?: string; aux?: string }>
> = {
  1: {
    surface: 'textures/solar/earth.webp',
    night: 'textures/solar/earth_night.webp',
    aux: 'textures/solar/earth_aux.webp',
  },
  13: { surface: 'textures/solar/jupiter.webp' },
  14: { surface: 'textures/solar/saturn.webp' },
  15: { surface: 'textures/solar/europa.webp' },
  16: { surface: 'textures/solar/titan.webp' },
  34: { surface: 'textures/solar/moon.webp' },
  35: { surface: 'textures/solar/mars.webp' },
  36: { surface: 'textures/solar/venus.webp' },
  37: { surface: 'textures/solar/mercury.webp' },
  38: { surface: 'textures/solar/pluto.webp' },
  42: { surface: 'textures/solar/ceres.webp', aux: 'textures/solar/ceres_relief.webp' },
  44: { surface: 'textures/solar/enceladus.webp' },
  47: { surface: 'textures/solar/uranus.webp' },
  48: { surface: 'textures/solar/neptune.webp' },
  49: { surface: 'textures/solar/io.webp', night: 'textures/solar/io_night.webp' },
  50: { surface: 'textures/solar/ganymede.webp' },
  51: { surface: 'textures/solar/callisto.webp' },
  52: { surface: 'textures/solar/triton.webp' },
  53: { surface: 'textures/solar/charon.webp' },
};

/**
 * Diverse, well-proportioned planetary ring styles & geometry.
 */
export function selectRingGeometry(params: {
  subtype: CelestialSubtypeId;
  category: CelestialCategory;
  realCatalogId?: number;
  hasRings: boolean;
  rng: () => number;
}): {
  ringStyle: RingStyle;
  ringInner: number;
  ringOuter: number;
  ringDensity: number;
} {
  const { subtype, realCatalogId, hasRings, rng } = params;
  if (!hasRings) {
    return { ringStyle: 'delicate_uranus', ringInner: 1.4, ringOuter: 1.65, ringDensity: 0 };
  }

  // Real Solar System & iconic ringed bodies
  if (realCatalogId === 14) {
    // Saturn: classic proportional C/B/Cassini/A/F rings
    return { ringStyle: 'saturn_classic', ringInner: 1.24, ringOuter: 2.26, ringDensity: 0.88 };
  }
  if (realCatalogId === 47) {
    // Uranus: razor-thin dark delicate narrow rings
    return { ringStyle: 'delicate_uranus', ringInner: 1.56, ringOuter: 1.98, ringDensity: 0.42 };
  }
  if (realCatalogId === 48) {
    // Neptune: faint wispy arcs
    return { ringStyle: 'faint_gossamer', ringInner: 1.58, ringOuter: 2.15, ringDensity: 0.28 };
  }
  if (realCatalogId === 13) {
    // Jupiter: gossamer dust ring
    return { ringStyle: 'faint_gossamer', ringInner: 1.38, ringOuter: 1.88, ringDensity: 0.22 };
  }
  if (realCatalogId === 25) {
    // J1407b: dramatic wide multi-gap super ring
    return {
      ringStyle: 'super_ring',
      ringInner: 1.28,
      ringOuter: 2.66,
      ringDensity: 0.92,
    };
  }
  if (subtype === 'ringed_super_saturn') {
    const r = randFloat(rng);
    if (r < 0.35) {
      return {
        ringStyle: 'super_ring',
        ringInner: randRange(rng, 1.26, 1.38),
        ringOuter: randRange(rng, 2.18, 2.52),
        ringDensity: randRange(rng, 0.72, 0.92),
      };
    }
    if (r < 0.68) {
      return {
        ringStyle: 'saturn_classic',
        ringInner: randRange(rng, 1.24, 1.36),
        ringOuter: randRange(rng, 1.88, 2.18),
        ringDensity: randRange(rng, 0.68, 0.88),
      };
    }
    const inner = randRange(rng, 1.36, 1.56);
    return {
      ringStyle: 'twin_shepherd',
      ringInner: inner,
      ringOuter: inner + randRange(rng, 0.36, 0.58),
      ringDensity: randRange(rng, 0.56, 0.82),
    };
  }

  // Diverse procedural ring distribution — mostly slender, varied, non-bloated rings!
  const roll = randFloat(rng);
  if (roll < 0.34) {
    // Uranus-style ultra-slender crisp narrow ringlets
    const inner = randRange(rng, 1.42, 1.72);
    return {
      ringStyle: 'delicate_uranus',
      ringInner: inner,
      ringOuter: inner + randRange(rng, 0.22, 0.42),
      ringDensity: randRange(rng, 0.35, 0.65),
    };
  }
  if (roll < 0.58) {
    // Twin shepherd narrow bands with a dramatic empty middle gap
    const inner = randRange(rng, 1.35, 1.62);
    return {
      ringStyle: 'twin_shepherd',
      ringInner: inner,
      ringOuter: inner + randRange(rng, 0.32, 0.56),
      ringDensity: randRange(rng, 0.48, 0.78),
    };
  }
  if (roll < 0.78) {
    // Faint gossamer dusty veil
    const inner = randRange(rng, 1.32, 1.58);
    return {
      ringStyle: 'faint_gossamer',
      ringInner: inner,
      ringOuter: inner + randRange(rng, 0.28, 0.55),
      ringDensity: randRange(rng, 0.18, 0.36),
    };
  }
  if (roll < 0.91) {
    // Roche-limit rocky debris belt
    const inner = randRange(rng, 1.24, 1.44);
    return {
      ringStyle: 'dusty_debris',
      ringInner: inner,
      ringOuter: inner + randRange(rng, 0.24, 0.46),
      ringDensity: randRange(rng, 0.45, 0.75),
    };
  }
  // Classic Saturn-proportioned ring (10% of ringed worlds so it feels iconic!)
  const inner = randRange(rng, 1.24, 1.38);
  return {
    ringStyle: 'saturn_classic',
    ringInner: inner,
    ringOuter: inner + randRange(rng, 0.72, 0.96),
    ringDensity: randRange(rng, 0.68, 0.90),
  };
}

/**
 * Detailed atmosphere composition, surface pressure, and scale height.
 */
const realAtmo: Partial<Record<number, Omit<AtmosphereDetail, 'pressureAtm'>>> = {
  1: {
    hasAtmosphere: true,

    scaleHeightKm: 8.5,
    summary: tx('富含游离氧的氮氧可呼吸大气', 'Oxygenated nitrogen–oxygen breathable atmosphere'),
    composition: [
      chem('N₂', '氮气', 'Nitrogen', 78.08, '#38bdf8'),
      chem('O₂', '氧气', 'Oxygen', 20.95, '#34d399'),
      chem('Ar', '氩气', 'Argon', 0.93, '#a78bfa'),
      chem('CO₂', '二氧化碳', 'Carbon Dioxide', 0.04, '#fb923c'),
    ],
  },
  36: {
    hasAtmosphere: true,

    scaleHeightKm: 15.9,
    summary: tx('超临界温室二氧化碳大气与高空硫酸云', 'Supercritical CO₂ greenhouse with H₂SO₄ clouds'),
    composition: [
      chem('CO₂', '二氧化碳', 'Carbon Dioxide', 96.5, '#fb923c'),
      chem('N₂', '氮气', 'Nitrogen', 3.48, '#38bdf8'),
      chem('SO₂', '二氧化硫', 'Sulfur Dioxide', 0.02, '#fde047'),
    ],
  },
  35: {
    hasAtmosphere: true,

    scaleHeightKm: 11.1,
    summary: tx('稀薄寒冷的二氧化碳尘暴大气', 'Thin, frigid CO₂ dust-storm atmosphere'),
    composition: [
      chem('CO₂', '二氧化碳', 'Carbon Dioxide', 95.32, '#fb923c'),
      chem('N₂', '氮气', 'Nitrogen', 2.7, '#38bdf8'),
      chem('Ar', '氩气', 'Argon', 1.6, '#a78bfa'),
      chem('O₂', '氧气', 'Oxygen', 0.38, '#34d399'),
    ],
  },
  16: {
    hasAtmosphere: true,

    scaleHeightKm: 40.0,
    summary: tx('浓厚橙色有机托林雾霾氮-甲烷大气', 'Dense orange tholin-haze nitrogen–methane sky'),
    composition: [
      chem('N₂', '氮气', 'Nitrogen', 94.2, '#38bdf8'),
      chem('CH₄', '甲烷', 'Methane', 5.65, '#f59e0b'),
      chem('H₂', '氢气', 'Hydrogen', 0.15, '#60a5fa'),
    ],
  },
  13: {
    pressureReference: 'cloud_layer',
    hasAtmosphere: true,

    scaleHeightKm: 27.0,
    summary: tx('深厚氢氦对流包层与氨冰/硫氢化铵云带', 'Deep H₂/He envelope with NH₃ & NH₄SH cloud decks'),
    composition: [
      chem('H₂', '氢气', 'Hydrogen', 89.8, '#60a5fa'),
      chem('He', '氦气', 'Helium', 10.0, '#fde047'),
      chem('CH₄/NH₃', '甲烷与氨', 'Methane & Ammonia', 0.2, '#f59e0b'),
    ],
  },
  14: {
    pressureReference: 'cloud_layer',
    hasAtmosphere: true,

    scaleHeightKm: 59.5,
    summary: tx('淡金氨云氢氦大气与北极六边形急流', 'Pale-gold H₂/He envelope with north-polar hexagon'),
    composition: [
      chem('H₂', '氢气', 'Hydrogen', 96.3, '#60a5fa'),
      chem('He', '氦气', 'Helium', 3.25, '#fde047'),
      chem('CH₄', '甲烷', 'Methane', 0.45, '#f59e0b'),
    ],
  },
  47: {
    pressureReference: 'cloud_layer',
    hasAtmosphere: true,

    scaleHeightKm: 27.7,
    summary: tx('青蓝色富甲烷极寒冰巨星大气', 'Cyan methane-tinted frigid ice-giant envelope'),
    composition: [
      chem('H₂', '氢气', 'Hydrogen', 82.5, '#60a5fa'),
      chem('He', '氦气', 'Helium', 15.2, '#fde047'),
      chem('CH₄', '甲烷', 'Methane', 2.3, '#22d3ee'),
    ],
  },
  48: {
    pressureReference: 'cloud_layer',
    hasAtmosphere: true,

    scaleHeightKm: 19.7,
    summary: tx('深海蓝超音速风暴甲烷云大气', 'Deep azure supersonic-wind methane atmosphere'),
    composition: [
      chem('H₂', '氢气', 'Hydrogen', 80.0, '#60a5fa'),
      chem('He', '氦气', 'Helium', 18.5, '#fde047'),
      chem('CH₄', '甲烷', 'Methane', 1.5, '#22d3ee'),
    ],
  },
  38: {
    hasAtmosphere: true,

    scaleHeightKm: 60.0,
    summary: tx('随轨道升华凝结的极稀薄蓝雾氮大气', 'Tenuous blue-haze seasonal nitrogen atmosphere'),
    composition: [
      chem('N₂', '氮气', 'Nitrogen', 99.0, '#38bdf8'),
      chem('CH₄', '甲烷', 'Methane', 0.5, '#f59e0b'),
      chem('CO', '一氧化碳', 'Carbon Monoxide', 0.5, '#94a3b8'),
    ],
  },
  52: {
    hasAtmosphere: true,

    scaleHeightKm: 20.0,
    summary: tx('氮冰间歇泉维持的极稀薄氮气层', 'Tenuous nitrogen sky fed by dark cryo-geysers'),
    composition: [
      chem('N₂', '氮气', 'Nitrogen', 99.4, '#38bdf8'),
      chem('CH₄', '甲烷', 'Methane', 0.6, '#f59e0b'),
    ],
  },
};

interface AtmosphereInputs {
  seedHi: number;
  seedLo: number;
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  physics: PhysicsData;
  biosphere: BiosphereProfile;
  candidateSolvent?: import('../types/celestial').SolventType;
  isReal: boolean;
  realCatalogId?: number;
}

const molarMass: Record<string, number> = {
  'H': 1.008, 'H₂': 2.016, 'He': 4.0026, 'Ne': 20.18, 'Ar': 39.948, 'Na': 22.990, 'O': 15.999,
  'N₂': 28.0134, 'O₂': 31.998, 'H₂O': 18.015, 'CO': 28.010, 'CO₂': 44.0095, 'SO₂': 64.066,
  'NH₃': 17.031, 'CH₄': 16.043, 'C₂H₆': 30.070, 'SiO': 44.0845,
};

export function generateAtmosphereDetail(params: AtmosphereInputs): AtmosphereDetail {
  const a = atmosphereComposition(params);
  if (params.isReal || !a.hasAtmosphere || !a.composition.length) return a;
  let mass = 0, total = 0;
  for (const component of a.composition) {
    const gases = component.formula.replace(/^sc/, '').split('/');
    // Combined trace-gas bins use equal mole fractions, as in the survival calculation.
    const mean = gases.reduce((sum, gas) => sum + molarMass[gas], 0) / gases.length;
    if (!Number.isFinite(mean)) throw new Error('Unknown atmospheric gas: ' + component.formula);
    mass += mean * component.percent;
    total += component.percent;
  }
  const p = params.physics;
  const heightKm = 8.314462618 * p.surfaceTempK / ((mass / total) * 9.80665 * p.surfaceGravityG);
  return { ...a, scaleHeightKm: Number(heightKm.toPrecision(4)) };
}

function atmosphereComposition(params: AtmosphereInputs): AtmosphereDetail {
  const { seedHi, seedLo, category, subtype, physics: p, biosphere, isReal, realCatalogId } = params;

  if (category === 'star' || category === 'compact' || category === 'black_hole') {
    return {
      hasAtmosphere: false,
      pressureAtm: 0,
      scaleHeightKm: 0,
      pressureReference: 'not_applicable',
      summary:
        category === 'star'
          ? tx('电离氢氦光球层与日冕等离子体', 'Ionized H/He photosphere & coronal plasma')
          : category === 'black_hole'
            ? tx('无大气层（事件视界与相对论吸积盘）', 'No atmosphere (event horizon & accretion disk)')
            : tx('极薄致密电离铁/碳星壳大气', 'Ultra-thin degenerate iron/carbon crust atmosphere'),
      composition:
        category === 'star' && !isReal
          ? [
              chem('H', '氢', 'Hydrogen', 73.5, '#60a5fa'),
              chem('He', '氦', 'Helium', 24.8, '#fde047'),
              chem('Z', '重元素', 'Metals', 1.7, '#f97316'),
            ]
          : [],
    };
  }

  // Real Solar System authentic atmospheres
  if (isReal && realCatalogId !== undefined) {
    const archived = realAtmo[realCatalogId];
    if (archived) return { ...structuredClone(archived), pressureAtm: p.atmosphereAtm };
    const exosphere = REAL_CATALOG_MAP.get(realCatalogId)?.isSolarSystem;
    const summary = realCatalogId === 42 ? tx('极稀薄的外逸层，有短暂水蒸气活动的证据。', 'An extremely tenuous exosphere with evidence of intermittent water vapour.')
      : realCatalogId === 37 ? tx('太阳风与微流星体从地表释放原子，形成极稀薄的外逸层。', 'Surface atoms released by the solar wind and impacts form a tenuous exosphere.')
      : realCatalogId === 53 ? tx('遮星观测尚未检出可辨认的大气。', 'Occultation measurements have not detected a substantial atmosphere.')
      : exosphere ? tx('地表接近真空，气体可能仅为痕量或短暂喷发物。', 'Near-vacuum conditions, with at most trace or transient gas.')
      : realCatalogId === 30 ? tx('光谱检出甲烷和二氧化碳，深层压强及组分比例未定。', 'Spectra show methane and carbon dioxide. Deep pressure and abundances remain uncertain.')
      : tx('星表未给出实测表面气压及完整成分。', 'The archive has no measured surface pressure or complete mixture.');
    return { hasAtmosphere: !exosphere && category === 'gas_giant', pressureAtm: p.atmosphereAtm,
      pressureReference: exosphere ? undefined : 'unmeasured', scaleHeightKm: 0, summary, composition: [] };
  }

  const rng = createRng(seedHi ^ 0x4a7f219, seedLo ^ 0x31b8c5, 0xa705);
  const effSolvent = params.candidateSolvent ?? biosphere.solvent;

  if (category === 'terrestrial' && p.surfaceTempK >= 1200 && !supportsMagmaSea(p.surfaceTempK, p.atmosphereAtm)) {
    return { hasAtmosphere: p.atmosphereAtm >= 0.0005, pressureAtm: p.atmosphereAtm, scaleHeightKm: 0,
      summary: tx('硅酸盐在表层汽化，岩石蒸气包含 SiO 和氧。', 'Surface silicates vaporize into a rock-vapour layer containing SiO and oxygen.'),
      composition: [chem('SiO', '一氧化硅', 'Silicon monoxide', 58, '#dd9f72'), chem('O', '原子氧', 'Atomic oxygen', 42, '#a5cbea')] };
  }

  if (effSolvent === 'supercritical_ocean') {
    const fluid = supercriticalFluid(p);
    if (fluid) {
      const primary = fluid === 'scH₂O' ? chem(fluid, '超临界水', 'Supercritical water', 84, '#14b8a6')
        : chem(fluid, '超临界二氧化碳', 'Supercritical carbon dioxide', 84, '#fb923c');
      return { hasAtmosphere: true, pressureAtm: p.atmosphereAtm, scaleHeightKm: 0,
        summary: tx('高压包层与深处的' + primary.name.zh + '流体连续相接。',
          'A dense envelope grades into a ' + primary.name.en.toLowerCase() + ' layer.'),
        composition: [primary, chem('N₂', '氮气', 'Nitrogen', 12, '#38bdf8'), chem('Ar', '氩', 'Argon', 4, '#a78bfa')] };
    }
  }

  if (category === 'gas_giant') {
    const isIce = subtype === 'ice_giant' || subtype === 'sub_neptune';
    const isHot = p.surfaceTempK >= 900;
    const h2 = isIce ? randRange(rng, 76, 85) : randRange(rng, 85, 93);
    const he = isIce ? randRange(rng, 11, 17) : randRange(rng, 6, 13);
    const third = isIce && !isHot
      ? chem('CH₄', '甲烷', 'Methane', randRange(rng, 1.5, 4.5), '#22d3ee')
      : isHot
        ? chem('CO/SiO', '一氧化碳与硅酸盐雾', 'CO & Silicate Haze', randRange(rng, 0.5, 2.2), '#fb923c')
        : chem('NH₃/H₂O', '氨与水蒸气', 'Ammonia & Water', randRange(rng, 0.4, 1.8), '#a78bfa');
    return {
      hasAtmosphere: true,
      pressureAtm: p.atmosphereAtm,
      scaleHeightKm: 0,
      summary: isIce && p.surfaceTempK < 350
        ? tx('氢氦与深层挥发物冰云混合大气', 'H₂/He envelope over volatile methane/ammonia clouds')
        : isHot
          ? tx('受母星炙烤的膨胀氢氦与金属氧化物大气', 'Inflated H₂/He sky with vaporized silicate/metal clouds')
          : tx('深厚氢氦对流云带包层', 'Deep convective hydrogen–helium banded envelope'),
      composition: normalizeComposition([
        chem('H₂', '氢气', 'Hydrogen', h2, '#60a5fa'),
        chem('He', '氦气', 'Helium', he, '#fde047'),
        third,
      ]),
    };
  }

  if (effSolvent === 'liquid_ammonia') {
    return {
      hasAtmosphere: true,
      pressureAtm: p.atmosphereAtm,
      scaleHeightKm: 0,
      summary: tx('低温氮-氨-氢还原性大气与蓝白色氨冰云', 'Cryogenic nitrogen–ammonia reducing sky with ammonia ice clouds'),
      composition: normalizeComposition([
        chem('N₂', '氮气', 'Nitrogen', randRange(rng, 72, 86), '#38bdf8'),
        chem('NH₃', '氨气', 'Ammonia', randRange(rng, 8, 18), '#818cf8'),
        chem('H₂', '氢气', 'Hydrogen', randRange(rng, 2, 8), '#60a5fa'),
        chem('CH₄', '甲烷', 'Methane', randRange(rng, 0.5, 4), '#f59e0b'),
      ]),
    };
  }

  if (effSolvent === 'liquid_methane') {
    const n2 = randRange(rng, 84, 95);
    const ch4 = randRange(rng, 3.5, 12);
    const h2 = randRange(rng, 0.5, 2.5);
    return {
      hasAtmosphere: true,
      pressureAtm: p.atmosphereAtm,
      scaleHeightKm: 0,
      summary: tx('浓雾氮-甲烷低温还原性大气', 'Hazy cryogenic nitrogen–methane reducing atmosphere'),
      composition: normalizeComposition([
        chem('N₂', '氮气', 'Nitrogen', n2, '#38bdf8'),
        chem('CH₄', '甲烷', 'Methane', ch4, '#f59e0b'),
        chem('H₂', '氢气', 'Hydrogen', h2, '#60a5fa'),
        chem('C₂H₆', '乙烷', 'Ethane', randRange(rng, 0.2, 1.2), '#fb7185'),
      ]),
    };
  }

  if (effSolvent === 'liquid_co2') {
    return {
      hasAtmosphere: true,
      pressureAtm: p.atmosphereAtm,
      scaleHeightKm: 0,
      summary: tx('高压致密二氧化碳与氮气混合大气', 'High-pressure dense CO₂/N₂ cap sky'),
      composition: normalizeComposition([
        chem('CO₂', '二氧化碳', 'Carbon Dioxide', randRange(rng, 78, 95), '#fb923c'),
        chem('N₂', '氮气', 'Nitrogen', randRange(rng, 3, 18), '#38bdf8'),
        chem('SO₂', '二氧化硫', 'Sulfur Dioxide', randRange(rng, 0.2, 3.5), '#fde047'),
      ]),
    };
  }

  if (effSolvent === 'liquid_nitrogen') {
    return {
      hasAtmosphere: true,
      pressureAtm: p.atmosphereAtm,
      scaleHeightKm: 0,
      summary: tx('极寒氮气-氖气-一氧化碳冰雾大气', 'Cryogenic nitrogen–neon–CO frost-haze atmosphere'),
      composition: normalizeComposition([
        chem('N₂', '氮气', 'Nitrogen', randRange(rng, 88, 97), '#38bdf8'),
        chem('Ne', '氖气', 'Neon', randRange(rng, 1.5, 6), '#f472b6'),
        chem('CO/CH₄', '一氧化碳与甲烷', 'CO & Methane', randRange(rng, 0.5, 4), '#a78bfa'),
      ]),
    };
  }

  if (p.atmosphereAtm < 0.0005) {
    return {
      hasAtmosphere: false,
      pressureAtm: p.atmosphereAtm,
      scaleHeightKm: 0,
      summary: tx('近乎真空的外逸层（微量溅射钠/氩原子）', 'Near-vacuum exosphere (trace sputtered Na/Ar)'),
      composition: [],
    };
  }

  if (effSolvent === 'sulfuric_cloud' || effSolvent === 'magma_silicate') {
    const isLava = effSolvent === 'magma_silicate';
    return {
      hasAtmosphere: true,
      pressureAtm: p.atmosphereAtm,
      scaleHeightKm: 0,
      summary: isLava
        ? tx('火山喷发维持的二氧化硫与硅酸盐蒸汽层', 'Volcanic SO₂ and vaporized rock-vapor atmosphere')
        : tx('高温二氧化碳大气，较冷的高空有硫酸气溶胶云层', 'Hot CO₂ atmosphere with sulfuric acid aerosols in the cooler upper cloud deck'),
      composition: normalizeComposition(
        isLava
          ? [
              chem('SO₂', '二氧化硫', 'Sulfur Dioxide', randRange(rng, 42, 65), '#fde047'),
              chem('CO₂', '二氧化碳', 'Carbon Dioxide', randRange(rng, 18, 36), '#fb923c'),
              chem('SiO/Na', '硅酸钠蒸汽', 'Silicate Vapor', randRange(rng, 8, 22), '#f43f5e'),
            ]
          : [
              chem('CO₂', '二氧化碳', 'Carbon Dioxide', randRange(rng, 78, 95), '#fb923c'),
              chem('N₂', '氮气', 'Nitrogen', randRange(rng, 3, 18), '#38bdf8'),
              chem('SO₂', '二氧化硫', 'Sulfur Dioxide', randRange(rng, 0.2, 3.5), '#fde047'),
            ],
      ),
    };
  }

  if (p.surfaceTempK < 195) {
    const nitrogenCondenses = p.surfaceTempK < 63.15 || supportsSurfaceLiquid('liquid_nitrogen', p.surfaceTempK, p.atmosphereAtm);
    const primary = nitrogenCondenses ? chem('H₂', '氢气', 'Hydrogen', 88, '#60a5fa')
      : chem('N₂', '氮气', 'Nitrogen', 93, '#38bdf8');
    return { hasAtmosphere: true, pressureAtm: p.atmosphereAtm, scaleHeightKm: 0,
      summary: tx('寒冷的' + primary.name.zh + '主导大气，含少量氦。', 'Cold ' + primary.name.en.toLowerCase() + '-dominated atmosphere with helium.'),
      composition: [primary, chem('He', '氦', 'Helium', 100 - primary.percent, '#fde047')] };
  }

  if (subtype === 'ocean_world' && effSolvent === 'dry_lithic' && p.surfaceTempK >= 273.16) {
    return { hasAtmosphere: true, pressureAtm: p.atmosphereAtm, scaleHeightKm: 0,
      summary: tx('高温水蒸气包层，表层水库已蒸发。', 'A steam envelope overlies the evaporated surface reservoir.'),
      composition: [chem('H₂O', '水蒸气', 'Water vapour', 89, '#38bdf8'), chem('N₂', '氮气', 'Nitrogen', 11, '#60a5fa')] };
  }

  // Temperate / Ocean / Eyeball / Desert terrestrial worlds
  const hasO2 = biosphere.hasLife && biosphere.solvent === 'liquid_water';
  const o2 = hasO2 ? randRange(rng, 8, 28) : randRange(rng, 0, 0.6);
  const co2 = hasO2 ? randRange(rng, 0.1, 3.5) : randRange(rng, 18, 86);
  const n2 = clamp(100 - o2 - co2 - 1.5, 8, 84);
  const h2o = p.surfaceTempK > 260 && p.surfaceTempK < 365 ? randRange(rng, 0.5, 4.2) : 0.05;

  return {
    hasAtmosphere: true,
    pressureAtm: p.atmosphereAtm,
    scaleHeightKm: 0,
    summary: hasO2
      ? tx('生物光合作用维持的含氧氮气大气', 'Biologically oxygenated nitrogen atmosphere')
      : tx('以氮气与二氧化碳为主的原生行星大气', 'Primordial nitrogen–carbon dioxide atmosphere'),
    composition: normalizeComposition([
      chem('N₂', '氮气', 'Nitrogen', n2, '#38bdf8'),
      ...(o2 > 0.3 ? [chem('O₂', '氧气', 'Oxygen', o2, '#34d399')] : []),
      chem('CO₂', '二氧化碳', 'Carbon Dioxide', co2, '#fb923c'),
      ...(h2o > 0.2 ? [chem('H₂O', '水蒸气', 'Water Vapor', h2o, '#22d3ee')] : []),
      chem('Ar', '氩气', 'Argon', randRange(rng, 0.5, 2.2), '#a78bfa'),
    ]),
  };
}

/**
 * Detailed ocean composition, average/max depth, subsurface flag, and surface coverage.
 */
const realOceans: Partial<Record<number, OceanDetail>> = {
  1: {
    hasOcean: true,
    isSubsurface: false,
    avgDepthKm: 3.68,
    maxDepthKm: 10.98,
    coveragePercent: 71,
    summary: tx('全球连通液态盐水海洋（马里亚纳海沟最深 10.98 km）', 'Global saline liquid-water ocean (Mariana Trench 10.98 km)'),
    composition: [
      chem('H₂O', '液态水', 'Water', 96.5, '#0ea5e9'),
      chem('NaCl', '氯化钠盐类', 'Dissolved Salts', 3.45, '#e2e8f0'),
      chem('Mg/Ca', '镁钙矿物', 'Minerals', 0.05, '#22d3ee'),
    ],
  },
  15: {
    evidence: 'model',
    hasOcean: true,
    isSubsurface: true,
    avgDepthKm: 100,
    maxDepthKm: 120,
    coveragePercent: 100,
    summary: tx('20 km 冰壳之下深达百公里的全球咸水海洋', '100 km-deep global salty ocean sealed beneath 20 km of ice'),
    composition: [
      chem('H₂O', '液态水', 'Water', 94.5, '#0ea5e9'),
      chem('MgSO₄', '硫酸镁盐', 'Magnesium Sulfate', 3.5, '#a78bfa'),
      chem('NaCl', '氯化钠', 'Sodium Chloride', 2.0, '#e2e8f0'),
    ],
  },
  16: {
    evidence: 'model',
    hasOcean: true,
    isSubsurface: false,
    avgDepthKm: 0.16,
    maxDepthKm: 0.3,
    coveragePercent: 2,
    summary: tx('极地已观测到液态甲烷和乙烷湖海；深度及组分比例取代表性估算。', 'Observed polar methane–ethane seas. Depth and composition are representative estimates.'),
    composition: [
      chem('CH₄', '液态甲烷', 'Liquid Methane', 58.0, '#f59e0b'),
      chem('C₂H₆', '液态乙烷', 'Liquid Ethane', 35.0, '#d97706'),
      chem('N₂', '溶解氮', 'Dissolved Nitrogen', 7.0, '#38bdf8'),
    ],
  },
  44: {
    evidence: 'model',
    hasOcean: true,
    isSubsurface: true,
    avgDepthKm: 38,
    maxDepthKm: 45,
    coveragePercent: 100,
    summary: tx('冰壳之下富含热液羽流与有机物的全球水氨海', 'Global subsurface H₂O–NH₃ ocean venting hydrothermal plumes'),
    composition: [
      chem('H₂O', '液态水', 'Water', 96.0, '#0ea5e9'),
      chem('NaCl/Na₂CO₃', '碱性盐类', 'Alkaline Salts', 2.6, '#e2e8f0'),
      chem('NH₃', '氨抗冻剂', 'Ammonia', 1.4, '#a78bfa'),
    ],
  },
  50: {
    evidence: 'model',
    hasOcean: true,
    isSubsurface: true,
    avgDepthKm: 100,
    maxDepthKm: 130,
    coveragePercent: 100,
    summary: tx('夹在高压冰层间的百公里深层夹心盐水海', '100 km subsurface ocean sandwiched between high-pressure ice layers'),
    composition: [
      chem('H₂O', '液态水', 'Water', 95.0, '#0ea5e9'),
      chem('MgSO₄', '硫酸镁盐', 'Magnesium Sulfate', 5.0, '#a78bfa'),
    ],
  },
};

export function generateOceanDetail(params: {
  seedHi: number;
  seedLo: number;
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  physics: PhysicsData;
  biosphere: BiosphereProfile;
  candidateSolvent?: import('../types/celestial').SolventType;
  oceanLevelVisual: number;
  isReal: boolean;
  realCatalogId?: number;
}): OceanDetail {
  const {
    seedHi,
    seedLo,
    category,
    subtype,
    physics: p,
    biosphere,
    candidateSolvent,
    oceanLevelVisual,
    isReal,
    realCatalogId,
  } = params;
  const effSolvent = candidateSolvent ?? biosphere.solvent;

  if (isReal && realCatalogId !== undefined) {
    const archived = realOceans[realCatalogId];
    if (archived) return structuredClone(archived);
    const subsurface = realCatalogId === 38 || realCatalogId === 51;
    const unknown = !REAL_CATALOG_MAP.get(realCatalogId)?.isSolarSystem && (category === 'terrestrial' || category === 'gas_giant');
    const summary = realCatalogId === 38 ? tx('冰壳下可能保存液态水海洋，范围和深度尚未确定。', 'A subsurface water ocean is possible. Its extent and depth are unknown.')
      : realCatalogId === 51 ? tx('磁场数据容许冰下咸水层，厚度及成分尚未确定。', 'Magnetic measurements allow a subsurface briny layer of uncertain thickness and composition.')
      : realCatalogId === 42 ? tx('奥卡托坑盐类记录了地下卤水活动，地表没有已知的液态海。', 'Occator salts record subsurface brine activity. No surface sea is known.')
      : realCatalogId === 52 ? tx('地表覆盖固态氮冰，可见间歇喷流。', 'Solid nitrogen ice and active plumes occur on the surface.')
      : unknown ? tx('尚无经确认的海洋覆盖率、深度或组分。', 'Ocean coverage, depth and composition have not been established.')
      : tx('没有已知的地表液态海洋。', 'No known surface liquid ocean.');
    return { hasOcean: false, isSubsurface: subsurface, evidence: subsurface || unknown ? 'unconfirmed' : undefined,
      avgDepthKm: 0, maxDepthKm: 0, coveragePercent: 0, summary, composition: [] };
  }

  if (category !== 'terrestrial' && !(category === 'gas_giant' && subtype === 'sub_neptune' && effSolvent === 'supercritical_ocean')) {
    return {
      hasOcean: false,
      isSubsurface: false,
      avgDepthKm: 0,
      maxDepthKm: 0,
      coveragePercent: 0,
      summary:
        category === 'gas_giant'
          ? tx('无常规海面（深处过渡为超临界液态金属氢/水氨层）', 'No ocean surface (transitions into supercritical fluid/metallic core)')
          : tx('无液态海洋', 'No liquid ocean'),
      composition: [],
    };
  }

  const rng = createRng(seedHi ^ 0x7c159a, seedLo ^ 0x10ce4a, 0x0cea);

  // Supercritical Fluid Ocean (no sharp meniscus between sea and sky!)
  if (effSolvent === 'supercritical_ocean') {
    const fluid = supercriticalFluid(p);
    if (fluid) {
      const avg = Number(randRange(rng, 24, 145).toFixed(1));
      const primary = fluid === 'scH₂O' ? chem(fluid, '超临界水', 'Supercritical water', 96, '#14b8a6')
        : chem(fluid, '超临界二氧化碳', 'Supercritical carbon dioxide', 96, '#fb923c');
      return { hasOcean: true, isSubsurface: false, avgDepthKm: avg,
        maxDepthKm: Number((avg * randRange(rng, 1.35, 2)).toFixed(1)),
        coveragePercent: Math.round(clamp(Math.max(0.68, oceanLevelVisual) * 100, 62, 100)),
        summary: tx(primary.name.zh + '在此温压下形成连续流体层。', primary.name.en + ' forms a continuous fluid layer at this temperature and pressure.'),
        composition: [primary, chem('Solutes', '溶解物质', 'Dissolved material', 4, '#e2e8f0')] };
    }
  }

  // Liquid Ammonia Surface Ocean
  if (effSolvent === 'liquid_ammonia') {
    const avg = Number(randRange(rng, 2.8, 22).toFixed(1));
    return {
      hasOcean: true,
      isSubsurface: false,
      avgDepthKm: avg,
      maxDepthKm: Number((avg * randRange(rng, 1.4, 2.3)).toFixed(1)),
      coveragePercent: Math.round(clamp(Math.max(0.45, oceanLevelVisual) * 95, 36, 94)),
      summary: tx('深靛蓝色低温液态氨与水氨混合地表海洋', 'Frigid indigo liquid-ammonia & water-ammonia surface ocean'),
      composition: normalizeComposition([
        chem('NH₃', '液态氨', 'Liquid Ammonia', randRange(rng, 66, 84), '#6366f1'),
        chem('H₂O', '溶解水相', 'Water Antisolvent', randRange(rng, 10, 24), '#0ea5e9'),
        chem('NH₄⁺', '铵盐矿液', 'Ammonium Salts', randRange(rng, 3, 10), '#c084fc'),
      ]),
    };
  }

  if (effSolvent === 'subsurface_water_ammonia') {
    const avg = Number(randRange(rng, subtype === 'ocean_world' ? 55 : 22, subtype === 'ocean_world' ? 185 : 135).toFixed(1));
    return {
      hasOcean: true,
      isSubsurface: true,
      avgDepthKm: avg,
      maxDepthKm: Number((avg * randRange(rng, 1.15, 1.45)).toFixed(1)),
      coveragePercent: 100,
      summary:
        subtype === 'ocean_world'
          ? tx('全球冰封洋壳之下百公里深的液态海洋（低温期冻结表面）', 'Abyssal global liquid ocean sealed beneath a frozen ice shell')
          : tx('冰壳之下由潮汐加热维持的全球暗海', 'Global tidally heated ocean beneath a thick ice crust'),
      composition: normalizeComposition([
        chem('H₂O', '液态水', 'Water', randRange(rng, 88, 95), '#0ea5e9'),
        chem('NH₃', '氨防冻剂', 'Ammonia', randRange(rng, 2, 8), '#a78bfa'),
        chem('NaCl/MgSO₄', '溶解盐类', 'Brine Salts', randRange(rng, 1.5, 5), '#e2e8f0'),
      ]),
    };
  }

  // Exotic liquid methane / CO2 / nitrogen surface oceans
  if (effSolvent === 'liquid_methane') {
    const avg = Number(randRange(rng, 0.35, 5.2).toFixed(2));
    return {
      hasOcean: true,
      isSubsurface: false,
      avgDepthKm: avg,
      maxDepthKm: Number((avg * randRange(rng, 1.6, 2.8)).toFixed(2)),
      coveragePercent: Math.round(clamp(Math.max(0.4, oceanLevelVisual) * 88, 22, 86)),
      summary: tx('低温液态甲烷与乙烷交汇的琥珀烃海', 'Cryogenic amber hydrocarbon seas of liquid methane & ethane'),
      composition: normalizeComposition([
        chem('CH₄', '液态甲烷', 'Liquid Methane', randRange(rng, 45, 68), '#f59e0b'),
        chem('C₂H₆', '液态乙烷', 'Liquid Ethane', randRange(rng, 22, 42), '#d97706'),
        chem('N₂', '溶解氮', 'Dissolved Nitrogen', randRange(rng, 4, 12), '#38bdf8'),
      ]),
    };
  }

  if (effSolvent === 'liquid_co2') {
    const avg = Number(randRange(rng, 4.5, 28).toFixed(1));
    return {
      hasOcean: true,
      isSubsurface: false,
      avgDepthKm: avg,
      maxDepthKm: Number((avg * randRange(rng, 1.4, 2.2)).toFixed(1)),
      coveragePercent: Math.round(clamp(Math.max(0.42, oceanLevelVisual) * 92, 28, 92)),
      summary: tx('高压低黏度银青色液态二氧化碳海洋', 'High-pressure silvery-teal liquid CO₂ ocean'),
      composition: normalizeComposition([
        chem('CO₂(l)', '液态二氧化碳', 'Liquid CO₂', randRange(rng, 82, 94), '#14b8a6'),
        chem('H₂O', '溶解水相', 'Dissolved Water', randRange(rng, 3, 12), '#0ea5e9'),
        chem('SO₂/H₂CO₃', '酸性矿液', 'Carbonic/Sulfur Salts', randRange(rng, 2, 7), '#fde047'),
      ]),
    };
  }

  if (effSolvent === 'liquid_nitrogen') {
    const avg = Number(randRange(rng, 0.6, 7.5).toFixed(2));
    return {
      hasOcean: true,
      isSubsurface: false,
      avgDepthKm: avg,
      maxDepthKm: Number((avg * randRange(rng, 1.5, 2.4)).toFixed(2)),
      coveragePercent: Math.round(clamp(Math.max(0.38, oceanLevelVisual) * 86, 22, 84)),
      summary: tx('富含溶解挥发物的低温液氮海盆', 'Liquid nitrogen basins with dissolved volatiles'),
      composition: normalizeComposition([
        chem('N₂', '液态氮', 'Liquid Nitrogen', randRange(rng, 78, 90), '#6366f1'),
        chem('CH₄', '液态甲烷', 'Liquid Methane', randRange(rng, 5, 14), '#f59e0b'),
        chem('Ne', '溶解氖', 'Dissolved neon', randRange(rng, 3, 9), '#38bdf8'),
      ]),
    };
  }

  if (effSolvent === 'magma_silicate' && supportsMagmaSea(p.surfaceTempK, p.atmosphereAtm)) {
    const avg = Number(randRange(rng, 1.2, 18).toFixed(1));
    return {
      hasOcean: true,
      isSubsurface: false,
      avgDepthKm: avg,
      maxDepthKm: Number((avg * 1.8).toFixed(1)),
      coveragePercent: Math.round(clamp((p.surfaceTempK - 850) / 14, 15, 92)),
      summary: tx('全球翻涌的熔融硅酸盐岩浆海', 'Global churning molten silicate magma ocean'),
      composition: normalizeComposition([
        chem('SiO₂', '熔融硅酸盐', 'Molten Silicates', randRange(rng, 48, 62), '#f97316'),
        chem('MgO/FeO', '铁镁氧化物', 'Iron–Magnesium Oxides', randRange(rng, 26, 38), '#ef4444'),
        chem('Al₂O₃', '氧化铝', 'Alumina', randRange(rng, 8, 16), '#fbbf24'),
      ]),
    };
  }

  if (effSolvent === 'liquid_water') {
    const isOceanWorld = subtype === 'ocean_world';
    const avg = isOceanWorld
      ? Number(randRange(rng, 35, 175).toFixed(1))
      : Number(randRange(rng, 1.4, 9.5).toFixed(2));
    const max = Number((avg * randRange(rng, 1.4, 2.6)).toFixed(2));
    return {
      hasOcean: true,
      isSubsurface: false,
      avgDepthKm: avg,
      maxDepthKm: max,
      coveragePercent: isOceanWorld
        ? randInt(rng, 90, 100)
        : Math.round(clamp(Math.max(0.22, oceanLevelVisual) * 96, 18, 88)),
      summary: isOceanWorld
        ? tx('百公里级无陆地深海，海底铺覆高压七号冰层', 'Abyssal global water world floored by high-pressure Ice VII')
        : tx('液态水盐海与大陆架循环水圈', 'Liquid saline water oceans and continental shelves'),
      composition: normalizeComposition([
        chem('H₂O', '液态水', 'Water', randRange(rng, 92, 97.5), '#0ea5e9'),
        chem('NaCl', '氯化物盐分', 'Chloride Salts', randRange(rng, 1.8, 6.2), '#e2e8f0'),
        chem('Mg/SO₄', '硫酸镁矿盐', 'Sulfate Minerals', randRange(rng, 0.5, 2.4), '#22d3ee'),
      ]),
    };
  }

  return {
    hasOcean: false,
    isSubsurface: false,
    avgDepthKm: 0,
    maxDepthKm: 0,
    coveragePercent: 0,
    summary: subtype === 'ocean_world'
      ? tx('此历元的温度和气压无法维持露天水海。', 'At this epoch water does not form a stable surface sea.')
      : p.surfaceTempK > 350 ? tx('此历元地表未形成稳定的液态海。', 'No stable surface sea at this epoch.')
      : tx('地表无液态海洋（干燥岩石或极地微霜）', 'No surface liquid ocean (dry crust or trace polar frost)'),
    composition: [],
  };
}

/**
 * Companion hierarchy: Stars -> planet count; Planets -> moon count; Moons -> parent world.
 */
// IAU-recognized satellite counts from https://ssd.jpl.nasa.gov/sats/discovery.html (2026-12-07).
const realSystems: Partial<Record<number, CompanionSystem>> = {
  // Stars
  2: {
    kind: 'stellar_system',
    planetCount: 8,
    habitableZonePlanets: 1,
    note: tx('8 颗大行星 · 5+ 颗矮行星 · 小行星带与柯伊伯带', '8 major planets · 5+ dwarf planets · Kuiper Belt'),
  },
  40: {
    kind: 'stellar_system',
    planetCount: 2,
    habitableZonePlanets: 1,
    note: tx('已知拥有比邻星 b 与 d（南门二三合星成员）', 'Hosts Proxima b & d (Alpha Centauri triple member)'),
  },
  41: {
    kind: 'stellar_system',
    planetCount: 4,
    habitableZonePlanets: 0,
    note: tx('4 颗亚地球级岩质行星紧凑绕行', '4 sub-Earth rocky planets in tight orbits'),
  },
  8: {
    kind: 'stellar_system',
    note: tx('周围为膨胀中的蟹状星云超新星遗迹', 'Embedded in the expanding Crab Nebula remnant'),
  },
  20: {
    kind: 'stellar_system',
    note: tx('与白矮星天狼星 B 组成双星系统', 'Binary system with white dwarf Sirius B'),
  },
  59: {
    kind: 'stellar_system',
    note: tx('南门二三合星主星，宜居带存候选巨行星', 'Primary of Alpha Centauri triple; habitable-zone candidate'),
  },
  // Planets
  1: { kind: 'planetary_system', moonCount: 1, majorMoonsCount: 1, note: tx('月球（异常庞大的稳定潮汐伴星）', 'The Moon (unusually large axial stabilizer)') },
  37: { kind: 'planetary_system', moonCount: 0, majorMoonsCount: 0, note: tx('无天然卫星', 'No natural moons') },
  36: { kind: 'planetary_system', moonCount: 0, majorMoonsCount: 0, note: tx('无天然卫星', 'No natural moons') },
  35: { kind: 'planetary_system', moonCount: 2, majorMoonsCount: 0, note: tx('火卫一 (Phobos) 与火卫二 (Deimos)', 'Phobos & Deimos') },
  13: { kind: 'planetary_system', moonCount: 115, majorMoonsCount: 4, note: tx('115 颗卫星（含 4 颗伽利略大卫星）', '115 known moons (4 Galilean major moons)') },
  14: { kind: 'planetary_system', moonCount: 293, majorMoonsCount: 7, note: tx('293 颗卫星（太阳系卫星之王，含土卫六与土卫二）', '293 known moons (most in Solar System, incl. Titan & Enceladus)') },
  47: { kind: 'planetary_system', moonCount: 29, majorMoonsCount: 5, note: tx('29 颗卫星（含 5 颗莎士比亚系大冰卫星）', '29 known moons (5 major icy moons)') },
  48: { kind: 'planetary_system', moonCount: 16, majorMoonsCount: 1, note: tx('16 颗卫星（逆行大卫星海卫一主导系统）', '16 known moons (dominated by retrograde Triton)') },
  38: { kind: 'planetary_system', moonCount: 5, majorMoonsCount: 1, note: tx('5 颗卫星（与冥卫一构成双矮行星质心系统）', '5 moons (binary dwarf-planet pair with Charon)') },
  // Moons -> parent body
  34: { kind: 'satellite', parentName: tx('地球', 'Earth'), note: tx('绕地球公转（潮汐锁定）', 'Orbits Earth (tidally locked)') },
  43: { kind: 'satellite', parentName: tx('火星', 'Mars'), note: tx('低轨绕火星公转，正缓慢坠向洛希极限', 'Low Martian orbit, spiraling toward Roche limit') },
  49: { kind: 'satellite', parentName: tx('木星', 'Jupiter'), note: tx('伽利略卫星 · 拉普拉斯轨道共振', 'Galilean moon · Laplace resonance') },
  15: { kind: 'satellite', parentName: tx('木星', 'Jupiter'), note: tx('伽利略卫星 · 冰下海洋受木星潮汐加热', 'Galilean moon · tidally heated by Jupiter') },
  50: { kind: 'satellite', parentName: tx('木星', 'Jupiter'), note: tx('太阳系最大卫星，自带内禀磁场', 'Largest moon in Solar System, own magnetosphere') },
  51: { kind: 'satellite', parentName: tx('木星', 'Jupiter'), note: tx('伽利略最外侧大卫星，远离强辐射带', 'Outermost Galilean moon, outside peak radiation') },
  16: { kind: 'satellite', parentName: tx('土星', 'Saturn'), note: tx('唯一拥有浓厚大气与液态海的卫星', 'Only moon with dense atmosphere & surface seas') },
  44: { kind: 'satellite', parentName: tx('土星', 'Saturn'), note: tx('南极冰喷泉直接补给土星 E 环', 'South-polar cryogeysers feed Saturn’s E ring') },
  52: { kind: 'satellite', parentName: tx('海王星', 'Neptune'), note: tx('逆行捕获的柯伊伯带大天体', 'Retrograde captured Kuiper Belt world') },
  53: { kind: 'satellite', parentName: tx('冥王星', 'Pluto'), note: tx('与冥王星双向潮汐锁定', 'Mutually tidally locked with Pluto') },
  21: { kind: 'stellar_system', note: tx('与蓝超巨星 HDE 226868 构成吸积双星。', 'Accreting binary with the blue supergiant HDE 226868.') },
  25: { kind: 'planetary_system', note: tx('食事件的候选伴体；环系解释及卫星数量均未确认。', 'Candidate companion inferred from an eclipse. Rings and moons remain unconfirmed.') },
  42: { kind: 'planetary_system', moonCount: 0, note: tx('谷神星没有已知天然卫星。', 'Ceres has no known moons.') },
  60: { kind: 'stellar_system', note: tx('南门二三合星成员，与南门二 A 互绕。', 'A member of the Alpha Centauri triple, orbiting the common barycentre with A.') },
  63: { kind: 'stellar_system', note: tx('与天狼星 A 互绕的白矮星。', 'White dwarf orbiting Sirius A.') },
};

export function generateCompanionSystem(params: {
  seedHi: number;
  seedLo: number;
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  physics: PhysicsData;
  isReal: boolean;
  realCatalogId?: number;
}): CompanionSystem {
  const { seedHi, seedLo, category, subtype, physics: p, isReal, realCatalogId } = params;

  if (isReal && realCatalogId !== undefined) {
    const archived = realSystems[realCatalogId];
    if (archived) return structuredClone(archived);
    if (category === 'terrestrial' || category === 'gas_giant') return { kind: 'planetary_system' };
    if (category === 'star' || category === 'compact') return { kind: 'stellar_system' };
    return { kind: 'unknown', note: tx('本名录未收录经确认的伴星数量。', 'A confirmed companion count is unavailable in this archive.') };
  }

  const rng = createRng(seedHi ^ 0x9931ab, seedLo ^ 0x5521cd, 0xc039);

  if (category === 'star') {
    const isGiant = subtype === 'blue_giant_ob' || subtype === 'blue_supergiant' || subtype === 'red_supergiant';
    const isWD = subtype === 'white_dwarf';
    const planetCount = isGiant
      ? randInt(rng, 0, 2)
      : isWD
        ? randInt(rng, 0, 3)
        : subtype === 'red_dwarf_m'
          ? randInt(rng, 1, 8)
          : randInt(rng, 1, 12);
    const hz = planetCount === 0 ? 0 : Math.min(planetCount, randFloat(rng) < 0.42 ? randInt(rng, 1, 2) : 0);
    const isBinary = randFloat(rng) < 0.34;
    return {
      kind: 'stellar_system',
      planetCount,
      habitableZonePlanets: hz,
      note: isBinary
        ? tx(
            `双星/聚星系统 · 旗下绕行 ${planetCount} 颗行星`,
            `Binary/multi-star system · ${planetCount} orbiting planet(s)`,
          )
        : planetCount === 0
          ? tx('单星孤行，未检出稳定行星轨道', 'Solitary star with no stable planets detected')
          : tx(
              `已知绕行 ${planetCount} 颗行星${hz > 0 ? `（${hz} 颗位于宜居带）` : ''}`,
              `${planetCount} orbiting planet(s)${hz > 0 ? ` (${hz} in habitable zone)` : ''}`,
            ),
    };
  }

  if (category === 'compact') {
    const planetCount = randFloat(rng) < 0.18 ? randInt(rng, 1, 3) : 0;
    return {
      kind: 'stellar_system',
      planetCount,
      habitableZonePlanets: 0,
      note:
        planetCount > 0
          ? tx(`罕见脉冲星行星系（${planetCount} 颗超新星残骸行星）`, `Rare pulsar system (${planetCount} remnant planet(s))`)
          : tx('超新星爆发已清空原生行星', 'Supernova cleared original planetary companions'),
    };
  }

  if (category === 'black_hole') {
    const isSMBH = subtype === 'supermassive_black_hole';
    return {
      kind: 'solitary',
      planetCount: 0,
      note: isSMBH
        ? tx('星系核心引力锚点，环绕数百万颗高密核球恒星', 'Galactic nucleus anchoring millions of nuclear-cluster stars')
        : tx('孤立引力深渊，偶有伴星物质流入吸积盘', 'Isolated gravity well, occasionally accreting from a companion'),
    };
  }

  if (category === 'gas_giant') {
    if (subtype === 'hot_jupiter') {
      return {
        kind: 'planetary_system',
        moonCount: 0,
        majorMoonsCount: 0,
        note: tx('因过于贴近母星，潮汐剥离了全部卫星', 'Too close to host star; tidal stripping cleared all moons'),
      };
    }
    if (subtype === 'sub_neptune') {
      const m = randInt(rng, 0, 5);
      return {
        kind: 'planetary_system',
        moonCount: m,
        majorMoonsCount: m >= 2 ? 1 : 0,
        note: m > 0 ? tx(`拥有 ${m} 颗小型卫星`, `Orbited by ${m} small moon(s)`) : tx('无天然卫星', 'No natural moons'),
      };
    }
    const isIceGiant = subtype === 'ice_giant';
    const isBrown = subtype === 'brown_dwarf';
    const total = isBrown
      ? randInt(rng, 1, 9)
      : isIceGiant
        ? randInt(rng, 4, 34)
        : randInt(rng, 14, 138);
    const major = isBrown
      ? randInt(rng, 1, Math.min(4, total))
      : isIceGiant
        ? randInt(rng, 1, Math.min(5, total))
        : randInt(rng, 2, 7);
    return {
      kind: 'planetary_system',
      moonCount: total,
      majorMoonsCount: major,
      note: isBrown
        ? tx(`微型恒星级系统：${total} 颗绕行行星/大卫星`, `Substellar system: ${total} orbiting planet(s)/moons`)
        : tx(`拥有 ${total} 颗卫星（含 ${major} 颗球形大卫星）`, `${total} moons (${major} round major moons)`),
    };
  }

  if (category === 'terrestrial') {
    if (subtype === 'ice_moon') {
      return {
        kind: 'satellite',
        parentName: tx('气态巨行星', 'Host Gas Giant'),
        note: tx('绕气态巨星公转的潮汐受热冰卫星', 'Tidally flexed icy moon orbiting a gas giant'),
      };
    }
    const massFactor = p.massEarth > 2 ? 1.4 : p.massEarth < 0.2 ? 0.5 : 1.0;
    const roll = randFloat(rng);
    const moons = roll < 0.38 ? 0 : roll < 0.76 ? 1 : roll < 0.94 ? 2 : Math.round(randRange(rng, 3, 5) * massFactor);
    const major = moons >= 1 && randFloat(rng) < 0.45 ? 1 : 0;
    return {
      kind: 'planetary_system',
      moonCount: moons,
      majorMoonsCount: major,
      note:
        moons === 0
          ? tx('无天然卫星', 'No natural moons')
          : major > 0
            ? tx(`拥有 ${moons} 颗卫星（含 1 颗大型稳轴伴星）`, `${moons} moon(s) (1 large axial-stabilizing moon)`)
            : tx(`拥有 ${moons} 颗捕获小卫星`, `${moons} captured minor moon(s)`),
    };
  }

  // small_body
  const hasMoonlet = randFloat(rng) < 0.14;
  return {
    kind: 'solitary',
    moonCount: hasMoonlet ? 1 : 0,
    note: hasMoonlet
      ? tx('双小行星系统：自带 1 颗百米级迷你伴星', 'Binary minor body with 1 tiny moonlet')
      : tx('孤立绕日/星际小天体', 'Solitary minor body'),
  };
}
