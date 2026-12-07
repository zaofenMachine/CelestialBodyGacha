import type {
  AnomalyTag,
  AtmosphereDetail,
  ChemicalComponent,
  BiosphereProfile,
  CelestialCategory,
  CelestialSubtypeId,
  OceanDetail,
  PhysicsData,
  SurvivalAssessment,
  SurvivalTier,
} from '../types/celestial';
import { tx } from '../data/taxonomy';
import { clamp, significant } from './prng';

function assessment(
  tier: SurvivalTier,
  seconds: number,
  cause: string,
  tag: string,
  verdict: string,
  translation: string,
): SurvivalAssessment {
  const [scale, zh, en] =
    seconds >= 31557600
      ? ([31557600, ' 年', ' yr'] as const)
      : seconds >= 86400
        ? ([86400, ' 天', ' days'] as const)
        : seconds >= 3600
          ? ([3600, ' 小时', ' hr'] as const)
          : seconds >= 120
            ? ([60, ' 分钟', ' min'] as const)
            : ([1, ' 秒', ' s'] as const);
  const value = Number((seconds / scale).toPrecision(3));
  return {
    tier,
    durationSeconds: significant(seconds),
    durationText: tx(value + zh, value + en),
    causeTag: tx(cause, tag),
    verdict: tx(verdict, translation),
  };
}

function gasPercent(atmo: AtmosphereDetail | undefined, token: string): number {
  if (!atmo || !atmo.hasAtmosphere) return 0;
  let total = 0;
  for (const c of atmo.composition) {
    if (c.formula === token) {
      total += c.percent;
    } else if (c.formula.split('/').includes(token)) {
      total += c.percent * 0.5;
    }
  }
  return total;
}

function formatAtm(atm: number): string {
  if (atm >= 100) return `${Math.round(atm)} atm`;
  if (atm >= 10) return `${atm.toFixed(1)} atm`;
  if (atm >= 0.05) return `${atm.toFixed(2)} atm`;
  return `${atm.toExponential(1)} atm`;
}

/**
 * Representative unaided human drop-in survival estimate driven by the real
 * atmospheric pressure, gas composition (pO2, pCO2, NH3/SO2 toxicity), temperature,
 * gravity, radiation, and liquid-water access.
 */
export function calculateSurvival(
  p: PhysicsData,
  category: CelestialCategory,
  subtype: CelestialSubtypeId,
  anomalies: readonly AnomalyTag[] = [],
  isReal = false,
  realCatalogId?: number,
  biosphere?: BiosphereProfile,
  atmosphereDetail?: AtmosphereDetail,
  oceanDetail?: OceanDetail,
): SurvivalAssessment {
  const base = calculateBaseSurvival(
    p,
    category,
    subtype,
    anomalies,
    isReal,
    realCatalogId,
    atmosphereDetail,
    oceanDetail,
  );
  if (!biosphere || !biosphere.hasLife || (isReal && realCatalogId === 1)) {
    return base;
  }
  if (biosphere.solvent === 'stellar_megastructure') {
    return assessment(
      'habitable_harsh',
      30 * 86400,
      '戴森云外环走廊',
      'Dyson Swarm service deck',
      '你意外迫降在戴森云外层光能集热板的生态维护走廊上——只要不走出气闸，就能隔着防辐射舷窗俯瞰脚下沸腾的恒星与百万面反光巨镜。',
      'You landed on a pressurized maintenance gallery of an outer Dyson Swarm collector ring—safe indoors with a front-row view of the caged star below.',
    );
  }
  if (biosphere.complexity === 'transcendent') {
    return assessment(
      'paradise',
      120 * 31557600,
      'L6 超越文明托管',
      'L6 Transcendent sanctuary',
      '你刚跃迁进入轨道，当地 L6 超越文明便在 0.001 秒内为你展开力场穹顶并备份了全部记忆——在这里衰老只是个可选项。',
      'Within 1 millisecond of drop-in, the local L6 Transcendent civilization deploys a force-field habitat around you and backs up your connectome.',
    );
  }
  if (biosphere.solvent === 'supercritical_ocean') {
    const atm = atmosphereDetail?.pressureAtm ?? p.atmosphereAtm;
    return assessment(
      'seconds',
      clamp(120 / Math.max(60, atm), 0.5, 2.5),
      '超临界流体压溃',
      'Supercritical fluid crush',
      `没有海平面也没有天空——在 ${formatAtm(atm)} 的虹彩超临界流体中，你的舱体瞬间被压缩成一粒发光结晶，周围正有跨相态巨兽优雅游过。`,
      `With no boundary between sea and sky, ${formatAtm(atm)} of iridescent supercritical fluid crushes your suit into a glowing crystal while trans-critical leviathans glide past.`,
    );
  }
  if (biosphere.complexity === 'technological' && biosphere.civStatus === 'active') {
    return {
      ...base,
      verdict: tx(
        base.verdict.zh +
          ' 不过还没等你耗尽氧气，当地' +
          biosphere.archetypeName.zh +
          '的轨道救援艇已经把你捞起并递来一份星际入境登记表。',
        base.verdict.en +
          ' Before you expire, an orbital rescue craft from the local ' +
          biosphere.archetypeName.en +
          ' scoops you up with an immigration form.',
      ),
    };
  }
  if (biosphere.complexity === 'sapient') {
    return {
      ...base,
      verdict: tx(
        base.verdict.zh + ' 远处一群好奇的原生智慧生命正围观你这颗从天而降的奇异金属蛋。',
        base.verdict.en +
          ' Nearby, curious native sapients gather to inspect the strange metallic pod that fell from their sky.',
      ),
    };
  }
  if (biosphere.complexity === 'macroscopic') {
    return {
      ...base,
      verdict: tx(
        base.verdict.zh +
          (biosphere.solvent === 'gas_cloud_deck'
            ? ' 坠落途中，一头千米级云海浮空巨兽恰好从你身旁优雅掠过。'
            : base.tier === 'paradise'
              ? ' 周围奇异的本土宏观生态正欣欣向荣，只是最好别乱尝路边果子。'
              : ' 在这片异星生态里，你是全星球唯一不适应当地溶剂的生物。'),
        base.verdict.en +
          (biosphere.solvent === 'gas_cloud_deck'
            ? ' On the way down, a kilometer-wide buoyant cloud leviathan drifts serenely past your visor.'
            : base.tier === 'paradise'
              ? ' Thriving native macro-life surrounds you—just think twice before sampling the local fruit.'
              : ' In this thriving alien ecosystem, you are the only organism allergic to the local solvent.'),
      ),
    };
  }
  return base;
}

function calculateBaseSurvival(
  p: PhysicsData,
  category: CelestialCategory,
  _subtype: CelestialSubtypeId,
  anomalies: readonly AnomalyTag[] = [],
  isReal = false,
  realCatalogId?: number,
  atmo?: AtmosphereDetail,
  ocean?: OceanDetail,
): SurvivalAssessment {
  const real = isReal ? realCatalogId : undefined;
  const has = (id: string) => anomalies.some((a) => a.id === id);
  const atm = atmo ? atmo.pressureAtm : p.atmosphereAtm;
  const hasAtmo = atmo ? atmo.hasAtmosphere : atm >= 0.0005;

  // 1. Extreme astrophysical objects (instant vaporize / no solid deck)
  if (category === 'black_hole')
    return assessment(
      'instant_vaporize',
      0.0001,
      '终端潮汐撕裂',
      'Terminal tidal disruption',
      '穿过大黑洞视界时可能毫无感觉。这里计的是坠入深处后，头脚间潮汐差撕开身体的最后一瞬。',
      'A large horizon can pass unnoticed. This clock measures the final instant deep inside, when the tidal difference tears you apart.',
    );
  if (category === 'compact' || p.tidalGradientGPerM > 1e4 || p.magneticFieldTesla > 1e7) {
    return p.magneticFieldTesla >= 1e8
      ? assessment(
          'instant_vaporize',
          0.00001,
          '强磁场与潮汐',
          'Magnetic and tidal disruption',
          '还没碰到星壳，磁场已改写原子的形状。着陆申请自动作废。',
          'The field distorts atomic structure before you touch the crust. Landing clearance expires.',
        )
      : assessment(
          'instant_vaporize',
          0.0001,
          '致密星表面',
          'Compact-star impact',
          '地平线近在眼前，加速度比降落伞快了许多个数量级。',
          'The horizon is close. Surface acceleration has several orders of magnitude on your parachute.',
        );
  }
  if (category === 'star' || p.surfaceTempK > 4000)
    return assessment(
      'instant_vaporize',
      0.001,
      '热辐射汽化',
      'Thermal vaporisation',
      '辐射先于接触抵达，隔热层连一次完整的报警都发不出。',
      'Radiation arrives before contact. The heat shield cannot finish its first alarm.',
    );

  if (isReal && atmo?.pressureReference === 'unmeasured') {
    return { tier: 'undetermined', durationSeconds: null, durationText: tx('未定', 'Unknown'),
      causeTag: tx('环境约束不足', 'Insufficient observations'),
      verdict: tx('现有观测不足以确定着陆环境和可呼吸气体，生存时长未定。',
        'The available observations do not establish landing conditions or breathable gases well enough to estimate a survival time.') };
  }

  // 2. Iconic real Solar System archive worlds
  if (real === 36 && atm > 50 && p.surfaceTempK > 500)
    return assessment(
      'seconds',
      2,
      '金星压力锅',
      'Venusian pressure cooker',
      `穿过硫酸云后是 ${Math.round(atm)} atm 的炽热超临界二氧化碳。锅盖早已盖好。`,
      `Below the sulfuric-acid clouds lies ${Math.round(atm)} atm of scorching carbon dioxide. The lid is already on.`,
    );
  if (!p.hasSolidSurface || category === 'gas_giant')
    return assessment(
      'seconds',
      p.surfaceTempK > 900 ? 1.2 : 12,
      '持续下沉',
      'No landing deck',
      has('glass_rain')
        ? '侧风先把玻璃滴打进面罩，往下是越来越热的高压气体。'
        : '云顶没有地面。坠落途中，压力与温度一起升高。',
      has('glass_rain')
        ? 'Sideways glass hits the visor before the plunge into hot, compressed gas.'
        : 'There is no floor at cloud level. Pressure and temperature rise together on the way down.',
    );
  if (
    real === 1 &&
    p.surfaceTempK >= 275 &&
    p.surfaceTempK < 306 &&
    atm > 0.8 &&
    atm < 1.3 &&
    p.radiationSvPerHr < 0.001
  )
    return assessment(
      'paradise',
      80 * 31557600,
      '地球标准生活',
      'Earth-normal life',
      '1.00 atm 氮氧大气（O₂ 20.95%），液态水充足——大约可以正常生活八十年。留心周一早晨。',
      '1.00 atm N₂/O₂ sky (20.95% O₂) with abundant water—about eighty ordinary years. Watch out for Monday mornings.',
    );
  if (real === 15 && p.surfaceTempK < 180)
    return assessment(
      'minutes',
      110,
      '木卫二冰面真空',
      'Europa surface vacuum',
      '盐水海在厚冰下面。你带了冰钻，却没带能呼吸的天空。',
      'Brine lies under the ice. You brought the drill and forgot the breathable sky.',
    );
  if (real === 16 && p.surfaceTempK < 140 && atm > 0.5)
    return assessment(
      'minutes',
      150,
      '甲烷雨与缺氧',
      'Methane weather and hypoxia',
      '这件甲烷雨衣挡得住雨；1.45 atm 氮-甲烷冷空气既不供氧，也不保暖。',
      'The methane raincoat keeps the rain off. The 1.45 atm N₂–CH₄ sky supplies neither oxygen nor heat.',
    );

  // 3. Immediate lethal thermal / crushing / radiation hazards
  if (p.surfaceTempK >= 850 && ocean && ocean.composition[0]?.formula !== 'SiO₂')
    return assessment('seconds', 0.4, '高温热辐射', 'Radiant heat',
      '表层热辐射在接触地面前就会破坏防护。', 'Radiant heat overwhelms protection before contact.');
  if (p.surfaceTempK >= 850 || (has('magma_lock') && p.surfaceTempK > 650))
    return assessment(
      'seconds',
      0.4,
      '熔岩辐射',
      'Radiant furnace',
      '鞋底还没碰到熔岩，辐射热就结束了着陆。',
      'Radiant heat ends the landing before your boots touch lava.',
    );

  const scPct = gasPercent(atmo, 'scH₂O') + gasPercent(atmo, 'scCO₂');
  if (atm >= 70 || scPct > 5)
    return assessment(
      'seconds',
      clamp(140 / Math.max(70, atm), 0.6, 2.5),
      scPct > 5 ? '超临界高压压溃' : '高压压溃',
      scPct > 5 ? 'Supercritical barotrauma' : 'High-pressure barotrauma',
      `地表大气压高达 ${formatAtm(atm)}，外部高压足以压垮呼吸系统与护甲，连呼救信号都传不出去。`,
      `Surface pressure reaches ${formatAtm(atm)}. The pressure can crush lungs and suit within seconds.`,
    );

  if (p.surfaceGravityG > 12 || atm > 22)
    return assessment(
      'seconds',
      clamp(60 / Math.max(atm, p.surfaceGravityG * 2), 1.5, 6),
      atm > 22 ? '超高压压溃' : '超高重力过载',
      atm > 22 ? 'Extreme atmospheric crush' : 'Mechanical overload',
      atm > 22
        ? `${formatAtm(atm)} 的极端气压相当于深海数百米水压，胸廓瞬间无法扩张。`
        : `${p.surfaceGravityG.toFixed(1)}g 的重力让胸廓无法正常扩张。仪器完成读数时，你已无法读它。`,
      atm > 22
        ? `${formatAtm(atm)} crushes your chest like abyssal ocean depths before your first breath.`
        : `${p.surfaceGravityG.toFixed(1)}g gravity prevents your chest from expanding. The instrument finishes its reading without you.`,
    );

  if (p.radiationSvPerHr > 10 && 36000 / p.radiationSvPerHr < 120)
    return assessment(
      'minutes',
      clamp(36000 / p.radiationSvPerHr, 1, 120),
      '急性辐照',
      'Acute irradiation',
      '剂量计很快就会积到致命剂量。这是达到致命暴露的时间。',
      'The dosimeter races to a lethal exposure. The clock measures time to that dose.',
    );

  if (has('rogue_dark') && p.surfaceTempK < 150)
    return assessment(
      'minutes',
      95,
      '无主长夜',
      'Sunless cold',
      '没有近邻太阳升起。你离温暖最近的一刻，是刚刚离开飞船的时候。',
      'No nearby sun will rise. Your last warm moment was the step out of the ship.',
    );

  // 4. Vacuum / Armstrong limit (below 0.06 atm body fluids boil at 37°C)
  if (!hasAtmo || atm < 0.06)
    return assessment(
      'minutes',
      atm < 0.005 ? 90 : 105,
      '真空与低压缺氧',
      'Hypobaric hypoxia',
      `气压仅 ${atm < 0.0005 ? '近真空' : formatAtm(atm)}，低于阿姆斯特朗极限——十余秒即失去意识，但头顶星空无比澄澈。`,
      `At ${atm < 0.0005 ? 'near-vacuum' : formatAtm(atm)} (below the Armstrong limit), useful consciousness lasts ~15 seconds. The sky overhead is crystal clear.`,
    );

  // 5. Severe immediate thermal exposure (cryogenic or oven > 480 K, kills in <= 2 min)
  if (p.surfaceTempK < 175) {
    const primary = atmo?.composition.reduce<ChemicalComponent | undefined>((largest, gas) => !largest || gas.percent > largest.percent ? gas : largest, undefined);
    const sky = primary ? tx('以' + primary.name.zh + '为主的大气', primary.name.en.toLowerCase() + '-dominated air') : tx('当地大气', 'the local atmosphere');
    return assessment(
      'minutes',
      clamp(75 + (p.surfaceTempK / 175) * 65, 65, 145),
      '极寒暴露',
      'Cryogenic exposure',
      `${Math.round(p.surfaceTempK - 273.15)}°C，${sky.zh}（${formatAtm(atm)}）会迅速造成冻伤和失温。`,
      `At ${Math.round(p.surfaceTempK - 273.15)}°C in ${formatAtm(atm)} of ${sky.en}, severe cold drives rapid frostbite and heat loss.`,
    );
  }

  if (p.surfaceTempK > 480)
    return assessment(
      'minutes',
      clamp(18000 / (p.surfaceTempK - 320), 8, 115),
      '致命热负荷',
      'Heat stress',
      `地表温度 ${Math.round(p.surfaceTempK - 273.15)}°C（气压 ${formatAtm(atm)}），散热追不上吸热，阴影也救不了体温。`,
      `At ${Math.round(p.surfaceTempK - 273.15)}°C (${formatAtm(atm)}), heat arrives faster than your body can shed it even in the shade.`,
    );

  // 6. Real Atmospheric Chemistry & Partial Pressure Physics (checked BEFORE slower heat/radiation!)
  if (atmo) {
    const o2Pct = gasPercent(atmo, 'O₂');
    const co2Pct = gasPercent(atmo, 'CO₂');
    const nh3Pct = gasPercent(atmo, 'NH₃');
    const so2Pct = gasPercent(atmo, 'SO₂');
    const ch4Pct = gasPercent(atmo, 'CH₄');
    const pO2 = atm * (o2Pct / 100);
    const pCO2 = atm * (co2Pct / 100);

    // 6a. Corrosive / acutely toxic gases (Ammonia / Sulfur Dioxide)
    if (nh3Pct >= 0.8 || so2Pct >= 0.15) {
      const toxin = nh3Pct >= so2Pct ? `NH₃ ${nh3Pct.toFixed(1)}%` : `SO₂ ${so2Pct.toFixed(1)}%`;
      const secs = clamp(95 - (nh3Pct * 3 + so2Pct * 15), 25, 90);
      return assessment(
        secs < 60 ? 'seconds' : 'minutes',
        secs,
        '剧毒腐蚀大气',
        'Toxic corrosive atmosphere',
        `大气含 ${toxin}（气压 ${formatAtm(atm)}），吸入瞬间灼伤呼吸道与角膜，裸露暴露撑不过两分钟。`,
        `The ${formatAtm(atm)} air carries ${toxin}, scorching airways and eyes on the very first breath.`,
      );
    }

    // 6b. Acute CO2 hypercapnia (> 0.08 atm pCO2 or >= 8% CO2)
    if (pCO2 >= 0.08 || co2Pct >= 8) {
      const secs = clamp(210 - pCO2 * 95 - co2Pct * 1.1, 45, 190);
      return assessment(
        secs < 60 ? 'seconds' : 'minutes',
        secs,
        '二氧化碳急性中毒',
        'Acute CO₂ hypercapnia',
        `气压 ${formatAtm(atm)} 中 CO₂ 高达 ${co2Pct.toFixed(1)}%（分压 ${pCO2.toFixed(2)} atm），迅速引发高碳酸血症与窒息。`,
        `CO₂ makes up ${co2Pct.toFixed(1)}% of the ${formatAtm(atm)} sky (pCO₂ ${pCO2.toFixed(2)} atm), causing rapid hypercapnia and suffocation.`,
      );
    }

    // 6c. Hypoxic / Anoxic sky (pO2 < 0.10 atm — cannot sustain human consciousness!)
    if (pO2 < 0.10) {
      const dom = atmo.composition[0]?.formula ?? 'N₂';
      const secs = clamp(115 + pO2 * 600, 95, 195);
      return assessment(
        'minutes',
        secs,
        '无氧窒息大气',
        'Anoxic suffocation',
        o2Pct < 0.5
          ? `虽然气压为 ${formatAtm(atm)}、温度尚可，但空气以 ${dom} 为主（几乎不含氧气），约 20 秒便会缺氧昏迷。`
          : `大气压 ${formatAtm(atm)} 中氧分压仅 ${pO2.toFixed(3)} atm（O₂ ${o2Pct.toFixed(1)}%），不足以维持大脑供氧。`,
        o2Pct < 0.5
          ? `Despite ${formatAtm(atm)} pressure, the ${dom}-dominated sky lacks free oxygen—loss of consciousness occurs in ~20 seconds.`
          : `Oxygen partial pressure is only ${pO2.toFixed(3)} atm (${o2Pct.toFixed(1)}% O₂ at ${formatAtm(atm)}), well below human survival limits.`,
      );
    }

    // 6d. Slower acute radiation (10..300 Sv/hr) or moderate heat stress (355..480 K) now that sky has O2
    if (p.radiationSvPerHr > 10)
      return assessment(
        'minutes',
        clamp(36000 / p.radiationSvPerHr, 120, 1800),
        '急性辐照',
        'Acute irradiation',
        '剂量计很快就会积到致命剂量。这是达到致命暴露的时间。',
        'The dosimeter races to a lethal exposure. The clock measures time to that dose.',
      );

    if (p.surfaceTempK > 355)
      return assessment(
        'minutes',
        clamp(18000 / (p.surfaceTempK - 320), 110, 480),
        '致命热负荷',
        'Heat stress',
        `地表温度 ${Math.round(p.surfaceTempK - 273.15)}°C（气压 ${formatAtm(atm)}），散热追不上吸热，阴影也救不了体温。`,
        `At ${Math.round(p.surfaceTempK - 273.15)}°C (${formatAtm(atm)}), heat arrives faster than your body can shed it even in the shade.`,
      );

    // 6e. High-pressure hyperoxia / nitrogen narcosis (atm > 4.5 or pO2 > 1.35 atm)
    if (atm > 4.5 || pO2 > 1.35) {
      const mins = clamp(95 / Math.max(pO2, atm * 0.25), 4, 75);
      return assessment(
        'minutes',
        mins * 60,
        pO2 > 1.35 ? '高压氧中毒' : '高压氮麻醉',
        pO2 > 1.35 ? 'Hyperoxic toxicity' : 'High-pressure narcosis',
        `地表气压达 ${formatAtm(atm)}（氧分压 ${pO2.toFixed(2)} atm），中枢神经很快出现氧中毒痉挛与深潜氮麻醉。`,
        `At ${formatAtm(atm)} (pO₂ ${pO2.toFixed(2)} atm), central nervous oxygen toxicity and nitrogen narcosis set in quickly.`,
      );
    }

    // 6e. Breathable Oxygenated Atmosphere! Now check gravity, radiation, temp & water!
    if (p.surfaceGravityG > 2.3)
      return assessment(
        'hours_days',
        7200 / p.surfaceGravityG,
        '高重力循环衰竭',
        'High-gravity circulatory strain',
        `空气勉强可呼吸（${formatAtm(atm)} · O₂ ${o2Pct.toFixed(1)}%），但 ${p.surfaceGravityG.toFixed(2)}g 重力让心脏很快负荷衰竭。`,
        `The ${formatAtm(atm)} air is breathable (${o2Pct.toFixed(1)}% O₂), but ${p.surfaceGravityG.toFixed(2)}g gravity overwhelms your heart.`,
      );

    if (p.radiationSvPerHr > 0.05)
      return assessment(
        'hours_days',
        (3600 * 6) / p.radiationSvPerHr,
        '累积辐射',
        'Accumulated dose',
        `大气（${formatAtm(atm)} · O₂ ${o2Pct.toFixed(1)}%）虽可呼吸，但地表辐射将逐步累积至致命剂量。`,
        `The ${formatAtm(atm)} sky (${o2Pct.toFixed(1)}% O₂) is breathable, yet surface radiation steadily tallies a lethal dose.`,
      );

    // Mild hypoxia at high-altitude equivalent (0.10 <= pO2 < 0.145)
    if (pO2 < 0.145 || atm < 0.55) {
      return assessment(
        'hours_days',
        clamp(6 * 3600 + (pO2 - 0.10) * 6e5, 4 * 3600, 48 * 3600),
        '高原式低氧环境',
        'High-altitude hypoxia',
        `气压 ${formatAtm(atm)}、氧分压 ${pO2.toFixed(2)} atm（O₂ ${o2Pct.toFixed(1)}%）堪比珠峰大本营之上，不补氧很快陷入高原肺水肿。`,
        `At ${formatAtm(atm)} (pO₂ ${pO2.toFixed(2)} atm), the thin oxygenated air mimics extreme Everest altitudes—pulmonary edema develops within hours.`,
      );
    }

    // Cold breathable world (175..255 K)
    if (p.surfaceTempK < 255) {
      const hrs = clamp(0.8 + ((p.surfaceTempK - 175) / 80) * 9, 0.8, 10);
      return assessment(
        'hours_days',
        hrs * 3600,
        '可呼吸极寒荒野',
        'Breathable sub-zero cold',
        `空气可呼吸（${formatAtm(atm)} · O₂ ${o2Pct.toFixed(1)}%），但 ${Math.round(p.surfaceTempK - 273.15)}°C 的严寒会在数小时内引发严重失温。`,
        `The ${formatAtm(atm)} sky (${o2Pct.toFixed(1)}% O₂) is breathable, but ${Math.round(p.surfaceTempK - 273.15)}°C exposure causes lethal hypothermia within hours.`,
      );
    }

    // Breathable & mild temperature (255..355 K)! Check water & exact comfort band!
    const hasDrinkableWater =
      ocean?.hasOcean && !ocean.isSubsurface && ocean.composition[0]?.formula === 'H₂O';
    const isComfortTemp = p.surfaceTempK >= 268 && p.surfaceTempK <= 314;
    const isComfortPressure = atm >= 0.68 && atm <= 2.2 && pO2 >= 0.16 && pO2 <= 0.45;
    const isComfortGrav = p.surfaceGravityG <= 1.55;

    if (isComfortTemp && isComfortPressure && isComfortGrav && hasDrinkableWater && ch4Pct < 2) {
      const years = clamp(68 - Math.abs(p.surfaceTempK - 288) * 0.9 - Math.abs(p.surfaceGravityG - 1) * 18, 22, 74);
      return assessment(
        'paradise',
        years * 31557600,
        '可裸呼吸宜居家园',
        'Breathable shirtsleeve world',
        `${formatAtm(atm)} 含氧大气（O₂ ${o2Pct.toFixed(1)}%）、地表 ${Math.round(p.surfaceTempK - 273.15)}°C、${p.surfaceGravityG.toFixed(2)}g 重力且拥有液态水海——可以直接摘下头盔深呼吸，开启长达数十年的新生活！`,
        `${formatAtm(atm)} oxygenated air (${o2Pct.toFixed(1)}% O₂), ${Math.round(p.surfaceTempK - 273.15)}°C, ${p.surfaceGravityG.toFixed(2)}g, and liquid water—you can take your helmet off and live here for decades.`,
      );
    }

    if (!hasDrinkableWater) {
      return assessment(
        'habitable_harsh',
        4 * 86400,
        '可呼吸但缺淡水的荒漠',
        'Breathable arid world',
        `${formatAtm(atm)} 空气可直接呼吸（O₂ ${o2Pct.toFixed(1)}%），但地表缺乏可利用液态水，徒手求生受限于脱水周期。`,
        `The ${formatAtm(atm)} air is breathable (${o2Pct.toFixed(1)}% O₂), but without surface liquid water dehydration sets a four-day ceiling.`,
      );
    }

    const days = clamp(18 - Math.abs(p.surfaceTempK - 288) * 0.25 - Math.abs(p.surfaceGravityG - 1) * 5, 3, 21);
    return assessment(
      'habitable_harsh',
      days * 86400,
      '可呼吸的严酷宜居地',
      'Breathable frontier world',
      `${formatAtm(atm)} 含氧大气（O₂ ${o2Pct.toFixed(1)}%）允许短时裸呼吸，但受限于温度（${Math.round(p.surfaceTempK - 273.15)}°C）或重力（${p.surfaceGravityG.toFixed(2)}g），需要营地庇护。`,
      `Breathable ${formatAtm(atm)} air (${o2Pct.toFixed(1)}% O₂) supports outdoor survival, though ${Math.round(p.surfaceTempK - 273.15)}°C weather and ${p.surfaceGravityG.toFixed(2)}g gravity demand shelter.`,
    );
  }

  // 7. Fallback path when calculateSurvival is invoked directly without atmosphereDetail (unit tests / raw physics)
  if (p.radiationSvPerHr > 10)
    return assessment(
      'minutes',
      clamp(36000 / p.radiationSvPerHr, 1, 1800),
      '急性辐照',
      'Acute irradiation',
      '剂量计很快就会积到致命剂量。这是达到致命暴露的时间。',
      'The dosimeter races to a lethal exposure. The clock measures time to that dose.',
    );
  if (p.surfaceTempK > 355)
    return assessment(
      'minutes',
      clamp(18000 / (p.surfaceTempK - 320), 8, 480),
      '致命热负荷',
      'Heat stress',
      '散热追不上吸热，阴影也救不了体温。',
      'Heat arrives faster than it can leave. Even the shade cannot balance the budget.',
    );
  if (p.surfaceGravityG > 2.3)
    return assessment(
      'hours_days',
      7200 / p.surfaceGravityG,
      '高重力循环衰竭',
      'High-gravity circulatory strain',
      '落地后还能呼吸；起身时，心脏先投了反对票。',
      'You can breathe lying down. When you try to stand, your heart votes against it.',
    );
  if (p.radiationSvPerHr > 0.05)
    return assessment(
      'hours_days',
      (3600 * 6) / p.radiationSvPerHr,
      '累积辐射',
      'Accumulated dose',
      '风景值得一看，只够看一次。剂量计记录的是累积暴露。',
      'A view worth seeing once. The dosimeter keeps a cumulative bill.',
    );
  if (p.surfaceTempK < 255 || atm < 0.45 || atm > 3)
    return assessment(
      'minutes',
      200,
      '低温或呼吸危机',
      'Exposure and hypoxia',
      '没有合适的呼吸气体，远征在第一站结束。',
      'Without a suitable breathing mixture, the expedition ends at the first stop.',
    );
  if (p.esi > 0.78 && p.surfaceTempK < 316 && p.surfaceGravityG < 1.65)
    return assessment(
      'habitable_harsh',
      7 * 86400,
      '有条件的营地',
      'Conditional campsite',
      '若带氧气并能补水，可按周扎营。空气成分仍需取样。',
      'With oxygen and water a camp could last weeks. Sample the air before taking the helmet off.',
    );
  return assessment(
    'hours_days',
    6 * 3600,
    '野外暴露',
    'Field exposure',
    '有呼吸装备可熬过数小时；下一班接驳最好准点。',
    'Breathing gear buys hours. The next shuttle had better be on time.',
  );
}
