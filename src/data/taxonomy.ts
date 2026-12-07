import type {
  CelestialCategory,
  CelestialSubtypeId,
  LocalizedText,
  TimeSliceInfo,
  VisualParams,
} from '../types/celestial';

export type Interval = readonly [number, number];
type RGB = VisualParams['primaryColor'];
export const tx = (zh: string, en: string): LocalizedText => ({ zh, en });
export const EARTH_MASS = 5.9722e24,
  SOLAR_MASS = 1.98847e30,
  SOLAR_RADIUS_KM = 695700;

export interface SubtypeDefinition {
  id: CelestialSubtypeId;
  category: CelestialCategory;
  name: LocalizedText;
  shortDesc: LocalizedText;
  massKgRange: Interval;
  radiusKmRange: Interval;
  tempKRange: Interval;
  luminositySolarRange: Interval;
  densityRange: Interval;
  spinHoursRange: Interval;
  magneticTeslaRange: Interval;
  atmRange: Interval;
  esiRange: Interval;
  lifespanGyrRange: Interval;
  distanceLyRange: Interval;
  hasSolidSurface: boolean;
  spectralClasses?: readonly string[];
  baseCosmicAbundance: number;
  basePrimary: RGB;
  baseSecondary: RGB;
  baseAccent: RGB;
  baseAtmo: RGB;
  ringChance: number;
  timeSlices: readonly TimeSliceInfo[];
}

type EpochLine = readonly [string, string, string, string];
const rock: EpochLine[] = [
  [
    '尘粒相遇',
    'Dust sticking',
    '两颗带电尘粒在盘面相遇，碰撞后再也没有分开。',
    'Two charged grains collide in the disk and stay together.',
  ],
  [
    '砾石堆积',
    'Pebble pile',
    '砾石在气体涡旋里慢下来，给引力留出了时间。',
    'A gas eddy brakes pebbles long enough for gravity to gather them.',
  ],
  [
    '短命同位素',
    'Isotope furnace',
    '铝的放射性衰变从内部烘热了新岩芯。',
    'Decaying aluminium warms the young core from within.',
  ],
  [
    '第一次破裂',
    'First fracture',
    '冷却外壳裂开，断面第一次暴露在真空中。',
    'The cooling crust splits and exposes a fresh face to vacuum.',
  ],
  [
    '弹射物回落',
    'Returning ejecta',
    '最慢的撞击碎屑落回表面，盖住此前的坑。',
    'The slowest ejecta settle over older craters.',
  ],
  [
    '裸露峭壁',
    'Bare scarp',
    '一道新鲜的断崖把内部层理摊开在星光下。',
    'A fresh scarp lays its internal strata open to starlight.',
  ],
  ['共振扫过', 'Resonance passage', '一次引力共振改写了近日点。', 'A passing resonance shifts periapsis.'],
  [
    '微陨石翻土',
    'Regolith gardening',
    '微小撞击像缓慢的雨，一遍遍翻动尘土。',
    'Countless tiny impacts turn over the regolith.',
  ],
  ['平静弧段', 'Quiet arc', '石块沿着古老的轨道自由落体。', 'The body falls freely along an old orbital arc.'],
  ['离子风化', 'Ion weathering', '离子轰击让向阳坡逐渐变暗。', 'Ion bombardment darkens the sunward slopes.'],
  [
    '热疲劳',
    'Thermal fatigue',
    '漫长的冷热循环让细裂纹连成一线。',
    'Heat cycles join hairline fractures into a fault.',
  ],
  [
    '角动量交换',
    'Momentum exchange',
    '偏心的一次碰撞让自转轴缓慢摆动。',
    'An off-centre impact leaves the spin axis slowly wobbling.',
  ],
  ['碎屑裙', 'Debris skirt', '从赤道脱落的碎屑短暂伴飞。', 'Shed equatorial debris briefly flies in formation.'],
  [
    '近距交会',
    'Close encounter',
    '一次近掠拉长了稀疏的碎屑轨迹。',
    'A close passage stretches a sparse debris trail.',
  ],
  [
    '引力剪切',
    'Gravitational shear',
    '近端与远端的引力差开始拆散松动岩块。',
    'Differential gravity begins separating the loosest blocks.',
  ],
  [
    '碎片族',
    'Fragment family',
    '母体的最后形状留在一簇共轨碎片里。',
    'A family of fragments preserves the orbit of its parent.',
  ],
];
const world: EpochLine[] = [
  [
    '吸积余热',
    'Accretion afterglow',
    '无数次撞击的余热还锁在新生外壳里。',
    'Heat from countless impacts remains trapped under the new crust.',
  ],
  [
    '熔融轰击期',
    'Molten bombardment',
    '形成仅 1200 万年，撞击盆地仍泛着暗红光。',
    'Only 12 million years old, its impact basins still glow dull red.',
  ],
  [
    '分层',
    'Differentiation',
    '重物质下沉；轻元素从内部向上迁移。',
    'Dense material sinks while lighter elements migrate upward.',
  ],
  [
    '初生壳层',
    'First crust',
    '最先冷却的外壳沿薄弱处反复破裂。',
    'The first skin cools and repeatedly breaks along thin seams.',
  ],
  [
    '挥发物逸出',
    'Volatile release',
    '内部的挥发物从裂隙流向地表。',
    'Interior volatiles reach the surface through fractures.',
  ],
  [
    '古盆地',
    'Ancient basins',
    '撞击挖开的盆地成为尘埃和挥发物的汇。',
    'Impact basins become traps for dust and volatiles.',
  ],
  [
    '矿物分选',
    'Mineral sorting',
    '表层搬运将不同粒径的矿物分开。',
    'Surface transport sorts exposed minerals by grain size.',
  ],
  [
    '内热衰减',
    'Waning internal heat',
    '深处的对流开始慢于外壳的冷却。',
    'Deep convection starts to lag behind crustal cooling.',
  ],
  [
    '成熟地貌',
    'Mature terrain',
    '光谱里可以同时读到年轻沉积层与古老基底。',
    'The spectrum records young deposits and ancient basement together.',
  ],
  [
    '极地冷阱',
    'Polar cold traps',
    '最少受光的低地保存了易散失的分子。',
    'Poorly lit depressions preserve otherwise fleeting molecules.',
  ],
  [
    '断层再动',
    'Fault reactivation',
    '老断层再次滑动，露出未经风化的岩面。',
    'An old fault slips and exposes unweathered material.',
  ],
  [
    '热流减弱',
    'Fading heat flow',
    '剩余地热只能沿少数裂缝抵达地表。',
    'Residual heat reaches the surface along a few fractures.',
  ],
  [
    '古地壳',
    'Fossil crust',
    '最后一次大规模重塑的痕迹已变得模糊。',
    'The last major resurfacing event has faded into the landscape.',
  ],
  [
    '逃逸加速',
    'Atmospheric escape',
    '高空的轻分子比补给速度更快地逃走。',
    'Light molecules escape the upper boundary faster than replenishment.',
  ],
  [
    '残余热斑',
    'Last warm pockets',
    '背阴处和地底仍保存着旧环境的样本。',
    'Sheltered hollows retain samples of an earlier environment.',
  ],
  [
    '静默地表',
    'Silent surface',
    '撞击计数成了这片老地表唯一还走动的钟。',
    'The crater count is the last clock ticking on the old surface.',
  ],
];
const giant: EpochLine[] = [
  [
    '核心聚集',
    'Core accretion',
    '重元素的核心从气体盘中夺取物质。',
    'A heavy-element seed gathers material from the disk.',
  ],
  [
    '包层增长',
    'Envelope growth',
    '气体穿过吸积激波，落入深处。',
    'Gas crosses an accretion shock and settles at depth.',
  ],
  [
    '热启动',
    'Hot start',
    '引力收缩留下的余辉盖过了外来星光。',
    'The afterglow of contraction outshines reflected light.',
  ],
  [
    '盘面退散',
    'Disk clears',
    '最后几缕盘气被吹走，露出年轻的云顶。',
    'The last disk gas lifts away from the young cloud tops.',
  ],
  [
    '快速收缩',
    'Rapid contraction',
    '失热的包层向内收缩，旋转逐渐加快。',
    'A cooling envelope contracts and spins up.',
  ],
  [
    '云底成形',
    'Cloud bases',
    '第一批凝结层在狭窄的压力带出现。',
    'Condensates collect within narrow pressure layers.',
  ],
  [
    '纬带分化',
    'Banded flow',
    '转动把升降气流拉成相间的纬向条带。',
    'Rotation stretches convection into alternating belts.',
  ],
  [
    '涡旋相并',
    'Vortex merger',
    '两个风暴相撞，留下一个寿命更长的涡眼。',
    'Two storms merge into one longer-lived eye.',
  ],
  [
    '深部对流',
    'Deep convection',
    '深部热流缓慢托起可见的云带。',
    'Interior heat slowly lifts the visible cloud decks.',
  ],
  ['凝结雨层', 'Condensate rain', '新一层云在旧云底下凝结。', 'A new cloud deck condenses beneath the old one.'],
  [
    '赤道急流',
    'Equatorial jet',
    '赤道风追上了早一周形成的风暴。',
    'An equatorial jet overtakes a week-old storm.',
  ],
  [
    '磁层尾迹',
    'Magnetic wake',
    '流动导体维持着延伸到背光面的磁尾。',
    'Conducting fluid sustains a nightside magnetic wake.',
  ],
  [
    '热储消退',
    'Heat reservoir drains',
    '内热不再足以驱动年轻时的强烈翻涌。',
    'Interior heat no longer drives the overturn of youth.',
  ],
  [
    '包层沉降',
    'Envelope settles',
    '较重的成分向更深的压力层沉降。',
    'Heavier components settle into deeper pressure layers.',
  ],
  [
    '褪色云顶',
    'Fading cloud tops',
    '凝结线移向深处，旧有云色开始褪去。',
    'The condensation front retreats and the old cloud colours fade.',
  ],
  [
    '晚期冷却',
    'Late cooling',
    '仍有一丝红外辐射从深处渗出。',
    'A trickle of infrared light still emerges from the interior.',
  ],
];
const stellar: EpochLine[] = [
  [
    '原恒星',
    'Protostar',
    '塌缩气云的中心首先亮起红外光。',
    'The heart of a collapsing cloud lights up in infrared.',
  ],
  [
    '吸积柱',
    'Accretion columns',
    '盘内物质沿磁力线落入发光的表面。',
    'Disk gas follows field lines to the luminous surface.',
  ],
  [
    '点火前夕',
    'Before ignition',
    '核心的引力收缩即将让位于核聚变。',
    'Fusion is about to take over from gravitational contraction.',
  ],
  [
    '零龄主序',
    'Zero-age sequence',
    '氢聚变开始长期支撑整颗星。',
    'Hydrogen fusion begins its long watch against gravity.',
  ],
  [
    '年轻星斑',
    'Young starspots',
    '剧烈的磁活动把星斑推过光球。',
    'Magnetic activity carries starspots across the photosphere.',
  ],
  ['制动星风', 'Braking wind', '星风带走角动量，转速缓慢下降。', 'A wind carries angular momentum away.'],
  [
    '稳定燃烧',
    'Steady burning',
    '聚变与引力在核心维持着细致的平衡。',
    'Fusion and gravity hold a delicate equilibrium.',
  ],
  [
    '宁静光球',
    'Quiet photosphere',
    '表面的米粒一个个出现，再缓缓沉没。',
    'Granules rise and sink across a quiet photosphere.',
  ],
  [
    '主序中年',
    'Mid-main sequence',
    '核心的氢储量已明显减少，光度缓慢变化。',
    'Core hydrogen is measurably depleted and luminosity slowly changes.',
  ],
  [
    '氦积聚',
    'Helium builds',
    '氦在核心累积，中心温度升高。',
    'Helium builds up and raises the central temperature.',
  ],
  [
    '对流调整',
    'Convection shifts',
    '新的温度梯度改变了能量向外传播的路径。',
    'A changing temperature gradient redirects heat outward.',
  ],
  [
    '燃料渐稀',
    'Thinning fuel',
    '聚变仍在继续，每一层物质都在重新调整。',
    'Fusion continues as each layer readjusts.',
  ],
  [
    '晚期增亮',
    'Late brightening',
    '流向外层的能量比年轻时更多。',
    'More energy reaches the envelope than in youth.',
  ],
  [
    '核心收缩',
    'Core contraction',
    '核心收缩，旧有的平衡开始松动。',
    'The contracting core disturbs its old balance.',
  ],
  [
    '氢储将尽',
    'Last core hydrogen',
    '核心氢聚变即将走完漫长的最后一段。',
    'Core hydrogen burning approaches the end of its long run.',
  ],
  [
    '主序终点',
    'Turnoff',
    '下一段恒星演化将由剩余质量决定。',
    'Its remaining mass determines the next branch of evolution.',
  ],
];
const remnant: EpochLine[] = [
  ['致密核显现', 'Core exposed', '散开的抛射物中出现一颗极小的热核。', 'Expanding ejecta reveal a tiny hot core.'],
  ['残余物回落', 'Fallback', '没有逃远的物质沿弯曲轨迹落回。', 'Bound material returns along curved paths.'],
  ['热辐射峰', 'Thermal peak', '致密表面把储存的热量向外辐射。', 'A compact surface radiates stored heat.'],
  [
    '壳层安定',
    'Settling crust',
    '外层物质在极强重力下趋于稳定。',
    'The outer layers settle under immense gravity.',
  ],
  ['薄层分异', 'Stratification', '较轻的离子浮上最外层。', 'Lighter ions float to the outermost layers.'],
  [
    '热流重排',
    'Heat redistribution',
    '内部的热量沿不均匀的路径传出。',
    'Interior heat escapes along uneven paths.',
  ],
  ['残盘掠过', 'Debris passage', '残盘中的碎屑短暂遮住核心。', 'Orbiting debris briefly obscures the core.'],
  [
    '热斑迁移',
    'Migrating hot spot',
    '一个温暖的斑块缓缓掠过视线。',
    'A warm patch slowly crosses the line of sight.',
  ],
  [
    '冷却平台',
    'Cooling plateau',
    '核心的余热仍可从远处测量。',
    'Heat left in the core can still be measured at a distance.',
  ],
  ['旋转制动', 'Spin braking', '外部力矩正缓慢改变自转。', 'An external torque slowly changes the spin.'],
  [
    '温差减弱',
    'Evening temperatures',
    '表面明暗区的温差逐渐缩小。',
    'The contrast between bright and dark regions shrinks.',
  ],
  [
    '晚期吸积',
    'Late accretion',
    '稀薄物质从周围空间重新落入。',
    'A trickle of material falls in from the surroundings.',
  ],
  [
    '短暂再热',
    'Reheating',
    '少量新物质让一小块表面重新发亮。',
    'Fresh material briefly lights a patch of surface.',
  ],
  [
    '光谱转暗',
    'Fading spectrum',
    '搜寻程序只能叠加多次曝光才能看见它。',
    'A survey must now stack exposures to see it.',
  ],
  ['深度冷却', 'Deep cooling', '热辐射慢慢淹没在背景里。', 'Thermal emission sinks toward the background.'],
  [
    '古老余烬',
    'Ancient ember',
    '大部分诞生时的热量已离开这颗星。',
    'Most of the heat of birth has left the star.',
  ],
];
const hole: EpochLine[] = [
  [
    '视界形成',
    'Horizon formation',
    '一条新的因果边界将光分隔在两边。',
    'A new causal boundary separates the paths of light.',
  ],
  [
    '残盘回落',
    'Fallback disk',
    '未能逃逸的物质在视界之外绕成盘。',
    'Bound material circularises outside the horizon.',
  ],
  [
    '吸积激波',
    'Accretion shock',
    '碰撞的气流把轨道能转成热。',
    'Colliding streams convert orbital energy into heat.',
  ],
  [
    '喷流点亮',
    'Jet ignition',
    '磁通在旋转轴旁聚集，点亮两束喷流。',
    'Magnetic flux gathers near the axis and a pair of jets lights up.',
  ],
  [
    '明亮吸积',
    'Bright accretion',
    '盘面辐射照亮周围被撕散的气体。',
    'Disk radiation illuminates the torn surrounding gas.',
  ],
  ['磁通堆积', 'Flux accumulation', '磁压开始阻碍向内的气流。', 'Magnetic pressure starts to impede the inflow.'],
  [
    '盘面进动',
    'Disk precession',
    '倾斜的内盘在旋转时空中缓慢进动。',
    'A tilted inner disk precesses in rotating spacetime.',
  ],
  [
    '供料间歇',
    'Feeding lull',
    '外盘的输送速度暂时赶不上消耗。',
    'The outer disk briefly fails to keep up with demand.',
  ],
  [
    '准稳态',
    'Quasi-steady disk',
    '光子环内外的亮度差记录着引力透镜效应。',
    'Brightness around the photon ring records gravitational lensing.',
  ],
  [
    '潮汐来客',
    'Tidal encounter',
    '一团误入的物质被拉成细长气流。',
    'A passing clump stretches into a narrow stream.',
  ],
  [
    '二次耀发',
    'Rebrightening',
    '气流碰上旧盘，整个内缘再一次发亮。',
    'The stream strikes the old disk and relights its inner rim.',
  ],
  [
    '低态吸积',
    'Low-state inflow',
    '稀薄的热气体难以把能量辐射出去。',
    'Thin hot gas struggles to radiate its energy.',
  ],
  [
    '盘体蒸散',
    'Disk dispersal',
    '最外侧的冷物质脱离了吸积通道。',
    'Cold outer material slips out of the feeding stream.',
  ],
  [
    '微弱余辉',
    'Faint afterglow',
    '最后几团气体在视界外留下短促闪光。',
    'The last gas clumps flash just outside the horizon.',
  ],
  ['饥饿期', 'Starvation', '附近几乎再没有物质可供吞食。', 'Little matter remains within reach.'],
  [
    '孤立视界',
    'Isolated horizon',
    '明亮的盘已经熄灭，只剩背景星光的弯曲。',
    'The bright disk has gone dark; background starlight still bends.',
  ],
];

function epochs(track: EpochLine[], temperature: number[], radius: number[], light: number[]): TimeSliceInfo[] {
  const sample = (values: number[], i: number) => {
    if (i === 15) return values[3];
    const t = i / 5,
      j = Math.min(2, Math.floor(t));
    return values[j] + (values[j + 1] - values[j]) * (t - j);
  };
  return track.map(([zh, en, story, translation], i) => ({
    index: i,
    stageLabel: tx(zh, en),
    narrative: tx(story, translation),
    cosmicMomentLabel: tx('演化窗口 ' + (i + 1) + '/16', 'Evolution window ' + (i + 1) + '/16'),
    tempMultiplier: sample(temperature, i),
    radiusMultiplier: sample(radius, i),
    luminosityMultiplier: sample(light, i),
  }));
}
const tracks = {
  small_body: epochs(rock, [1.4, 1.05, 1, 0.8], [1.05, 1, 1, 0.7], [2, 1.2, 1, 0.3]),
  terrestrial: epochs(world, [3.6, 1.06, 1, 0.8], [1.05, 1.01, 1, 0.99], [90, 1.3, 1, 0.4]),
  gas_giant: epochs(giant, [2.6, 1.14, 0.96, 0.65], [1.6, 1.12, 0.98, 0.92], [80, 2, 0.9, 0.16]),
  star: epochs(stellar, [0.8, 0.98, 1.03, 1.08], [1.5, 0.9, 1.04, 1.3], [0.8, 0.78, 1.16, 2]),
  compact: epochs(remnant, [2.5, 1.2, 0.9, 0.35], [1.04, 1, 1, 0.99], [40, 2, 0.7, 0.02]),
  black_hole: epochs(hole, [0.8, 1.4, 0.95, 0.12], [0.88, 0.97, 1, 1.03], [0.55, 1.9, 0.9, 1e-20]),
};
function variant(base: TimeSliceInfo[], index: number, line: EpochLine) {
  return base.map((s, i) =>
    i === index ? { ...s, stageLabel: tx(line[0], line[1]), narrative: tx(line[2], line[3]) } : s,
  );
}
const collapse = variant(tracks.star, 15, [
  '核心坍缩倒计时',
  'Core-collapse countdown',
  '约 420 年后，核心将失去支撑，超新星的光才刚刚启程。',
  'In about 420 years the core will lose support and supernova light will begin its journey.',
]);
const plunge = variant(tracks.gas_giant, 15, [
  '轨道衰减',
  'Orbital decay',
  '在这个末期轨道上，再过 3 天便将坠入母星大气。',
  'On this terminal orbit the planet will enter its star’s atmosphere in three days.',
]);
const cometTrack = variant(tracks.small_body, 8, [
  '过近日点',
  'Perihelion',
  '冰升华，尘尾循轨道弯去，离子尾指向背日方向。',
  'Sublimating ice releases a curved dust tail and an antisolar ion tail.',
]);
const iceTrack = variant(tracks.terrestrial, 1, [
  '冰幔分层',
  'Ice mantle separates',
  '形成仅 1200 万年，潮汐热将水与沉降的岩粒分开。',
  'At twelve million years, tidal heat separates water from settling rock grains.',
]);
const giantStarTrack = epochs(
  [
    ...stellar.slice(0, 8),
    [
      '壳层燃烧',
      'Shell burning',
      '核心外的燃烧壳为膨胀的外层供能。',
      'A burning shell feeds the swollen envelope.',
    ],
    ['外层膨胀', 'Envelope expansion', '光球向外移动，表面温度下降。', 'The photosphere moves outward and cools.'],
    [
      '深对流',
      'Deep dredge-up',
      '深部物质混入外层，改变了表面元素丰度。',
      'Deep material mixes into the envelope and changes surface abundances.',
    ],
    [
      '脉动增强',
      'Growing pulsations',
      '星体的起伏在光变曲线上留下周期。',
      'Pulsations leave a period in the light curve.',
    ],
    ['恒星风', 'Stellar wind', '外层气体持续汇入星周空间。', 'A persistent wind feeds the circumstellar medium.'],
    [
      '尘埃凝结',
      'Dust formation',
      '稀薄风里出现第一批固态尘粒。',
      'The first solid grains condense in the thin wind.',
    ],
    [
      '外壳逸散',
      'Envelope loss',
      '吹落的物质在星光下形成一层壳。',
      'Shed material forms a shell in the starlight.',
    ],
    [
      '燃料耗竭',
      'Fuel exhaustion',
      '昔日的外层随星风离开，只留下炽热的核心。',
      'The envelope departs with the wind and leaves a hot core.',
    ],
  ],
  [0.9, 1.04, 1, 0.85],
  [0.5, 0.8, 1.1, 1.5],
  [0.2, 0.7, 1.3, 1.7],
);

type PhysicalColumns = [
  massKg: Interval,
  radiusKm: Interval,
  kelvin: Interval,
  density: Interval,
  rotationHr: Interval,
  fieldT: Interval,
  pressureAtm: Interval,
  esi: Interval,
  lifespanGyr: Interval,
];
type Palette = readonly [string, string, string, string];
const rgb = (hex: string): RGB => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as RGB;
const dust: Palette = ['8d8071', '39332f', 'e6c29c', 'ab937c'];
const ice: Palette = ['a6cde1', '465c81', 'e4fbff', '8bd2fd'];
const land: Palette = ['9f7955', '55443b', 'd8ad76', '93bbdf'];
const cloud: Palette = ['bd946e', '77564c', 'efc799', 'e7cba8'];
const starlight: Palette = ['fff1d3', 'ffc284', 'fff9e8', 'ffbf67'];
const blue: Palette = ['b2ddff', '41579f', 'd9ffff', '599bf4'];
const disk: Palette = ['050409', '8f3326', 'ffd793', 'a65b32'];
const zero: Interval = [0, 0];
const distances: Record<CelestialCategory, Interval> = {
  small_body: [0.000004, 3e4],
  terrestrial: [0.01, 1e7],
  gas_giant: [0.03, 1e7],
  star: [0.2, 1.2e10],
  compact: [8, 1e10],
  black_hole: [100, 1.3e10],
};
function definition(
  category: CelestialCategory,
  id: CelestialSubtypeId,
  names: [string, string],
  desc: [string, string],
  abundance: number,
  columns: PhysicalColumns,
  palette: Palette,
  rings = 0,
  spectra?: string[],
  timeSlices = tracks[category],
  luminosity?: Interval,
): SubtypeDefinition {
  const [
    massKgRange,
    radiusKmRange,
    tempKRange,
    densityRange,
    spinHoursRange,
    magneticTeslaRange,
    atmRange,
    esiRange,
    lifespanGyrRange,
  ] = columns;
  const thermal = (r: number, t: number) => (r / SOLAR_RADIUS_KM) ** 2 * (t / 5772) ** 4;
  return {
    id,
    category,
    name: tx(...names),
    shortDesc: tx(...desc),
    baseCosmicAbundance: abundance,
    massKgRange,
    radiusKmRange,
    tempKRange,
    luminositySolarRange: luminosity ?? [
      thermal(radiusKmRange[0], tempKRange[0]),
      thermal(radiusKmRange[1], tempKRange[1]),
    ],
    densityRange,
    spinHoursRange,
    magneticTeslaRange,
    atmRange,
    esiRange,
    lifespanGyrRange,
    distanceLyRange: distances[category],
    hasSolidSurface: category === 'small_body' || category === 'terrestrial' || category === 'compact',
    spectralClasses: spectra,
    basePrimary: rgb(palette[0]),
    baseSecondary: rgb(palette[1]),
    baseAccent: rgb(palette[2]),
    baseAtmo: rgb(palette[3]),
    ringChance: rings,
    timeSlices,
  };
}
const small = (
  id: CelestialSubtypeId,
  n: [string, string],
  d: [string, string],
  a: number,
  p: PhysicalColumns,
  c = dust,
  comet = false,
) => definition('small_body', id, n, d, a, p, c, 0, undefined, comet ? cometTrack : tracks.small_body);
const planet = (
  id: CelestialSubtypeId,
  n: [string, string],
  d: [string, string],
  a: number,
  p: PhysicalColumns,
  c = land,
) =>
  definition(
    'terrestrial',
    id,
    n,
    d,
    a,
    p,
    c,
    0.014,
    undefined,
    id === 'ice_moon' ? iceTrack : tracks.terrestrial,
  );
const brownTrack = epochs(giant, [1.25, 1.05, 0.92, 0.55], [1.45, 1.08, 1, 0.9], [4, 1.2, 0.75, 0.08]);
const gas = (
  id: CelestialSubtypeId,
  n: [string, string],
  d: [string, string],
  a: number,
  p: PhysicalColumns,
  c: Palette,
  r: number,
) =>
  definition(
    'gas_giant',
    id,
    n,
    d,
    a,
    p,
    c,
    r,
    id === 'brown_dwarf' ? ['M', 'L', 'T', 'Y'] : undefined,
    id === 'hot_jupiter' ? plunge : id === 'brown_dwarf' ? brownTrack : tracks.gas_giant,
  );
function star(
  id: CelestialSubtypeId,
  n: [string, string],
  d: [string, string],
  a: number,
  m: Interval,
  r: Interval,
  t: Interval,
  rho: Interval,
  spin: Interval,
  b: Interval,
  life: Interval,
  spectra: string[],
) {
  const evolved = ['blue_giant_ob', 'red_supergiant', 'blue_supergiant'].includes(id);
  const track =
    id === 'white_dwarf'
      ? tracks.compact
      : id === 'red_giant'
        ? giantStarTrack
        : evolved
          ? variant(giantStarTrack, 15, [
              collapse[15].stageLabel.zh,
              collapse[15].stageLabel.en,
              collapse[15].narrative.zh,
              collapse[15].narrative.en,
            ])
          : tracks.star;
  return definition(
    'star',
    id,
    n,
    d,
    a,
    [
      [m[0] * SOLAR_MASS, m[1] * SOLAR_MASS],
      [r[0] * SOLAR_RADIUS_KM, r[1] * SOLAR_RADIUS_KM],
      t,
      rho,
      spin,
      b,
      zero,
      zero,
      life,
    ],
    starlight,
    0,
    spectra,
    track,
  );
}
function neutron(
  id: CelestialSubtypeId,
  n: [string, string],
  d: [string, string],
  a: number,
  t: Interval,
  spin: Interval,
  b: Interval,
) {
  return definition(
    'compact',
    id,
    n,
    d,
    a,
    [[2.2e30, 4.6e30], [10, 15], t, [1.5e14, 1.1e15], spin, b, zero, zero, [0.001, 100]],
    blue,
    0,
  );
}
function black(id: CelestialSubtypeId, n: [string, string], d: [string, string], a: number, m: Interval) {
  // Schwarzschild-equivalent radii; temperature and luminosity describe the accretion flow.
  const r: Interval = [2.953 * m[0], 2.953 * m[1]];
  const rho = (mass: number) => 1.84e16 / (mass * mass);
  const spin = (mass: number) => (0.000455 * mass) / 3600; // ISCO dynamical timescale
  return definition(
    'black_hole',
    id,
    n,
    d,
    a,
    [
      [m[0] * SOLAR_MASS, m[1] * SOLAR_MASS],
      r,
      id === 'supermassive_black_hole' ? [1e3, 2e5] : [1e4, 2e7],
      [rho(m[1]), rho(m[0])],
      [spin(m[0]), spin(m[1])],
      [0.001, 1e5],
      zero,
      zero,
      [2e58 * m[0] ** 3, 2e58 * m[1] ** 3],
    ],
    disk,
    0,
    undefined,
    tracks.black_hole,
    [1e-8, 3.2e4 * m[1]],
  );
}

export const SUBTYPES: readonly SubtypeDefinition[] = [
  small(
    'silicate_asteroid',
    ['硅酸盐小行星', 'Silicate asteroid'],
    ['橄榄石与辉石覆盖着一块伤痕累累的石核。', 'Olivine and pyroxene cover a battered rocky nucleus.'],
    1e23,
    [[1e6, 3e20], [0.05, 290], [40, 650], [2, 4.2], [2.1, 600], [0, 1e-7], zero, [0, 0.12], [0.01, 100]],
  ),
  small(
    'metallic_asteroid',
    ['金属小行星', 'Metallic asteroid'],
    [
      '富铁镍物质可能来自一颗分层母体的深处。',
      'Iron-rich material may come from deep in a differentiated parent.',
    ],
    8e21,
    [[8e7, 1e20], [0.2, 150], [50, 560], [3.4, 8], [2, 300], [0, 1e-4], zero, [0, 0.1], [0.1, 200]],
    ['a7a8a4', '424a52', 'dbc693', 'afb7c2'],
  ),
  small(
    'carbonaceous_asteroid',
    ['碳质小行星', 'Carbonaceous asteroid'],
    ['暗色多孔物质保存着早期盘中的碳。', 'Dark porous material preserves carbon from the early disk.'],
    2e23,
    [[1e6, 1e21], [0.05, 500], [30, 480], [0.8, 3], [2.1, 900], [0, 1e-8], zero, [0, 0.16], [0.01, 100]],
  ),
  small(
    'kuiper_object',
    ['柯伊伯带型冰体', 'Kuiper belt object'],
    ['远日轨道上的冰与暗红色有机物尚未脱尽。', 'Distant sunlight leaves ice and reddish organics intact.'],
    4e22,
    [
      [1e10, 2e22],
      [2, 1300],
      [20, 65],
      [0.4, 2.2],
      [3, 800],
      [0, 1e-8],
      [0, 2e-5],
      [0, 0.14],
      [2, 500],
    ],
    ice,
  ),
  small(
    'long_period_comet',
    ['长周期彗星', 'Long-period comet'],
    ['深冻彗核在近星点释放气体与尘埃。', 'A deep-frozen nucleus sheds gas and dust near periapsis.'],
    1e23,
    [[1e9, 3e18], [0.7, 100], [18, 360], [0.2, 0.9], [4, 240], [0, 1e-9], zero, [0, 0.08], [0.001, 20]],
    ice,
    true,
  ),
  small(
    'interstellar_visitor',
    ['星际来客', 'Interstellar visitor'],
    [
      '双曲线轨道将它送入一个又一个陌生星系。',
      'An unbound orbit takes it from one stellar neighbourhood to the next.',
    ],
    2e19,
    [[1e7, 2e18], [0.06, 70], [5, 500], [0.3, 6], [2, 500], [0, 1e-8], zero, [0, 0.1], [0.1, 500]],
    dust,
    true,
  ),
  planet(
    'barren_rock',
    ['荒芜岩星', 'Barren rock'],
    ['裸岩把每一轮轰击刻成了永久地貌。', 'Exposed bedrock keeps a permanent record of bombardment.'],
    3e22,
    [
      [1e19, 4e25],
      [100, 12000],
      [40, 800],
      [2.1, 6.5],
      [5, 5000],
      [0, 1e-4],
      [0, 0.04],
      [0.03, 0.65],
      [1, 100],
    ],
  ),
  planet(
    'lava_world',
    ['熔岩世界', 'Lava world'],
    ['岩石在昼面熔化，又在暗面凝结。', 'Rock melts on the dayside and condenses in the dark.'],
    9e20,
    [
      [4e22, 9e25],
      [1500, 15500],
      [950, 3200],
      [3, 8],
      [5, 140],
      [0, 0.001],
      [0.000001, 20],
      [0.05, 0.38],
      [0.01, 25],
    ],
    ['52252a', '272026', 'ff8227', 'e46b38'],
  ),
  planet(
    'desert_planet',
    ['沙漠行星', 'Desert planet'],
    ['少量挥发物被锁在干燥地表下。', 'Scarce volatiles remain locked below an arid surface.'],
    3e21,
    [
      [5e22, 6e25],
      [1500, 14000],
      [160, 780],
      [2.6, 6.8],
      [6, 6000],
      [0, 0.0003],
      [0.001, 110],
      [0.1, 0.83],
      [1, 100],
    ],
    ['ca8755', '784949', 'f2c890', 'd49c74'],
  ),
  planet(
    'temperate_terrestrial',
    ['温带类地行星', 'Temperate terrestrial'],
    ['适中的辐照允许水在合适气压下保持液态。', 'Moderate irradiation permits liquid water at suitable pressures.'],
    1e20,
    [
      [1e23, 4e25],
      [2200, 12000],
      [235, 340],
      [3.2, 6.8],
      [7, 900],
      [1e-8, 0.0008],
      [0.01, 12],
      [0.55, 0.999],
      [1, 120],
    ],
    ['547b60', '244e82', 'c3d6a8', '80bcfa'],
  ),
  planet(
    'ocean_world',
    ['海洋世界', 'Ocean world'],
    ['厚厚的水层将岩幔与天空隔开。', 'A deep water layer separates the rocky mantle from the sky.'],
    4e20,
    [
      [2e23, 7e25],
      [3000, 18000],
      [245, 460],
      [1.2, 4.5],
      [7, 1000],
      [0, 0.0004],
      [0.01, 80],
      [0.38, 0.95],
      [1, 120],
    ],
    ['387b9c', '152e65', 'a3e7e1', '88c8ed'],
  ),
  planet(
    'eyeball_planet',
    ['眼球行星', 'Eyeball planet'],
    ['潮汐锁定把温暖区固定在恒星下方。', 'Tidal locking pins a warm patch beneath the star.'],
    7e19,
    [
      [1e23, 5e25],
      [2000, 14000],
      [190, 325],
      [2.8, 6.5],
      [90, 2800],
      [0, 0.0003],
      [0.02, 20],
      [0.35, 0.94],
      [2, 180],
    ],
    ice,
  ),
  planet(
    'ice_moon',
    ['冰卫星', 'Ice moon'],
    ['潮汐揉动的冰壳可能覆盖着深海。', 'A flexing ice shell may cover an ocean.'],
    2e22,
    [
      [5e18, 3e23],
      [100, 3300],
      [32, 230],
      [0.85, 3.1],
      [10, 1900],
      [0, 3e-6],
      [0, 2],
      [0.04, 0.62],
      [0.8, 100],
    ],
    ice,
  ),
  planet(
    'carbon_diamond_planet',
    ['碳行星', 'Carbon-rich planet'],
    ['碳丰度较高的模型允许高压碳相存在。', 'Carbon-rich interior models permit high-pressure carbon phases.'],
    3e18,
    [
      [4e23, 9e25],
      [3300, 15500],
      [180, 2700],
      [3, 8.5],
      [8, 1700],
      [0, 0.0003],
      [0.00001, 50],
      [0.08, 0.72],
      [1, 120],
    ],
    ['695d71', '333444', 'c6bcd0', 'b099ac'],
  ),
  gas(
    'hot_jupiter',
    ['热木星', 'Hot Jupiter'],
    ['近星辐照在膨胀的包层里驱动超高速风。', 'Close irradiation drives fast winds through an inflated envelope.'],
    8e19,
    [
      [2e26, 2e28],
      [48000, 145000],
      [800, 3300],
      [0.12, 4],
      [15, 200],
      [0.00003, 0.02],
      [0.1, 10],
      [0.02, 0.2],
      [0.03, 20],
    ],
    cloud,
    0.02,
  ),
  gas(
    'jovian_giant',
    ['类木巨行星', 'Jovian giant'],
    [
      '氢氦包层下的高压导电层维持磁场。',
      'A conducting layer under hydrogen and helium sustains a magnetic field.',
    ],
    3e21,
    [
      [2e26, 2e28],
      [42000, 105000],
      [65, 700],
      [0.3, 12],
      [5, 25],
      [0.00001, 0.04],
      [0.3, 5],
      [0.03, 0.32],
      [2, 500],
    ],
    cloud,
    0.38,
  ),
  gas(
    'ringed_super_saturn',
    ['环系超级土星', 'Ringed super-Saturn'],
    ['冰粒与碎屑在赤道面排成扁平圆环。', 'Ice grains and debris occupy a thin equatorial ring system.'],
    4e20,
    [
      [2e26, 2e28],
      [46000, 130000],
      [45, 900],
      [0.18, 6],
      [5, 30],
      [0.00001, 0.02],
      [0.3, 5],
      [0.02, 0.32],
      [0.1, 200],
    ],
    ['d2b98d', '94785f', 'f1dab0', 'e3cca8'],
    1,
  ),
  gas(
    'ice_giant',
    ['冰巨星', 'Ice giant'],
    ['甲烷吸收红光，深层富含水和挥发物。', 'Methane absorbs red light above a volatile-rich interior.'],
    3e21,
    [
      [3e25, 3e26],
      [17000, 44000],
      [35, 420],
      [0.7, 3.5],
      [7, 40],
      [0.000003, 0.002],
      [0.3, 5],
      [0.08, 0.42],
      [2, 400],
    ],
    ['70b8cd', '315a98', 'bee6e7', '94cfee'],
    0.65,
  ),
  gas(
    'sub_neptune',
    ['亚海王星', 'Sub-Neptune'],
    ['相对轻薄的氢氦包层掩盖着深处的组成。', 'A modest hydrogen-helium envelope conceals the deep interior.'],
    7e21,
    [
      [1e25, 1.6e26],
      [10000, 26000],
      [160, 950],
      [0.5, 5],
      [10, 1300],
      [0, 0.001],
      [1, 500],
      [0.12, 0.65],
      [1, 170],
    ],
    ice,
    0.07,
  ),
  gas(
    'brown_dwarf',
    ['褐矮星', 'Brown dwarf'],
    ['引力收缩的余热在红外波段漏出。', 'Residual heat from contraction escapes in the infrared.'],
    9e20,
    [
      [2.4e28, 1.55e29],
      [55000, 89000],
      [180, 2700],
      [12, 180],
      [1.4, 30],
      [0.01, 0.7],
      [0.1, 30],
      zero,
      [10, 1e4],
    ],
    ['915249', '422c36', 'cf8059', 'ab5d51'],
    0.01,
  ),
  star(
    'red_dwarf_m',
    ['M 型红矮星', 'M dwarf'],
    [
      '最常见的恒星把微薄的氢燃料用得格外长久。',
      'The most common stars ration their hydrogen exceptionally well.',
    ],
    7e21,
    [0.08, 0.57],
    [0.1, 0.64],
    [2350, 3900],
    [2.5, 120],
    [4, 5000],
    [0.0001, 0.6],
    [55, 10000],
    ['M3 V', 'M5 V', 'M7 V'],
  ),
  star(
    'orange_dwarf_k',
    ['K 型橙矮星', 'K dwarf'],
    ['橙色光球下缓慢燃烧着核心氢。', 'Core hydrogen burns slowly beneath an orange photosphere.'],
    1.2e21,
    [0.55, 0.9],
    [0.6, 0.95],
    [3850, 5250],
    [1.3, 5],
    [15, 3000],
    [0.00002, 0.2],
    [14, 75],
    ['K2 V', 'K5 V', 'K7 V'],
  ),
  star(
    'yellow_dwarf_g',
    ['G 型黄矮星', 'G dwarf'],
    ['对流将核聚变产生的热量带到光球。', 'Convection delivers fusion energy to the photosphere.'],
    7e20,
    [0.85, 1.16],
    [0.81, 1.26],
    [5200, 6050],
    [0.7, 2.3],
    [20, 1900],
    [0.00001, 0.15],
    [6, 15],
    ['G0 V', 'G2 V', 'G8 V'],
  ),
  star(
    'white_main_seq_af',
    ['A/F 型主序星', 'A/F main-sequence star'],
    ['较热的白色光球辐射出强烈可见光。', 'A hot white photosphere radiates strongly in visible light.'],
    2.5e20,
    [1.05, 2.9],
    [1.05, 3.1],
    [6000, 10200],
    [0.15, 1.7],
    [6, 800],
    [0.000001, 1],
    [0.4, 7],
    ['F5 V', 'A5 V', 'A0 V'],
  ),
  star(
    'blue_giant_ob',
    ['O/B 型蓝巨星', 'O/B blue giant'],
    ['强紫外线在星际气体里刻出电离区。', 'An intense ultraviolet field carves an ionised nebula.'],
    7e16,
    [8, 180],
    [4, 35],
    [13000, 55000],
    [0.0003, 0.18],
    [10, 600],
    [0.00001, 0.3],
    [0.002, 0.05],
    ['B1 III', 'O8 III', 'O3 III'],
  ),
  star(
    'red_giant',
    ['红巨星', 'Red giant'],
    ['氢燃烧壳托起庞大而稀薄的对流包层。', 'A burning shell supports a vast convective envelope.'],
    2e19,
    [0.8, 7],
    [6, 250],
    [2800, 5300],
    [1e-7, 0.03],
    [200, 50000],
    [1e-7, 0.003],
    [0.08, 13],
    ['K3 III', 'M2 III', 'G8 III'],
  ),
  star(
    'red_supergiant',
    ['红超巨星', 'Red supergiant'],
    ['巨型对流泡与强风不断重塑弥散的表面。', 'Giant convective cells and winds reshape a diffuse surface.'],
    3e15,
    [8, 40],
    [250, 2200],
    [2900, 4500],
    [1e-9, 4e-6],
    [3000, 3e5],
    [1e-7, 0.001],
    [0.003, 0.045],
    ['M2 Ia', 'M4 Ia', 'K5 Iab'],
  ),
  star(
    'blue_supergiant',
    ['蓝超巨星', 'Blue supergiant'],
    ['巨大光度推动高速辐射风。', 'Radiation pressure drives a fast stellar wind.'],
    6e15,
    [10, 250],
    [12, 180],
    [9000, 53000],
    [1e-6, 0.06],
    [16, 1400],
    [1e-6, 0.1],
    [0.0015, 0.035],
    ['B8 Ia', 'B0 Ia', 'O4 I'],
  ),
  star(
    'white_dwarf',
    ['白矮星', 'White dwarf'],
    ['电子简并压支撑着逐渐冷却的恒星遗核。', 'Electron degeneracy pressure supports a cooling stellar core.'],
    8e20,
    [0.18, 1.36],
    [0.003, 0.035],
    [3300, 150000],
    [1e4, 2e8],
    [0.01, 1000],
    [0.01, 1e5],
    [50, 1e6],
    ['DA', 'DB', 'DC'],
  ),
  neutron(
    'neutron_star',
    ['中子星', 'Neutron star'],
    [
      '核物质密度的残骸将恒星质量压进城市尺度。',
      'A city-sized remnant compresses a stellar mass to nuclear density.',
    ],
    2e17,
    [2e5, 3e6],
    [0.000003, 0.005],
    [1e6, 1e9],
  ),
  neutron(
    'millisecond_pulsar',
    ['毫秒脉冲星', 'Millisecond pulsar'],
    ['伴星的吸积曾把这座宇宙时钟越拨越快。', 'Past accretion from a companion spun up this cosmic clock.'],
    3e15,
    [1e5, 2e6],
    [3.8e-7, 8e-6],
    [1e3, 1e6],
  ),
  neutron(
    'magnetar',
    ['磁星', 'Magnetar'],
    ['磁场储能可在一次星震中突然释放。', 'A starquake can suddenly release stored magnetic energy.'],
    1e14,
    [2e6, 1e7],
    [0.0005, 0.004],
    [1e9, 3e11],
  ),
  neutron(
    'xray_pulsar',
    ['X 射线脉冲星', 'X-ray pulsar'],
    ['旋转时，热斑的 X 射线周期性扫过视线。', 'Rotation repeatedly brings an X-ray hot spot into view.'],
    5e15,
    [8e5, 2e7],
    [0.000008, 0.5],
    [1e6, 5e9],
  ),
  black(
    'stellar_black_hole',
    ['恒星级黑洞', 'Stellar black hole'],
    ['坍缩恒星留下的视界只能借附近物质显形。', 'Nearby matter betrays the horizon left by a collapsed star.'],
    1e18,
    [3, 150],
  ),
  black(
    'intermediate_black_hole',
    ['中等质量黑洞', 'Intermediate-mass black hole'],
    ['质量介于恒星遗骸与星系核之间。', 'Its mass bridges stellar remnants and galactic nuclei.'],
    1e13,
    [150, 1e5],
  ),
  black(
    'supermassive_black_hole',
    ['超大质量黑洞', 'Supermassive black hole'],
    ['星系核的动力学核心扭曲着附近的星光。', 'A galactic nucleus bends starlight around its dynamical centre.'],
    1e11,
    [1e5, 7e10],
  ),
];
export const SUBTYPE_MAP = Object.fromEntries(SUBTYPES.map((d) => [d.id, d])) as Record<
  CelestialSubtypeId,
  SubtypeDefinition
>;
const members = (category: CelestialCategory) => SUBTYPES.filter((d) => d.category === category).map((d) => d.id);
export const CATEGORY_SUBTYPES: Record<CelestialCategory, readonly CelestialSubtypeId[]> = {
  small_body: members('small_body'),
  terrestrial: members('terrestrial'),
  gas_giant: members('gas_giant'),
  star: members('star'),
  compact: members('compact'),
  black_hole: members('black_hole'),
};
