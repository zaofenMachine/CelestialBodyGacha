import type {
  BiochemistryType,
  LifeComplexity,
  LocalizedText,
  SolventType,
} from '../types/celestial';

const tx = (zh: string, en: string): LocalizedText => ({ zh, en });

export const LIFE_COMPLEXITY_LABELS: Record<
  LifeComplexity,
  { name: LocalizedText; short: LocalizedText; color: string; level: 0 | 1 | 2 | 3 | 4 | 5 | 6 }
> = {
  none: {
    name: tx('无生命迹象', 'Sterile'),
    short: tx('无生命', 'Sterile'),
    color: '#64748b',
    level: 0,
  },
  unicellular: {
    name: tx('L1 · 简单单细胞生态', 'L1 · Unicellular Microbes'),
    short: tx('单细胞', 'Microbial'),
    color: '#38bdf8',
    level: 1,
  },
  multicellular: {
    name: tx('L2 · 多细胞原始生态', 'L2 · Multicellular Ecology'),
    short: tx('多细胞', 'Multicell'),
    color: '#34d399',
    level: 2,
  },
  macroscopic: {
    name: tx('L3 · 复杂宏观生物圈', 'L3 · Macroscopic Biosphere'),
    short: tx('宏观生物', 'Macrofauna'),
    color: '#a78bfa',
    level: 3,
  },
  sapient: {
    name: tx('L4 · 原生智慧生命', 'L4 · Native Sapients'),
    short: tx('智慧生命', 'Sapient'),
    color: '#fbbf24',
    level: 4,
  },
  technological: {
    name: tx('L5 · 发达科技文明', 'L5 · Tech Civilization'),
    short: tx('科技文明', 'Tech Civ'),
    color: '#f472b6',
    level: 5,
  },
  transcendent: {
    name: tx('L6 · 超越级恒星/星际文明', 'L6 · Transcendent Megaciv'),
    short: tx('超越文明', 'Transcendent'),
    color: '#22d3ee',
    level: 6,
  },
};

export const SOLVENT_LABELS: Record<
  SolventType,
  {
    name: LocalizedText;
    formula: string;
    oceanColor: [number, number, number];
    shallowColor: [number, number, number];
    atmoTint?: [number, number, number];
  }
> = {
  none: {
    name: tx('无液态溶剂', 'No Liquid Solvent'),
    formula: '—',
    oceanColor: [0.05, 0.08, 0.14],
    shallowColor: [0.1, 0.14, 0.2],
  },
  liquid_water: {
    name: tx('液态水海洋', 'Liquid Water Ocean'),
    formula: 'H₂O',
    oceanColor: [0.008, 0.042, 0.125],
    shallowColor: [0.025, 0.24, 0.30],
    atmoTint: [0.28, 0.58, 1.0],
  },
  subsurface_water_ammonia: {
    name: tx('冰下水-氨海洋', 'Subsurface H₂O–NH₃ Sea'),
    formula: 'H₂O·NH₃',
    oceanColor: [0.03, 0.11, 0.19],
    shallowColor: [0.14, 0.36, 0.48],
    atmoTint: [0.55, 0.80, 0.96],
  },
  liquid_ammonia: {
    name: tx('液态氨地表海', 'Liquid Ammonia Ocean'),
    formula: 'NH₃',
    oceanColor: [0.04, 0.06, 0.26],
    shallowColor: [0.18, 0.28, 0.62],
    atmoTint: [0.54, 0.66, 1.0],
  },
  liquid_methane: {
    name: tx('液态甲烷/乙烷海', 'Liquid Methane–Ethane Sea'),
    formula: 'CH₄/C₂H₆',
    oceanColor: [0.11, 0.075, 0.032],
    shallowColor: [0.34, 0.22, 0.075],
    atmoTint: [0.92, 0.60, 0.24],
  },
  liquid_co2: {
    name: tx('液态二氧化碳海', 'Liquid CO₂ Ocean'),
    formula: 'CO₂(l)',
    oceanColor: [0.045, 0.145, 0.14],
    shallowColor: [0.18, 0.42, 0.36],
    atmoTint: [0.68, 0.86, 0.78],
  },
  liquid_nitrogen: {
    name: tx('超低温液态氮海', 'Cryogenic Liquid Nitrogen Sea'),
    formula: 'N₂',
    oceanColor: [0.07, 0.10, 0.22],
    shallowColor: [0.28, 0.36, 0.62],
    atmoTint: [0.62, 0.74, 0.98],
  },
  supercritical_ocean: {
    name: tx('超临界流体海洋', 'Supercritical Fluid Ocean'),
    formula: 'scH₂O/scCO₂',
    oceanColor: [0.05, 0.24, 0.28],
    shallowColor: [0.28, 0.72, 0.64],
    atmoTint: [0.42, 0.92, 0.85],
  },
  sulfuric_cloud: {
    name: tx('高空硫酸云气溶胶', 'Sulfuric Acid Cloud Deck'),
    formula: 'H₂SO₄',
    oceanColor: [0.28, 0.22, 0.07],
    shallowColor: [0.55, 0.46, 0.18],
    atmoTint: [0.95, 0.82, 0.42],
  },
  gas_cloud_deck: {
    name: tx('气态巨星对流云层', 'Gas-Giant Cloud Deck'),
    formula: 'H₂/He/NH₃',
    oceanColor: [0.12, 0.16, 0.28],
    shallowColor: [0.28, 0.38, 0.56],
  },
  dry_lithic: {
    name: tx('无液态干燥岩表生态', 'Liquid-Free Lithic Surface'),
    formula: 'SiO₂/Dust',
    oceanColor: [0.14, 0.09, 0.06],
    shallowColor: [0.28, 0.18, 0.11],
  },
  radiosynthetic_vacuum: {
    name: tx('真空辐射/微裂缝生态', 'Radiosynthetic Vacuum Niche'),
    formula: 'γ-Flux',
    oceanColor: [0.08, 0.06, 0.12],
    shallowColor: [0.20, 0.14, 0.28],
  },
  magma_silicate: {
    name: tx('熔融硅酸盐岩浆层', 'Molten Silicate Crust'),
    formula: 'SiO₄⁴⁻',
    oceanColor: [0.42, 0.10, 0.02],
    shallowColor: [0.92, 0.38, 0.06],
    atmoTint: [0.95, 0.42, 0.18],
  },
  stellar_megastructure: {
    name: tx('戴森云/恒星级巨构生态', 'Dyson Swarm / Stellar Megastructure'),
    formula: 'Type II+',
    oceanColor: [0.10, 0.24, 0.42],
    shallowColor: [0.35, 0.82, 1.0],
    atmoTint: [0.35, 0.88, 1.0],
  },
};

export const BIOCHEMISTRY_LABELS: Record<
  BiochemistryType,
  { name: LocalizedText; short: LocalizedText; floraPalette: [number, number, number]; biolum: [number, number, number] }
> = {
  none: {
    name: tx('无生化体系', 'None'),
    short: tx('无', 'None'),
    floraPalette: [0.2, 0.2, 0.2],
    biolum: [0.2, 0.6, 0.9],
  },
  carbon_water: {
    name: tx('碳基-水溶生命', 'Carbon–Water'),
    short: tx('碳基', 'Carbon'),
    floraPalette: [0.09, 0.34, 0.15],
    biolum: [0.14, 0.92, 0.72],
  },
  carbon_cryo_azotosome: {
    name: tx('碳基-氮醇脂膜（低温）', 'Cryo-Azotosome'),
    short: tx('氮醇脂膜', 'Azotosome'),
    floraPalette: [0.36, 0.24, 0.48],
    biolum: [0.58, 0.48, 1.0],
  },
  silicon_siloxane: {
    name: tx('硅基-硅氧烷晶体', 'Silicon–Siloxane'),
    short: tx('硅基', 'Silicon'),
    floraPalette: [0.16, 0.46, 0.44],
    biolum: [0.35, 0.95, 0.88],
  },
  boron_nitrogen: {
    name: tx('硼氮聚合物基', 'Boron–Nitrogen'),
    short: tx('硼氮基', 'Boron–N'),
    floraPalette: [0.46, 0.16, 0.34],
    biolum: [0.95, 0.42, 0.78],
  },
  iron_sulfur_chemo: {
    name: tx('硫铁矿化能自养基', 'Iron–Sulfur Chemosynthetic'),
    short: tx('硫铁化能', 'Fe–S Chemo'),
    floraPalette: [0.56, 0.42, 0.12],
    biolum: [0.42, 0.88, 0.66],
  },
  magneto_plasma: {
    name: tx('电磁等离子谐振态', 'Magneto-Plasma Resonance'),
    short: tx('等离子态', 'Plasma'),
    floraPalette: [0.30, 0.56, 0.95],
    biolum: [0.45, 0.88, 1.0],
  },
  synthetic_postbio: {
    name: tx('后生物合成硅光文明', 'Post-Biological Synthetic'),
    short: tx('合成硅光', 'Synthetic'),
    floraPalette: [0.22, 0.65, 0.85],
    biolum: [0.35, 0.92, 1.0],
  },
  photonic_computronium: {
    name: tx('光子计算物质 / 量子态意识', 'Photonic Computronium / Quantum Mind'),
    short: tx('光子计算态', 'Computronium'),
    floraPalette: [0.18, 0.82, 0.95],
    biolum: [0.28, 0.96, 1.0],
  },
};

export interface NicheTemplate {
  solvent: SolventType;
  biochemistries: readonly BiochemistryType[];
  templates: Record<
    Exclude<LifeComplexity, 'none' | 'transcendent'>,
    Array<{
      archetype: LocalizedText;
      biochemistry?: BiochemistryType;
      relic?: boolean;
      ecology: LocalizedText;
      biosignature: LocalizedText;
      floraOverride?: [number, number, number];
    }>
  >;
}

export const TRANSCENDENT_L6_PLANETARY: ReadonlyArray<{
  archetype: LocalizedText;
  ecology: LocalizedText;
  biosignature: LocalizedText;
}> = [
  {
    archetype: tx('行星级计算物质生态圈（主脑星）', 'Planetary Computronium Ecumenopolis'),
    ecology: tx(
      '整颗行星的地壳已被转化为多层量子计算晶格，夜半球闪烁着覆盖大洲的青金几何算力光网，原住民早已超越肉体桎梏。',
      'The entire planetary crust has been re-engineered into layered quantum computronium, glowing in continent-wide cyan-gold geometric webs on the night side.',
    ),
    biosignature: tx('行星尺度相干光晶格辐射 + 极低熵热排放 + 同步轨道光环', 'Planet-scale coherent lattice glow + ultra-low-entropy IR + orbital ring'),
  },
  {
    archetype: tx('零点能星门中枢文明', 'Zero-Point Interstellar Nexus'),
    ecology: tx(
      '古老的星际文明将这颗星球改造成跨旋臂虫洞航标，赤道上空悬停着优雅反光的环星巨构，亿万意识在光速网络中实时共鸣。',
      'An ancient interstellar culture reshaped this world into a galactic transit beacon ringed by delicate mirror-arrays and light-speed consciousness nets.',
    ),
    biosignature: tx('非自然引力波脉冲调制 + 轨道反物质推进尾迹', 'Modulated gravitational-wave pulses + antimatter orbital trails'),
  },
  {
    archetype: tx('超流体量子海洋集体意识', 'Superfluid Quantum-Ocean Overmind'),
    ecology: tx(
      '整个星球的海洋与大气融合成一座宏大的室温量子纠缠网络，单次「呼吸」即可模拟整座星系百万年的演化。',
      'The entire ocean and atmosphere operate as a planet-wide coherent quantum substrate capable of simulating galaxies in a single tide.',
    ),
    biosignature: tx('全球同步窄带中微子脉冲 + 夜面极光级神经光浪', 'Global synchronized neutrino pulses + aurora-bright neural light waves'),
  },
];

export const DYSON_SWARM_L6_TEMPLATES: ReadonlyArray<{
  archetype: LocalizedText;
  ecology: LocalizedText;
  biosignature: LocalizedText;
  isBlackHole?: boolean;
}> = [
  {
    archetype: tx('戴森云恒星文明 · 光能采集矩阵', 'Dyson Swarm Stellar Civilization'),
    ecology: tx(
      '数以百万计的轨道集光镜与生态环带正以多倾角轨道紧密包裹这颗恒星，高效截获恒星辐射并转化为跨越数十光年的星际能量束。',
      'Millions of inclined collector mirrors and habitat rings tightly orbit this star, harvesting a vast fraction of its luminosity for interstellar power beams.',
    ),
    biosignature: tx('非周期性 22–65% 恒星光变掩食 + 300 K 强烈中红外废热超额', 'Aperiodic 22–65% transit dimming + intense 300 K mid-IR waste-heat excess'),
  },
  {
    archetype: tx('套娃脑恒星超级计算机 (Matrioshka Brain)', 'Matrioshka Brain Stellar Supercomputer'),
    ecology: tx(
      '多层嵌套的戴森计算壳层逐级吸收恒星光能：内层驱动高能算力，外层利用内层废热供养亿万虚拟宇宙，一颗恒星即是一座神级思辨殿堂。',
      'Concentric Dyson computronium shells cascade stellar luminosity from hot inner logic rings down to cool outer virtual realities.',
    ),
    biosignature: tx('多温阶梯式红外黑体谱 + 高能激光中继网格', 'Multi-temperature cascaded IR blackbody + coherent laser relay mesh'),
  },
  {
    archetype: tx('什卡多夫恒星引擎 · 迁徙母星', 'Shkadov Stellar Engine · Migrating Star'),
    ecology: tx(
      '巨型反光巨构阵列将恒星自身的光压偏折为推力，带着整个行星系以百万年为尺度主动驶离超新星危险区，横渡银河旋臂。',
      'An asymmetric Dyson mirror-array reflects starlight into net thrust, steering the entire solar system across galactic spiral arms.',
    ),
    biosignature: tx('单侧恒星辐射压不对称 + 非自然本动加速度', 'Asymmetric radiation-pressure profile + anomalous proper acceleration'),
  },
  {
    archetype: tx('彭罗斯黑洞吸积戴森文明', 'Penrose Black-Hole Accretion Civilization'),
    ecology: tx(
      '在宇宙热寂前的终极能量绿洲，超越级文明于黑洞能层外缘架设了多轨道反射镜云，通过彭罗斯过程与吸积盘榨取接近光速质能极限的永恒能源。',
      'At the ultimate power oasis of the cosmos, a Type II.8+ civilization rings the ergosphere with Penrose harvesting mirrors.',
    ),
    biosignature: tx('能层边缘相干超辐射提取信号 + 规整吸积轨道巨构', 'Ergosphere superradiance extraction + geometric accretion megastructure'),
    isBlackHole: true,
  },
];

export const BIOSPHERE_TEMPLATES: Record<Exclude<SolventType, 'none'>, NicheTemplate> = {
  liquid_water: {
    solvent: 'liquid_water',
    biochemistries: ['carbon_water', 'iron_sulfur_chemo', 'synthetic_postbio'],
    templates: {
      unicellular: [
        {
          archetype: tx('浅海叠层石蓝菌群', 'Coastal Stromatolite Mats'),
          ecology: tx(
            '潮间带铺满层状光合微生物垫，正缓慢向大气泵入游离氧，改写整颗行星的矿物色泽。',
            'Layered photosynthetic microbial reefs line the tidal flats, slowly oxygenating the atmosphere.',
          ),
          biosignature: tx('O₂/CH₄ 轻微化学非平衡 + 叶绿素红边微弱吸收', 'Mild O₂/CH₄ disequilibrium + faint red-edge'),
        },
        {
          archetype: tx('紫膜视黄醛浮游菌', 'Retinal-Purple Plankton'),
          ecology: tx(
            '海洋表层漂浮着吸收绿光的紫色古菌，从太空俯瞰整片浅海泛着深邃的紫红光泽。',
            'Green-absorbing purple archaea tint the sunlit epipelagic seas in luminous magenta.',
          ),
          biosignature: tx('550 nm 绿光特征吸收峰（紫色地球假说）', '550 nm green absorption peak (Purple Earth)'),
          floraOverride: [0.46, 0.14, 0.38],
        },
      ],
      multicellular: [
        {
          archetype: tx('绯红丝状藻林与固着滤食体', 'Crimson Kelp & Sessile Reefs'),
          ecology: tx(
            '大陆架蔓延着数十米高的分枝藻林与硅质海绵塔，尚未登陆但已在洋流中编织出复杂食物网。',
            'Branching kelp towers and silica-sponge reefs carpet continental shelves in intricate marine webs.',
          ),
          biosignature: tx('强季节性 CO₂ 呼吸振荡 + 二甲基硫 (DMS) 羽流', 'Seasonal CO₂ oscillation + DMS plumes'),
          floraOverride: [0.42, 0.14, 0.12],
        },
        {
          archetype: tx('巨型菌丝穹顶原野', 'Mycelial Spire Plains'),
          ecology: tx(
            '湿润陆地上矗立着八米高的共生菌丝柱，通过地下电化学网络在整片大陆共享养分。',
            'Eight-meter symbiotic fungal spires span the wet continents, exchanging nutrients via electrochemical mats.',
          ),
          biosignature: tx('陆表广域生物色素反射峰 + 孢子云气溶胶', 'Broad pigment reflectance + spore aerosols'),
        },
      ],
      macroscopic: [
        {
          archetype: tx('黑叶红外雨林与滑翔巨兽', 'Obsidian-Leaf Rainforests & Gliders'),
          ecology: tx(
            '为榨干恒星每一缕弱光，陆地森林演化出近乎漆黑或深绛的巨叶，高空盘旋着翼展十米的膜翼掠食者。',
            'Pitch-crimson canopies capture every photon beneath the host star while ten-meter membrane gliders ride thermal updrafts.',
          ),
          biosignature: tx('全波段近红外植被阶跃 + 夜面生物荧光洋流', 'Sharp NIR vegetation edge + bioluminescent currents'),
          floraOverride: [0.22, 0.08, 0.10],
        },
        {
          archetype: tx('荧光珊瑚群岛与巨型两栖兽群', 'Bioluminescent Reefs & Mega-Amphibians'),
          ecology: tx(
            '温暖浅海与岛链间栖息着发光浮游生态与成群迁徙的六足两栖巨兽，入夜后海岸线如银河般脉动。',
            'Warm archipelagos host pulsing bioluminescent shoals and migrating hexapod mega-amphibians visible from low orbit.',
          ),
          biosignature: tx('21% 游离氧 + 强烈夜面青绿色生物辉光', '21% free O₂ + bright cyan-green night bioluminescence'),
        },
      ],
      sapient: [
        {
          archetype: tx('群岛航海歌者文明', 'Archipelago Acoustic Navigators'),
          ecology: tx(
            '半水栖智慧族群借洋流与星图跨海迁徙，用次声和声与贝壳历法记录天象，尚未迈入工业电磁时代。',
            'Semi-aquatic sapient navigators chart stars and currents via infrasonic choruses, still wholly radio-silent.',
          ),
          biosignature: tx('农耕烧荒气溶胶 + 海岸石造港口几何阵列', 'Agricultural smoke aerosols + geometric coastal stonework'),
        },
        {
          archetype: tx('树冠悬城原生部落', 'Canopy-City Toolmakers'),
          ecology: tx(
            '在百米巨树树冠间编织活体藤桥与风帆塔楼的智慧物种，对头顶星辰怀有诗意崇拜。',
            'Arboreal sapients weave living bridge-cities across hundred-meter canopies, watching the sky with early optics.',
          ),
          biosignature: tx('可控森林火斑 + 早期青铜冶炼微痕', 'Controlled burn patterns + early bronze smelting traces'),
        },
      ],
      technological: [
        {
          archetype: tx('行星级光环港口文明', 'Orbital-Ring Planetary Civilization'),
          ecology: tx(
            '夜半球大陆闪烁着绵密的城市光网，赤道低轨悬浮着微弱反光的太空电梯与太阳能收集阵列。',
            'Dense urban light webs trace the night-side coasts beneath an equatorial orbital ring and solar collector array.',
          ),
          biosignature: tx('夜面人造钠/LED 光谱 + 窄带调制射电 + 轨道金属反照', 'Night city spectra + narrowband radio + orbital albedo'),
        },
        {
          relic: true,
          archetype: tx('沉寂的海洋遗迹文明', 'Silent Oceanic Relic Civilization'),
          ecology: tx(
            '大气中仍残留半衰期数百万年的人造氟化物，大陆架深处沉睡着规整如晶格的钛合金穹顶废墟。',
            'Long-lived synthetic halocarbons linger in the stratosphere above submerged titanium-lattice dome ruins.',
          ),
          biosignature: tx('平流层残留 CFC/SF₆ 人工气体 + 轨道碎屑带', 'Residual stratospheric CFC/SF₆ + ancient orbital debris'),
        },
      ],
    },
  },

  subsurface_water_ammonia: {
    solvent: 'subsurface_water_ammonia',
    biochemistries: ['carbon_water', 'boron_nitrogen', 'iron_sulfur_chemo'],
    templates: {
      unicellular: [
        {
          archetype: tx('冰下黑烟囱化能古菌', 'Sub-Ice Hydrothermal Archaea'),
          ecology: tx(
            '在数十公里厚冰壳之下的深海热泉口，化能细菌以潮汐撕扯出的硫化氢和氢气为食，完全不依赖阳光。',
            'Beneath kilometers of ice, chemosynthetic archaea thrive around tidally heated vents without a single photon of starlight.',
          ),
          biosignature: tx('冰裂隙间歇泉喷流中检出复杂有机氨基酸与 H₂', 'Complex organics & H₂ in cryovolcanic plume jets'),
        },
      ],
      multicellular: [
        {
          archetype: tx('倒挂冰穹荧光水母群', 'Inverted-Ice Bioluminescent Medusae'),
          ecology: tx(
            '透明的多细胞伞状生物倒挂在冰壳底面，靠收集海底热泉上升的矿雾与微弱切伦科夫辐射生长。',
            'Translucent multicellular bells anchor to the underside of the ice ceiling, feeding on rising hydrothermal mineral plumes.',
          ),
          biosignature: tx('冰裂隙深处透出微弱青蓝荧光与氨-甲烷异常', 'Faint cyan glow along ice lineae + NH₃/CH₄ anomaly'),
        },
      ],
      macroscopic: [
        {
          archetype: tx('深渊声呐利维坦生态', 'Abyssal Sonar Leviathans'),
          ecology: tx(
            '在永恒漆黑的百公里深海中，百米长的滤食巨兽靠低频声呐勾勒整个冰下海洋的地形。',
            'Hundred-meter filter-feeding leviathans map an eternally dark 100 km-deep ocean through booming low-frequency sonar.',
          ),
          biosignature: tx('全球冰壳传导的周期性低频生物声学谐振', 'Global ice-shell acoustic resonance from megafauna'),
        },
      ],
      sapient: [
        {
          archetype: tx('冰下鲸语哲学家', 'Sub-Ice Acoustic Philosophers'),
          ecology: tx(
            '从未见过星空的深海智慧体，世代围绕地热烟囱锻造生物矿化工具，甚至以为整个宇宙就是这层冰穹。',
            'Abyssal sapients who have never seen a star; they debate whether anything exists beyond the ceiling of eternal ice.',
          ),
          biosignature: tx('冰层下规律几何热斑与复杂调频声波结构', 'Geometric thermal hotspots & structured acoustic syntax'),
        },
      ],
      technological: [
        {
          archetype: tx('破冰钻探升空文明', 'Ice-Breaching Cryo-Technologists'),
          ecology: tx(
            '他们耗费千年用核热钻头打穿三十公里冰壳，第一次看见漫天繁星，并在冰裂缝建立了发光的太空港。',
            'After centuries boring nuclear-thermal shafts through 30 km of ice, they saw the stars for the first time and lit the fissures with ports.',
          ),
          biosignature: tx('冰裂隙人造热辐射灯塔 + 冰面射电发射阵列', 'Artificial thermal beacons in ice fissures + surface radio arrays'),
        },
      ],
    },
  },

  liquid_methane: {
    solvent: 'liquid_methane',
    biochemistries: ['carbon_cryo_azotosome', 'boron_nitrogen'],
    templates: {
      unicellular: [
        {
          biochemistry: 'carbon_cryo_azotosome',
          archetype: tx('乙炔呼吸低温微菌', 'Acetylene-Breathing Cryo-Microbes'),
          ecology: tx(
            '在低温液态甲烷湖底，氮醇脂膜细胞吸入氢气、分解乙炔释放甲烷，代谢极慢却近乎永恒。',
            'In the cold lakes, acrylonitrile-membrane cells inhale H₂ and crack acetylene on liquid methane lakebeds at glacial pace.',
          ),
          biosignature: tx('近地表 H₂ 与 C₂H₂ 神秘耗竭（泰坦式生物信号）', 'Surface H₂ & C₂H₂ depletion (Titan-class biosignature)'),
        },
      ],
      multicellular: [
        {
          archetype: tx('琥珀烃海珊瑚与蜡质菌毯', 'Hydrocarbon Reefs & Waxy Mats'),
          ecology: tx(
            '橙雾笼罩的液态乙烷岸边铺满暗紫与琥珀色的高分子菌毯，随缓慢的甲烷潮汐舒展呼吸。',
            'Beneath amber haze, plum-and-ochre polymer mats blanket ethane shores, flexing gently with slow hydrocarbon tides.',
          ),
          biosignature: tx('液态甲烷海岸带非随机高分子手性富集', 'Homochiral polymer enrichment along methane shorelines'),
          floraOverride: [0.44, 0.25, 0.42],
        },
      ],
      macroscopic: [
        {
          archetype: tx('浓雾巨翼滑行兽与烃海巨鳗', 'Haze-Soaring Wings & Ethane Eels'),
          ecology: tx(
            '低重力加浓厚氮-甲烷大气让庞然大物只需轻轻扇翅便可数日不落，下方琥珀色甲烷海中游弋着电感应巨鳗。',
            'Low gravity and thick nitrogen haze let massive winged creatures glide for days above electro-sensing ethane-sea eels.',
          ),
          biosignature: tx('大气托林有机气溶胶异常循环 + 低温红外生物热斑', 'Anomalous tholin cycling + cryo-IR thermal signatures'),
        },
      ],
      sapient: [
        {
          archetype: tx('液烃长舟冷思者', 'Hydrocarbon-Skiff Slow-Thinkers'),
          ecology: tx(
            '因超低温代谢缓慢，他们的思考一次延续数日，却拥有跨越数千年的集体记忆与沉稳的星雾航海术。',
            'Cryogenic metabolism slows each thought to hours, granting them multi-millennial patience and serene methane-sea navigation.',
          ),
          biosignature: tx('甲烷海峡规整冰岩灯塔与烃类提炼微痕', 'Geometric water-ice lighthouses along methane straits'),
        },
      ],
      technological: [
        {
          archetype: tx('超导寒域硅光文明', 'Superconducting Cryo-Civilization'),
          ecology: tx(
            '在甲烷海岸的低温环境里，超导电网几乎零损耗！整个星球被优雅的低温光子网络与琥珀色穹顶城市串联。',
            'Cryogenic coastal temperatures allow effortless room-ambient superconducting grids, illuminating the hazy night hemisphere in violet-gold.',
          ),
          biosignature: tx('超导磁通脉冲阵列 + 浓雾穿透型毫米波通信', 'Superconducting magnetic flux grids + mm-wave comms'),
        },
      ],
    },
  },

  liquid_co2: {
    solvent: 'liquid_co2',
    biochemistries: ['silicon_siloxane'],
    templates: {
      unicellular: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('液态 CO₂ 硅氧烷微球', 'Liquid CO₂ Siloxane Microbes'),
          ecology: tx(
            '在受压的银青色液态二氧化碳海洋中，硅氧烷脂质微球以高压矿物质扩散为生。',
            'In pressurized silvery-teal liquid CO₂ seas, siloxane micro-spheres catalyze dissolved mineral gradients.',
          ),
          biosignature: tx('液态二氧化碳海中的手性硅氧烷光谱特征', 'Chiral siloxane polymer spectra in liquid CO₂ seas'),
        },
      ],
      multicellular: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('高压晶须海绵与碳酸盐林', 'High-Pressure Crystal Sponges'),
          ecology: tx(
            '液态二氧化碳的低黏度让丝状硅基海绵能高效过滤整片海盆，在浅滩形成宛如玻璃森林的闪耀群落。',
            'Low-viscosity liquid CO₂ feeds shimmering glass-like silica sponge forests across shallow basins.',
          ),
          biosignature: tx('碳酸盐礁异常同位素分馏 + 荧光硅晶反射', 'Carbonate isotope fractionation + luminescent silica reefs'),
        },
      ],
      macroscopic: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('液态碳海流线巨鳐', 'Liquid CO₂ Manta-Swarms'),
          ecology: tx(
            '硅基巨鳐在液态二氧化碳中疾游，有时跃出海面，在浓密大气中滑翔。',
            'Streamlined silicon mantas race through liquid CO₂ and breach its surface to glide in the dense air.',
          ),
          biosignature: tx('跨液-气界面大规模生物湍流与磷光尾迹', 'Bioluminescent wakes and turbulence at the sea surface'),
        },
      ],
      sapient: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('气压钟楼晶语者', 'Barometric Crystal-Singers'),
          ecology: tx(
            '硅基智慧族群利用压电晶体在浓密二氧化碳大气中直接以高频声-电共振交谈，城市由天然生长的石英拱廊构成。',
            'Silicon sapients converse via piezoelectric harmonic chimes inside dense CO₂ air, growing quartz-arcade settlements.',
          ),
          biosignature: tx('高频压电谐振脉冲 + 晶格建筑雷达回波', 'High-frequency piezo pulses + lattice radar returns'),
        },
      ],
      technological: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('硅基高压热电帝国', 'High-Pressure Silicon Thermoelectric Civ'),
          ecology: tx(
            '依托海流驱动的涡轮，他们无需燃烧化石能源便点亮了整片翡翠青色的夜面巨城。',
            'Harnessing turbines driven by ocean currents, they power emerald-cyan night-side megacities with effortless thermodynamic grace.',
          ),
          biosignature: tx('夜面青绿电致发光城市网 + 轨道激光通信', 'Emerald-cyan night city grids + orbital laser relays'),
        },
      ],
    },
  },

  liquid_nitrogen: {
    solvent: 'liquid_nitrogen',
    biochemistries: ['carbon_cryo_azotosome', 'boron_nitrogen'],
    templates: {
      unicellular: [
        {
          biochemistry: 'boron_nitrogen',
          archetype: tx('液氮超冷硼氮微晶群', 'Liquid-N₂ Cryo-Borane Microbes'),
          ecology: tx(
            '在淡紫蓝色的液氮浅海中，极低活化能的硼氮键催化着微弱的自由基代谢，一次分裂需要数年。',
            'In pale-violet liquid nitrogen seas, ultra-low-barrier boron-nitrogen chemistry divides once every few years.',
          ),
          biosignature: tx('液氮湖面非平衡自由基与氘同位素富集', 'Radical disequilibrium & deuterium enrichment in N₂ lakes'),
        },
      ],
      multicellular: [
        {
          archetype: tx('霜花网状冰藓', 'Frost-Lattice Cryo-Lichens'),
          ecology: tx(
            '固态甲烷山坡与液氮浪花交界处生长着半透明的网状霜藓，靠收集母星遥远微弱的紫外光缓慢扩张。',
            'Translucent frost-lace colonies drape solid-methane cliffs along liquid nitrogen shores, harvesting faint distant UV.',
          ),
          biosignature: tx('极寒岸线异常蓝紫反照率带', 'Anomalous violet-blue albedo bands on cryogenic coasts'),
        },
      ],
      macroscopic: [
        {
          archetype: tx('量子隧穿幽蓝水母群', 'Quantum-Tunneling Cryo-Drifters'),
          ecology: tx(
            '在近乎凝固的深寒宇宙边缘，发光的薄纱状漂浮巨体借液氮热对流缓慢起舞，寿命动辄上万年。',
            'Gossamer indigo drifters ride faint geothermal plumes in liquid nitrogen basins, living for ten thousand years.',
          ),
          biosignature: tx('超低温海面周期性蓝紫生物磷光', 'Periodic indigo bioluminescence across liquid N₂ basins'),
        },
      ],
      sapient: [
        {
          archetype: tx('万年深寒守星族', 'Millennial Deep-Freeze Stargazers'),
          ecology: tx(
            '每一代生命跨越数个冰河纪，他们在液氮海畔雕刻固态氮碑文，以地质年代的尺度思考宇宙宿命。',
            'Each generation spans ice ages; they carve chronicles into frozen nitrogen ridges and ponder the cosmos on geological timescales.',
          ),
          biosignature: tx('极地低温光学干涉石阵', 'Cryogenic optical monolith arrays'),
        },
      ],
      technological: [
        {
          archetype: tx('兰道尔极限冷计算文明', 'Landauer-Limit Cold-Compute Civilization'),
          ecology: tx(
            '宇宙中信息处理能效最高的天堂：整个液氮海洋充当天然冷源，支撑起一颗静谧闪烁着幽蓝微光的星际大脑。',
            'An information-processing paradise: the entire liquid-nitrogen ocean cools a serene planetary quantum computer glowing faint sapphire at night.',
          ),
          biosignature: tx('极低熵远红外废热辐射 + 量子相干激光脉冲', 'Ultra-low-entropy far-IR waste heat + coherent optical pulses'),
        },
      ],
    },
  },

  sulfuric_cloud: {
    solvent: 'sulfuric_cloud',
    biochemistries: ['iron_sulfur_chemo', 'carbon_water'],
    templates: {
      unicellular: [
        {
          archetype: tx('高空硫酸云嗜酸气溶胶菌', 'Acidophilic Cloud-Deck Aerosols'),
          ecology: tx(
            '地表上方，嗜酸菌栖居在较凉的硫酸云滴里，随高空环流迁移。',
            'Above the hot surface, acid-tolerant microbes drift with the winds inside cooler sulfuric acid droplets.',
          ),
          biosignature: tx('中层云带神秘紫外吸收斑 + 磷化氢 (PH₃) 异常', 'Unknown UV absorber patches + phosphine (PH₃) anomaly'),
        },
      ],
      multicellular: [
        {
          archetype: tx('金色云幕丝囊藻', 'Golden-Veil Sky-Sacs'),
          ecology: tx(
            '充盈轻质氢气的耐酸薄膜囊连成数公里长的云丝，借超级自转罡风在永不落地的天空里完成一生。',
            'Hydrogen-buoyed acid-proof sacs link into kilometer-long golden filaments riding super-rotating clouds, never touching ground.',
          ),
          biosignature: tx('云顶动态暗斑与有机硫化物周期爆发', 'Dynamic dark cloud streaks + organosulfur bursts'),
        },
      ],
      macroscopic: [
        {
          archetype: tx('云海浮空鳐与酸雨捕雷兽', 'Cloud-Sea Mantas & Lightning-Grazers'),
          ecology: tx(
            '百米宽的耐酸浮空生物展开半透明风帆吸收云间闪电，下面则是足以融化铅块的致命炼狱。',
            'Hundred-meter buoyant sky-mantas unfurl translucent sails to harvest cloud-to-cloud lightning miles above a lead-melting hellscape.',
          ),
          biosignature: tx('平流层生物放电调制 + 云带红外热羽', 'Bio-modulated lightning + stratospheric thermal wakes'),
        },
      ],
      sapient: [
        {
          archetype: tx('浮岛云航部落', 'Aerostat Cloud-Tribes'),
          ecology: tx(
            '智慧族群栖居于巨大共生浮空生物的背脊，用耐腐玄武岩丝织帆，传说「深渊之下」是神明锻炉。',
            'Sapient sky-dwellers inhabit the backs of symbiotic living airships, mythologizing the crushing furnace far below the clouds.',
          ),
          biosignature: tx('云层高度人工浮空帆影与无线电静电编码', 'High-altitude aerostat silhouettes + static-pulse comms'),
        },
      ],
      technological: [
        {
          archetype: tx('云端浮城文明', 'Stratospheric Cloud-City Civilization'),
          ecology: tx(
            '成千上万座氮氧浮空城市悬浮在浓厚金雾之上，利用温差发电与硫酸提炼水资源，夜幕下宛若流金星河。',
            'Thousands of breathable aerostat cities float above the golden haze, glowing like amber constellations across the night clouds.',
          ),
          biosignature: tx('云层之上人造暖金光网 + 轨道浮空发射平台', 'Amber light webs above the cloud deck + orbital aerostat launches'),
        },
      ],
    },
  },

  gas_cloud_deck: {
    solvent: 'gas_cloud_deck',
    biochemistries: ['carbon_water', 'boron_nitrogen', 'magneto_plasma'],
    templates: {
      unicellular: [
        {
          archetype: tx('水氨云带浮游孢子流', 'Ammonia-Water Cloud Plankton'),
          ecology: tx(
            '在气态巨星的温和气压带中，亿万微米级气囊孢子随急流奔涌，在上升气流中繁殖，沉入高温深层前再度喷发。',
            'Billions of microscopic buoyant spores surf zonal jet streams in the temperate water-ammonia cloud deck.',
          ),
          biosignature: tx('气态巨星特定纬度带异常青绿/紫红发色团', 'Anomalous cyan/magenta chromophores in temperate jet bands'),
        },
      ],
      multicellular: [
        {
          archetype: tx('风暴眼浮空水母群', 'Storm-Eye Buoyant Medusae'),
          ecology: tx(
            '利用内部加热氢气维持浮力的多细胞漂浮囊成群聚集在反气旋风暴边缘，吸收闪电合成复杂有机物。',
            'Thermally buoyant gas-bladders cluster around anticyclonic storm rims, feeding on lightning-forged organics.',
          ),
          biosignature: tx('风暴边缘夜面荧光环与非平衡氨-磷化学', 'Bioluminescent storm halos + NH₃/PH₃ disequilibrium'),
        },
      ],
      macroscopic: [
        {
          archetype: tx('卡尔·萨根式千米浮空巨鲸', 'Kilometer-Wide Jovian Floaters'),
          ecology: tx(
            '如热气球般庞大的浮空巨兽（Floaters）在风暴带间优雅巡航，周围环绕着疾速俯冲的「猎手（Hunters）」与发光浮游云。',
            'City-sized gas-bag Floaters cruise serenely between zonal belts, shadowed by agile diving Hunters and bioluminescent sky-plankton.',
          ),
          biosignature: tx('云带夜面绵延数千公里的生物发光浪潮', 'Thousand-km bioluminescent waves across night cloud belts'),
        },
      ],
      sapient: [
        {
          archetype: tx('气旋交响风行者', 'Cyclone-Symphony Windriders'),
          ecology: tx(
            '没有陆地也无需金属，气态巨星的智慧浮空体以气压梯度与数千公里传音的低频雷鸣谱写口传史诗。',
            'Without solid ground or metallurgy, buoyant sapients weave oral epics across thousand-kilometer pressure fronts.',
          ),
          biosignature: tx('行星尺度低频声波调制图案', 'Planet-scale structured infrasonic modulation'),
        },
      ],
      technological: [
        {
          archetype: tx('氦-3 聚变云带联邦', 'Helium-3 Cloud-Harvesting Federation'),
          ecology: tx(
            '庞大的磁约束采集舰与发光浮空枢纽悬浮在气态巨星赤道云海之上，直接汲取无穷无尽的氢氦聚变燃料。',
            'Magnetic scoop-habitats and luminous buoyant hubs float over the equatorial belts, sipping limitless fusion fuel from the sky.',
          ),
          biosignature: tx('赤道云带聚变羽流闪光 + 卫星轨道中继环', 'Equatorial fusion plume flashes + moon-orbit relay ring'),
        },
      ],
    },
  },

  dry_lithic: {
    solvent: 'dry_lithic',
    biochemistries: ['silicon_siloxane', 'iron_sulfur_chemo'],
    templates: {
      unicellular: [
        {
          archetype: tx('岩隙静电嗜旱菌', 'Lithic Electrostatic Endoliths'),
          ecology: tx(
            '整颗星球滴水未见，但岩石微孔中的嗜旱微生物借沙尘暴摩擦产生的静电荷与空气微量湿气缓慢维生。',
            'Not a single drop of liquid exists on the surface, yet rock-pore microbes harvest dust-storm static electricity to survive.',
          ),
          biosignature: tx('沙尘暴伴随异常有机挥发物脉冲', 'Organic volatile bursts synced to dust storms'),
        },
      ],
      multicellular: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('赤铜硅晶地衣原野', 'Copper-Silica Crystal Lichens'),
          ecology: tx(
            '无水的荒漠岩原上铺展着如电路板般分形的金属-硅基晶体地衣，靠昼夜巨大温差的热电效应驱动生长。',
            'Fractal silicon-metal lichens spread across bone-dry stone plains, running on thermoelectric day-night gradients.',
          ),
          biosignature: tx('岩表分形光电吸收纹理与硅氧烷异常', 'Fractal photo-mineral surface patterns + siloxane bands'),
          floraOverride: [0.58, 0.34, 0.16],
        },
      ],
      macroscopic: [
        {
          archetype: tx('沙海压电晶甲兽群', 'Dune Piezoelectric Crystal-Herds'),
          ecology: tx(
            '以硅酸盐矿砂为食的慢行晶甲生物在沙漠间成群迁徙，风沙掠过它们的共振背鳍时会奏响宏大风琴声。',
            'Silicate-grazing crystalline herds migrate across arid ergs; wind-swept resonant fins turn sandstorms into vast organ chords.',
          ),
          biosignature: tx('沙丘移动晶面反光阵列 + 周期性压电射电微噪', 'Mobile crystalline glints + rhythmic piezo radio hiss'),
        },
      ],
      sapient: [
        {
          archetype: tx('红砂石刻游牧智者', 'Red-Sand Monolith Nomads'),
          ecology: tx(
            '在无海之星的峡谷间追逐晨露与矿脉的硅碳共生智慧体，建造了绵延数百公里的太阳能聚焦石阵。',
            'Arid-world sapients follow mineral veins across dry canyons, erecting kilometer-long solar-focusing stone arrays.',
          ),
          biosignature: tx('峡谷几何镜面石阵与夜间微弱热能灯火', 'Geometric canyon reflectors + sparse night thermal glow'),
        },
      ],
      technological: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('无水沙漠光伏机械邦', 'Arid Solar-Lattice Technosphere'),
          ecology: tx(
            '整片大陆铺满漆黑闪耀的光伏硅晶方阵，无需水源的硅基文明将整颗干燥行星化作了高效的星际能量港。',
            'Obsidian solar-silicon arrays span the dry continents; a waterless silicon civilization turned the desert into a gleaming starport.',
          ),
          biosignature: tx('大陆级规整光伏光谱反照 + 夜面璀璨几何光网', 'Continent-scale PV reflectance + geometric night light grids'),
        },
      ],
    },
  },

  radiosynthetic_vacuum: {
    solvent: 'radiosynthetic_vacuum',
    biochemistries: ['iron_sulfur_chemo', 'magneto_plasma', 'synthetic_postbio'],
    templates: {
      unicellular: [
        {
          archetype: tx('黑色素伽马辐射合成菌', 'Melanin Radiosynthetic Biofilms'),
          ecology: tx(
            '在近乎真空的陨石坑阴影壁上，富含重金属与黑色素的极端微生物直接把致命宇宙射线转化为化学能。',
            'Clinging to shadowed crater walls in near-vacuum, heavy-metal melanin films convert lethal cosmic rays directly into energy.',
          ),
          biosignature: tx('陨石坑阴影边缘异常有机黑色素反射谱', 'Anomalous melanin organic spectra on crater rims'),
        },
      ],
      multicellular: [
        {
          archetype: tx('星风捕获金属须苔', 'Solar-Wind Metallic Whisker-Moss'),
          ecology: tx(
            '裸露岩面上生长出微米级导电金属丝簇，直接捕获太阳风带电粒子流在真空中缓慢延展。',
            'Conductive metallic filaments sprout across airless regolith, harvesting charged stellar-wind ions directly from vacuum.',
          ),
          biosignature: tx('月壤级表面异常射频散射与磁化微结构', 'Anomalous RF scattering & magnetized regolith micro-mats'),
        },
      ],
      macroscopic: [
        {
          archetype: tx('真空光帆晶花群落', 'Vacuum Solar-Sail Crystal Flora'),
          ecology: tx(
            '在无大气的微重力岩石上绽放着十米宽的薄膜晶瓣，随星风舒展吸收高能粒子，入夜后释放幽蓝荧光。',
            'Ten-meter gossamer crystal petals bloom on airless rock, drinking stellar wind by day and glowing eerie sapphire by night.',
          ),
          biosignature: tx('真空表面规律镜面闪烁与蓝紫荧光', 'Specular crystalline glints + sapphire vacuum luminescence'),
        },
      ],
      sapient: [
        {
          archetype: tx('真空磁感游牧生命', 'Vacuum Magneto-Sensing Minds'),
          ecology: tx(
            '在无风无声的星尘旷野上，靠磁场脉冲直接交换思维的奇异晶格生命体，彼此的对话如极光般静默闪耀。',
            'Across silent airless plains, lattice-bodied minds trade thoughts via direct magnetic pulses shimmering like tiny aurorae.',
          ),
          biosignature: tx('地表局部规律磁场脉冲群', 'Structured localized magnetic pulse clusters'),
        },
      ],
      technological: [
        {
          archetype: tx('冯·诺依曼自复制铸造星', 'Von Neumann Self-Replicating Foundry'),
          ecology: tx(
            '一颗原本死寂的真空星球已被古老星际探测器改造成自我演化的机械生态圈，夜面闪耀着冷冽的蓝白算力网格。',
            'A once-barren airless world now hosts a self-evolving machine biosphere, its night side traced in crisp cyan-white compute grids.',
          ),
          biosignature: tx('非自然超规律几何热辐射 + 激光星际信标', 'Ultra-regular geometric thermal grids + interstellar laser beacon'),
        },
      ],
    },
  },

  magma_silicate: {
    solvent: 'magma_silicate',
    biochemistries: ['silicon_siloxane', 'magneto_plasma'],
    templates: {
      unicellular: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('熔岩裂隙硅酸盐微晶菌', 'Magma-Crack Silicate Micro-Replicators'),
          ecology: tx(
            '在凝固玄武岩壳与岩浆交界带，超耐热硅氧链利用热梯度完成自我复制。',
            'Along basalt–magma interfaces, hyper-thermophilic siloxane chains self-replicate on volcanic heat gradients.',
          ),
          biosignature: tx('熔岩岸线非随机硅酸盐晶相与异常热导', 'Ordered silicate crystal phases along lava shorelines'),
        },
      ],
      multicellular: [
        {
          archetype: tx('玄武岩炽焰珊瑚簇', 'Basalt-Flame Mineral Corals'),
          ecology: tx(
            '熔岩河畔生长着宛如白炽金属树的耐火晶体群落，以硫磺蒸汽与火山闪电为营养。',
            'Refractory crystal trees grow along molten rivers, drinking volcanic lightning and sulfurous updrafts.',
          ),
          biosignature: tx('熔岩带异常分形红外发射谱', 'Fractal IR emission anomalies along volcanic rifts'),
        },
      ],
      macroscopic: [
        {
          biochemistry: 'magneto_plasma',
          archetype: tx('熔核游弋磁晶巨兽', 'Magma-Swimming Magneto-Crystal Beasts'),
          ecology: tx(
            '身披钨硅耐火甲壳的庞大生物在黏稠岩浆海中缓慢翻涌，体表流淌着宛如星火的等离子电弧。',
            'Refractory tungsten-silicate leviathans swim through viscous lava seas, trailing pale plasma arcs across the glowing crust.',
          ),
          biosignature: tx('岩浆海面周期性电磁放电与有序热迹', 'Periodic EM arcs & coherent thermal wakes in lava seas'),
        },
      ],
      sapient: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('锻炉歌谣岩浆智者', 'Caldera-Forge Sapients'),
          ecology: tx(
            '在炽热黑曜石高原上以磁流塑形的硅基智慧体，将火山喷发视为创世节拍，在滚烫世界中创造出耐火雕塑史诗。',
            'Silicon sapients shape obsidian plateaus with magnetic currents, treating eruptions as the heartbeat of creation.',
          ),
          biosignature: tx('火山口周边人工对称黑曜石共振塔', 'Symmetric obsidian resonance towers around calderas'),
        },
      ],
      technological: [
        {
          archetype: tx('地热星核锻造文明', 'Geothermal Core-Forge Civilization'),
          ecology: tx(
            '整颗熔岩星球成了它们的巨型恒星级冶金厂，地幔热能直接驱动轨道质量投射器，向深空源源不断输送星舰龙骨。',
            'They harnessed the entire molten planet as a stellar foundry, firing starship keels into orbit via magma-powered mass drivers.',
          ),
          biosignature: tx('轨道电磁投射闪光 + 极高密度人工金属星环', 'Orbital mass-driver flashes + artificial metallic ring'),
        },
      ],
    },
  },

  liquid_ammonia: {
    solvent: 'liquid_ammonia',
    biochemistries: ['boron_nitrogen', 'carbon_cryo_azotosome'],
    templates: {
      unicellular: [
        {
          archetype: tx('液氨深蓝胺基菌群', 'Liquid-Ammonia Amine Microbes'),
          ecology: tx(
            '在宝蓝色的液氨浅海中，以氨基键替代羟基的微生物在冰封大陆架上编织出紫蓝色薄膜。',
            'In cobalt-blue liquid ammonia seas, amine-bonded microbes weave indigo biofilms across frosty shelves.',
          ),
          biosignature: tx('NH₃/N₂ 异常化学循环 + 紫蓝生物反照峰', 'NH₃/N₂ disequilibrium + indigo pigment reflectance'),
        },
      ],
      multicellular: [
        {
          biochemistry: 'boron_nitrogen',
          archetype: tx('氨海羽状珊瑚塔', 'Ammonia-Sea Plume Corals'),
          ecology: tx(
            '低密度的液氨海洋让硼氮聚合物骨骼长出十余米高的半透明羽状晶塔，随寒风掀起靛青色浪花。',
            'Buoyant boron-nitrogen plume towers rise ten meters above liquid-ammonia reefs under frigid indigo surf.',
          ),
          biosignature: tx('海岸带手性硼氮聚合物富集', 'Chiral boron-nitrogen polymer enrichment along ammonia coasts'),
          floraOverride: [0.32, 0.24, 0.64],
        },
      ],
      macroscopic: [
        {
          archetype: tx('靛海跃空寒鲸与霜翼群', 'Indigo-Sea Cryo-Whales & Frost-Wings'),
          ecology: tx(
            '在浓密氮氨大气与靛蓝色液氨大洋间，温差驱动的巨型滤食寒鲸与翼展数米的霜翼群共享广袤寒带生物圈。',
            'Giant cryo-whales breach cobalt liquid-ammonia waves beneath gliding frost-wings across a chilly nitrogen sky.',
          ),
          biosignature: tx('液氨海表周期性紫红生物荧光带', 'Periodic magenta-violet bioluminescence across ammonia seas'),
        },
      ],
      sapient: [
        {
          archetype: tx('冰帆氨海编年者', 'Ice-Sail Ammonia Navigators'),
          ecology: tx(
            '以固态水冰雕琢巨舰、借液氨洋流纵横四海的原生智慧族群，用低温金属鸣钟传递跨洋讯息。',
            'Native sapients sail ships carved from rock-hard water ice across liquid-ammonia oceans, signaling with resonant cryo-bells.',
          ),
          biosignature: tx('水冰港口几何堤坝与早期胺基冶金微痕', 'Water-ice harbor masonry & early amine-metallurgy traces'),
        },
      ],
      technological: [
        {
          archetype: tx('液氨冷核轨道联邦', 'Cryo-Ammonia Orbital Commonwealth'),
          ecology: tx(
            '坐拥丰富氮氨化学燃料的科技文明，用近乎零污染的氢氮推进器点亮了寒带夜空下的紫金色巨港。',
            'Powered by abundant ammonia-hydrogen fuel chemistry, their violet-gold megacities shimmer along frigid night coasts.',
          ),
          biosignature: tx('夜面紫金人造城市网 + 轨道水冰船坞', 'Violet-gold night city grids + orbital water-ice drydocks'),
        },
      ],
    },
  },

  supercritical_ocean: {
    solvent: 'supercritical_ocean',
    biochemistries: ['silicon_siloxane', 'carbon_water', 'iron_sulfur_chemo'],
    templates: {
      unicellular: [
        {
          biochemistry: 'silicon_siloxane',
          archetype: tx('超临界胶束压力微球', 'Supercritical Micelle Extremophiles'),
          ecology: tx(
            '在超临界流体层中，气体和液体之间的界面已经消失——耐高压硅氧胶束微生物在零表面张力的迷雾海水中肆意扩散。',
            'In the supercritical layer the liquid–gas boundary disappears; hyperbaric siloxane micelles bloom throughout the glowing supercritical continuum.',
          ),
          biosignature: tx('超临界边界异常有机胶束散射 + 荧光翠绿雾层', 'Anomalous micelle scattering + opalescent emerald haze'),
        },
      ],
      multicellular: [
        {
          archetype: tx('零黏度虹彩流体绸带群', 'Zero-Viscosity Opalescent Ribbon Colonies'),
          ecology: tx(
            '超临界流体兼具液体高溶解力与气体低阻力，数百米长的半透明虹彩生物绸带如烟似纱般悬浮在浓密高压介质中。',
            'Exploiting supercritical fluid’s liquid density and gas-like viscosity, hundred-meter iridescent ribbon colonies drift effortlessly between deep sea and high sky.',
          ),
          biosignature: tx('全大气-海洋连续相生物折射率起伏', 'Bio-induced refractive shimmer across the fluid-sky continuum'),
          floraOverride: [0.16, 0.56, 0.52],
        },
      ],
      macroscopic: [
        {
          archetype: tx('跨相态无界巨鳐（海空一体生态）', 'Trans-Critical Sky-Sea Leviathans'),
          ecology: tx(
            '在这颗没有海岸线也没有海平面的星球上，流线型硅碳巨兽从百公里深的超临界高压洋底一路直冲云霄，一生都在无边界的虹彩流体中翱翔。',
            'On a world without a sea surface, streamlined silicon-carbon leviathans glide seamlessly from 100 km-deep supercritical abysses straight into the upper haze.',
          ),
          biosignature: tx('全球虹彩流体层大规模荧光涡流与高压声波合唱', 'Global bioluminescent fluid vortices & barometric choruses'),
        },
      ],
      sapient: [
        {
          archetype: tx('压力梯度声光智者', 'Barometric Luminance Sapients'),
          ecology: tx(
            '栖居于超临界密度分层带中的智慧族群，以精准调节体内压电晶体折射率来发出彩虹光语，在无界流体中编织悬浮珊瑚议会。',
            'Living suspended in density-stratified supercritical strata, sapients speak in shifting iridescent refraction waves around floating coral-crystal halls.',
          ),
          biosignature: tx('中层流体带非随机相干虹彩光脉冲', 'Coherent structured iridescent light pulses in mid-fluid strata'),
        },
      ],
      technological: [
        {
          archetype: tx('超临界涡轮星港文明', 'Supercritical-Turbine Starport Civilization'),
          ecology: tx(
            '天然超临界海洋本身就是效率惊人的布雷顿热机，他们仅凭深海-高空压力梯度便驱动了悬浮于虹彩雾海之上的翡翠光网巨城。',
            'The supercritical ocean itself acts as an immense Brayton-cycle engine, powering emerald-lit floating metropolises suspended in opalescent mist.',
          ),
          biosignature: tx('超临界雾顶翡翠金光网 + 轨道流体提纯塔', 'Emerald-gold light webs above opalescent mist + orbital siphons'),
        },
      ],
    },
  },

  stellar_megastructure: {
    solvent: 'stellar_megastructure',
    biochemistries: ['photonic_computronium', 'synthetic_postbio'],
    templates: {
      unicellular: [
        {
          archetype: tx('日冕自复制纳米尘埃', 'Coronal Self-Replicating Nanodust'),
          ecology: tx('微米级耐热反射尘埃在恒星外轨自我复制。', 'Micron-scale refractory dust self-replicates in stellar orbit.'),
          biosignature: tx('异常红外尘埃带', 'Anomalous IR dust belt'),
        },
      ],
      multicellular: [
        {
          archetype: tx('轨道光帆菌簇', 'Orbital Solar-Sail Clusters'),
          ecology: tx('联结成网的光帆采集单元环绕恒星缓缓舒展。', 'Linked solar-sail collector webs unfurl around the star.'),
          biosignature: tx('非自然光变曲线', 'Artificial transit signature'),
        },
      ],
      macroscopic: [
        {
          archetype: tx('恒星级光能收集环', 'Stellar Collector Rings'),
          ecology: tx('初具规模的戴森环带正在恒星赤道面上合拢。', 'Nascent Dyson collector rings are closing around the stellar equator.'),
          biosignature: tx('周期性矩形掩食', 'Periodic rectangular transits'),
        },
      ],
      sapient: [
        {
          archetype: tx('戴森施工舰队', 'Dyson Construction Armada'),
          ecology: tx('智慧文明拆解了内行星，正在恒星周遭建造宏伟的戴森云。', 'A starfaring species dismantled inner worlds to erect a Dyson Swarm.'),
          biosignature: tx('金属蒸气羽流 + 几何轨道环', 'Metallic vapor plumes + geometric orbital rings'),
        },
      ],
      technological: [
        {
          archetype: tx('戴森云初期恒星文明', 'Proto-Dyson Stellar Civilization'),
          ecology: tx('数十万座太阳能收集站与轨道栖息地环绕恒星运转。', 'Hundreds of thousands of solar collectors and habitats orbit the star.'),
          biosignature: tx('显著中红外废热超额 + 窄带光通信', 'Strong mid-IR waste heat + narrowband optical comms'),
        },
      ],
    },
  },
};
