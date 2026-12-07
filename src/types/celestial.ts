export type Language = 'zh' | 'en';

export interface LocalizedText {
  zh: string;
  en: string;
}

export type Rarity = 'N' | 'R' | 'SR' | 'SSR' | 'UR';

export const RARITY_ORDER: readonly Rarity[] = ['N', 'R', 'SR', 'SSR', 'UR'] as const;

export type CelestialCategory =
  | 'small_body'
  | 'terrestrial'
  | 'gas_giant'
  | 'star'
  | 'compact'
  | 'black_hole';

export type CelestialSubtypeId =
  // small_body (6)
  | 'silicate_asteroid'
  | 'metallic_asteroid'
  | 'carbonaceous_asteroid'
  | 'kuiper_object'
  | 'long_period_comet'
  | 'interstellar_visitor'
  // terrestrial (8)
  | 'barren_rock'
  | 'lava_world'
  | 'desert_planet'
  | 'temperate_terrestrial'
  | 'ocean_world'
  | 'eyeball_planet'
  | 'ice_moon'
  | 'carbon_diamond_planet'
  // gas_giant (6)
  | 'hot_jupiter'
  | 'jovian_giant'
  | 'ringed_super_saturn'
  | 'ice_giant'
  | 'sub_neptune'
  | 'brown_dwarf'
  // star (9)
  | 'red_dwarf_m'
  | 'orange_dwarf_k'
  | 'yellow_dwarf_g'
  | 'white_main_seq_af'
  | 'blue_giant_ob'
  | 'red_giant'
  | 'red_supergiant'
  | 'blue_supergiant'
  | 'white_dwarf'
  // compact (4)
  | 'neutron_star'
  | 'millisecond_pulsar'
  | 'magnetar'
  | 'xray_pulsar'
  // black_hole (3)
  | 'stellar_black_hole'
  | 'intermediate_black_hole'
  | 'supermassive_black_hole';

export type DimensionKey =
  | 'mass'
  | 'energy'
  | 'extremity'
  | 'complexity'
  | 'longevity'
  | 'prominence';

export const DIMENSION_KEYS: readonly DimensionKey[] = [
  'mass',
  'energy',
  'extremity',
  'complexity',
  'longevity',
  'prominence',
] as const;

export interface DimensionScore {
  key: DimensionKey;
  rank: number; // 1 .. 1e24 (smaller is rarer / stronger)
  score: number; // mapped score, same scale as total score
  rarity: Rarity;
  percentile: number; // 0 .. 100
  measurement: LocalizedText;
}

export interface PhysicsData {
  massKg: number;
  massEarth: number;
  massSolar: number;
  radiusKm: number;
  surfaceTempK: number;
  luminositySolar: number;
  densityGcm3: number;
  surfaceGravityG: number;
  rotationPeriodHours: number;
  magneticFieldTesla: number;
  atmosphereAtm: number;
  esi: number; // 0..1 Earth Similarity Index
  distanceLy: number;
  ageGyr: number;
  totalLifespanGyr: number;
  remainingLifeGyr: number;
  lifeProgress: number; // 0..1
  spectralClass?: string;
  hasSolidSurface: boolean;
  radiationSvPerHr: number;
  tidalGradientGPerM: number;
}

export interface TimeSliceInfo {
  index: number; // 0..15
  stageLabel: LocalizedText;
  narrative: LocalizedText;
  cosmicMomentLabel: LocalizedText;
  futureProjection?: boolean;
  tempMultiplier: number;
  radiusMultiplier: number;
  luminosityMultiplier: number;
}

export type SurvivalTier =
  | 'undetermined'
  | 'instant_vaporize'
  | 'seconds'
  | 'minutes'
  | 'hours_days'
  | 'habitable_harsh'
  | 'paradise';

export interface SurvivalAssessment {
  durationSeconds: number | null;
  durationText: LocalizedText;
  tier: SurvivalTier;
  causeTag: LocalizedText;
  verdict: LocalizedText;
}

export interface AnomalyTag {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  rarity: Rarity;
  isCivilization?: boolean;
}

export type LifeComplexity =
  | 'none'
  | 'unicellular'
  | 'multicellular'
  | 'macroscopic'
  | 'sapient'
  | 'technological'
  | 'transcendent';

export const LIFE_COMPLEXITY_ORDER: readonly LifeComplexity[] = [
  'none',
  'unicellular',
  'multicellular',
  'macroscopic',
  'sapient',
  'technological',
  'transcendent',
] as const;

export type SolventType =
  | 'none'
  | 'liquid_water'
  | 'subsurface_water_ammonia'
  | 'liquid_ammonia'
  | 'liquid_methane'
  | 'liquid_co2'
  | 'liquid_nitrogen'
  | 'supercritical_ocean'
  | 'sulfuric_cloud'
  | 'gas_cloud_deck'
  | 'dry_lithic'
  | 'radiosynthetic_vacuum'
  | 'magma_silicate'
  | 'stellar_megastructure';

export type BiochemistryType =
  | 'none'
  | 'carbon_water'
  | 'carbon_cryo_azotosome'
  | 'silicon_siloxane'
  | 'boron_nitrogen'
  | 'iron_sulfur_chemo'
  | 'magneto_plasma'
  | 'synthetic_postbio'
  | 'photonic_computronium';

export type CivilizationStatus = 'none' | 'active' | 'extinct_relic';

export interface BiosphereProfile {
  hasLife: boolean;
  complexity: LifeComplexity;
  complexityLevel: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  solvent: SolventType;
  biochemistry: BiochemistryType;
  civStatus: CivilizationStatus;
  kardashev?: number; // e.g. 0.73 for Earth, 0.8..1.6 for L5, 1.8..3.0 for L6!
  dysonCoverage?: number; // 0..1 for Dyson Swarm stars / megastructures
  archetypeName: LocalizedText;
  ecologySummary: LocalizedText;
  biosignature: LocalizedText;
  floraPalette: [number, number, number];
  biolumColor?: [number, number, number];
  hasCityLights?: boolean;
}

export type PlanetBiomeStyle =
  | 'temperate'
  | 'desert'
  | 'ice'
  | 'barren'
  | 'lava'
  | 'exotic_sea'
  | 'eyeball';

export type NightGlowMode = 'none' | 'biolum' | 'cities' | 'lava_vents' | 'ecumenopolis';

export type RingStyle =
  | 'delicate_uranus'
  | 'faint_gossamer'
  | 'twin_shepherd'
  | 'saturn_classic'
  | 'dusty_debris'
  | 'super_ring';

export interface ChemicalComponent {
  formula: string;
  name: LocalizedText;
  percent: number; // 0..100
  color: string;
}

export interface AtmosphereDetail {
  pressureReference?: 'cloud_layer' | 'unmeasured' | 'not_applicable';
  hasAtmosphere: boolean;
  pressureAtm: number;
  scaleHeightKm: number;
  summary: LocalizedText;
  composition: ChemicalComponent[];
}

export interface OceanDetail {
  evidence?: 'unconfirmed' | 'model';
  hasOcean: boolean;
  isSubsurface: boolean;
  avgDepthKm: number;
  maxDepthKm: number;
  coveragePercent: number;
  summary: LocalizedText;
  composition: ChemicalComponent[];
}

export interface OrbitalDetail {
  kind: 'planet_orbit' | 'moon_orbit' | 'stellar_hz' | 'rogue';
  distanceLabel: LocalizedText;
  distanceDisplay: LocalizedText;
  orbitalPeriodDisplay?: LocalizedText;
  hostSummary: LocalizedText;
  zoneTag: LocalizedText;
  axialTiltDeg: number;
  axialTiltDisplay: LocalizedText;
  escapeVelocityKmS: number;
  orbitalDistanceAu?: number;
  /** Generated system's reference irradiation and conservative prograde satellite limit. */
  equilibriumTempK?: number;
  stableSatelliteOuterKm?: number;
  synchronousRotationHours?: number;
}

export interface CompanionSystem {
  kind: 'stellar_system' | 'planetary_system' | 'satellite' | 'solitary' | 'unknown';
  planetCount?: number;
  habitableZonePlanets?: number;
  moonCount?: number;
  majorMoonsCount?: number;
  parentName?: LocalizedText;
  note?: LocalizedText;
}

export type SpecialShape = 'none' | 'death_star' | 'halo_ring';

export interface VisualParams {
  shaderType: CelestialCategory;
  surfaceMaterial?: 'regolith' | 'haze';
  ringOpticalDepth?: number;
  specialShape?: SpecialShape;
  primaryColor: [number, number, number]; // 0..1 RGB
  secondaryColor: [number, number, number];
  accentColor: [number, number, number];
  atmosphereColor: [number, number, number];
  atmosphereIntensity: number; // 0..1.5
  hasRings: boolean;
  ringTilt: number; // radians
  ringInner: number;
  ringOuter: number;
  ringDensity: number;
  cloudCover: number; // 0..1
  oceanLevel: number; // 0..1
  lavaLevel: number; // 0..1
  iceLevel: number; // 0..1
  craterDepth: number; // 0..1
  deformAmount: number; // 0..0.45 for asteroids/comets
  cometTailIntensity: number; // 0..1
  spinSpeed: number; // rad/s
  axialTilt: number; // radians
  noiseFreq: number;
  bandIntensity: number; // gas giant storm bands
  stormSpotIntensity: number; // great red spot
  coronaIntensity: number; // star corona & prominence
  surfaceTempK: number; // blackbody mapping
  jetIntensity: number; // pulsar relativistic jets
  dipoleIntensity: number; // magnetic field arcs
  accretionIntensity: number; // black hole disk
  dopplerStrength: number; // relativistic beaming
  seedFloat: number; // deterministic shader seed
  // SpaceEngineG-inspired planetary realism & exotic biosphere visuals
  biomeStyle: PlanetBiomeStyle;
  oceanColor: [number, number, number];
  shallowOceanColor: [number, number, number];
  floraColor: [number, number, number];
  biosphereCoverage: number; // 0..1
  cloudColor: [number, number, number];
  nightGlowMode: NightGlowMode;
  nightGlowColor: [number, number, number];
  nightGlowIntensity: number; // 0..1.5
  auroraIntensity: number; // 0..1.2
  auroraColor: [number, number, number];
  iceLineaeStrength: number; // 0..1 Europa-style fractures
  rayleighStrength: number; // 0..2 physical scattering shell
  ringStyle: RingStyle;
  dysonSwarmIntensity: number; // 0..1 3D rotating Dyson Swarm megastructure rings around star/BH
  supercriticalSheen: number; // 0..1 iridescent supercritical fluid ocean & haze continuum
  surfaceTextureKey?: string;
  nightTextureKey?: string;
  auxTextureKey?: string;
}

export interface CelestialBody {
  uid: string;
  idHex: string; // 16-char uppercase hex of 64-bit ID
  serialDisplay: string; // e.g., NO. 482910472918...
  seedHi: number; // uint32
  seedLo: number; // uint32
  isReal: boolean;
  realCatalogId?: number;
  catalogCandidate?: boolean;
  catalogClass?: LocalizedText;
  parameterNotes?: LocalizedText;
  isFictional?: boolean;
  fictionalCatalogId?: number;
  fictionalWork?: LocalizedText;
  fictionalMedium?: LocalizedText;
  timeSliceIndex: number;
  name: LocalizedText;
  designation: string;
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  rarity: Rarity;
  score: number;
  combinedRank: number;
  dimensions: Record<DimensionKey, DimensionScore>;
  physics: PhysicsData;
  timeSlice: TimeSliceInfo;
  survival: SurvivalAssessment;
  biosphere: BiosphereProfile;
  atmosphereDetail: AtmosphereDetail;
  oceanDetail: OceanDetail;
  orbitalDetail: OrbitalDetail;
  companions: CompanionSystem;
  anomalies: AnomalyTag[];
  lore?: LocalizedText;
  visual: VisualParams;
}

export type PackId =
  | 'deep_basic'
  | 'solar_nostalgia'
  | 'fictional_multiverse'
  | 'deep_rare'
  | 'goldilocks_habitable'
  | 'compact_abyss'
  | 'legendary_gravwave'
  | 'market_orion'
  | 'market_exoplanet'
  | 'market_remnant'
  | 'market_local_group'
  | 'market_comet_swarm'
  | 'market_ancient_giants';

export interface PackDefinition {
  id: PackId;
  name: LocalizedText;
  subtitle: LocalizedText;
  description: LocalizedText;
  unlockLevel: number;
  cardCount: number; // default cards when opened from tray / market
  allowTenPull: boolean;
  isMarketOnly?: boolean;
  minRarity?: Rarity;
  guaranteedMinRarity?: Rarity;
  accentGradient: [string, string, string];
  foilTint: string;
  previewCategory: CelestialCategory;
  previewSubtype: CelestialSubtypeId;
  realChanceBoost: number; // multiplier on real catalog chance
  solarSystemOnly?: boolean;
  realOnly?: boolean;
  fictionalOnly?: boolean;
  allowedCategories?: CelestialCategory[];
  allowedSubtypes?: CelestialSubtypeId[];
  civilizationBoost?: number;
  guaranteeLife?: boolean;
}

export type RecordKey =
  | 'maxMass'
  | 'minRadius'
  | 'maxTemp'
  | 'minTemp'
  | 'maxDensity'
  | 'fastestSpin'
  | 'highestEsi'
  | 'deepestOcean';

export interface RecordEntry {
  key: RecordKey;
  value: number;
  bodyUid: string;
  bodyName: LocalizedText;
  rarity: Rarity;
  isReal: boolean;
  realCatalogId?: number;
  isFictional?: boolean;
  fictionalCatalogId?: number;
  seedHi: number;
  seedLo: number;
  timeSliceIndex: number;
  achievedAt: number;
}

export interface CompactCardRecord {
  uid: string;
  isReal: boolean;
  realCatalogId?: number;
  isFictional?: boolean;
  fictionalCatalogId?: number;
  fictionalWork?: LocalizedText;
  fictionalMedium?: LocalizedText;
  seedHi: number;
  seedLo: number;
  timeSliceIndex: number;
  rarity: Rarity;
  subtype: CelestialSubtypeId;
  category: CelestialCategory;
  score: number;
  obtainedAt: number;
  favorite?: boolean;
  source: 'pack' | 'naming' | 'shared' | 'market';
  customName?: string;
  lifeComplexity?: LifeComplexity;
  solvent?: SolventType;
  biochemistry?: BiochemistryType;
  hasDysonSwarm?: boolean;
}

export interface TrayPackItem {
  instanceId: string; // tray:<packId>
  packId: PackId;
  cardCount: number; // cards in the next opening
  quantity: number;
  cardQueue?: number[]; // FIFO opening sizes for stacks containing different sizes
  source: 'chest' | 'market' | 'starter';
  sourceQueue?: TrayPackItem['source'][]; // grant origins when a stack mixes sources
  label?: LocalizedText;
}

export interface TrophyProgress {
  id: string;
  name: LocalizedText;
  description: LocalizedText;
  category: 'collection' | 'luck' | 'clock' | 'cosmos' | 'records';
  tiers: number[]; // e.g., [1, 10, 50, 200, 500]
  currentValue: number;
  completedTier: number; // 0..tiers.length
  xpPerTier: number;
}
