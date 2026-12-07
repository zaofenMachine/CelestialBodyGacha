import { describe, expect, it, vi } from 'vitest';
import {
  DIMENSION_KEYS,
  RARITY_ORDER,
  type CelestialBody,
  type CelestialSubtypeId,
  type PackDefinition,
} from '../../types/celestial';
import { CATEGORY_SUBTYPES, SUBTYPES, SUBTYPE_MAP } from '../../data/taxonomy';
import {
  CIVILIZATION_SPARKS,
  PHYSICAL_ANOMALIES,
  TROPHY_DEFINITIONS,
  chemicallyPlausible,
} from '../../data/anomalies';
import { REAL_CATALOG, REAL_CATALOG_MAP } from '../../data/realCatalog';
import { FICTIONAL_CATALOG, FICTIONAL_CATALOG_MAP } from '../../data/fictionalCatalog';
import { createRng, hashStringToSeed64, randInt, splitMix64 } from '../prng';
import { crc16Ccitt, decodeShareCode, encodeShareCode, type BodyIdentity } from '../shareCode';
import { computeCelestialScore, rankToScore, scoreToRarity } from '../scoring';
import { calculateSurvival } from '../survival';
import { effectiveSolvent } from '../biosphere';
import { supportsSurfaceLiquid } from '../surfacePhase';
import { generateCompanionSystem, generateOrbitalDetail } from '../planetaryData';
import {
  blackbodyRgb,
  generateBodyForTargetRarity,
  generateBodyFromIdentity,
  generateNamingPackBody,
  previewBodyAtEvolutionProgress,
} from '../generator';
import {
  getCurrentMarketSlot,
  getLevelProbabilities,
  getLevelWeights,
  getXpForRarity,
  getXpRequiredForLevel,
  INITIAL_PITY,
  PACK_CATALOG,
  PITY_LIMITS,
  rollPack,
  rollWeightedRarity,
} from '../gacha';

const packs = Object.values(PACK_CATALOG);
const procedural = (seedHi: number, seedLo: number, timeSliceIndex: number): BodyIdentity => ({
  isReal: false,
  seedHi,
  seedLo,
  timeSliceIndex,
});
const real = (id: number, i = 0) =>
  generateBodyFromIdentity({ isReal: true, realCatalogId: id, seedHi: 0, seedLo: id, timeSliceIndex: i });
const fictional = (id: number, i = 0) =>
  generateBodyFromIdentity({ isReal: false, isFictional: true, fictionalCatalogId: id, seedHi: 0, seedLo: id, timeSliceIndex: i });
const rebuild = (body: CelestialBody) => {
  const decoded = decodeShareCode(encodeShareCode(body));
  if (!decoded.ok) throw new Error(decoded.error);
  return generateBodyFromIdentity(decoded.data);
};
function digestText(serialized: string) {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(serialized))
    hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash.toString(16);
}
const digest = (body: CelestialBody) => digestText(JSON.stringify(body));
function finiteTree(value: unknown): boolean {
  if (typeof value === 'number') return Number.isFinite(value);
  if (value && typeof value === 'object') return Object.values(value).every(finiteTree);
  return typeof value !== 'function';
}
function verifyCatalogText(value: unknown, path: string): void {
  if (typeof value === 'string') {
    expect(value, path).not.toMatch(/(?:https?:\/\/|^\s*\/\/|^\s*(?:data|blob|file):)/i);
  } else if (value && typeof value === 'object') {
    if ('zh' in value || 'en' in value) {
      const pair = value as Partial<Record<'zh' | 'en', string>>;
      for (const lang of ['zh', 'en'] as const) expect(pair[lang]?.trim(), path + '.' + lang).toBeTruthy();
    }
    for (const [key, child] of Object.entries(value)) verifyCatalogText(child, path + '.' + key);
  }
}
function verifyGroup(pack: PackDefinition, b: CelestialBody) {
  if (pack.allowedCategories) expect(pack.allowedCategories).toContain(b.category);
  if (pack.allowedSubtypes) expect(pack.allowedSubtypes).toContain(b.subtype);
  if (pack.solarSystemOnly && b.isReal) expect(REAL_CATALOG_MAP.get(b.realCatalogId!)?.isSolarSystem).toBe(true);
  if (pack.id === 'market_local_group') expect(b.physics.distanceLy).toBeLessThanOrEqual(1e7);
}
const supported = (pack: PackDefinition) => RARITY_ORDER.slice(RARITY_ORDER.indexOf(pack.minRarity ?? 'N'));

describe('deterministic identity', () => {
  it('matches the published SplitMix64 zero-stream vectors', () => {
    const next = splitMix64(0n);
    expect([next(), next(), next()]).toEqual([0xe220a8397b1dcdafn, 0x6e789e6aa1b965f4n, 0x06c45d188009454fn]);
  });
  it('uses both words and the salt in the fast stream', () => {
    const stream = (a: number, b: number, s: number) => {
      const rng = createRng(a, b, s);
      return Array.from({ length: 8 }, rng);
    };
    expect(stream(4, 8, 15)).toEqual(stream(4, 8, 15));
    for (const [a, b, s] of [
      [5, 8, 15],
      [4, 9, 15],
      [4, 8, 16],
    ])
      expect(stream(a, b, s)).not.toEqual(stream(4, 8, 15));
    expect(stream(0, 0, 0).every((x) => x >= 0 && x < 1)).toBe(true);
  });
  it.each([
    [0xfedcba98, 0x76543210, 8, 'FEDCBA9876543210', 'b9fe7053'],
    [0, 0, 0, '0000000000000000', 'e335b1e3'],
  ] as const)('reproduces the same UTF-8 card bytes for %s/%s/%s', (hi, lo, i, hex, checksum) => {
    const a = generateBodyFromIdentity(procedural(hi, lo, i));
    generateNamingPackBody('另一次无关观测');
    const b = generateBodyFromIdentity(procedural(hi, lo, i));
    expect(b).toStrictEqual(a);
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(b.idHex).toBe(hex);
    expect(digest(b)).toBe(checksum);
  });
  it('changes the observed epoch while preserving the object identity and name', () => {
    const a = generateBodyFromIdentity(procedural(9, 827, 3)),
      b = generateBodyFromIdentity(procedural(9, 827, 12));
    expect(a.idHex).toBe(b.idHex);
    expect(a.name).toEqual(b.name);
    expect(a.designation).toBe(b.designation);
    expect(a.designation).toMatch(/^RSC? \d{4}-\d{3,4}-\d-\d+-\d+/);
    expect(a.name.zh).toBe(a.name.en);
    expect(a.name.en).toMatch(/[A-Za-z0-9]/);
    expect(a.uid).not.toBe(b.uid);
    expect(a.physics.surfaceTempK).not.toBe(b.physics.surfaceTempK);
    expect(a.timeSlice.narrative).not.toEqual(b.timeSlice.narrative);
  });
  it('preserves the complete private UTF-8 hash in a shareable personal observation', () => {
    const input = '星河 🌌 / 1999-08-14 / Élodie';
    const seed = hashStringToSeed64(input),
      a = generateNamingPackBody(input);
    expect(a).toStrictEqual(generateNamingPackBody(input));
    expect(a.idHex).toBe(seed.idHex);
    expect(rebuild(a)).toStrictEqual(a);
    expect(hashStringToSeed64(input.normalize('NFD'))).toEqual(seed);
    expect(hashStringToSeed64(input + '!').idHex).not.toBe(seed.idHex);
    expect(new Set(Array.from({ length: 512 }, (_, i) => hashStringToSeed64('观测' + i).idHex)).size).toBe(512);
  });
});

describe('v1 wire format', () => {
  const fixtures: [BodyIdentity, string][] = [
    [procedural(0x81234567, 0xfedcba98, 15), '21093-8NKZX-Q5TK3-R0000-0163G'],
    [{ isReal: true, realCatalogId: 1, seedHi: 0, seedLo: 1, timeSliceIndex: 0 }, '30000-00000-00004-00000-0084K'],
    [procedural(0xffffffff, 0xffffffff, 15), '21ZZZ-ZZZZZ-ZZZZZ-R0000-01H0M'],
    [{ ...procedural(0, 1, 0), isFictional: true, fictionalCatalogId: 1 }, '2G000-00000-00004-00000-01VJJ'],
    [{ ...procedural(0xfaaaaaaa, 20, 12), isFictional: true, fictionalCatalogId: 20 }, '2HYNA-NAN00-0002K-00000-00QD1'],
  ];
  it('matches CCITT-FALSE and independently encoded big-endian Python fixtures', () => {
    expect(crc16Ccitt(new TextEncoder().encode('123456789'))).toBe(0x29b1);
    for (const [identity, code] of fixtures) {
      expect(encodeShareCode(identity)).toBe(code);
      expect(decodeShareCode(code)).toEqual({ ok: true, data: identity });
    }
  });
  it('accepts lowercase, ungrouped text and both Crockford aliases for one', () => {
    for (const alias of ['i', 'l']) {
      const compact = fixtures[0][1].replace(/-/g, '').toLowerCase().replace(/0/g, 'o').replace(/1/g, alias);
      expect(decodeShareCode(compact)).toEqual({ ok: true, data: fixtures[0][0] });
    }
  });
  it('detects every single-symbol substitution including version and checksum positions', () => {
    const alphabet = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
    for (const [, grouped] of fixtures.slice(0, 2)) {
      const wire = grouped.replace(/-/g, '');
      for (let i = 0; i < wire.length; i++)
        for (const c of alphabet)
          if (wire[i] !== c) {
            const changed = wire.slice(0, i) + c + wire.slice(i + 1);
            expect(decodeShareCode(changed)).toEqual({ ok: false, error: 'checksum' });
          }
    }
  });
  it('distinguishes checksum-valid unknown versions, malformed text and invalid integers', () => {
    expect(decodeShareCode('40000-00000-00000-00000-00N6F')).toEqual({ ok: false, error: 'version' });
    for (const code of ['', fixtures[0][1] + 'U', fixtures[0][1].replace('3', 'U'), '--' + fixtures[0][1]])
      expect(decodeShareCode(code)).toEqual({ ok: false, error: 'format' });
    for (const id of [procedural(-1, 3, 2), procedural(3, 4, 16), procedural(1, 1.25, 0)])
      expect(() => encodeShareCode(id)).toThrow(RangeError);
  });
  it('preserves a real salt and uses the catalog ID for the low word', () => {
    const id = { isReal: true, realCatalogId: 34, seedHi: 0xfaaaaaaa, seedLo: 0, timeSliceIndex: 12 };
    const b = generateBodyFromIdentity(id);
    expect(b.seedLo).toBe(34);
    expect(rebuild(b)).toStrictEqual(b);
    expect(() => generateBodyFromIdentity({ ...id, realCatalogId: 0xffffffff })).toThrow(/catalog/i);
  });
  it('reserves bits 100–102 and separates the three identity namespaces', () => {
    // Independent CRC-valid vectors for both flags, empty catalog IDs, and reserved bits.
    for (const code of [
      '3G000-00000-00004-00000-0159K', '2G000-00000-00000-00000-01TG8', '30000-00000-00000-00000-00969',
      '2J000-00000-00004-00000-01Y76', '2M000-00000-00004-00000-01GST', '2R000-00000-00004-00000-01D42',
      '2G000-00000-00004-00000-03ZKK',
    ]) expect(decodeShareCode(code)).toEqual({ ok: false, error: 'format' });
    for (const id of [{ ...procedural(0, 1, 0), isReal: true, isFictional: true },
      { ...procedural(0, 1, 0), isFictional: true, fictionalCatalogId: 0 }]) {
      expect(() => encodeShareCode(id)).toThrow(RangeError);
      expect(() => generateBodyFromIdentity(id)).toThrow(RangeError);
    }
    const salted = { ...procedural(0xfaaaaaaa, 0, 12), isFictional: true, fictionalCatalogId: 20 };
    expect(encodeShareCode(salted)).toBe('2HYNA-NAN00-0002K-00000-00QD1');
    expect(generateBodyFromIdentity(salted)).toStrictEqual(rebuild(generateBodyFromIdentity(salted)));
    expect(() => fictional(0xffffffff)).toThrow(/fictional catalog/i);
    expect(encodeShareCode({ ...fixtures[0][0], isFictional: false })).toBe(fixtures[0][1]);
  });
});

describe('fictional multiverse catalog', () => {
  it('assigns permanent sequential IDs and supplies localized physics, ecology and paint for every world', () => {
    const starters = FICTIONAL_CATALOG.slice(0, 20);
    expect(FICTIONAL_CATALOG).toHaveLength(200);
    expect(FICTIONAL_CATALOG_MAP.size).toBe(200);
    expect(FICTIONAL_CATALOG.map(e => e.catalogId)).toEqual(Array.from({ length: 200 }, (_, i) => i + 1));
    for (const lang of ['zh', 'en'] as const)
      expect(new Set(FICTIONAL_CATALOG.map(e => e.name[lang])).size).toBe(200);
    expect(starters.map(e => e.name.en)).toEqual([
      'Arrakis (Dune)', 'Trisolaris', 'Gargantua', 'Pandora', "Miller's Planet", 'Trantor', 'Solaris', 'Planet 4546B',
      'The Wandering Earth', 'Holy Terra', 'Tatooine', 'Kamino', 'Mustafar', "Giant's Deep", 'Gallifrey', "Mann's Planet",
      'LV-426 (Acheron)', 'Hoth', 'Caladan', 'Reach',
    ]);
    expect(RARITY_ORDER.map(r => starters.filter(e => e.targetRarity === r).length)).toEqual([0, 0, 0, 16, 4]);
    expect(FICTIONAL_CATALOG.every(e => e.targetRarity === 'SSR' || e.targetRarity === 'UR')).toBe(true);
    for (const e of FICTIONAL_CATALOG) {
      expect(FICTIONAL_CATALOG_MAP.get(e.catalogId)).toBe(e);
      expect(e.category).toBe(SUBTYPE_MAP[e.subtype].category);
      expect(finiteTree(e)).toBe(true);
      for (const n of [e.massKg, e.radiusKm, e.surfaceTempK, e.luminositySolar]) expect(n).toBeGreaterThan(0);
      expect(e.ageGyr).toBeGreaterThanOrEqual(0);
      expect(e.totalLifespanGyr).toBeGreaterThanOrEqual(e.ageGyr);
      verifyCatalogText(e, String(e.catalogId));
      for (const key of ['surfaceTextureKey', 'nightTextureKey', 'auxTextureKey'] as const)
        expect(e.visualOverrides[key]).toBeUndefined();
      for (const t of [e.name, e.workTitle, e.mediumTag, e.lore, e.atmosphereDetail!.summary,
        e.oceanDetail!.summary, e.orbitalDetail!.hostSummary!, e.biosphere.ecologySummary])
        expect(t.zh.length > 0 && t.en.length > 0).toBe(true);
      expect(Object.keys(e.visualOverrides).length).toBeGreaterThan(3);
      expect(e.designation.trim()).not.toBe('');
      if (e.catalogId > 20) {
        expect(e.prominenceRank).toBeGreaterThanOrEqual(1);
        expect(e.companions).toBeDefined();
        expect(e.anomalies?.length).toBeGreaterThan(0);
      }
      for (const detail of [e.atmosphereDetail!, e.oceanDetail!])
        if (detail.composition.length) expect(detail.composition.reduce((sum, c) => sum + c.percent, 0)).toBeCloseTo(100);
    }
  });

  it.each([
    [1, 20, '852605ea'], [21, 120, 'c3bb9669'], [121, 158, 'd0312bc8'], [159, 200, 'b1688f7d'],
  ] as const)('preserves share codes and card fingerprints for IDs %i–%i across all epochs', (first, last, expected) => {
    const fingerprints: string[] = [];
    for (let id = first; id <= last; id++) {
      for (let epoch = 0; epoch < 16; epoch++) {
        const body = fictional(id, epoch);
        fingerprints.push(digestText(encodeShareCode(body) + JSON.stringify(body)));
      }
    }
    expect(digestText(fingerprints.join(','))).toBe(expected);
  });

  it('retains the individual fingerprints of the original SSR/UR worlds', () => {
    const cardFingerprints = FICTIONAL_CATALOG.slice(0, 10).map(({ catalogId }) =>
      digestText(Array.from({ length: 16 }, (_, epoch) => {
        const card = fictional(catalogId, epoch);
        return encodeShareCode(card) + JSON.stringify(card);
      }).join('')));
    expect(cardFingerprints).toEqual([
      '3f564663', 'ece3bbf0', '10149ffb', 'c53f54db', 'e1c4e0e5', '10c2e173', '32296127', '864d9477',
      'f772e9b0', 'cad8d516',
    ]);
  });

  it('resolves the new landmarks through the same generator used by collection and sharing', () => {
    const talos = fictional(21);
    expect(talos).toMatchObject({ name: { zh: '塔卫二' }, orbitalDetail: { kind: 'moon_orbit' },
      companions: { kind: 'satellite', parentName: { zh: '塔罗斯（气态巨星）', en: 'Talos (Gas Giant)' } } });
    expect(talos.atmosphereDetail.composition.map(c => c.formula)).toContain('O₂');
    expect(talos.anomalies.map(a => a.id)).toEqual(['originium_frontier', 'talos_erosion']);
    expect(fictional(23)).toMatchObject({ name: { en: 'Jarilo-VI' }, visual: { biomeStyle: 'ice', iceLevel: 0.96,
      iceLineaeStrength: 0.45, nightGlowMode: 'cities' }, biosphere: { archetypeName: { en: 'Belobog refuge' } } });
    expect(fictional(35)).toMatchObject({ visual: { dysonSwarmIntensity: 0.92 }, biosphere: { complexityLevel: 6, dysonCoverage: 0.92, kardashev: 2.25 } });
    expect(fictional(36)).toMatchObject({ name: { en: 'Asteroid B-612' }, category: 'small_body', physics: { radiusKm: 0.008 },
      anomalies: [{ description: { en: expect.stringContaining('Two are active and one extinct') } }] });
    expect(fictional(37)).toMatchObject({ name: { en: 'Old Namek' }, designation: '9045XY',
      companions: { note: { en: expect.stringContaining('three suns') } }, visual: { atmosphereColor: [56/255, 219/255, 112/255] } });
    for (const id of [38, 39]) expect(fictional(id).physics.surfaceGravityG).toBeCloseTo(10, 6);
    expect(fictional(41)).toMatchObject({ name: { zh: 'M78 光之国' }, anomalies: [{ id: 'plasma_spark' }],
      visual: { nightGlowMode: 'ecumenopolis', nightGlowColor: [52/255, 1, 138/255] } });
    expect(fictional(49)).toMatchObject({ name: { en: 'Viltrum' }, visual: { hasRings: true, ringStyle: 'dusty_debris' } });
    expect(fictional(59)).toMatchObject({ name: { zh: '04 号光环' }, physics: { radiusKm: 5000 }, visual: { specialShape: 'halo_ring' } });
    expect(fictional(62)).toMatchObject({ name: { en: 'Super Earth' }, visual: { hasRings: true, nightGlowMode: 'cities' } });
    expect(fictional(63)).toMatchObject({ name: { en: 'Malevelon Creek' }, visual: { nightGlowMode: 'biolum', nightGlowColor: [1, 46/255, 76/255] } });
    const aquilo = fictional(79);
    expect(aquilo).toMatchObject({ biosphere: { hasLife: false, solvent: 'liquid_ammonia' }, oceanDetail: { composition: [{ formula: 'NH₃' }, { formula: 'H₂O' }] } });
    expect(effectiveSolvent(aquilo.biosphere, 'liquid_methane')).toBe('liquid_ammonia');
    expect(fictional(93)).toMatchObject({ name: { zh: '初代死星' }, physics: { radiusKm: 60 }, visual: { specialShape: 'death_star', craterDepth: 0.92 } });
    expect(FICTIONAL_CATALOG.filter(e => e.visualOverrides.specialShape === 'death_star').map(e => e.catalogId)).toEqual([29, 46, 51, 84, 88, 93, 183, 196]);
    expect(FICTIONAL_CATALOG.filter(e => e.visualOverrides.specialShape === 'halo_ring').map(e => e.catalogId)).toEqual([59, 181]);
    for (const id of [29, 46, 84, 88, 183]) expect(fictional(id).visual.craterDepth).toBe(0);
    const erid = fictional(109);
    expect(erid).toMatchObject({ name: { zh: '波江星' }, biosphere: { complexityLevel: 5 }, physics: { atmosphereAtm: 29, rotationPeriodHours: 5.1 },
      atmosphereDetail: { pressureAtm: 29 }, orbitalDetail: { orbitalDistanceAu: 0.2, orbitalPeriodDisplay: { en: 'About 42 days' } } });
    expect(erid.atmosphereDetail.composition[0].formula).toBe('NH₃');
    expect(erid.physics.massEarth).toBeCloseTo(8.5, 6);
    expect(erid.physics.surfaceGravityG).toBeCloseTo(2.09, 2);
  });

  it.each(FICTIONAL_CATALOG)('$name.en resolves from its dimensions and share code at every epoch', entry => {
    for (let i = 0; i < 16; i++) {
      const b = fictional(entry.catalogId, i);
      expect(b).toMatchObject({
        uid: 'F-' + b.idHex + '-' + i, isFictional: true, isReal: false, fictionalCatalogId: entry.catalogId,
        fictionalWork: entry.workTitle, fictionalMedium: entry.mediumTag, lore: entry.lore, name: entry.name,
        category: entry.category, subtype: entry.subtype, biosphere: entry.biosphere, rarity: entry.targetRarity,
        anomalies: entry.anomalies ?? [], visual: entry.visualOverrides,
      });
      if (entry.atmosphereDetail) expect(b.atmosphereDetail).toEqual(entry.atmosphereDetail);
      if (entry.oceanDetail) expect(b.oceanDetail).toEqual(entry.oceanDetail);
      if (entry.orbitalDetail) expect(b.orbitalDetail).toMatchObject(entry.orbitalDetail);
      if (entry.companions) expect(b.companions).toEqual(entry.companions);
      const keys = DIMENSION_KEYS.filter(k => k !== 'longevity' || !entry.omitLongevityInScore);
      const rawRank = Math.exp(keys.reduce((sum, key) => sum + Math.log(b.dimensions[key].rank), 0) / keys.length);
      const rawScore = rankToScore(rawRank);
      // Both sides of the SSR floor use the same progression until the natural score wins.
      const guaranteed = 140 + 4.9 * rawScore / 140;
      if (rawScore >= guaranteed) {
        expect(b.combinedRank / rawRank).toBeCloseTo(1, 9);
        expect(scoreToRarity(rawScore)).toBe(entry.targetRarity);
      } else {
        expect(b.rarity).toBe('SSR');
        expect(b.score).toBeCloseTo(guaranteed, 8);
      }
      expect(scoreToRarity(b.score)).toBe(entry.targetRarity);
      expect(b.score).toBe(rankToScore(b.combinedRank));
      expect(finiteTree(b)).toBe(true);
      expect(rebuild(b)).toStrictEqual(b);
      expect(b.survival).toEqual(i === 0 && entry.survivalOverride ? entry.survivalOverride
        : calculateSurvival(b.physics, b.category, b.subtype, b.anomalies, false, undefined, b.biosphere, b.atmosphereDetail, b.oceanDetail));
      if (i === 0) {
        expect(b.physics).toMatchObject({ massKg: entry.massKg, radiusKm: entry.radiusKm, atmosphereAtm: entry.atmosphereAtm,
          surfaceTempK: entry.surfaceTempK, rotationPeriodHours: entry.rotationPeriodHours, hasSolidSurface: entry.hasSolidSurface });
      } else if (entry.ageGyr > 0 && entry.ageGyr < entry.totalLifespanGyr) expect(b.physics.ageGyr).toBeGreaterThan(entry.ageGyr);
    }
  });
  it('accepts an appended stellar entry with partial orbital data and generated physical details', () => {
    const hostSummary = { zh: '测试双星系', en: 'Test binary' };
    const star = { ...FICTIONAL_CATALOG[2], catalogId: FICTIONAL_CATALOG.length + 1, category: 'star', subtype: 'red_dwarf_m',
      name: { zh: '红矮星', en: 'Red dwarf' }, massKg: 3e29, radiusKm: 139000, surfaceTempK: 3300, luminositySolar: 0.004,
      spectralClass: 'M4 V', totalLifespanGyr: 200, rotationPeriodHours: 800, magneticFieldTesla: 0.1,
      orbitalDetail: { hostSummary }, companions: undefined, atmosphereDetail: undefined, oceanDetail: undefined,
      visualOverrides: { coronaIntensity: 0.4 },
    } as const;
    const lookup = vi.spyOn(FICTIONAL_CATALOG_MAP, 'get').mockReturnValueOnce(star);
    try {
      const b = fictional(star.catalogId);
      expect(b).toMatchObject({ category: 'star', subtype: 'red_dwarf_m', isFictional: true,
        physics: { hasSolidSurface: false, spectralClass: 'M4 V' }, visual: { shaderType: 'star', coronaIntensity: 0.4 } });
      expect(b.companions).toEqual(generateCompanionSystem(b));
      expect(b.orbitalDetail).toEqual({ ...generateOrbitalDetail(b), hostSummary });
      expect(b.atmosphereDetail.summary.en).toBeTruthy();
      expect(b.oceanDetail.hasOcean).toBe(false);
      expect(finiteTree(b)).toBe(true);
    } finally {
      lookup.mockRestore();
    }
  });
  it('keeps distinctive hazards, light, hosts and painted identity through the evolution scrubber', () => {
    expect(fictional(1).survival.durationSeconds).toBe(4 * 86400);
    expect(fictional(2).biosphere).toMatchObject({ complexityLevel: 6, kardashev: 2.15 });
    expect(fictional(3).visual.dopplerStrength).toBeGreaterThan(0.9);
    const pandora = fictional(4), original = structuredClone(pandora);
    expect(pandora.survival.verdict.en).toContain('exopack');
    expect(pandora.atmosphereDetail.composition.map(c => c.formula)).toEqual(expect.arrayContaining(['CO₂', 'H₂S']));
    for (const p of [0, pandora.physics.lifeProgress, 0.8, 1]) {
      const preview = previewBodyAtEvolutionProgress(pandora, p);
      expect(preview).toMatchObject({ isFictional: true, fictionalCatalogId: 4, visual: { nightGlowMode: 'biolum',
        nightGlowColor: pandora.visual.nightGlowColor }, orbitalDetail: { kind: 'moon_orbit', hostSummary: pandora.orbitalDetail.hostSummary } });
      expect(finiteTree(preview)).toBe(true);
      if (p === pandora.physics.lifeProgress) expect(preview.survival).toEqual(pandora.survival);
      else expect(preview.physics.ageGyr).not.toBe(pandora.physics.ageGyr);
    }
    expect(pandora).toStrictEqual(original);
    expect(fictional(6).visual.nightGlowMode).toBe('ecumenopolis');
    expect(fictional(7).visual.supercriticalSheen).toBe(1);
    expect(fictional(9)).toMatchObject({ orbitalDetail: { kind: 'rogue' }, visual: { nightGlowMode: 'cities', nightGlowColor: [0.1, 0.86, 1] } });
    expect(fictional(10).oceanDetail.hasOcean).toBe(false);
    expect(fictional(20).physics.surfaceGravityG).toBeCloseTo(1.08, 2);
  });
});

describe('six cosmic ranks and the reference catalog', () => {
  it('maps all five thresholds and every post-R decade exactly', () => {
    expect([1e24, 1e20, 1e18, 1e16, 1e14, 1].map(rankToScore)).toEqual([0, 100, 120, 140, 160, 300]);
    expect([0, 99.99, 100, 119.99, 120, 139.99, 140, 159.99, 160].map(scoreToRarity)).toEqual([
      'N',
      'N',
      'R',
      'R',
      'SR',
      'SR',
      'SSR',
      'SSR',
      'UR',
    ]);
    expect(rankToScore(1.1e20)).toBeLessThan(100);
    expect(rankToScore(3e12) - rankToScore(3e13)).toBeCloseTo(10, 8);
  });
  it('includes every required famous example and the bilingual Pluto trait', () => {
    expect(REAL_CATALOG.length).toBeGreaterThanOrEqual(64);
    expect(REAL_CATALOG.map((e) => e.catalogId)).toEqual(
      Array.from({ length: REAL_CATALOG.length }, (_, i) => i + 1),
    );
    const titles = REAL_CATALOG.map((e) => e.name.en);
    for (const name of [
      'Earth',
      'Sun',
      'TON 618',
      'Sagittarius A*',
      'M87*',
      'Chicxulub Impactor',
      'UY Scuti',
      'Crab Pulsar',
      'Kepler-452b',
      'TRAPPIST-1e',
      'Jupiter',
      'Saturn',
      'Europa',
      'Titan',
      "'Oumuamua",
      '16 Psyche',
      'Betelgeuse',
      'Sirius A',
      'Cygnus X-1',
      'SGR 1806-20',
      'HD 189733b',
      '55 Cancri e',
      'J1407b',
      'Moon',
      'Mars',
      'Venus',
      'Mercury',
      'Pluto',
      'Halley’s Comet',
      'Proxima Centauri',
      'Barnard’s Star',
      'Ceres',
      'Phobos',
      'Enceladus',
      'Arrokoth',
      '2024 YR4',
      'Uranus',
      'Neptune',
      'Io',
      'Ganymede',
      'Callisto',
      'Triton',
      'Charon',
      'Vesta',
      'Bennu',
      'Apophis',
      'Comet 67P',
      'Hale-Bopp',
      'Alpha Centauri A',
      'Alpha Centauri B',
      'Wolf 359',
      'Gliese 581c',
      'Sirius B',
      'Antares',
      'Polaris',
      'Aldebaran',
      'Arcturus',
      'Gliese 1214b',
      '51 Pegasi b',
    ])
      expect(titles).toContain(name);
    expect(real(38).anomalies.map((a) => a.name)).toContainEqual({
      zh: '被开除行星籍',
      en: 'Demoted from Planet',
    });
    expect(new Set(REAL_CATALOG.map((e) => e.targetRarity)).size).toBe(5);
    expect(new Set(REAL_CATALOG.map((e) => e.category)).size).toBe(6);
  });
  it('derives Earth’s UR and complexity #1 from the physical inputs', () => {
    const b = real(1),
      ctx = { category: b.category, subtype: b.subtype, prominenceRank: 1 };
    const s = computeCelestialScore(b.physics, ctx);
    expect(s.rarity).toBe('UR');
    expect(s.score).toBeGreaterThanOrEqual(160);
    expect(s.dimensions.complexity.rank).toBe(1);
    expect(s.dimensions.prominence.rank).toBe(1);
    expect(s.score).toBe(b.score);
    const dry = computeCelestialScore(
      { ...b.physics, surfaceTempK: 750, esi: 0.1, atmosphereAtm: 0, magneticFieldTesla: 0 },
      ctx,
    );
    expect(dry.dimensions.complexity.rank).toBeGreaterThan(1e10);
    expect(dry.score).toBeLessThan(s.score);
  });
  it('naturally reaches every catalog target over all sixteen encoded epochs', () => {
    for (const entry of REAL_CATALOG)
      for (let i = 0; i < 16; i++) {
        const b = real(entry.catalogId, i);
        expect(b.rarity, entry.name.en + ' epoch ' + i).toBe(entry.targetRarity);
        const keys = DIMENSION_KEYS.filter((k) => !entry.omitLongevityInScore || k !== 'longevity');
        const rank = Math.exp(keys.reduce((n, k) => n + Math.log(b.dimensions[k].rank), 0) / keys.length);
        expect(b.combinedRank / rank).toBeCloseTo(1, 9);
        expect(b.score).toBe(rankToScore(b.combinedRank));
        expect(finiteTree(b)).toBe(true);
        if (i === 0) {
          expect(b.physics.massKg / entry.massKg).toBeCloseTo(1, 9);
          expect(b.physics.radiusKm / entry.radiusKm).toBeCloseTo(1, 9);
          expect(b.physics.surfaceTempK).toBe(entry.surfaceTempK);
          expect(rebuild(b)).toStrictEqual(b);
        }
      }
  });
  it('keeps compact-object chemistry weak and distinguishes short-lived event ranks', () => {
    expect(real(5).dimensions.complexity.rank).toBe(1e24);
    const b = real(6),
      e = REAL_CATALOG_MAP.get(6)!;
    const withLongevity = computeCelestialScore(b.physics, {
      ...e,
      anomalies: b.anomalies,
      omitLongevityInScore: false,
    });
    expect(withLongevity.combinedRank).toBeGreaterThan(b.combinedRank);
  });
});

describe('taxonomy, anomalies and evolution', () => {
  it('covers the 36 distinct subtypes, each with sixteen localised stages and physical intervals', () => {
    expect(SUBTYPES).toHaveLength(36);
    expect(Object.values(CATEGORY_SUBTYPES).map((v) => v.length)).toEqual([6, 8, 6, 9, 4, 3]);
    expect(new Set(Object.values(CATEGORY_SUBTYPES).flat()).size).toBe(36);
    for (const d of SUBTYPES) {
      expect(SUBTYPE_MAP[d.id]).toBe(d);
      expect(new Set(d.timeSlices.map((s) => s.narrative.en)).size).toBe(16);
      expect(d.timeSlices.map((s) => s.index)).toEqual(Array.from({ length: 16 }, (_, i) => i));
      expect(d.timeSlices.every((s) => s.narrative.zh && s.stageLabel.en && s.tempMultiplier > 0)).toBe(true);
      for (const [key, value] of Object.entries(d))
        if (key.endsWith('Range')) {
          const [lo, hi] = value as readonly number[];
          expect(lo).toBeGreaterThanOrEqual(0);
          expect(hi).toBeGreaterThanOrEqual(lo);
        }
    }
  });
  it('generates all 576 subtype/epoch combinations with consistent mass, gravity and density', () => {
    const seen = new Set<CelestialSubtypeId>();
    for (let hi = 0; hi < 256 && seen.size < 36; hi++) {
      const first = generateBodyFromIdentity(procedural(hi, 0x83839255, 0));
      if (seen.has(first.subtype)) continue;
      seen.add(first.subtype);
      for (let i = 0; i < 16; i++) {
        const b = generateBodyFromIdentity(procedural(hi, 0x83839255, i)),
          p = b.physics;
        expect(finiteTree(b)).toBe(true);
        expect(p.massKg / (((4 * Math.PI) / 3) * (p.radiusKm * 1000) ** 3 * 1000 * p.densityGcm3)).toBeCloseTo(
          1,
          8,
        );
        expect((6.6743e-11 * p.massKg) / (p.radiusKm * 1000) ** 2 / (p.surfaceGravityG * 9.80665)).toBeCloseTo(
          1,
          8,
        );
        expect(p.lifeProgress).toBeGreaterThanOrEqual(0);
        expect(p.lifeProgress).toBeLessThanOrEqual(1);
        for (const d of Object.values(b.dimensions)) {
          expect(d.rank).toBeGreaterThanOrEqual(1);
          expect(d.rank).toBeLessThanOrEqual(1e24);
        }
        expect(b.visual.shaderType).toBe(b.category);
        expect(finiteTree(previewBodyAtEvolutionProgress(b, 0.37))).toBe(true);
      }
    }
    expect(seen.size).toBe(36);
  });
  it('recomputes the evolved physics, colours and survival while preserving the original card', () => {
    const earth = real(1),
      saved = JSON.stringify(earth);
    const home = previewBodyAtEvolutionProgress(earth, earth.physics.lifeProgress);
    expect(home.physics).toEqual(earth.physics);
    expect(home.visual).toEqual(earth.visual);
    const early = previewBodyAtEvolutionProgress(earth, 0);
    expect(early.physics.surfaceTempK).toBeGreaterThan(earth.physics.surfaceTempK);
    expect(early.visual.surfaceTempK).toBe(early.physics.surfaceTempK);
    expect(early.visual.oceanLevel).toBe(0);
    expect(early.visual.lavaLevel).toBeGreaterThan(home.visual.lavaLevel);
    expect(early.survival.tier).not.toBe('paradise');
    expect(early.stageLabel.en).not.toBe(home.stageLabel.en);
    expect(previewBodyAtEvolutionProgress(earth, 2).physics.lifeProgress).toBe(1);
    expect(JSON.stringify(earth)).toBe(saved);
    expect(blackbodyRgb(2500)[2]).toBeLessThan(blackbodyRgb(5800)[2]);
    expect(blackbodyRgb(35000)[0]).toBeLessThan(blackbodyRgb(5800)[0]);
  });
  it('has unique bilingual anomalies, compatible spark predicates and multi-tier trophies', () => {
    expect(PHYSICAL_ANOMALIES.length).toBeGreaterThanOrEqual(32);
    expect(CIVILIZATION_SPARKS.length).toBeGreaterThanOrEqual(14);
    const tags = [...PHYSICAL_ANOMALIES, ...CIVILIZATION_SPARKS];
    expect(new Set(tags.map((t) => t.id)).size).toBe(tags.length);
    expect(tags.every((t) => t.name.zh && t.name.en && t.description.zh && t.description.en)).toBe(true);
    expect(new Set(PHYSICAL_ANOMALIES.map((a) => a.rarity)).size).toBe(5);
    for (const b of [real(2), real(4), real(6), real(23), real(36)])
      expect(CIVILIZATION_SPARKS.some((s) => s.eligible(b.category, b.subtype, b.physics))).toBe(false);
    expect(TROPHY_DEFINITIONS.length).toBeGreaterThanOrEqual(18);
    for (const t of TROPHY_DEFINITIONS)
      expect(t.tiers.length >= 2 && t.tiers.every((v, i) => v > (t.tiers[i - 1] ?? 0))).toBe(true);
  });
  it('samples the physical-event and eligible life-spark tails on unconditioned identities', () => {
    const rng = createRng(1997, 2024, 41);
    let physical = 0,
      sparks = 0,
      eligible = 0;
    for (let k = 0; k < 5000; k++) {
      const hi = randInt(rng, 0, 0xffffff) * 256 + 9; // first address for temperate terrestrial
      const b = generateBodyFromIdentity(procedural(hi, randInt(rng, 0, 0xffffffff), 8));
      if (chemicallyPlausible(b.category, b.subtype, b.physics)) eligible++;
      for (const a of b.anomalies) {
        const definition = (a.isCivilization ? CIVILIZATION_SPARKS : PHYSICAL_ANOMALIES).find(
          (t) => t.id === a.id,
        )!;
        expect(definition.eligible(b.category, b.subtype, b.physics)).toBe(true);
        if (a.isCivilization) sparks++;
        else physical++;
      }
    }
    expect(physical / 5000).toBeGreaterThan(0.125);
    expect(physical / 5000).toBeLessThan(0.175);
    expect(sparks / eligible).toBeGreaterThan(0.0007);
    expect(sparks / eligible).toBeLessThan(0.0065);
  });
});

describe('survival estimates', () => {
  it('distinguishes home, the terminal plunge, toxic pressure and the icy moons', () => {
    expect(real(1).survival).toMatchObject({ tier: 'paradise', durationSeconds: 80 * 31557600 });
    expect(real(4).survival.tier).toBe('instant_vaporize');
    expect(real(22).survival.tier).toBe('instant_vaporize');
    expect(real(36).survival.causeTag.en).toMatch(/pressure/);
    expect(real(15).survival.causeTag.en).toMatch(/Europa/);
    expect(real(16).survival.verdict.en).toMatch(/raincoat/);
    for (const id of [1, 2, 4, 13, 15, 16, 22, 36]) expect(real(id).survival.durationSeconds).toBeGreaterThan(0);
  });
  it('reacts to pressure, gravity, thermal flux, radiation and tidal gradient independently', () => {
    const p = real(1).physics,
      assess = (overrides: Partial<typeof p>) =>
        calculateSurvival({ ...p, ...overrides }, 'terrestrial', 'temperate_terrestrial');
    expect(assess({ atmosphereAtm: 0 }).causeTag.en).toMatch(/hypoxia/);
    expect(assess({ surfaceGravityG: 4 }).causeTag.en).toMatch(/gravity/);
    expect(assess({ radiationSvPerHr: 100 }).causeTag.en).toMatch(/irradiation/);
    expect(assess({ surfaceTempK: 1800 }).tier).toBe('seconds');
    expect(assess({ tidalGradientGPerM: 1e6 }).tier).toBe('instant_vaporize');
  });
});

describe('pack probabilities and guarantees', () => {
  it('interpolates in log space, approaches a finite cap, and awards the specified XP', () => {
    const low = getLevelWeights(1),
      high = getLevelWeights(100);
    expect(low).toEqual({ N: 40000, R: 10000, SR: 400, SSR: 20, UR: 1 });
    expect(high).toEqual({ N: 1000, R: 500, SR: 100, SSR: 10, UR: 1 });
    const mid = getLevelWeights(50.5);
    for (const r of RARITY_ORDER) {
      expect(mid[r]).toBeCloseTo(Math.sqrt(low[r] * high[r]), 8);
      expect(getLevelProbabilities(10000)[r]).toBeCloseTo(getLevelProbabilities(20000)[r], 12);
    }
    for (const r of RARITY_ORDER.slice(1)) {
      expect(getLevelProbabilities(100)[r]).toBeGreaterThan(getLevelProbabilities(1)[r]);
      expect(getLevelProbabilities(101)[r]).toBeGreaterThan(getLevelProbabilities(100)[r]);
    }
    expect(RARITY_ORDER.map(getXpForRarity)).toEqual([1, 2, 5, 10, 25]);
    expect(getXpRequiredForLevel(1)).toBe(10);
    expect(getXpRequiredForLevel(99)).toBeLessThan(getXpRequiredForLevel(100));
  });
  it.each([1, 100])('matches theoretical odds in 50,000 independent weight rolls at level %i', (level) => {
    const weights = getLevelWeights(level),
      p = getLevelProbabilities(level),
      rng = createRng(0x2024, level, 2026);
    const counts = { N: 0, R: 0, SR: 0, SSR: 0, UR: 0 },
      n = 50000;
    expect(Object.values(p).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 14);
    for (let i = 0; i < n; i++) counts[rollWeightedRarity(rng, weights)]++;
    for (const r of RARITY_ORDER) {
      // Binomial standard deviation keeps the rare single-count bins meaningful.
      const sigma = Math.sqrt(n * p[r] * (1 - p[r]));
      expect(Math.abs(counts[r] - n * p[r]), r + ' draws').toBeLessThan(3.75 * sigma + 1);
    }
  });
  it('exposes seven unlock levels and six free sector packs', () => {
    expect(packs.filter((p) => !p.isMarketOnly).map((p) => p.unlockLevel)).toEqual([1, 3, 5, 10, 12, 15, 20]);
    expect(packs.filter((p) => p.isMarketOnly)).toHaveLength(6);
    expect(() => rollPack('deep_rare', 1, 4, INITIAL_PITY, 12)).toThrow(/locked/);
    expect(getLevelProbabilities(1, 'deep_rare').N).toBe(0);
    expect(getLevelProbabilities(100, 'legendary_gravwave')).toMatchObject({ N: 0, R: 0, SR: 0 });
  });
  it.each(packs.map((p) => [p.id, p] as const))(
    'reimports every draw in %s with precisely the same six ranks and body bytes',
    (_id, pack) => {
      const p = { ...INITIAL_PITY };
      const a = rollPack(pack.id, 20, 100, p, 0x07865432),
        b = rollPack(pack.id, 20, 100, p, 0x07865432);
      expect(a).toStrictEqual(b);
      expect(p).toEqual(INITIAL_PITY);
      expect(a.bodies).toHaveLength(20);
      for (const body of a.bodies) {
        expect(supported(pack)).toContain(body.rarity);
        verifyGroup(pack, body);
        expect(rebuild(body)).toStrictEqual(body);
      }
      for (let i = 0; i < 20; i += 10)
        expect(a.bodies.slice(i, i + 10).some((x) => RARITY_ORDER.indexOf(x.rarity) >= 2)).toBe(true);
    },
  );
  it('constructs every supported procedural pack/tier intersection without a real-catalog fallback', () => {
    for (const pack of packs.filter(p => !p.realOnly && !p.fictionalOnly))
      for (const rarity of supported(pack))
        for (const seed of [0, 0x80000000, 0xffffffff, 81371]) {
          const b = generateBodyForTargetRarity(rarity, { ...pack, realChanceBoost: 0 }, seed);
          expect(b.isReal || b.isFictional).toBeFalsy();
          expect(b.rarity).toBe(rarity);
          verifyGroup(pack, b);
          expect(rebuild(b)).toStrictEqual(b);
        }
  });
  it('conditions the real roll on rarity and enforces the Solar System archive filter', () => {
    for (const rarity of RARITY_ORDER) {
      const b = generateBodyForTargetRarity(
        rarity,
        { ...PACK_CATALOG.solar_nostalgia, solarSystemOnly: true },
        754,
      );
      expect(b.isReal).toBe(true);
      expect(b.rarity).toBe(rarity);
      expect(REAL_CATALOG_MAP.get(b.realCatalogId!)?.isSolarSystem).toBe(true);
      expect(rebuild(b)).toStrictEqual(b);
    }
  });
  it.each(['fictional_multiverse', 'solar_nostalgia'] as const)('%s only draws matching archive worlds and can reach every entry', id => {
    const isFiction = id === 'fictional_multiverse', pack = PACK_CATALOG[id];
    const catalog = isFiction ? FICTIONAL_CATALOG : REAL_CATALOG;
    const seen = new Set<number>();
    for (const rarity of supported(pack)) {
      const expected = catalog.filter(entry => entry.targetRarity === rarity);
      const draws = isFiction && rarity === 'SSR' ? 2600 : isFiction && rarity === 'UR' ? 600 : 256;
      for (let seed = 0; seed < draws; seed++) {
        const b = generateBodyForTargetRarity(rarity, { ...pack, realChanceBoost: 0 }, seed);
        const catalogId = (isFiction ? b.fictionalCatalogId : b.realCatalogId)!;
        expect(b).toMatchObject({ isReal: !isFiction, seedHi: 0, seedLo: catalogId, timeSliceIndex: 0, rarity });
        expect(Boolean(b.isFictional)).toBe(isFiction);
        expect(expected.some(entry => entry.catalogId === catalogId)).toBe(true);
        expect(rebuild(b)).toStrictEqual(b);
        seen.add(catalogId);
      }
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(catalog.map(e => e.catalogId));
    if (isFiction) {
      expect(supported(pack)).toEqual(['SSR', 'UR']);
      expect(generateBodyForTargetRarity('N', pack, 42)).toMatchObject({ rarity: 'SSR', isFictional: true });
      expect(generateBodyForTargetRarity('SR', pack, 42)).toMatchObject({ rarity: 'SSR', isFictional: true });
      expect(getLevelProbabilities(1, id)).toMatchObject({ N: 0, R: 0, SR: 0 });
    }
  });
  it('boosts discoveries in chemically eligible Goldilocks observations while preserving their identity', () => {
    const count = (boost: number) => {
      const pack = { ...PACK_CATALOG.goldilocks_habitable, realChanceBoost: 0, civilizationBoost: boost };
      let discoveries = 0;
      for (let seed = 0; seed < 500; seed++) {
        const b = generateBodyForTargetRarity('SR', pack, seed);
        if (b.anomalies.some((a) => a.isCivilization)) {
          expect(rebuild(b)).toStrictEqual(b);
          discoveries++;
        }
      }
      return discoveries;
    };
    expect(count(PACK_CATALOG.goldilocks_habitable.civilizationBoost!)).toBeGreaterThan(count(1) * 3);
  });

  it('persists miss counters across single pulls and honours each hard ceiling', () => {
    let pity = { ...INITIAL_PITY },
      reached = false;
    for (let i = 0; i < 10; i++) {
      const draw = rollPack('deep_basic', 1, 1, pity, i + 10);
      pity = draw.nextPity;
      reached ||= RARITY_ORDER.indexOf(draw.bodies[0].rarity) >= 2;
    }
    expect(reached).toBe(true);
    for (const [key, min] of [
      ['sinceSR', 'SR'],
      ['sinceSSR', 'SSR'],
      ['sinceUR', 'UR'],
    ] as const) {
      const p = { ...INITIAL_PITY, [key]: PITY_LIMITS[key] - 1 };
      const draw = rollPack('deep_basic', 1, 1, p, 0x48151623);
      expect(RARITY_ORDER.indexOf(draw.bodies[0].rarity)).toBeGreaterThanOrEqual(RARITY_ORDER.indexOf(min));
      expect(draw.nextPity[key]).toBe(0);
      expect(draw.bodies[0]).toStrictEqual(rebuild(draw.bodies[0]));
    }
    expect(rollPack('deep_basic', 0, 1, pity, 10)).toEqual({ bodies: [], nextPity: pity });
  });
  it('increases the SSR draw rate before its hard ceiling at the same level and entropy', () => {
    let cold = 0,
      warm = 0;
    for (let i = 0; i < 500; i++) {
      const draw = (sinceSSR: number) =>
        rollPack('deep_basic', 1, 100, { ...INITIAL_PITY, sinceSSR }, i).bodies[0].rarity;
      if (draw(0) === 'SSR') cold++;
      if (draw(86) === 'SSR') warm++;
    }
    expect(warm).toBeGreaterThan(cold + 15);
  });
});

describe('five-minute sector market', () => {
  it('keeps six themes and contents stable through a slot, then rotates on the exact boundary', () => {
    const window = 300_000;
    const a = getCurrentMarketSlot(770 * window),
      b = getCurrentMarketSlot(771 * window - 1),
      c = getCurrentMarketSlot(771 * window);
    expect(a.slotKey).toBe('5m#770');
    expect(a.msUntilRefresh).toBe(window);
    expect(b.msUntilRefresh).toBe(1);
    expect(b.packs).toStrictEqual(a.packs);
    expect(a.slotKey).toBe(b.slotKey);
    expect(c.slotKey).toBe('5m#771');
    expect(c.msUntilRefresh).toBe(window);
    expect(c.packs).not.toEqual(a.packs);
    expect(new Set(a.packs.map((p) => p.id)).size).toBe(6);
    for (const slot of [a, c]) {
      expect(slot.packs.slice(0, 5).every(p => p.isMarketOnly && p.cardCount >= 3 && p.cardCount <= 5)).toBe(true);
    }
    const cycle = [['goldilocks_habitable', 2], ['solar_nostalgia', 1], ['deep_rare', 3], ['goldilocks_habitable', 2], ['fictional_multiverse', 1]];
    for (let i = 0; i < 15; i++) {
      const featured = getCurrentMarketSlot((770 + i) * window).packs[5];
      expect([featured.id, featured.cardCount]).toEqual(cycle[i % 5]);
    }
    expect(getCurrentMarketSlot(-1)).toMatchObject({ slotKey: '5m#-1', msUntilRefresh: 1 });
  });
});

describe('life-first surveys', () => {
  it('guarantees a shareable SR+ active biosphere on 100 draws and at every supported rarity', () => {
    const pack = PACK_CATALOG.goldilocks_habitable;
    expect(supported(pack)).toEqual(['SR', 'SSR', 'UR']);
    expect(getLevelProbabilities(1, pack.id)).toMatchObject({ N: 0, R: 0 });
    expect(() => generateBodyForTargetRarity('N', pack, 0x615e)).toThrow(/below pack minimum/i);
    expect(() => generateBodyForTargetRarity('R', pack, 0x615e)).toThrow(/below pack minimum/i);
    const { bodies } = rollPack(pack.id, 100, 10, INITIAL_PITY, 0xa11f00d);
    expect(bodies).toHaveLength(100);
    for (const rarity of supported(pack)) {
      for (const realChanceBoost of [0, 100]) {
        const body = generateBodyForTargetRarity(rarity, { ...pack, realChanceBoost }, 0x615e);
        expect(body.rarity).toBe(rarity);
        bodies.push(body);
      }
    }
    for (const body of bodies) {
      expect(body.biosphere.hasLife).toBe(true);
      expect(RARITY_ORDER.indexOf(body.rarity)).toBeGreaterThanOrEqual(2);
      expect(body.score).toBeGreaterThanOrEqual(120);
      expect(rebuild(body)).toStrictEqual(body);
    }
  });

  it('enforces SR+ on every procedural life-bearing world and keeps deep surveys rich in terrestrial and SR+ life', () => {
    for (let s = 0; s < 1500; s++) {
      const b = generateBodyFromIdentity(procedural(s, (s * 2654435761) >>> 0, s & 15));
      if (b.biosphere.hasLife) {
        expect(RARITY_ORDER.indexOf(b.rarity)).toBeGreaterThanOrEqual(2);
        expect(b.score).toBeGreaterThanOrEqual(120);
        expect(b.score).toBe(rankToScore(b.combinedRank));
      }
    }
    for (const id of ['deep_basic', 'deep_rare'] as const) {
      const { bodies } = rollPack(id, 4000, PACK_CATALOG[id].unlockLevel, INITIAL_PITY, 0x83aa9fa1);
      const fraction = (test: (b: CelestialBody) => boolean) => bodies.filter(test).length / bodies.length;
      expect(fraction(b => b.category === 'terrestrial')).toBeGreaterThanOrEqual(0.50);
      expect(fraction(b => b.category === 'small_body')).toBeLessThanOrEqual(0.12);
      expect(fraction(b => ['star', 'compact', 'black_hole'].includes(b.category))).toBeLessThanOrEqual(0.18);
      expect(bodies.filter(b => b.biosphere.hasLife && RARITY_ORDER.indexOf(b.rarity) < 2)).toHaveLength(0);
      const srPlus = bodies.filter(b => RARITY_ORDER.indexOf(b.rarity) >= 2);
      expect(srPlus.filter(b => b.biosphere.hasLife).length / srPlus.length).toBeGreaterThanOrEqual(0.50);
    }
  });
});

describe('orbital telemetry', () => {
  it('resolves catalog orbits relative to their actual primaries', () => {
    const earth = real(1).orbitalDetail;
    expect(earth).toMatchObject({ kind: 'planet_orbit', orbitalDistanceAu: 1, axialTiltDeg: 23.4,
      distanceDisplay: { en: '1.00 AU' }, orbitalPeriodDisplay: { zh: '365.25 天' } });
    expect(earth.escapeVelocityKmS).toBeCloseTo(11.19, 2);
    expect(real(15).orbitalDetail).toMatchObject({ kind: 'moon_orbit', distanceDisplay: { en: '671,100 km' },
      hostSummary: { en: 'Orbits Jupiter' }, orbitalPeriodDisplay: { en: '3.55 d' } });
    expect(real(2).orbitalDetail).toMatchObject({ kind: 'stellar_hz', distanceDisplay: { en: '0.95–1.67 AU' } });
    expect(real(4).orbitalDetail.distanceLabel.en).toBe('Schwarzschild radius');
    expect(real(36).orbitalDetail.axialTiltDisplay.zh).toContain('逆');
    expect(real(47).orbitalDetail.axialTiltDisplay.zh).toContain('侧躺');
    expect(real(52).orbitalDetail.zoneTag.zh).toContain('逆行');
    for (const [id, au] of [[9, 1.05], [10, 0.029], [31, 0.049], [30, 0.159], [69, 0.052], [23, 0.031], [24, 0.015]]) {
      expect(real(id).orbitalDetail.orbitalDistanceAu).toBe(au);
    }
    expect(real(24).orbitalDetail.orbitalPeriodDisplay?.en).toBe('17.7 hr');
  });

  it('uses radiative equilibrium, Kepler periods and Newtonian escape speed on generated worlds', () => {
    const hosts: Record<string, [number, number]> = { M3V: [0.36, 0.016], K5V: [0.7, 0.17],
      G2V: [1, 1], F5V: [1.33, 3.1], A5V: [1.86, 9] };
    const seen = new Set<string>();
    for (let seed = 0; seed < 256; seed++) {
      const { physics: p, orbitalDetail: orbit } = generateBodyFromIdentity(procedural(seed, seed * 7919, seed & 15));
      seen.add(orbit.kind);
      expect(orbit.escapeVelocityKmS).toBeGreaterThan(0);
      expect(orbit.escapeVelocityKmS).toBeCloseTo(Math.sqrt(2 * 6.6743e-11 * p.massKg / (p.radiusKm * 1000)) / 1000, 9);
      if (orbit.synchronousRotationHours !== undefined) expect(p.rotationPeriodHours).toBe(orbit.synchronousRotationHours);
      if (orbit.kind === 'rogue') {
        expect(orbit.orbitalDistanceAu).toBeUndefined();
        expect(orbit.orbitalPeriodDisplay).toBeUndefined();
      }
      if (orbit.kind !== 'planet_orbit') continue;
      const [mass, luminosity] = hosts[orbit.hostSummary.en.split(' ')[0]];
      const au = orbit.orbitalDistanceAu!;
      expect(au).toBeGreaterThan(0);
      expect(orbit.distanceDisplay.en).toMatch(/ AU$/);
      expect(278.3 * luminosity ** 0.25 / Math.sqrt(au)).toBeCloseTo(orbit.equilibriumTempK!, 7);
      expect(orbit.equilibriumTempK!).toBeLessThanOrEqual(p.surfaceTempK * (1 + 1e-9));
      const [value, unit] = orbit.orbitalPeriodDisplay!.en.split(' ');
      const days = Math.sqrt(au ** 3 / mass) * 365.25;
      const expected = unit === 'hr' ? days * 24 : unit === 'yr' ? days / 365.25 : days;
      expect(Math.abs(Number(value) - expected)).toBeLessThan(Math.max(0.006, expected * 0.005));
    }
    expect(seen).toEqual(new Set(['planet_orbit', 'moon_orbit', 'rogue', 'stellar_hz']));
  });
});

describe('exotic astrobiology & biosphere diversity', () => {
  it('assigns Earth an active technological liquid-water carbon biosphere with city lights', () => {
    const earth = generateBodyFromIdentity({ isReal: true, realCatalogId: 1, seedHi: 0, seedLo: 1, timeSliceIndex: 0 });
    expect(earth.biosphere.hasLife).toBe(true);
    expect(earth.biosphere.complexity).toBe('technological');
    expect(earth.biosphere.solvent).toBe('liquid_water');
    expect(earth.biosphere.biochemistry).toBe('carbon_water');
    expect(earth.biosphere.hasCityLights).toBe(true);
    expect(earth.visual.nightGlowMode).toBe('cities');
  });

  it('produces diverse solvents, non-carbon biochemistries, and all 5 life complexity tiers across procedural worlds', () => {
    const solvents = new Set<string>();
    const biochems = new Set<string>();
    const complexities = new Set<string>();
    for (let s = 0; s < 1400; s++) {
      const body = generateBodyFromIdentity(procedural(s, (s * 2654435761) >>> 0, s & 15));
      if (body.biosphere.hasLife) {
        solvents.add(body.biosphere.solvent);
        biochems.add(body.biosphere.biochemistry);
        complexities.add(body.biosphere.complexity);
      }
    }
    expect(solvents.has('liquid_water')).toBe(true);
    expect(solvents.has('gas_cloud_deck')).toBe(true);
    expect(solvents.has('dry_lithic')).toBe(true);
    expect(solvents.size).toBeGreaterThanOrEqual(6);
    expect(biochems.has('carbon_water')).toBe(true);
    expect(biochems.has('silicon_siloxane')).toBe(true);
    expect(biochems.size).toBeGreaterThanOrEqual(4);
    expect(complexities.has('unicellular')).toBe(true);
    expect(complexities.has('multicellular')).toBe(true);
    expect(complexities.has('macroscopic')).toBe(true);
    expect(complexities.has('sapient')).toBe(true);
    expect(complexities.has('technological')).toBe(true);
  });
});

describe('planetary chemistry, companions, ring diversity & Solar System maps', () => {
  it('assigns real surface textures to all 19 hydrostatic Solar System worlds and omits irregular small bodies', () => {
    const hydrostaticIds = [1, 13, 14, 15, 16, 34, 35, 36, 37, 38, 42, 44, 47, 48, 49, 50, 51, 52, 53];
    for (const id of hydrostaticIds) {
      const b = generateBodyFromIdentity({ isReal: true, realCatalogId: id, seedHi: 0, seedLo: id, timeSliceIndex: 0 });
      expect(b.visual.surfaceTextureKey).toMatch(/^textures\/solar\/[a-z]+\.webp$/);
    }
    for (const smallId of [39, 43, 45, 55, 70]) {
      const b = generateBodyFromIdentity({ isReal: true, realCatalogId: smallId, seedHi: 0, seedLo: smallId, timeSliceIndex: 0 });
      expect(b.visual.surfaceTextureKey).toBeUndefined();
    }
  });

  it('populates authentic atmosphere, ocean depth, and companion counts for stars and planets', () => {
    const earth = generateBodyFromIdentity({ isReal: true, realCatalogId: 1, seedHi: 0, seedLo: 1, timeSliceIndex: 0 });
    expect(earth.atmosphereDetail.pressureAtm).toBe(1.0);
    expect(earth.atmosphereDetail.composition[0].formula).toBe('N₂');
    expect(earth.oceanDetail.hasOcean).toBe(true);
    expect(earth.oceanDetail.avgDepthKm).toBeCloseTo(3.68, 2);
    expect(earth.companions.moonCount).toBe(1);

    const sun = generateBodyFromIdentity({ isReal: true, realCatalogId: 2, seedHi: 0, seedLo: 2, timeSliceIndex: 0 });
    expect(sun.companions.kind).toBe('stellar_system');
    expect(sun.companions.planetCount).toBe(8);
    expect(sun.companions.habitableZonePlanets).toBe(1);

    const saturn = generateBodyFromIdentity({ isReal: true, realCatalogId: 14, seedHi: 0, seedLo: 14, timeSliceIndex: 0 });
    expect(saturn.companions.moonCount).toBe(293);
    expect(saturn.visual.ringStyle).toBe('saturn_classic');

    const uranus = generateBodyFromIdentity({ isReal: true, realCatalogId: 47, seedHi: 0, seedLo: 47, timeSliceIndex: 0 });
    expect(uranus.visual.ringStyle).toBe('delicate_uranus');
    expect(uranus.visual.ringOuter - uranus.visual.ringInner).toBeLessThan(0.5);
  });

  it('uses catalog evidence for real surfaces and companions at every seed', () => {
    for (const salt of [0, 0xabcde000]) for (const epoch of [0, 15]) {
      const archived = (id: number) => generateBodyFromIdentity({
        isReal: true, realCatalogId: id, seedHi: salt, seedLo: id, timeSliceIndex: epoch,
      });
      for (const id of [37, 42, 52, 53]) {
        const b = archived(id);
        expect(b.oceanDetail.hasOcean).toBe(false);
        expect(b.visual.oceanLevel).toBe(0);
        expect(b.atmosphereDetail.pressureAtm).toBe(b.physics.atmosphereAtm);
        expect(b.survival.verdict.zh).not.toContain('氮-甲烷');
      }
      expect(archived(42)).toMatchObject({ companions: { moonCount: 0 }, visual: {
        surfaceMaterial: 'regolith', auxTextureKey: 'textures/solar/ceres_relief.webp' } });
      expect(archived(38)).toMatchObject({ visual: { shaderType: 'terrestrial', surfaceTextureKey: 'textures/solar/pluto.webp' },
        oceanDetail: { isSubsurface: true, evidence: 'unconfirmed', maxDepthKm: 0 } });
      for (const id of [9, 10, 30, 31, 62]) {
        const b = archived(id);
        expect(b.biosphere.hasLife).toBe(false);
        expect(b.companions.moonCount).toBeUndefined();
        expect(b.oceanDetail.evidence).toBe('unconfirmed');
        expect(b.survival.durationSeconds).toBeNull();
      }
    }
    expect(real(21).companions.note?.en).toContain('HDE 226868');
    expect(real(25).catalogCandidate).toBe(true);
    expect(real(25).companions.moonCount).toBeUndefined();
    for (const [id, moons] of [[13, 115], [14, 293], [47, 29], [48, 16]]) {
      const b = real(id);
      expect(b.companions.moonCount).toBe(moons);
      expect(b.atmosphereDetail).toMatchObject({ pressureAtm: b.physics.atmosphereAtm, pressureReference: 'cloud_layer' });
    }
  });

  it('generates diverse slender ring styles across procedural ringed worlds', () => {
    const styles = new Set<string>();
    let slender = 0;
    let totalRinged = 0;
    for (let s = 0; s < 1200; s++) {
      const b = generateBodyFromIdentity(procedural(s, (s * 1664525 + 1013904223) >>> 0, s & 15));
      if (b.visual.hasRings) {
        totalRinged++;
        styles.add(b.visual.ringStyle);
        if (b.visual.ringOuter - b.visual.ringInner < 0.7) slender++;
      }
    }
    expect(totalRinged).toBeGreaterThan(20);
    expect(styles.size).toBeGreaterThanOrEqual(4);
    expect(slender / totalRinged).toBeGreaterThan(0.5);
  });
});

describe('non-water oceans, supercritical fluid oceans, L6 transcendent civs & Dyson Swarm stars', () => {
  it('delivers frequent non-water and supercritical fluid oceans in goldilocks_habitable pulls', () => {
    const draw = rollPack('goldilocks_habitable', 200, 30, INITIAL_PITY, 0x51a9c301);
    let nonWaterOceans = 0;
    let supercriticalOceans = 0;
    const exoticFormulas = new Set<string>();
    for (const b of draw.bodies) {
      if (b.oceanDetail.hasOcean && !b.oceanDetail.isSubsurface) {
        const primary = b.oceanDetail.composition[0]?.formula ?? '';
        if (primary && primary !== 'H₂O') {
          nonWaterOceans++;
          exoticFormulas.add(primary);
        }
      }
      if (b.visual.supercriticalSheen > 0.2) {
        supercriticalOceans++;
        expect(b.oceanDetail.hasOcean).toBe(true);
        expect(b.atmosphereDetail.pressureAtm).toBeGreaterThanOrEqual(70);
      }
      expect(rebuild(b)).toStrictEqual(b);
    }
    expect(nonWaterOceans / draw.bodies.length).toBeGreaterThanOrEqual(0.28);
    expect(supercriticalOceans).toBeGreaterThanOrEqual(15);
    expect(exoticFormulas.size).toBeGreaterThanOrEqual(4);
  });

  it('generates supercritical fluid ocean life, L6 planetary ecumenopoleis, and Dyson Swarm stars', () => {
    let supercriticalLife = 0;
    let planetaryL6 = 0;
    let dysonStars = 0;
    for (let s = 0; s < 3500; s++) {
      const b = generateBodyFromIdentity(procedural(s * 7 + 13, (s * 2654435761 + 17) >>> 0, s & 15));
      if (b.biosphere.hasLife && b.biosphere.solvent === 'supercritical_ocean') {
        supercriticalLife++;
        expect(b.visual.supercriticalSheen).toBeGreaterThan(0.2);
      }
      if (b.biosphere.hasLife && b.biosphere.complexity === 'transcendent') {
        expect(b.biosphere.complexityLevel).toBe(6);
        expect(b.biosphere.kardashev).toBeGreaterThanOrEqual(1.6);
        expect(rebuild(b)).toStrictEqual(b);
        if (b.category === 'star') {
          dysonStars++;
          expect(b.biosphere.solvent).toBe('stellar_megastructure');
          expect(b.biosphere.dysonCoverage).toBeGreaterThan(0.1);
          expect(b.visual.dysonSwarmIntensity).toBeGreaterThan(0.1);
          expect(['SSR', 'UR']).toContain(b.rarity);
        } else if (b.category === 'terrestrial') {
          planetaryL6++;
          expect(b.visual.nightGlowMode).toBe('ecumenopolis');
        }
      }
    }
    expect(supercriticalLife).toBeGreaterThanOrEqual(10);
    expect(planetaryL6).toBeGreaterThanOrEqual(2);
    expect(dysonStars).toBeGreaterThanOrEqual(3);
  });

  it('distinguishes evaporated ocean worlds, avoids lava on seas, and aligns survival with the local atmosphere', () => {
    let oceanWorldsChecked = 0;
    let oceanPlanetsChecked = 0;
    let evaporated = 0;
    let anoxicChecked = 0;
    let breathableChecked = 0;

    for (let i = 0; i < 4000; i++) {
      const b = generateBodyFromIdentity(procedural(i * 3 + 1, (i * 1664525 + 1013904223) >>> 0, i & 15));
      if (b.subtype === 'ocean_world') {
        oceanWorldsChecked++;
        if (!b.oceanDetail.hasOcean) {
          evaporated++;
          expect(b.physics.surfaceTempK).toBeGreaterThanOrEqual(273.16);
          expect(supportsSurfaceLiquid('liquid_water', b.physics.surfaceTempK, b.physics.atmosphereAtm)).toBe(false);
          expect(b.visual.oceanLevel).toBe(0);
        }
      }
      if (b.category === 'terrestrial' && b.visual.oceanLevel > 0.08) {
        oceanPlanetsChecked++;
        expect(b.visual.lavaLevel).toBe(0);
        expect(b.visual.nightGlowMode).not.toBe('lava_vents');
      }
      if (b.category === 'terrestrial' && b.biosphere.complexity !== 'transcendent') {
        const o2 = b.atmosphereDetail.composition.find((c) => c.formula === 'O₂')?.percent ?? 0;
        const nh3 = b.atmosphereDetail.composition.find((c) => c.formula === 'NH₃')?.percent ?? 0;
        const so2 = b.atmosphereDetail.composition.find((c) => c.formula === 'SO₂')?.percent ?? 0;
        const pO2 = b.atmosphereDetail.pressureAtm * (o2 / 100);
        if (pO2 < 0.08) {
          anoxicChecked++;
          expect(b.survival.durationSeconds).toBeLessThanOrEqual(210);
        }
        if (nh3 >= 1 || so2 >= 0.2) {
          expect(b.survival.durationSeconds).toBeLessThanOrEqual(150);
        }
        if (b.atmosphereDetail.pressureAtm >= 70) {
          expect(b.survival.durationSeconds).toBeLessThanOrEqual(5);
        }
        if (
          pO2 >= 0.16 &&
          pO2 <= 0.45 &&
          b.atmosphereDetail.pressureAtm >= 0.68 &&
          b.atmosphereDetail.pressureAtm <= 2.2 &&
          b.physics.surfaceTempK >= 268 &&
          b.physics.surfaceTempK <= 314 &&
          b.physics.surfaceGravityG <= 1.55 &&
          b.physics.radiationSvPerHr < 0.05 &&
          b.oceanDetail.hasOcean &&
          !b.oceanDetail.isSubsurface &&
          b.oceanDetail.composition[0]?.formula === 'H₂O'
        ) {
          breathableChecked++;
          expect(b.survival.tier).toBe('paradise');
        }
      }
    }
    expect(evaporated).toBeGreaterThan(0);
    expect(oceanWorldsChecked).toBeGreaterThan(25);
    expect(oceanPlanetsChecked).toBeGreaterThan(100);
    expect(anoxicChecked).toBeGreaterThan(100);
    expect(breathableChecked).toBeGreaterThanOrEqual(0);
  });
});
