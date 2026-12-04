import { LIFE_COMPLEXITY_ORDER } from '../types/celestial';
import type {
  AnomalyTag, AtmosphereDetail, BiosphereProfile, CelestialCategory, CelestialSubtypeId,
  ChemicalComponent, CompanionSystem, LocalizedText, OceanDetail, OrbitalDetail, Rarity,
  SurvivalAssessment, VisualParams,
} from '../types/celestial';
import { SOLAR_MASS, SOLAR_RADIUS_KM, tx } from './taxonomy';

/** Append-only share IDs. The engine tests verify each prominence anchor against all 16 epochs. */
export interface FictionalCatalogEntry {
  catalogId: number;
  name: LocalizedText;
  designation: string;
  workTitle: LocalizedText;
  mediumTag: LocalizedText;
  category: CelestialCategory;
  subtype: CelestialSubtypeId;
  targetRarity: Rarity;
  prominenceRank?: number;
  omitLongevityInScore?: boolean;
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

const novel = tx('科幻小说', 'Sci-Fi Novel'), film = tx('科幻电影', 'Sci-Fi Film');
const game = tx('电子游戏', 'Video Game'), series = tx('剧集', 'TV Series');
const dune = tx('《沙丘》', 'Dune'), interstellar = tx('《星际穿越》', 'Interstellar');
const starWars = tx('《星球大战》', 'Star Wars');

// Quantities that the stories leave unspecified are representative game-model inputs.
function rocky(radiusKm: number, surfaceTempK: number) {
  return { category: 'terrestrial' as const, hasSolidSurface: true, radiusKm, surfaceTempK,
    luminositySolar: (radiusKm / SOLAR_RADIUS_KM) ** 2 * (surfaceTempK / 5772) ** 4 };
}
const species = {
  'N₂': ['氮', 'Nitrogen', '#94a3b8'], 'O₂': ['氧', 'Oxygen', '#60a5fa'],
  'CO₂': ['二氧化碳', 'Carbon dioxide', '#fbbf24'], 'H₂S': ['硫化氢', 'Hydrogen sulfide', '#bef264'],
  'H₂O': ['水', 'Water', '#38bdf8'], 'Ar': ['氩', 'Argon', '#c4b5fd'],
  'NH₃': ['氨', 'Ammonia', '#a5b4fc'], 'SO₂': ['二氧化硫', 'Sulfur dioxide', '#facc15'],
  'NaCl': ['溶解盐', 'Dissolved salts', '#dbeafe'], 'SiO₂': ['硅酸盐', 'Silicates', '#fb923c'],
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
function air(pressureAtm: number, summary: LocalizedText, mix: Mixture = breathable, scaleHeightKm = 8): AtmosphereDetail {
  return { hasAtmosphere: pressureAtm > 0, pressureAtm, scaleHeightKm, summary, composition: composition(mix) };
}
function sea(coveragePercent: number, avgDepthKm: number, maxDepthKm: number, summary: LocalizedText,
  mix: Mixture = { 'H₂O': 96.5, NaCl: 3.5 }, isSubsurface = false): OceanDetail {
  return { hasOcean: true, isSubsurface, avgDepthKm, maxDepthKm, coveragePercent, summary, composition: composition(mix) };
}
function dry(summary: LocalizedText): OceanDetail {
  return { hasOcean: false, isSubsurface: false, avgDepthKm: 0, maxDepthKm: 0, coveragePercent: 0, summary, composition: [] };
}
function life(level: BiosphereProfile['complexityLevel'], archetypeName: LocalizedText,
  ecologySummary: LocalizedText, biosignature: LocalizedText, options: Partial<BiosphereProfile> = {}): BiosphereProfile {
  return { hasLife: level > 0, complexity: LIFE_COMPLEXITY_ORDER[level], complexityLevel: level,
    solvent: level ? 'liquid_water' : 'none', biochemistry: level ? 'carbon_water' : 'none',
    civStatus: level >= 4 ? 'active' : 'none', floraPalette: [0.25, 0.45, 0.28],
    archetypeName, ecologySummary, biosignature, ...options };
}
// Qualitative orbits deliberately clear synthetic Kepler periods and synchronous spins.
function orbit(hostSummary: LocalizedText, distanceDisplay: LocalizedText, zoneTag: LocalizedText,
  kind: OrbitalDetail['kind'] = 'planet_orbit'): Partial<OrbitalDetail> {
  return { kind, hostSummary, distanceLabel: tx('轨道位置', 'Orbital location'), distanceDisplay, zoneTag,
    orbitalDistanceAu: undefined, orbitalPeriodDisplay: undefined, synchronousRotationHours: undefined };
}
const moonOf = (parentName: LocalizedText): CompanionSystem => ({ kind: 'satellite', parentName });

export const FICTIONAL_CATALOG: readonly FictionalCatalogEntry[] = [
  {
    catalogId: 1, name: tx('厄拉科斯（沙丘）', 'Arrakis (Dune)'), designation: 'Canopus III',
    workTitle: dune, mediumTag: novel, subtype: 'desert_planet', targetRarity: 'UR', prominenceRank: 1,
    ...rocky(6100, 320), massKg: 5.3e24, rotationPeriodHours: 22.4, magneticFieldTesla: 3e-5,
    atmosphereAtm: 1, esi: 0.84, ageGyr: 4.3, totalLifespanGyr: 10,
    biosphere: life(3, tx('沙虫生态圈', 'Shai-Hulud macrofauna'),
      tx('沙鳟封存地下水，成年的沙虫循着有节奏的震动穿过沙海。', 'Sandtrout sequester groundwater. Adult sandworms track rhythmic vibrations across the erg.'),
      tx('香料喷发与沙下震波', 'Spice blows and migrating seismic wakes'), { solvent: 'dry_lithic' }),
    atmosphereDetail: air(1, tx('可呼吸的干燥空气夹带香料微尘。', 'Breathable, exceptionally dry air carries spice dust.')),
    oceanDetail: dry(tx('自由水藏在岩层与弗雷曼蓄水池中。', 'Free water collects in rock and in Fremen cisterns.')),
    orbitalDetail: orbit(tx('老人星', 'Canopus'), tx('第三行星', 'Third planet'), tx('干旱带', 'Arid zone')),
    companions: { kind: 'planetary_system', moonCount: 2, majorMoonsCount: 2 },
    survivalOverride: { tier: 'hours_days', durationSeconds: 4 * 86400, durationText: tx('约 4 天', 'About 4 days'),
      causeTag: tx('沙漠脱水', 'Desert dehydration'), verdict: tx('远离水源时，蒸馏服能回收呼吸与汗液中的水。', 'In the open erg a stillsuit recovers water from breath and sweat.') },
    anomalies: [{ id: 'fremen_sietch', name: tx('弗雷曼岩穴', 'Fremen sietch'), rarity: 'UR', isCivilization: true,
      description: tx('岩壁深处保存着世代积攒的水。', 'Generations of carefully reclaimed water fill hidden rock cisterns.') }],
    lore: tx('香料收割机落地前，观察员先看沙面是否隆起。沙虫能吞下整台机器，也使这片沙漠成为帝国航路的中心。',
      'Before a harvester lands, spotters watch for wormsign. The same creature that can swallow the machine sustains the spice cycle on which interstellar travel depends.'),
    visualOverrides: { biomeStyle: 'desert', primaryColor: [0.81, 0.43, 0.13], secondaryColor: [0.43, 0.18, 0.05],
      accentColor: [1, 0.76, 0.33], atmosphereColor: [0.94, 0.6, 0.26], cloudCover: 0.045, oceanLevel: 0,
      biosphereCoverage: 0.015, nightGlowMode: 'none', noiseFreq: 5.4, hasRings: false },
  },
  {
    catalogId: 2, name: tx('三体星', 'Trisolaris'), designation: 'Trisolaris · Three-Sun System',
    workTitle: tx('《三体》', 'The Three-Body Problem'), mediumTag: novel, subtype: 'eyeball_planet', targetRarity: 'UR', prominenceRank: 1,
    ...rocky(6500, 291), massKg: 6.3e24, rotationPeriodHours: 30, magneticFieldTesla: 4.2e-5,
    atmosphereAtm: 1.1, esi: 0.79, ageGyr: 4.9, totalLifespanGyr: 10,
    biosphere: life(6, tx('三体脱水文明', 'Trisolaran civilization'),
      tx('乱纪元中生物脱水休眠，恒纪元中成批浸泡复苏。', 'In Chaotic Eras living bodies dehydrate into storage. In Stable Eras they rehydrate together.'),
      tx('水滴探测器编队', 'Droplet probe fleet'), { kardashev: 2.15, hasCityLights: true }),
    atmosphereDetail: air(1.1, tx('恒纪元的气层在多日凌空时迅速受热。', 'An atmosphere sampled in a Stable Era heats rapidly under multiple suns.')),
    oceanDetail: sea(18, 0.35, 2.4, tx('复苏水域在恒纪元重新铺展。', 'Rehydration basins refill during Stable Eras.')),
    orbitalDetail: { ...orbit(tx('三颗太阳', 'Three suns'), tx('混沌三体轨道', 'Chaotic three-sun orbit'), tx('恒纪元／乱纪元', 'Stable / Chaotic Eras')),
      axialTiltDisplay: tx('模型瞬时轴向 · 随乱纪元改变', 'Instantaneous model axis during a Chaotic Era') },
    companions: { kind: 'planetary_system', note: tx('三颗恒星轮流主导引力。', 'Three stars alternately dominate the orbit.') },
    anomalies: [{ id: 'droplet_fleet', name: tx('水滴舰队', 'Droplet fleet'), rarity: 'UR', isCivilization: true,
      description: tx('强相互作用材料外壳几乎是完美的镜面。', 'Strong-interaction hulls reflect light like perfect mirrors.') }],
    lore: tx('天空中的飞星决定何时播种、何时脱水。最后一次向星际发出的舰队，载着摆脱下一轮乱纪元的希望。',
      'Flying stars decide when to sow and when to dehydrate. A fleet leaves this unpredictable sky in search of a lasting home.'),
    visualOverrides: { biomeStyle: 'eyeball', primaryColor: [0.73, 0.29, 0.12], secondaryColor: [0.13, 0.16, 0.43],
      iceLevel: 0.53, oceanLevel: 0.28, cloudCover: 0.18, atmosphereColor: [0.96, 0.48, 0.24],
      nightGlowMode: 'ecumenopolis', nightGlowColor: [0.33, 0.77, 1], biosphereCoverage: 0.18, hasRings: false },
  },
  {
    catalogId: 3, name: tx('卡冈图雅', 'Gargantua'), designation: 'Gargantua · Kerr',
    workTitle: interstellar, mediumTag: film, category: 'black_hole', subtype: 'supermassive_black_hole', targetRarity: 'UR', prominenceRank: 1,
    massKg: 1e8 * SOLAR_MASS, radiusKm: 1.48e8, surfaceTempK: 6e-16, luminositySolar: 2.7e8,
    rotationPeriodHours: 1.72, magneticFieldTesla: 0.8, atmosphereAtm: 0, esi: 0, ageGyr: 9, totalLifespanGyr: 2e82, hasSolidSurface: false,
    biosphere: life(0, tx('视界', 'Event horizon'), tx('吸积流中只有受热的等离子体。', 'Heated plasma traces the accretion flow.'), tx('连续谱与引力红移', 'Continuum emission and gravitational redshift')),
    atmosphereDetail: air(0, tx('视界外是稀薄的吸积等离子体。', 'A tenuous accretion plasma surrounds the horizon.'), {}, 0),
    oceanDetail: dry(tx('视界内没有可供采样的液面。', 'The horizon offers no liquid surface to sample.')),
    orbitalDetail: { hostSummary: tx('卡冈图雅行星系', 'Gargantua planetary system'), zoneTag: tx('克尔时空', 'Kerr spacetime') },
    companions: { kind: 'stellar_system', planetCount: 2, note: tx('米勒星球与曼恩星球', "Miller's and Mann's planets") },
    lore: tx('金色吸积盘的背面被引力弯折到视界上方。紧贴克尔黑洞顺行的米勒星球上，一小时相当于远方七年。',
      "Light from the far side of the golden disc bends over the horizon. On Miller's prograde orbit around this spinning Kerr black hole, one local hour costs seven distant years."),
    visualOverrides: { primaryColor: [0, 0, 0], secondaryColor: [0.96, 0.51, 0.12], accentColor: [1, 0.85, 0.48],
      accretionIntensity: 1, dopplerStrength: 0.99, ringTilt: 0.16, jetIntensity: 0, hasRings: false },
  },
  {
    catalogId: 4, name: tx('潘多拉', 'Pandora'), designation: 'Alpha Centauri · Polyphemus moon',
    workTitle: tx('《阿凡达》', 'Avatar'), mediumTag: film, subtype: 'temperate_terrestrial', targetRarity: 'UR', prominenceRank: 1,
    ...rocky(5724, 296), massKg: 4.3e24, rotationPeriodHours: 26.4, magneticFieldTesla: 7e-5, atmosphereAtm: 1.2, esi: 0.91, ageGyr: 4.5, totalLifespanGyr: 14,
    biosphere: life(4, tx('艾娃神经生态网', 'Eywa neural ecology'), tx('纳美人与森林、海洋生物通过神经接口相连。', "Na’vi, forest and reef organisms can link through neural queues."),
      tx('夜间受触发的荧光脉冲', 'Touch-triggered pulses of light'), { floraPalette: [0.05, 0.61, 0.43], biolumColor: [0.61, 0.27, 1] }),
    atmosphereDetail: air(1.2, tx('高浓度 CO₂ 与 H₂S 使人类必须佩戴呼吸面罩。', 'High CO₂ and toxic H₂S require a human exopack.'),
      { 'N₂': 57.97, 'O₂': 21, 'CO₂': 18, Ar: 3, 'H₂S': 0.03 }),
    oceanDetail: sea(58, 2.8, 8.3, tx('浅礁与海草床发出青绿色荧光。', 'Turquoise light spreads across reef shelves and seagrass beds.')),
    orbitalDetail: orbit(tx('波吕斐摩斯', 'Polyphemus'), tx('气态巨行星卫星系', 'Gas giant satellite system'), tx('宜居卫星', 'Habitable exomoon'), 'moon_orbit'),
    companions: moonOf(tx('波吕斐摩斯', 'Polyphemus')),
    survivalOverride: { tier: 'minutes', durationSeconds: 240, durationText: tx('约 4 分钟', 'About 4 minutes'), causeTag: tx('CO₂ / H₂S 中毒', 'CO₂ / H₂S poisoning'),
      verdict: tx('人类着陆前须接通呼吸面罩。摘下面罩后很快失去意识。', 'Connect an exopack before landing. An unprotected human rapidly loses consciousness.') },
    lore: tx('夜里踩过蕨叶会留下逐渐熄灭的蓝紫色脚印。抬头越过树冠，波吕斐摩斯布满云带的盘面占据了天空。',
      'At night a footstep wakes blue-violet light in the ferns. Above the canopy the cloud bands of Polyphemus fill the sky.'),
    visualOverrides: { primaryColor: [0.12, 0.48, 0.38], secondaryColor: [0.22, 0.11, 0.44], atmosphereColor: [0.32, 0.73, 0.98],
      oceanColor: [0.025, 0.34, 0.47], shallowOceanColor: [0.14, 0.85, 0.75], oceanLevel: 0.58, cloudCover: 0.35,
      nightGlowMode: 'biolum', nightGlowColor: [0.59, 0.28, 1], nightGlowIntensity: 1.45, biosphereCoverage: 0.91, hasRings: false },
  },
  {
    catalogId: 5, name: tx('米勒星球', "Miller's Planet"), designation: 'Gargantua · Miller',
    workTitle: interstellar, mediumTag: film, subtype: 'ocean_world', targetRarity: 'SSR', prominenceRank: 1e14,
    ...rocky(6880, 285), massKg: 9.08e24, rotationPeriodHours: 2.1, magneticFieldTesla: 2e-5, atmosphereAtm: 1, esi: 0.73, ageGyr: 3.1, totalLifespanGyr: 9,
    biosphere: life(0, tx('潮汐浅海', 'Tidal shallows'), tx('着陆点仅有齐膝的水和碎片。', 'Knee-deep water and scattered wreckage cover the landing site.'), tx('无已知生物信号', 'No known biosignature')),
    atmosphereDetail: air(1, tx('潮墙卷起盐雾，能见度随浪峰骤降。', 'Salt spray blinds the landing site as a crest approaches.')),
    oceanDetail: sea(100, 0.001, 0.01, tx('全球浅水之上掠过约 1.2 千米高的潮汐巨浪。', 'Tidal waves roughly 1.2 km high sweep across the global shallows.')),
    orbitalDetail: orbit(tx('卡冈图雅', 'Gargantua'), tx('紧邻视界的顺行轨道', 'Prograde orbit near the horizon'), tx('当地 1 小时 ≈ 地球 7 年', '1 hour ≈ 7 Earth years')),
    companions: { kind: 'planetary_system', note: tx('卡冈图雅的潮汐力支配海面。', "Gargantua's tides dominate the shallows.") },
    survivalOverride: { tier: 'hours_days', durationSeconds: 3600, durationText: tx('约一个浪间期', 'One interval between waves'), causeTag: tx('潮汐巨浪', 'Tidal surge'),
      verdict: tx('远处的山脊会移动。下一道浪峰抵达前必须升空。', 'The distant ridgeline moves. Lift off before the next crest arrives.') },
    lore: tx('米勒的信标仍在浅水中发报。一道山脉似的浪峰越过地平线时，轨道上的等待者已老去多年。',
      "Miller's beacon still transmits from the shallows. By the time a mountain of water crosses the horizon, years have passed for the crew waiting in orbit."),
    visualOverrides: { primaryColor: [0.37, 0.47, 0.52], oceanColor: [0.11, 0.26, 0.34], shallowOceanColor: [0.59, 0.72, 0.73],
      oceanLevel: 1, iceLevel: 0, cloudCover: 0.16, atmosphereColor: [0.62, 0.67, 0.69], noiseFreq: 2.1, hasRings: false },
  },
  {
    catalogId: 6, name: tx('川陀', 'Trantor'), designation: 'Trantor · Imperial Sector',
    workTitle: tx('《基地》', 'Foundation'), mediumTag: novel, subtype: 'temperate_terrestrial', targetRarity: 'SSR', prominenceRank: 1e8,
    ...rocky(6480, 289), massKg: 6.1e24, rotationPeriodHours: 24, magneticFieldTesla: 3.4e-5, atmosphereAtm: 1, esi: 0.89, ageGyr: 5.1, totalLifespanGyr: 10,
    biosphere: life(6, tx('全球都市文明', 'Planetary ecumenopolis'), tx('四百亿居民依靠封闭循环与星际粮船生活。', 'Forty billion citizens depend on recirculation plants and interstellar food shipments.'),
      tx('连续的夜面交通网', 'Continuous night-side transport grid'), { kardashev: 2.0, hasCityLights: true }),
    atmosphereDetail: air(1, tx('穹顶内空气由通风设备反复循环。', 'Ventilation plants circulate the air beneath the domes.')),
    oceanDetail: dry(tx('金属建筑覆盖地表，城市水存于管道和蓄水层。', 'Metal encloses the surface. Water moves through conduits and reservoirs.')),
    orbitalDetail: orbit(tx('川陀恒星', 'Trantorian sun'), tx('银河核心区', 'Galactic core'), tx('帝国首都', 'Imperial capital')),
    companions: { kind: 'planetary_system', note: tx('补给舰穿梭在轨道与穹顶之间。', 'Supply ships shuttle between orbit and the domes.') },
    lore: tx('从穹顶下出生的人，第一次看见开阔天空可能会眩晕。皇宫花园在数层金属包围中保留了一小片露天土地。',
      'Someone born under the domes can feel dizzy on first seeing open sky. The palace gardens preserve a patch of exposed earth amid decks of metal.'),
    visualOverrides: { primaryColor: [0.39, 0.42, 0.46], secondaryColor: [0.19, 0.16, 0.22], oceanLevel: 0, cloudCover: 0.12,
      biosphereCoverage: 0, nightGlowMode: 'ecumenopolis', nightGlowColor: [1, 0.71, 0.32], nightGlowIntensity: 1.48, hasRings: false },
  },
  {
    catalogId: 7, name: tx('索拉里斯星', 'Solaris'), designation: 'Solaris · Red/Blue binary',
    workTitle: tx('《索拉里斯星》', 'Solaris'), mediumTag: novel, subtype: 'ocean_world', targetRarity: 'SSR', prominenceRank: 1e8,
    ...rocky(7200, 296), massKg: 8.3e24, rotationPeriodHours: 33, magneticFieldTesla: 5e-5, atmosphereAtm: 1.4, esi: 0.67, ageGyr: 5.4, totalLifespanGyr: 11,
    biosphere: life(6, tx('单体行星海洋意识', 'Planetary ocean overmind'), tx('胶体等离子海是一整个有感知的生命体，会重构来访者的记忆。', "A single sentient colloidal-plasma ocean reconstructs its visitors' memories."),
      tx('对称体与拟态结构', 'Symmetriads and mimoids'), { solvent: 'supercritical_ocean', biochemistry: 'magneto_plasma', floraPalette: [0.51, 0.19, 0.48] }),
    atmosphereDetail: air(1.4, tx('双星照亮潮湿的彩色雾层。', 'Binary light filters through a wet, coloured haze.'), { 'N₂': 76, 'CO₂': 21, 'H₂O': 3 }),
    oceanDetail: sea(96, 6, 18, tx('虹彩金属光泽的胶体海构成一整个意识。', 'An iridescent colloidal sea forms one conscious organism.'), { colloid: 96, 'H₂O': 4 }),
    orbitalDetail: orbit(tx('红、蓝双星', 'Red and blue suns'), tx('双星引力场内', 'Within the binary field'), tx('海洋调节轨道', 'Ocean-regulated orbit')),
    companions: { kind: 'planetary_system', note: tx('研究站悬浮于这片海洋上方。', 'Solaris Station hovers above the ocean.') },
    survivalOverride: { tier: 'minutes', durationSeconds: 90, durationText: tx('约 90 秒', 'About 90 seconds'), causeTag: tx('二氧化碳窒息', 'Carbon dioxide asphyxia'),
      verdict: tx('研究人员在密封站内观察海面。踏出舱门前须接通供氧。', 'Researchers watch the ocean from a sealed station. Connect the oxygen supply before going outside.') },
    lore: tx('研究站把海面上耸起的形状编成厚厚的目录。海洋第一次向研究员作答时，来者却有一张他们熟悉的脸。',
      'The station catalogues the architectures rising from the sea. When an answer finally walks its corridors, it wears a face the researchers already know.'),
    visualOverrides: { biomeStyle: 'exotic_sea', oceanColor: [0.32, 0.07, 0.29], shallowOceanColor: [0.19, 0.81, 0.7],
      oceanLevel: 0.98, supercriticalSheen: 1, atmosphereColor: [0.72, 0.36, 0.7], nightGlowMode: 'biolum',
      nightGlowColor: [0.29, 0.89, 0.79], nightGlowIntensity: 0.7, cloudCover: 0.19, hasRings: false },
  },
  {
    catalogId: 8, name: tx('4546B 星球', 'Planet 4546B'), designation: '4546B',
    workTitle: tx('《深海迷航》', 'Subnautica'), mediumTag: game, subtype: 'ocean_world', targetRarity: 'SSR', prominenceRank: 1e7,
    ...rocky(6170, 292), massKg: 5.52e24, rotationPeriodHours: 21, magneticFieldTesla: 3.1e-5, atmosphereAtm: 1, esi: 0.88, ageGyr: 4.4, totalLifespanGyr: 10,
    biosphere: life(3, tx('利维坦海洋生态', 'Leviathan reef ecology'), tx('浅礁中的小鱼为深水区庞大的利维坦提供食物。', 'Shoals in the reefs feed leviathan-class fauna beyond the shelf.'),
      tx('巨型回声与酶活性', 'Leviathan calls and enzyme activity'), { biolumColor: [0.09, 0.96, 0.74] }),
    atmosphereDetail: air(1, tx('露出水面的岛屿有可呼吸空气。', 'Air is breathable on the islands above the reef.')),
    oceanDetail: sea(99, 2.6, 8.2, tx('安全浅滩外是海带林、熔岩区与生态死区。', 'Beyond the Safe Shallows lie kelp forest, lava zones and the ecological dead zone.')),
    orbitalDetail: orbit(tx('4546 恒星系', '4546 system'), tx('B 行星', 'Planet B'), tx('海洋行星', 'Ocean planet')),
    companions: { kind: 'planetary_system', moonCount: 2 },
    anomalies: [{ id: 'quarantine_platform', name: tx('隔离执法平台', 'Quarantine Enforcement Platform'), rarity: 'SSR',
      description: tx('先驱者留下的炮台仍在阻止行星间传播。', 'The alien installation still enforces planetary quarantine.') }],
    lore: tx('救生舱下方的珊瑚在阳光里发亮。游到岛上抬头看，远古隔离炮台仍在跟踪靠近这片海的飞船。',
      'Coral glows beneath the lifepod. From the island shore, the ancient quarantine gun can still be seen tracking ships above the reef.'),
    visualOverrides: { primaryColor: [0.22, 0.65, 0.36], oceanColor: [0.015, 0.28, 0.46], shallowOceanColor: [0.08, 0.94, 0.8],
      oceanLevel: 0.93, noiseFreq: 6.8, cloudCover: 0.22, atmosphereColor: [0.25, 0.82, 0.93], nightGlowMode: 'biolum', hasRings: false },
  },
  {
    catalogId: 9, name: tx('流浪地球', 'The Wandering Earth'), designation: 'Earth · Interstellar transit',
    workTitle: tx('《流浪地球》', 'The Wandering Earth'), mediumTag: film, subtype: 'ice_moon', targetRarity: 'SSR', prominenceRank: 1e4,
    ...rocky(6371, 175), massKg: 5.972e24, rotationPeriodHours: 1e9, magneticFieldTesla: 3.1e-5, atmosphereAtm: 0.8, esi: 0.53, ageGyr: 4.56, totalLifespanGyr: 10,
    biosphere: life(5, tx('地下城人类文明', 'Underground human cities'), tx('地面结冰后，农场与居民迁入发动机下的地下城。', 'Farms and cities shelter beneath the engines after the surface freezes.'),
      tx('一万座聚变发动机的蓝青色尾焰', 'Blue-cyan exhaust from 10,000 fusion engines'), { hasCityLights: true, kardashev: 1.1 }),
    atmosphereDetail: air(0.8, tx('稀冷气层中悬浮着冰晶和发动机尘埃。', 'Ice crystals and engine dust hang in the frigid atmosphere.')),
    oceanDetail: sea(71, 3.7, 11, tx('原有海盆被冰盖封住，深水保存在冰层下。', 'Ice seals the old ocean basins over deeper liquid water.'), undefined, true),
    orbitalDetail: orbit(tx('已脱离太阳束缚', 'Departing the Sun'), tx('向半人马座推进', 'Thrusting toward Centaurus'), tx('动力逃逸轨迹', 'Powered escape trajectory'), 'rogue'),
    companions: { kind: 'solitary', note: tx('行星发动机控制航向。', 'Planetary engines control the trajectory.') },
    lore: tx('停止自转的地球上，一万座行星发动机把岩石送入聚变炉。曾经的海岸结成冰崖，蓝青色火柱从夜半球一直亮到太空。',
      "On a despun Earth, ten thousand planetary engines feed rock into fusion furnaces. Former coastlines stand as ice cliffs and blue-cyan columns light the night hemisphere."),
    visualOverrides: { biomeStyle: 'ice', primaryColor: [0.7, 0.84, 0.94], secondaryColor: [0.13, 0.32, 0.5],
      iceLevel: 0.97, iceLineaeStrength: 0.62, oceanLevel: 0, cloudCover: 0.15, biosphereCoverage: 0,
      nightGlowMode: 'cities', nightGlowColor: [0.1, 0.86, 1], nightGlowIntensity: 1.5, hasRings: false },
  },
  {
    catalogId: 10, name: tx('神圣泰拉', 'Holy Terra'), designation: 'Sol III · Segmentum Solar',
    workTitle: tx('《战锤 40K》', 'Warhammer 40,000'), mediumTag: tx('桌面游戏', 'Tabletop Game'), subtype: 'temperate_terrestrial', targetRarity: 'SSR', prominenceRank: 1e5,
    ...rocky(6371, 309), massKg: 5.972e24, rotationPeriodHours: 24, magneticFieldTesla: 3.1e-5, atmosphereAtm: 1.1, esi: 0.74, ageGyr: 4.56, totalLifespanGyr: 10,
    biosphere: life(5, tx('巢都帝国', 'Imperial hive world'), tx('朝圣者与行政人员生活在一层层巢都内。', 'Pilgrims and administrators occupy stacked layers of hive city.'),
      tx('金色城市灯带', 'Golden belts of hive lights'), { hasCityLights: true }),
    atmosphereDetail: air(1.1, tx('尘烟与工业雾霾笼罩皇宫高墙。', 'Dust and industrial smog gather around the palace walls.'), { 'N₂': 77, 'O₂': 20, 'CO₂': 2, Ar: 1 }),
    oceanDetail: dry(tx('古海洋早已蒸干，海床上也建起了巢都。', 'The ancient seas boiled away. Hives rise on their beds.')),
    orbitalDetail: orbit(tx('太阳', 'Sol'), tx('第三行星', 'Third planet'), tx('太阳星域', 'Segmentum Solar')),
    companions: { kind: 'planetary_system', moonCount: 1, majorMoonsCount: 1, note: tx('神圣月球', 'Holy Luna') },
    lore: tx('在旧喜马拉雅山的位置，朝圣者的队伍消失在皇宫城墙下。离开这盏金色灯火，航行者仍靠星炬穿越亚空间。',
      'Pilgrim queues disappear beneath the palace walls where the Himalayas once stood. Far beyond this golden hive, navigators steer by the Astronomican.'),
    visualOverrides: { biomeStyle: 'desert', primaryColor: [0.73, 0.52, 0.22], secondaryColor: [0.37, 0.24, 0.13],
      atmosphereColor: [0.77, 0.57, 0.32], cloudColor: [0.72, 0.63, 0.46], cloudCover: 0.3, oceanLevel: 0,
      biosphereCoverage: 0, nightGlowMode: 'cities', nightGlowColor: [1, 0.69, 0.18], nightGlowIntensity: 1.4, hasRings: false },
  },
  {
    catalogId: 11, name: tx('塔图因', 'Tatooine'), designation: 'Tatoo I / II · Tatooine',
    workTitle: starWars, mediumTag: film, subtype: 'desert_planet', targetRarity: 'SR', prominenceRank: 1e11,
    ...rocky(5233, 315), massKg: 4e24, rotationPeriodHours: 23, magneticFieldTesla: 2.5e-5, atmosphereAtm: 1, esi: 0.72, ageGyr: 4.7, totalLifespanGyr: 10,
    biosphere: life(4, tx('沙漠游牧生态', 'Desert nomads'), tx('班萨兽群沿着沙民熟知的路线寻找食物。', 'Bantha herds forage along routes known to the Tusken clans.'),
      tx('兽群踪迹与蒸汽农场', 'Herd tracks and moisture farms')),
    atmosphereDetail: air(1, tx('空气可呼吸，水汽须靠冷凝机收集。', 'The air is breathable. Vaporators collect its scant moisture.')),
    oceanDetail: dry(tx('干涸盆地是沙海和盐地。', 'Dry basins hold dunes and salt flats.')),
    orbitalDetail: orbit(tx('塔图 I 与塔图 II', 'Tatoo I & II'), tx('环双星轨道', 'Circumbinary orbit'), tx('双日荒漠', 'Twin-sun desert')),
    companions: { kind: 'planetary_system', moonCount: 3 },
    lore: tx('傍晚时，潮气农场的冷凝塔投下两道长影。沙丘以外，爪哇人的沙漠履带车正在收购旧机器人。',
      'At dusk each vaporator casts two long shadows. Beyond the dunes, a Jawa sandcrawler stops to bargain for used droids.'),
    visualOverrides: { biomeStyle: 'desert', primaryColor: [0.9, 0.69, 0.45], secondaryColor: [0.52, 0.34, 0.22],
      atmosphereColor: [0.96, 0.74, 0.59], oceanLevel: 0, cloudCover: 0.025, biosphereCoverage: 0.012,
      noiseFreq: 3, nightGlowMode: 'none', hasRings: false },
  },
  {
    catalogId: 12, name: tx('卡米诺', 'Kamino'), designation: 'Kamino · Wild Space',
    workTitle: starWars, mediumTag: film, subtype: 'ocean_world', targetRarity: 'SR', prominenceRank: 1e19,
    ...rocky(9850, 283), massKg: 1.18e25, rotationPeriodHours: 27, magneticFieldTesla: 3.8e-5, atmosphereAtm: 1.05, esi: 0.83, ageGyr: 4.1, totalLifespanGyr: 9,
    biosphere: life(5, tx('高脚海城', 'Stilt-city cloners'), tx('卡米诺人把白色克隆实验室架在风暴浪尖之上。', 'Kaminoan cloners build white laboratories on pylons above the crests.'),
      tx('水上平台灯网', 'Lights on offshore platforms'), { hasCityLights: true }),
    atmosphereDetail: air(1.05, tx('雨云终年围拢，闪电照亮高脚城市。', 'Lightning in perpetual rain clouds illuminates cities on stilts.')),
    oceanDetail: sea(100, 3.9, 12, tx('海平面上涨后，深蓝风暴洋淹没了陆地。', 'Rising seas submerged the land beneath a dark-blue storm ocean.')),
    orbitalDetail: orbit(tx('卡米诺恒星', 'Kamino primary'), tx('河外边缘', 'Beyond the Outer Rim'), tx('风暴海洋带', 'Storm ocean')),
    companions: { kind: 'planetary_system', note: tx('暴雨使地面的天文观测十分困难。', 'Heavy rain obscures the sky from the city platforms.') },
    lore: tx('从提波卡城的舷窗望去，海天之间只剩暴雨。廊桥下，飞行兽驮着骑手贴着白色浪脊掠过。',
      'Rain erases the horizon outside Tipoca City. Beneath its gantries, riders on aiwhas skim the white ridges of the waves.'),
    visualOverrides: { oceanLevel: 1, oceanColor: [0.025, 0.07, 0.2], shallowOceanColor: [0.13, 0.26, 0.36],
      cloudColor: [0.64, 0.69, 0.79], cloudCover: 0.89, atmosphereColor: [0.37, 0.5, 0.76],
      nightGlowMode: 'cities', nightGlowColor: [0.74, 0.9, 1], nightGlowIntensity: 0.45, hasRings: false },
  },
  {
    catalogId: 13, name: tx('穆斯塔法', 'Mustafar'), designation: 'Mustafar · Atravis sector',
    workTitle: starWars, mediumTag: film, subtype: 'lava_world', targetRarity: 'SR', prominenceRank: 1e3,
    ...rocky(2100, 1050), massKg: 3.6e23, rotationPeriodHours: 36, magneticFieldTesla: 9e-5, atmosphereAtm: 0.87, esi: 0.09, ageGyr: 3.6, totalLifespanGyr: 8,
    biosphere: life(4, tx('耐热采掘群落', 'Heat-adapted mining communities'), tx('穆斯塔法人和熔岩蚤在冷却岩脊上行走。', 'Mustafarians and lava fleas traverse ridges of cooling rock.'),
      tx('玄武岩岛上的采掘设施', 'Mining rigs on basalt islands'), { solvent: 'dry_lithic' }),
    atmosphereDetail: air(0.87, tx('热对流把火山灰与硫气送入天空。', 'Thermal updrafts lift ash and sulfurous gases.'), { 'N₂': 71, 'CO₂': 17, 'SO₂': 12 }),
    oceanDetail: sea(14, 0.12, 0.9, tx('熔融硅酸盐在黑曜石地壳裂谷间奔流。', 'Molten silicates flow through rifts in an obsidian crust.'), { 'SiO₂': 100 }),
    orbitalDetail: orbit(tx('穆斯塔法星系', 'Mustafar system'), tx('气态巨行星之间', 'Between gas giants'), tx('潮汐加热', 'Tidal heating')),
    companions: { kind: 'planetary_system', note: tx('邻近巨行星的潮汐力牵动地壳。', 'Nearby gas giants exert tidal forces on the crust.') },
    lore: tx('采矿平台贴着熔岩河转弯，热浪让对岸的平台忽隐忽现。一塌下去的黑色岩棚，很快就会被橙光吞没。',
      'Mining platforms follow the bends of lava rivers. Heat shimmers hide the far bank, and every fallen shelf of black glass vanishes in orange light.'),
    visualOverrides: { biomeStyle: 'lava', primaryColor: [0.11, 0.09, 0.13], secondaryColor: [0.26, 0.15, 0.16],
      accentColor: [1, 0.3, 0.025], lavaLevel: 0.87, oceanLevel: 0, cloudCover: 0.19, biosphereCoverage: 0,
      atmosphereColor: [0.84, 0.26, 0.1], nightGlowMode: 'lava_vents', nightGlowColor: [1, 0.22, 0.025], nightGlowIntensity: 1.4, hasRings: false },
  },
  {
    catalogId: 14, name: tx('深巨星', "Giant's Deep"), designation: "Outer Wilds · Giant's Deep",
    workTitle: tx('《星际拓荒》', 'Outer Wilds'), mediumTag: game, subtype: 'ocean_world', targetRarity: 'SR', prominenceRank: 1e23,
    ...rocky(2, 287), massKg: 3.52e18, rotationPeriodHours: 0.4, magneticFieldTesla: 0.002, atmosphereAtm: 2.1, esi: 0.48, ageGyr: 3.7, totalLifespanGyr: 8,
    biosphere: life(3, tx('深水电场生态', 'Electric deep-water ecology'), tx('水母穿过核心周围的电场，龙卷风把漂浮岛抛出大气层。', 'Jellyfish cross the electric core barrier while cyclones loft entire islands into space.'),
      tx('电场中的水母回波', 'Jellyfish echoes within the electric field')),
    atmosphereDetail: air(2.1, tx('翡翠色云幕下，气旋在海面游走。', 'Cyclones wander beneath a dense emerald cloud deck.')),
    oceanDetail: sea(98, 0.45, 1.5, tx('强劲海流下方是带电的核心屏障。', 'A fierce current circles the electrified core barrier.')),
    orbitalDetail: orbit(tx('木炉星系太阳', 'Hearthian sun'), tx('探测炮装配场外侧', 'Beside the Orbital Probe Cannon'), tx('气旋海洋', 'Cyclone ocean')),
    companions: { kind: 'planetary_system', note: tx('轨道探测炮在云层外运行。', 'The Orbital Probe Cannon travels above the cloud deck.') },
    lore: tx('岛上的树忽然失重，是龙卷风把整座岛吹上了天。落水后，探险者会发现有一道洋流比升空还难穿过。',
      'When the trees go weightless, a cyclone has thrown their island into space. Back in the ocean, one stubborn current is harder to cross than the sky.'),
    visualOverrides: { oceanLevel: 0.91, oceanColor: [0.018, 0.17, 0.14], shallowOceanColor: [0.17, 0.59, 0.33],
      primaryColor: [0.27, 0.35, 0.19], cloudCover: 0.78, cloudColor: [0.41, 0.67, 0.46], atmosphereColor: [0.14, 0.67, 0.4],
      stormSpotIntensity: 0.95, noiseFreq: 4.1, nightGlowMode: 'biolum', hasRings: false },
  },
  {
    catalogId: 15, name: tx('盖里弗雷', 'Gallifrey'), designation: 'Gallifrey · Kasterborous',
    workTitle: tx('《神秘博士》', 'Doctor Who'), mediumTag: series, subtype: 'temperate_terrestrial', targetRarity: 'SR', prominenceRank: 1e16,
    ...rocky(7400, 281), massKg: 7.9e24, rotationPeriodHours: 29, magneticFieldTesla: 4.8e-5, atmosphereAtm: 1.03, esi: 0.82, ageGyr: 7, totalLifespanGyr: 12,
    biosphere: life(6, tx('时间领主文明', 'Time Lord civilization'), tx('银叶森林外，时间领主在玻璃穹顶下守护时空档案。', 'Beyond silver-leafed forests, Time Lords keep their temporal archives beneath the Citadel dome.'),
      tx('时间涡流与穹顶灯光', 'Time-vortex and citadel emissions'), { kardashev: 2.8, floraPalette: [0.73, 0.78, 0.82], hasCityLights: true }),
    atmosphereDetail: air(1.03, tx('落日把天空染成焦橙色，雪山反射红光。', 'Burnt-orange skies cast red light across snow-capped peaks.')),
    oceanDetail: sea(22, 1.7, 4, tx('少量海盆隔开红草平原。', 'Scattered seas divide the red-grass plains.')),
    orbitalDetail: orbit(tx('卡斯特伯罗斯星群', 'Kasterborous constellation'), tx('双日照耀的母星', 'Homeworld under twin suns'), tx('时间领主领地', 'Time Lord domain')),
    companions: { kind: 'planetary_system', note: tx('穹顶外可以看见双日升落。', 'The twin suns rise and set beyond the dome.') },
    lore: tx('朝阳映在银叶上，红草一路长到国会穹顶的阴影里。穹顶内的钟表记录着远比一天更复杂的时间。',
      "Sunrise flashes silver on the leaves. Red grass reaches the shadow of the Capitol dome, where the clocks keep far more than the length of a day."),
    visualOverrides: { primaryColor: [0.67, 0.31, 0.2], secondaryColor: [0.49, 0.31, 0.23], floraColor: [0.77, 0.81, 0.85], biosphereCoverage: 0.48,
      atmosphereColor: [0.99, 0.43, 0.16], oceanLevel: 0.22, cloudCover: 0.25, nightGlowMode: 'cities', nightGlowColor: [0.98, 0.68, 0.27], hasRings: false },
  },
  {
    catalogId: 16, name: tx('曼恩星球', "Mann's Planet"), designation: 'Gargantua · Mann',
    workTitle: interstellar, mediumTag: film, subtype: 'ice_moon', targetRarity: 'SR', prominenceRank: 1e10,
    ...rocky(6460, 183), massKg: 5.7e24, rotationPeriodHours: 32, magneticFieldTesla: 1.5e-5, atmosphereAtm: 0.8, esi: 0.29, ageGyr: 4.8, totalLifespanGyr: 11,
    biosphere: life(0, tx('冰冻云层', 'Frozen cloud decks'), tx('着陆队仅找到冰架与失实的宜居遥测。', 'The landing crew finds ice shelves and falsified habitability telemetry.'), tx('无可靠生命信号', 'No reliable biosignature')),
    atmosphereDetail: air(0.8, tx('含氨毒性大气中悬浮着冻结的云层。', 'Frozen cloud shelves hang in a toxic ammonia-bearing atmosphere.'), { 'N₂': 65, 'NH₃': 30, 'CO₂': 5 }),
    oceanDetail: dry(tx('冰川和冻结的氨云覆盖着陆点。', 'Glaciers and frozen ammonia clouds surround the landing site.')),
    orbitalDetail: orbit(tx('卡冈图雅', 'Gargantua'), tx('黑洞外侧轨道', 'Outer orbit around the black hole'), tx('冻结带', 'Frozen zone')),
    companions: { kind: 'planetary_system', note: tx('拉撒路任务的信标留在冰原上。', 'A Lazarus mission beacon remains on the ice.') },
    lore: tx('一串看似宜居的读数把救援队引到冰原。冰冻云层在脚下延伸，信标旁只有一座维持休眠的营地。',
      'Promising telemetry brings a rescue crew to the ice. Frozen clouds stretch beneath their feet. A single hibernation shelter stands beside the beacon.'),
    visualOverrides: { biomeStyle: 'ice', primaryColor: [0.78, 0.81, 0.85], secondaryColor: [0.4, 0.46, 0.57],
      iceLevel: 0.99, oceanLevel: 0, iceLineaeStrength: 0.35, cloudCover: 0.72, cloudColor: [0.81, 0.84, 0.91],
      atmosphereColor: [0.6, 0.65, 0.76], nightGlowMode: 'none', hasRings: false },
  },
  {
    catalogId: 17, name: tx('LV-426（阿克戎）', 'LV-426 (Acheron)'), designation: 'Zeta Reticuli · LV-426',
    workTitle: tx('《异形》', 'Alien'), mediumTag: film, subtype: 'barren_rock', targetRarity: 'R', prominenceRank: 1e16,
    ...rocky(1200, 235), massKg: 2.1e23, rotationPeriodHours: 57, magneticFieldTesla: 4e-6, atmosphereAtm: 0.7, esi: 0.21, ageGyr: 3.7, totalLifespanGyr: 8,
    biosphere: life(3, tx('废船异形巢穴', 'Derelict xenomorph nest'), tx('宿主一旦触动卵室，潜伏的寄生生命周期就会开始。', 'A host entering the egg chamber can awaken a dormant parasitic cycle.'),
      tx('休眠卵与有机树脂', 'Dormant eggs and organic resin')),
    atmosphereDetail: air(0.7, tx('缺氧的惰性气层挟带火山尘，风暴横扫岩地。', 'Storms drive volcanic grit through an unbreathable, oxygen-poor inert sky.'), { 'N₂': 88, Ar: 10, 'CO₂': 2 }),
    oceanDetail: dry(tx('尖锐的熔岩脊与碎石覆盖着陆区。', 'Jagged lava ridges and scree cover the landing area.')),
    orbitalDetail: orbit(tx('卡尔帕莫斯', 'Calpamos'), tx('气态行星外卫星', 'Outer gas-giant moon'), tx('风暴岩质卫星', 'Storm-lashed rocky moon'), 'moon_orbit'),
    companions: moonOf(tx('卡尔帕莫斯', 'Calpamos')),
    lore: tx('穿过一排排刀刃般的岩脊，调查队终于摸到发出信号的废船。舱底那层薄雾，一直到有人跨过去才动了一下。',
      'Beyond the blade-like ridges lies the derelict that transmitted the signal. A film of mist in the hold stirs only when someone steps through it.'),
    visualOverrides: { biomeStyle: 'barren', primaryColor: [0.25, 0.27, 0.29], secondaryColor: [0.09, 0.12, 0.13],
      atmosphereColor: [0.42, 0.48, 0.41], cloudColor: [0.45, 0.48, 0.49], cloudCover: 0.67, craterDepth: 0.69,
      oceanLevel: 0, iceLevel: 0.08, biosphereCoverage: 0, nightGlowMode: 'none', hasRings: false },
  },
  {
    catalogId: 18, name: tx('霍斯', 'Hoth'), designation: 'Hoth VI',
    workTitle: starWars, mediumTag: film, subtype: 'ice_moon', targetRarity: 'R', prominenceRank: 1e23,
    ...rocky(3600, 235), massKg: 1.57e24, rotationPeriodHours: 23, magneticFieldTesla: 1.6e-5, atmosphereAtm: 0.93, esi: 0.43, ageGyr: 3.7, totalLifespanGyr: 8,
    biosphere: life(3, tx('汤汤兽雪原', 'Tauntaun tundra'), tx('汤汤兽在雪洞边觅食，雪怪在冰洞中伏猎。', 'Tauntauns forage at the snowline. Wampas ambush prey near ice caves.'), tx('雪原上的温血足迹', 'Warm tracks across the snow')),
    atmosphereDetail: air(0.93, tx('冰点以下的空气可以呼吸，夜间严寒致命。', 'Sub-zero air is breathable. Temperatures plunge further at night.')),
    oceanDetail: dry(tx('水封存在雪原、冰洞与冰川里。', 'Water is locked in snowfields, caves and glaciers.')),
    orbitalDetail: orbit(tx('霍斯恒星', 'Hoth primary'), tx('第六行星', 'Sixth planet'), tx('外侧冰雪带', 'Outer ice zone')),
    companions: { kind: 'planetary_system', note: tx('从轨道上很难分辨雪中的回波基地。', 'Echo Base blends into the snowfields when seen from orbit.') },
    lore: tx('回波基地的机库门在暴风雪中合拢。门外的雪原上，汤汤兽能嗅到探测器尚未发现的雪怪。',
      'Echo Base closes its hangar doors against the blizzard. Out on the plain, a tauntaun can smell a wampa before the scanners register movement.'),
    visualOverrides: { biomeStyle: 'ice', primaryColor: [0.94, 0.97, 1], secondaryColor: [0.53, 0.72, 0.86],
      iceLevel: 1, iceLineaeStrength: 0.17, cloudCover: 0.39, cloudColor: [0.96, 0.98, 1], atmosphereColor: [0.57, 0.78, 1],
      oceanLevel: 0, biosphereCoverage: 0.025, nightGlowMode: 'none', hasRings: false },
  },
  {
    catalogId: 19, name: tx('卡拉丹', 'Caladan'), designation: 'Delta Pavonis III',
    workTitle: dune, mediumTag: novel, subtype: 'ocean_world', targetRarity: 'R', prominenceRank: 1e24, omitLongevityInScore: true,
    ...rocky(6350, 285), massKg: 5.88e24, rotationPeriodHours: 33, magneticFieldTesla: 3e-5, atmosphereAtm: 1.01, esi: 0.95, ageGyr: 4.45, totalLifespanGyr: 6,
    biosphere: life(5, tx('厄崔迪海岸农业', 'Atreides coastal agriculture'), tx('稻田依靠海洋降雨灌溉，海岸城堡守望洄游鱼群。', 'Ocean rain feeds rice fields below coastal castles overlooking the fishing grounds.'),
      tx('雨林植被与沃野', 'Rainforest canopy and cultivated floodplains'), { floraPalette: [0.11, 0.5, 0.29] }),
    atmosphereDetail: air(1.01, tx('温和湿润的海风带来频繁降雨。', 'Mild sea winds bring frequent rain.')),
    oceanDetail: sea(79, 3.1, 8.7, tx('翠蓝海湾与渔场环绕厄崔迪领地。', 'Emerald-blue bays and fishing grounds surround the Atreides estates.')),
    orbitalDetail: orbit(tx('孔雀座 δ', 'Delta Pavonis'), tx('第三行星', 'Third planet'), tx('温带海洋', 'Temperate maritime zone')),
    companions: { kind: 'planetary_system', note: tx('海运港口与星际航线相连。', 'Seaports connect the estates to interstellar trade.') },
    lore: tx('离开故乡时，保罗还记得城堡窗边的雨声。在厄拉科斯，一座卡拉丹稻田所用的水足以成为一笔财富。',
      'Paul remembers rain against the windows of Castle Caladan. On Arrakis, the water in a single rice field would constitute a fortune.'),
    visualOverrides: { primaryColor: [0.17, 0.48, 0.26], oceanColor: [0.04, 0.24, 0.42], shallowOceanColor: [0.12, 0.55, 0.46],
      oceanLevel: 0.8, cloudCover: 0.58, atmosphereColor: [0.49, 0.72, 0.88], biosphereCoverage: 0.76, nightGlowMode: 'none', hasRings: false },
  },
  {
    catalogId: 20, name: tx('致远星', 'Reach'), designation: 'Epsilon Eridani II',
    workTitle: tx('《光环》', 'Halo'), mediumTag: game, subtype: 'temperate_terrestrial', targetRarity: 'R', prominenceRank: 1e24, omitLongevityInScore: true,
    ...rocky(7637, 284), massKg: 9.255e24, rotationPeriodHours: 27, magneticFieldTesla: 4.2e-5, atmosphereAtm: 1.02, esi: 0.86, ageGyr: 3.8, totalLifespanGyr: 6,
    biosphere: life(5, tx('要塞殖民地', 'Fortress colony'), tx('山地牧场与军港共存，殖民者在高地饲养莫阿鸟。', 'Mountain ranches and military ports share the highlands with native moa.'),
      tx('轨道船坞和地面灯火', 'Orbital yards and surface lights'), { hasCityLights: true }),
    atmosphereDetail: air(1.02, tx('宜居的氮氧空气沿着山谷形成云带。', 'Breathable nitrogen-oxygen air forms cloud bands along mountain valleys.')),
    oceanDetail: sea(49, 2.7, 7.4, tx('寒冷海岸切入绵延的山脉。', 'Cold coastal inlets cut deep into mountain chains.')),
    orbitalDetail: orbit(tx('波江座 ε', 'Epsilon Eridani'), tx('第二行星', 'Second planet'), tx('人类要塞殖民地', 'Human fortress colony')),
    companions: { kind: 'planetary_system', moonCount: 2, majorMoonsCount: 2, note: tx('曹达与特鲁尔', 'Csodaszarvas and Turul') },
    lore: tx('在致远星沦陷之前，船坞的灯火每晚从山脊上空掠过。巡逻队在 1.08g 的重力下穿过农田，远处是新亚历山大的天际线。',
      'Before the fall, shipyard lights crossed the ridges every night. Patrols traversed farmland in 1.08 g, with the skyline of New Alexandria on the horizon.'),
    visualOverrides: { primaryColor: [0.39, 0.45, 0.34], secondaryColor: [0.33, 0.27, 0.32], accentColor: [0.68, 0.64, 0.56],
      oceanColor: [0.09, 0.23, 0.32], oceanLevel: 0.49, cloudCover: 0.33, craterDepth: 0.44, noiseFreq: 6.1,
      nightGlowMode: 'cities', nightGlowColor: [0.64, 0.81, 1], nightGlowIntensity: 0.63, hasRings: false },
  },
];

export const FICTIONAL_CATALOG_MAP: ReadonlyMap<number, FictionalCatalogEntry> =
  new Map(FICTIONAL_CATALOG.map(entry => [entry.catalogId, entry]));
