import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AU_KM } from '../../data/orbits';
import { SOLAR_MASS, SOLAR_RADIUS_KM, SUBTYPES } from '../../data/taxonomy';
import { formatDensity, formatSpinPeriod, formatTimeGyrCN } from '../../i18n';
import { RARITY_ORDER, type CelestialBody } from '../../types/celestial';
import { INITIAL_PITY, PACK_CATALOG, rollPack } from '../gacha';
import { generateBodyFromIdentity, previewBodyAtEvolutionProgress } from '../generator';
import { displayScore, floorAdjustedScore, rankToScore, scoreToRarity } from '../scoring';
import { decodeShareCode, encodeShareCode } from '../shareCode';

// These two seed schedules also reproduce the observations recorded before the fixes.
const hash = (text: string) => createHash('sha256').update(text).digest();
const stars: Record<string, readonly [number, number, number]> = {
  'M3V red dwarf': [0.36, 0.016, 3400], 'K5V orange dwarf': [0.70, 0.17, 4400],
  'G2V yellow dwarf': [1, 1, 5772], 'F5V yellow-white star': [1.33, 3.1, 6500],
  'A5V white star': [1.86, 9, 8200],
};
const spectra: Record<string, string> = { red_dwarf_m: 'M', orange_dwarf_k: 'K', yellow_dwarf_g: 'G', white_main_seq_af: 'AF' };
const gasMass: Record<string, number> = { 'H₂': 2.016, He: 4.0026, 'N₂': 28.0134, Ar: 39.948,
  'CO₂': 44.0095, 'O₂': 31.998, 'H₂O': 18.015, 'SO₂': 64.066, 'NH₃': 17.031, 'CH₄': 16.043,
  'C₂H₆': 30.07, Ne: 20.18, CO: 28.01 };

function checkObservation(b: CelestialBody) {
  const { physics: p, orbitalDetail: orbit, oceanDetail: ocean, atmosphereDetail: air, biosphere: bio, visual } = b;
  function check(ok: boolean, reason: string) {
    if (!ok) throw new Error(reason + ' on ' + encodeShareCode(b));
  }
  check(scoreToRarity(displayScore(b.score)) === b.rarity && rankToScore(b.combinedRank) === b.score, 'displayed tier');
  check(Boolean(b.timeSlice.futureProjection) === (p.ageGyr > 13.8), 'future epoch label');
  check(!formatDensity(p.densityGcm3).startsWith('0.00 '), 'rounded positive density');
  if (b.category === 'star' || b.category === 'gas_giant' || b.category === 'terrestrial' || b.category === 'compact') {
    const speed = 2 * Math.PI * p.radiusKm / (p.rotationPeriodHours * 3600);
    check(speed <= orbit.escapeVelocityKmS / Math.SQRT2, 'centrifugal breakup');
  }
  if (orbit.kind === 'planet_orbit') {
    const [mass, light, temp] = stars[orbit.hostSummary.en];
    const a = orbit.orbitalDistanceAu! * AU_KM;
    const hostRadius = SOLAR_RADIUS_KM * Math.sqrt(light) * (5772 / temp) ** 2;
    check(a > hostRadius + p.radiusKm, 'overlapping stellar photosphere');
    const stable = 0.48 * a * Math.cbrt(p.massKg / (3 * mass * SOLAR_MASS));
    if (b.companions.moonCount) {
      check(stable > Math.max(p.radiusKm, 2.44 * p.radiusKm * Math.cbrt(p.densityGcm3 / 3)), 'no stable moon orbit');
    }
    if (visual.hasRings) check(visual.ringOuter * p.radiusKm <= stable * 1.00000001, 'ring outside stable zone');
    if (orbit.synchronousRotationHours !== undefined) {
      const hours = 24 * 365.25 * Math.sqrt(orbit.orbitalDistanceAu! ** 3 / mass);
      check(Math.abs(p.rotationPeriodHours / hours - 1) < 1e-8, 'synchronous day length');
    }
  }
  if (b.category === 'terrestrial' || b.subtype === 'sub_neptune') {
    check(air.pressureAtm === p.atmosphereAtm, 'surface pressure');
    const gases = air.composition;
    if (air.hasAtmosphere && gases.length && gases.every(g => gasMass[g.formula])) {
      const total = gases.reduce((n, g) => n + g.percent, 0);
      const mu = gases.reduce((n, g) => n + g.percent * gasMass[g.formula], 0) / total;
      const heightKm = 8.314462618 * p.surfaceTempK / (mu * 9.80665 * p.surfaceGravityG);
      check(Math.abs(air.scaleHeightKm / heightKm - 1) < 0.00051, 'gas mixture scale height');
    }
    if (p.surfaceTempK >= 5000 && p.atmosphereAtm <= 1) {
      check(!ocean.hasOcean && bio.solvent !== 'magma_silicate' && visual.lavaLevel === 0, 'exposed melt in rock vapor');
    }
  }
  for (const { id } of b.anomalies) {
    if (id === 'magma_lock') check(!!orbit.synchronousRotationHours && !ocean.isSubsurface && ocean.composition[0]?.formula === 'SiO₂', id);
    if (id === 'subglacial' || id === 'vent_replicators') check(ocean.hasOcean && ocean.isSubsurface, id);
    if (id === 'ring_spokes' || id === 'tidal_stream') check(visual.hasRings, id);
  }
  if (bio.civStatus === 'extinct_relic') check(!bio.hasCityLights && /relic/i.test(bio.archetypeName.en), 'active-city relic');
  if (bio.biochemistry === 'carbon_water') check(!/硅基|硅氧烷脂质微球/.test(bio.ecologySummary.zh), 'biosphere backbone');
  if (spectra[b.subtype] && b.timeSliceIndex === 8) check(spectra[b.subtype].includes(p.spectralClass![0]), 'main-sequence spectral type');
  if (b.category === 'black_hole' && b.timeSliceIndex === 15) {
    check(p.luminositySolar < 1 && visual.accretionIntensity === 0, 'dormant accretion disk');
  }
}

describe('repeatable system survey', () => {
  it('checks 128 identities per subtype across all sixteen epochs', () => {
    let observations = 0;
    for (const [index, subtype] of SUBTYPES.entries()) {
      for (let n = 0; n < 128; n++) {
        const bytes = hash('cbg-readonly-20261207:' + index + ':' + n);
        const seedHi = ((bytes.readUInt32LE(0) & 0xffffff00) | index) >>> 0;
        const seedLo = bytes.readUInt32LE(4);
        let first: CelestialBody | undefined, previousAge = -1;
        for (let timeSliceIndex = 0; timeSliceIndex < 16; timeSliceIndex++) {
          const b = generateBodyFromIdentity({ isReal: false, seedHi, seedLo, timeSliceIndex });
          first ??= b;
          if (b.subtype !== subtype.id || b.physics.ageGyr < previousAge ||
              b.orbitalDetail.kind !== first.orbitalDetail.kind ||
              b.orbitalDetail.orbitalDistanceAu !== first.orbitalDetail.orbitalDistanceAu ||
              (b.orbitalDetail.kind === 'planet_orbit' && b.orbitalDetail.hostSummary.en !== first.orbitalDetail.hostSummary.en))
            throw new Error('Discontinuous evolutionary track: ' + encodeShareCode(b));
          previousAge = b.physics.ageGyr;
          checkObservation(b);
          observations++;
        }
      }
    }
    expect(observations).toBe(73728);
  }, 120_000);

  it('replays all thirteen packs, share identities, life guarantees and pity counters', () => {
    let cards = 0, lifeCards = 0;
    for (const pack of Object.values(PACK_CATALOG)) {
      const count = pack.guaranteeLife ? 2 : pack.id === 'deep_basic' ? 10 : pack.cardCount;
      const draws = pack.guaranteeLife ? 1000 : pack.id === 'deep_basic' ? 200 : 40;
      let pity = { ...INITIAL_PITY };
      for (let i = 0; i < draws; i++) {
        const entropy = hash('cbg-actual-20261207:' + pack.id + ':' + i).readUInt32LE(0);
        const rolled = rollPack(pack.id, count, 30, pity, entropy, 'granted');
        for (const b of rolled.bodies) {
          const code = encodeShareCode(b), identity = decodeShareCode(code);
          if (!identity.ok || JSON.stringify(generateBodyFromIdentity(identity.data)) !== JSON.stringify(b)) throw new Error('Share mismatch: ' + code);
          const tier = RARITY_ORDER.indexOf(b.rarity);
          if (pack.guaranteeLife) {
            if (!b.biosphere.hasLife || tier < 2) throw new Error('Life pack guarantee: ' + code);
            lifeCards++;
          }
          if (!b.isReal && !b.isFictional) checkObservation(b);
          pity = { sinceSR: tier >= 2 ? 0 : pity.sinceSR + 1, sinceSSR: tier >= 3 ? 0 : pity.sinceSSR + 1,
            sinceUR: tier >= 4 ? 0 : pity.sinceUR + 1 };
          cards++;
        }
        expect(rolled.nextPity).toEqual(pity);
      }
    }
    expect([cards, lifeCards]).toEqual([4920, 2000]);
  }, 120_000);

  it('keeps natural scores ordered as they cross a guaranteed rarity threshold', () => {
    for (const floor of [120, 140]) {
      let previous = -1;
      for (let hundredths = 0; hundredths <= 16000; hundredths++) {
        const raw = hundredths / 100;
        const adjusted = floorAdjustedScore(raw, floor);
        if (adjusted < previous || adjusted < Math.max(raw, floor)) throw new Error('Score reversal at ' + raw);
        previous = adjusted;
      }
    }
    for (const cutoff of [100, 120, 140, 160]) {
      expect(displayScore(cutoff - 0.01)).toBe(cutoff - 1);
      expect(displayScore(cutoff)).toBe(cutoff);
    }
  });

  it('keeps the same orbit while previewing the originally overlapping planet', () => {
    const id = decodeShareCode('20PRY-HTCSA-2NRRR-80000-019VY');
    if (!id.ok) throw new Error(id.error);
    const b = generateBodyFromIdentity(id.data);
    for (const epoch of [0, 3, 8, 15]) {
      const target = generateBodyFromIdentity({ ...id.data, timeSliceIndex: epoch });
      const preview = previewBodyAtEvolutionProgress(b, target.physics.lifeProgress);
      expect(preview.physics).toEqual(target.physics);
      expect(preview.survival).toEqual(target.survival);
      expect(preview.visual).toEqual(target.visual);
    }
    for (const progress of [0, 0.01, 0.5, 1]) {
      const { physics, orbitalDetail } = previewBodyAtEvolutionProgress(b, progress);
      expect(orbitalDetail.orbitalDistanceAu).toBe(b.orbitalDetail.orbitalDistanceAu);
      expect(orbitalDetail.escapeVelocityKmS).toBeCloseTo(Math.sqrt(2 * 6.67430e-11 * physics.massKg / (1000 * physics.radiusKm)) / 1000, 6);
    }
  });

  it('displays zero remaining time and short positive spin periods without rounding up to a day or down to zero', () => {
    expect(formatTimeGyrCN(0, 'zh')).toBe('0 天');
    expect(formatTimeGyrCN(0.5 / 365.25e9, 'en')).toBe('12.0 hr');
    expect(formatSpinPeriod(2 / 60, 'zh')).toBe('2.0 分钟');
  });
});
