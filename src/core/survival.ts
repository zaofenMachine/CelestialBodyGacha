import type {
  AnomalyTag,
  BiosphereProfile,
  CelestialCategory,
  CelestialSubtypeId,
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

/** Representative unaided exposure, or the terminal plunge for an object without a landing site. */
export function calculateSurvival(
  p: PhysicsData,
  category: CelestialCategory,
  subtype: CelestialSubtypeId,
  anomalies: readonly AnomalyTag[] = [],
  isReal = false,
  realCatalogId?: number,
  biosphere?: BiosphereProfile,
): SurvivalAssessment {
  const base = calculateBaseSurvival(p, category, subtype, anomalies, isReal, realCatalogId);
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
    return {
      ...base,
      verdict: tx(
        '没有海平面也没有天空——在数百倍大气压的虹彩超临界流体中，你的舱体瞬间被压缩成一粒发光结晶，周围正有跨相态巨兽优雅游过。',
        'With no boundary between sea and sky, the iridescent supercritical fluid crushes your suit into a glowing crystal while trans-critical leviathans glide past.',
      ),
    };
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
            : ' 在这片异星生态里，你是全星球唯一不适应当地溶剂的生物。'),
        base.verdict.en +
          (biosphere.solvent === 'gas_cloud_deck'
            ? ' On the way down, a kilometer-wide buoyant cloud leviathan drifts serenely past your visor.'
            : ' In this thriving alien ecosystem, you are the only organism allergic to the local solvent.'),
      ),
    };
  }
  return base;
}

function calculateBaseSurvival(
  p: PhysicsData,
  category: CelestialCategory,
  subtype: CelestialSubtypeId,
  anomalies: readonly AnomalyTag[] = [],
  isReal = false,
  realCatalogId?: number,
): SurvivalAssessment {
  const real = isReal ? realCatalogId : undefined;
  const has = (id: string) => anomalies.some((a) => a.id === id);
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
  if (real === 36 && p.atmosphereAtm > 50 && p.surfaceTempK > 500)
    return assessment(
      'seconds',
      2,
      '金星压力锅',
      'Venusian pressure cooker',
      '穿过硫酸云后是炽热的高压二氧化碳。锅盖早已盖好。',
      'Below the sulfuric-acid clouds lies scorching, high-pressure carbon dioxide. The lid is already on.',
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
  if (p.surfaceTempK >= 850 || (has('magma_lock') && p.surfaceTempK > 650))
    return assessment(
      'seconds',
      0.4,
      '熔岩辐射',
      'Radiant furnace',
      '鞋底还没碰到熔岩，辐射热就结束了着陆。',
      'Radiant heat ends the landing before your boots touch lava.',
    );
  if (p.surfaceGravityG > 12 || p.atmosphereAtm > 30)
    return assessment(
      'seconds',
      3,
      '负荷过载',
      'Mechanical overload',
      '胸廓无法正常扩张。仪器完成读数时，你已无法读它。',
      'Your chest can no longer expand normally. The instrument finishes its reading without you.',
    );
  if (p.radiationSvPerHr > 10)
    return assessment(
      'minutes',
      clamp(36000 / p.radiationSvPerHr, 1, 1800),
      '急性辐照',
      'Acute irradiation',
      '剂量计很快就会积到致命剂量。这是达到致命暴露的时间。',
      'The dosimeter races to a lethal exposure. The clock measures time to that dose.',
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
  if (real === 16 && p.surfaceTempK < 140 && p.atmosphereAtm > 0.5)
    return assessment(
      'minutes',
      150,
      '甲烷雨与缺氧',
      'Methane weather and hypoxia',
      '这件甲烷雨衣挡得住雨；它既不供氧，也不保暖。',
      'The methane raincoat keeps the rain off. It supplies neither oxygen nor heat.',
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
  if (p.atmosphereAtm < 0.06)
    return assessment(
      'minutes',
      100,
      '低压缺氧',
      'Hypobaric hypoxia',
      '十余秒后便难以保持清醒。上方的星空倒是极其清楚。',
      'Useful consciousness lasts seconds. The view overhead is exceptionally clear.',
    );
  if (p.surfaceTempK < 175)
    return assessment(
      'minutes',
      130,
      '低温和窒息',
      'Cryogenic exposure',
      '身体失热，吸入的气体也不适于呼吸。这里的冰可以充当岩石。',
      'You lose heat while breathing the wrong gases. The local ice serves as bedrock.',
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
  if (
    real === 1 &&
    p.surfaceTempK >= 275 &&
    p.surfaceTempK < 306 &&
    p.atmosphereAtm > 0.8 &&
    p.atmosphereAtm < 1.3 &&
    p.radiationSvPerHr < 0.001
  )
    return assessment(
      'paradise',
      80 * 31557600,
      '地球标准生活',
      'Earth-normal life',
      '大约可以正常生活八十年。留心周一早晨。',
      'About eighty ordinary years. Watch out for Monday mornings.',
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
  if (p.surfaceTempK < 255 || p.atmosphereAtm < 0.45 || p.atmosphereAtm > 3)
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
