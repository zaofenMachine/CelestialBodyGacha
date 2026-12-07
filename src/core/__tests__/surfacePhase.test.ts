import { describe, expect, it } from 'vitest';
import { generateBodyFromIdentity } from '../generator';
import { decodeShareCode, encodeShareCode } from '../shareCode';
import { calculateSurvival } from '../survival';
import { supercriticalFluid, supportsMagmaSea, supportsSurfaceLiquid } from '../surfacePhase';

const coldCode = '20V8V-7W4AZ-GD7PK-G0000-00DKY';
const hotCode = '21ZBV-VP415-34KSM-G0000-01Y3A';

function fromCode(code: string) {
  const identity = decodeShareCode(code);
  if (!identity.ok) throw new Error('Invalid test identity');
  return generateBodyFromIdentity(identity.data);
}

describe('observed climate of a procedural life card', () => {
  it('reconstructs both player cards independently, including after inspecting the other card', () => {
    const cold = fromCode(coldCode), hot = fromCode(hotCode);
    expect(cold).toMatchObject({ name: { en: 'K2-3194 f' }, biosphere: { solvent: 'dry_lithic', complexity: 'multicellular' },
      visual: { oceanLevel: 0 }, oceanDetail: { hasOcean: false } });
    expect(hot).toMatchObject({ name: { en: 'K2-4411 f' }, biosphere: { solvent: 'sulfuric_cloud', complexity: 'unicellular' },
      visual: { oceanLevel: 0 }, oceanDetail: { hasOcean: false } });
    expect(Math.round(cold.physics.surfaceTempK)).toBe(163);
    expect(cold.atmosphereDetail.composition[0].formula).toBe('N₂');
    expect(cold.atmosphereDetail.summary.zh).toContain('寒冷');
    expect(hot.atmosphereDetail.composition[0].formula).toBe('CO₂');
    expect(Math.round(hot.physics.surfaceTempK)).toBe(547);
    expect(hot.survival.verdict.zh).toContain('273°C');
    for (const b of [cold, hot]) {
      expect(b.atmosphereDetail.pressureAtm).toBe(b.physics.atmosphereAtm);
      expect(fromCode(encodeShareCode(b))).toStrictEqual(b);
    }
  });

  it('honors pressure-dependent boiling, triple points and critical endpoints', () => {
    expect(supportsSurfaceLiquid('liquid_methane', 94, 1.45)).toBe(true);
    expect(supportsSurfaceLiquid('liquid_methane', 163, 0.32)).toBe(false);
    expect(supportsSurfaceLiquid('liquid_methane', 547, 8.32)).toBe(false);
    expect(supportsSurfaceLiquid('liquid_water', 373.15, 1)).toBe(true);
    expect(supportsSurfaceLiquid('liquid_water', 373.15, 0.1)).toBe(false);
    expect(supportsSurfaceLiquid('liquid_co2', 220, 1)).toBe(false);
    expect(supportsSurfaceLiquid('liquid_co2', 304.13, 100)).toBe(false);
    expect(supportsSurfaceLiquid('liquid_nitrogen', 60, 1)).toBe(false);
    const p = fromCode(hotCode).physics;
    expect(supercriticalFluid(p)).toBeUndefined();
    expect(supercriticalFluid({ ...p, atmosphereAtm: 90 })).toBe('scCO₂');
    expect(supercriticalFluid({ ...p, surfaceTempK: 670, atmosphereAtm: 250 })).toBe('scH₂O');
  });

  it('reads the largest actual gas fraction for a cold survival assessment', () => {
    const b = fromCode(coldCode);
    const mix = { ...b.atmosphereDetail, composition: [
      { formula: 'N₂', name: { zh: '氮气', en: 'Nitrogen' }, percent: 18, color: '' },
      { formula: 'Ar', name: { zh: '氩气', en: 'Argon' }, percent: 82, color: '' },
    ] };
    const s = calculateSurvival(b.physics, b.category, b.subtype, [], false, undefined, b.biosphere, mix, b.oceanDetail);
    expect(s.verdict.zh).toContain('氩气');
    expect(s.verdict.en).toContain('argon');
  });

  it('distinguishes exposed silicate melt from vapor at the same temperature', () => {
    expect(supportsMagmaSea(1000, 100)).toBe(false);
    expect(supportsMagmaSea(2200, 1)).toBe(true);
    expect(supportsMagmaSea(2200, 0.00001)).toBe(false);
    expect(supportsMagmaSea(5658, 0.666)).toBe(false);
    const vapor = fromCode('20F7B-9PD0P-30QPC-G0000-00N2J');
    expect(vapor).toMatchObject({ biosphere: { hasLife: false }, oceanDetail: { hasOcean: false }, visual: { lavaLevel: 0 } });
  });

  it('keeps pressure, exposed seas, badges and ecology consistent across seeded survey epochs', () => {
    const liquids = { 'H₂O': 'liquid_water', 'CH₄': 'liquid_methane', 'NH₃': 'liquid_ammonia',
      'CO₂(l)': 'liquid_co2', 'N₂': 'liquid_nitrogen' } as const;
    for (let seed = 0; seed < 192; seed++) for (let epoch = 0; epoch < 16; epoch++) {
      const b = generateBodyFromIdentity({ isReal: false, seedHi: seed, seedLo: (seed * 2654435761 + 17) >>> 0, timeSliceIndex: epoch });
      if (b.category !== 'terrestrial' && b.subtype !== 'sub_neptune') continue;
      expect(b.atmosphereDetail.pressureAtm).toBe(b.physics.atmosphereAtm);
      const o = b.oceanDetail;
      if (b.visual.oceanLevel > 0) expect(o.hasOcean && !o.isSubsurface).toBe(true);
      if (!o.hasOcean || o.isSubsurface) continue;
      const primary = o.composition[0].formula;
      const liquid = liquids[primary as keyof typeof liquids];
      if (liquid) {
        expect(supportsSurfaceLiquid(liquid, b.physics.surfaceTempK, b.physics.atmosphereAtm), b.uid).toBe(true);
        if (b.biosphere.hasLife) expect(b.biosphere.solvent).toBe(liquid);
      } else if (primary.startsWith('sc')) {
        expect(supercriticalFluid(b.physics), b.uid).toBe(primary);
        expect(b.visual.supercriticalSheen).toBeGreaterThan(0);
      } else {
        expect(primary).toBe('SiO₂');
        expect(b.physics.surfaceTempK).toBeGreaterThanOrEqual(1200);
      }
    }
  });
});
