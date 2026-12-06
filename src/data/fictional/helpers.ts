import { LIFE_COMPLEXITY_ORDER } from '../../types/celestial';
import type {
  AnomalyTag, AtmosphereDetail, BiosphereProfile, CelestialCategory, CelestialSubtypeId,
  ChemicalComponent, CompanionSystem, LocalizedText, OceanDetail, OrbitalDetail, Rarity,
  SurvivalAssessment, VisualParams,
} from '../../types/celestial';
import { EARTH_MASS, SOLAR_RADIUS_KM, SUBTYPE_MAP, tx } from '../taxonomy';
export { tx } from '../taxonomy';

/** Append-only share IDs. The engine tests verify each prominence anchor against all 16 epochs. */
export interface FictionalCatalogEntry {
  catalogId: number;
  name: LocalizedText;
  designation: string;
  workTitle: LocalizedText;
  mediumTag: LocalizedText;
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  targetRarity: 'SSR' | 'UR';
  prominenceRank?: number;
  omitLongevityInScore?: boolean;
  peakPowerWatts?: number;
  massKg: number;
  radiusKm: number;
  surfaceTempK: number;
  luminositySolar: number;
  rotationPeriodHours: number;
  magneticFieldTesla: number;
  atmosphereAtm: number;
  esi: number;
  ageGyr: number;
  totalLifespanGyr: number;
  spectralClass?: string;
  hasSolidSurface: boolean;
  biosphere: BiosphereProfile;
  atmosphereDetail?: AtmosphereDetail;
  oceanDetail?: OceanDetail;
  orbitalDetail?: Partial<OrbitalDetail>;
  companions?: CompanionSystem;
  survivalOverride?: SurvivalAssessment;
  anomalies?: AnomalyTag[];
  lore: LocalizedText;
  visualOverrides: Partial<VisualParams>;
}

// Some published entries specify the original binary64 result explicitly. Integer
// multiplication keeps new thermal estimates identical across WebView math libraries.
function thermalLuminosity(radiusKm: number, surfaceTempK: number) {
  const radius = radiusKm / SOLAR_RADIUS_KM;
  const temp = surfaceTempK / 5772;
  return radius * radius * (temp * temp * temp * temp);
}

// Quantities that the stories leave unspecified are representative game-model inputs.
export function rocky(radiusKm: number, surfaceTempK: number) {
  return { category: 'terrestrial' as const, hasSolidSurface: true, radiusKm, surfaceTempK,
    luminositySolar: thermalLuminosity(radiusKm, surfaceTempK) };
}
const species = {
  'N₂': ['氮', 'Nitrogen', '#94a3b8'], 'O₂': ['氧', 'Oxygen', '#60a5fa'],
  'CO₂': ['二氧化碳', 'Carbon dioxide', '#fbbf24'], 'H₂S': ['硫化氢', 'Hydrogen sulfide', '#bef264'],
  'H₂O': ['水', 'Water', '#38bdf8'], 'Ar': ['氩', 'Argon', '#c4b5fd'],
  'NH₃': ['氨', 'Ammonia', '#a5b4fc'], 'SO₂': ['二氧化硫', 'Sulfur dioxide', '#facc15'],
  'NaCl': ['溶解盐', 'Dissolved salts', '#dbeafe'], 'SiO₂': ['硅酸盐', 'Silicates', '#fb923c'],
  'H₂': ['氢', 'Hydrogen', '#c4dafa'], 'He': ['氦', 'Helium', '#fde68a'],
  'CH₄': ['甲烷', 'Methane', '#89c4e8'], 'HC': ['重质烃', 'Heavy hydrocarbons', '#77667e'],
  'colloid': ['活性胶体', 'Living colloid', '#e879f9'],
} as const;
type Mixture = Partial<Record<keyof typeof species, number>>;
function composition(mix: Mixture): ChemicalComponent[] {
  return (Object.keys(mix) as (keyof typeof species)[]).map(formula => {
    const [zh, en, color] = species[formula];
    return { formula, name: tx(zh, en), percent: mix[formula]!, color };
  }).sort((a, b) => b.percent - a.percent);
}
const breathable: Mixture = { 'N₂': 78, 'O₂': 21, Ar: 1 };
export function air(pressureAtm: number, summary: LocalizedText, mix: Mixture = breathable, scaleHeightKm = 8): AtmosphereDetail {
  return { hasAtmosphere: pressureAtm > 0, pressureAtm, scaleHeightKm, summary, composition: composition(mix) };
}
export function sea(coveragePercent: number, avgDepthKm: number, maxDepthKm: number, summary: LocalizedText,
  mix: Mixture = { 'H₂O': 96.5, NaCl: 3.5 }, isSubsurface = false): OceanDetail {
  return { hasOcean: true, isSubsurface, avgDepthKm, maxDepthKm, coveragePercent, summary, composition: composition(mix) };
}
export function dry(summary: LocalizedText): OceanDetail {
  return { hasOcean: false, isSubsurface: false, avgDepthKm: 0, maxDepthKm: 0, coveragePercent: 0, summary, composition: [] };
}
export function life(level: BiosphereProfile['complexityLevel'], archetypeName: LocalizedText,
  ecologySummary: LocalizedText, biosignature: LocalizedText, options: Partial<BiosphereProfile> = {}): BiosphereProfile {
  return { hasLife: level > 0, complexity: LIFE_COMPLEXITY_ORDER[level], complexityLevel: level,
    solvent: level ? 'liquid_water' : 'none', biochemistry: level ? 'carbon_water' : 'none',
    civStatus: level >= 4 ? 'active' : 'none', floraPalette: [0.25, 0.45, 0.28],
    archetypeName, ecologySummary, biosignature, ...options };
}
// Qualitative orbits deliberately clear synthetic Kepler periods and synchronous spins.
export function orbit(hostSummary: LocalizedText, distanceDisplay: LocalizedText, zoneTag: LocalizedText,
  kind: OrbitalDetail['kind'] = 'planet_orbit'): Partial<OrbitalDetail> {
  return { kind, hostSummary, distanceLabel: tx('轨道位置', 'Orbital location'), distanceDisplay, zoneTag,
    orbitalDistanceAu: undefined, orbitalPeriodDisplay: undefined, synchronousRotationHours: undefined };
}
export const moonOf = (parentName: LocalizedText): CompanionSystem => ({ kind: 'satellite', parentName });

export const vacuum = (summary: LocalizedText) => air(0, summary, {}, 0);
export const gasDeck = (summary: LocalizedText) => air(1, summary, { 'H₂': 89, He: 10, 'CH₄': 1 }, 32);
export const moons = (moonCount: number, note?: LocalizedText): CompanionSystem =>
  ({ kind: 'planetary_system', moonCount, majorMoonsCount: moonCount, note });
export function location(host: LocalizedText, position: LocalizedText,
  companions: CompanionSystem = { kind: 'planetary_system' },
  measured?: Pick<Partial<OrbitalDetail>, 'orbitalDistanceAu' | 'orbitalPeriodDisplay'>) {
  const kind = companions.kind === 'satellite' ? 'moon_orbit' : companions.kind === 'solitary' ? 'rogue'
    : companions.kind === 'stellar_system' ? 'stellar_hz' : 'planet_orbit';
  const zone = { moon_orbit: tx('环宿主轨道', 'Circumprimary orbit'), planet_orbit: tx('行星系统', 'Planetary system'),
    rogue: tx('独立空间', 'Independent domain'), stellar_hz: tx('恒星系统', 'Stellar system') }[kind];
  return { orbitalDetail: { ...orbit(host, position, zone, kind), ...measured }, companions };
}

export const rgb = (hex: number): VisualParams['primaryColor'] =>
  [(hex >> 16 & 255) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255];
export const palette = (land: number, shade: number, accent: number, sky: number) =>
  ({ primaryColor: rgb(land), secondaryColor: rgb(shade), accentColor: rgb(accent), atmosphereColor: rgb(sky) });
export const waters = (deep: number, shore: number, flora: number) =>
  ({ oceanColor: rgb(deep), shallowOceanColor: rgb(shore), floraColor: rgb(flora) });
export const glow = (nightGlowMode: VisualParams['nightGlowMode'], color: number, nightGlowIntensity = 1) =>
  ({ nightGlowMode, nightGlowColor: rgb(color), nightGlowIntensity });
export const rings = (ringStyle: VisualParams['ringStyle'], ringInner: number, ringOuter: number, ringDensity: number) =>
  ({ hasRings: true, ringStyle, ringInner, ringOuter, ringDensity });
export const feature = (id: string, name: LocalizedText, description: LocalizedText, isCivilization = false) =>
  ({ id, name, description, isCivilization });
export const hazard = (tier: SurvivalAssessment['tier'], durationSeconds: number, durationText: LocalizedText,
  causeTag: LocalizedText, verdict: LocalizedText): SurvivalAssessment => ({ tier, durationSeconds, durationText, causeTag, verdict });

type PhysicalModel = Partial<Pick<FictionalCatalogEntry, 'massKg' | 'luminositySolar' | 'rotationPeriodHours' |
  'magneticFieldTesla' | 'esi' | 'ageGyr' | 'totalLifespanGyr' | 'spectralClass'>> &
  { radiusKm: number; surfaceTempK: number; gravityG?: number };
type World = Omit<FictionalCatalogEntry, keyof PhysicalModel | 'category' | 'hasSolidSurface' | 'atmosphereAtm' |
  'anomalies' | 'targetRarity'> & {
  physics: PhysicalModel;
  targetRarity: 'SSR' | 'UR';
  prominenceRank: number;
  atmosphereDetail: AtmosphereDetail;
  oceanDetail: OceanDetail;
  orbitalDetail: Partial<OrbitalDetail>;
  companions: CompanionSystem;
  anomalies: ReturnType<typeof feature>[];
};

/** Unpublished quantities are representative model inputs. Station masses describe the hull,
 * not the artificial gravity on a crew deck. Calibrated prominence ranks are stored in the data. */
export function world({ physics, visualOverrides, anomalies, ...entry }: World): FictionalCatalogEntry {
  const category = SUBTYPE_MAP[entry.subtype].category;
  const solid = category === 'small_body' || category === 'terrestrial';
  const { radiusKm, surfaceTempK, gravityG = 1 } = physics;
  const massKg = physics.massKg ?? Number((gravityG * 9.80665 * (radiusKm * 1000) ** 2 / 6.6743e-11).toPrecision(12));
  const pressure = entry.atmosphereDetail.pressureAtm;
  const sea = entry.oceanDetail;
  // oceanLevel is a terrain-height cutoff. These quantiles were sampled over the
  // shader's sphere: half the surface floods at 0.666, and 90 percent at 0.826.
  const fraction = sea.coveragePercent / 100;
  const oceanLevel = sea.hasOcean && !sea.isSubsurface
    ? Math.max(0, Math.min(1, 0.666 + 0.072 * Math.log(fraction / (1 - fraction)))) : 0;
  // Earth Similarity Index using relative radius, density, escape speed and temperature.
  const radiusEarth = radiusKm / 6371, massEarth = massKg / EARTH_MASS;
  const similarity = (ratio: number, weight: number) => (2 * Math.min(1, ratio) / (1 + ratio)) ** (weight / 4);
  const esi = solid ? similarity(radiusEarth, 0.57) * similarity(massEarth / radiusEarth ** 3, 1.07)
    * similarity(Math.sqrt(massEarth / radiusEarth), 0.7) * similarity(surfaceTempK / 288, 5.58) : 0;
  return {
    ...entry, category, radiusKm, surfaceTempK, massKg, hasSolidSurface: solid, atmosphereAtm: pressure,
    luminositySolar: physics.luminositySolar ?? thermalLuminosity(radiusKm, surfaceTempK),
    magneticFieldTesla: physics.magneticFieldTesla ?? (pressure && radiusKm > 600 ? 3e-5 : 0),
    rotationPeriodHours: physics.rotationPeriodHours ?? 24, esi: physics.esi ?? esi,
    // A representative four-Gyr stable era where the work gives no chronology.
    ageGyr: physics.ageGyr ?? 3, totalLifespanGyr: physics.totalLifespanGyr ?? 4,
    ...(physics.spectralClass ? { spectralClass: physics.spectralClass } : {}),
    anomalies: anomalies.map(tag => ({ ...tag, rarity: entry.targetRarity })),
    visualOverrides: { hasRings: false, oceanLevel,
      ...(solid && pressure === 0 ? { atmosphereIntensity: 0, rayleighStrength: 0, cloudCover: 0 } : {}), ...visualOverrides },
  };
}
