import type { CelestialCategory, CelestialSubtypeId, PhysicsData, SolventType } from '../types/celestial';
import { exp, ln, log10, pow10 } from './prng';

type Liquid = 'liquid_water' | 'liquid_ammonia' | 'liquid_methane' | 'liquid_co2' | 'liquid_nitrogen';
type PhasePoint = readonly [kelvin: number, atm: number];
interface PhaseEnvelope {
  triple: PhasePoint;
  boilingK?: number;
  critical: PhasePoint;
}

// Pure-fluid reference points from https://webbook.nist.gov/chemistry/fluid/ (K and atm).
// Interpolate log saturation pressure against 1/T. This is a surface-habitat screen,
// based on the dominant fluid. Buried reservoirs use separate habitat rules.
const phases: Record<Liquid, PhaseEnvelope> = {
  liquid_water: { triple: [273.16, 0.00604], boilingK: 373.15, critical: [647.096, 217.75] },
  liquid_ammonia: { triple: [195.5, 0.0598], boilingK: 239.82, critical: [405.4, 111.8] },
  liquid_methane: { triple: [90.69, 0.115], boilingK: 111.66, critical: [190.56, 45.39] },
  liquid_co2: { triple: [216.59, 5.12], critical: [304.13, 72.81] },
  liquid_nitrogen: { triple: [63.15, 0.124], boilingK: 77.36, critical: [126.19, 33.52] },
};

export function supportsSurfaceLiquid(liquid: Liquid, tempK: number, pressureAtm: number): boolean {
  const { triple, boilingK, critical } = phases[liquid];
  if (!Number.isFinite(tempK) || !Number.isFinite(pressureAtm)) return false;
  if (tempK < triple[0] || tempK >= critical[0] || pressureAtm < triple[1]) return false;
  let low = triple, high = critical;
  if (boilingK !== undefined) {
    if (tempK <= boilingK) high = [boilingK, 1];
    else low = [boilingK, 1];
  }
  if (pressureAtm >= high[1]) return true;
  const fraction = (1 / low[0] - 1 / tempK) / (1 / low[0] - 1 / high[0]);
  return pressureAtm >= low[1] * exp(fraction * ln(high[1] / low[1]));
}

function fitsLiquidHabitat(liquid: Liquid, tempK: number, pressureAtm: number): boolean {
  // The ammonia ecology templates describe ice coasts as well as a liquid sea.
  return (liquid !== 'liquid_ammonia' || tempK < 273.16) && supportsSurfaceLiquid(liquid, tempK, pressureAtm);
}

export function supercriticalFluid(p: PhysicsData): 'scH₂O' | 'scCO₂' | undefined {
  for (const liquid of ['liquid_water', 'liquid_co2'] as const) {
    const [t, pressure] = phases[liquid].critical;
    if (p.surfaceTempK > t && p.atmosphereAtm > pressure) return liquid === 'liquid_water' ? 'scH₂O' : 'scCO₂';
  }
}

// Screening model for silicate-rich melts. Between 2000 and 4000 K use the
// bulk-silicate-Earth fit in Visscher & Fegley (2013), eq. 6. Above 4000 K
// and below 2000 K use the silica vapor-pressure slope (eq. 1), continuous at each join.
export function supportsMagmaSea(tempK: number, pressureAtm: number): boolean {
  if (!Number.isFinite(tempK) || !Number.isFinite(pressureAtm) || tempK < 1200 || tempK > 6000 || pressureAtm <= 0) return false;
  const t = Math.max(2000, Math.min(tempK, 4000));
  const pressureBar = pow10(-51.17 - 1048.8 / t + 14.60 * log10(t));
  const correction = tempK === t ? 1 : exp(60300 * (1 / t - 1 / tempK));
  return pressureAtm * 1.01325 >= pressureBar * correction;
}

export function resolveSurfaceHabitat(
  category: CelestialCategory, subtype: CelestialSubtypeId, p: PhysicsData, preferred: SolventType,
): SolventType {
  const t = p.surfaceTempK, pressure = p.atmosphereAtm;
  if (subtype === 'sub_neptune') {
    return preferred === 'supercritical_ocean' && supercriticalFluid(p) ? preferred : 'gas_cloud_deck';
  }
  if (category !== 'terrestrial') return preferred;

  if (t >= 1200 && !supportsMagmaSea(t, pressure)) return 'none';
  const hasIceReservoir = (subtype === 'ice_moon' || subtype === 'ocean_world') && t < phases.liquid_water.triple[0];
  const acidClouds = t >= 350 && t <= 950 && pressure >= 1;
  if (preferred === 'subsurface_water_ammonia' && hasIceReservoir) return preferred;
  if (preferred === 'sulfuric_cloud' && acidClouds) return preferred;
  if (preferred === 'magma_silicate' && t >= 1200) return preferred;
  if (preferred === 'dry_lithic' || preferred === 'radiosynthetic_vacuum') {
    return pressure < 0.0005 ? 'radiosynthetic_vacuum' : 'dry_lithic';
  }
  if (preferred in phases && fitsLiquidHabitat(preferred as Liquid, t, pressure)) return preferred;
  if (supercriticalFluid(p)) return 'supercritical_ocean';

  // Keep a water-rich world wet beneath its ice, without painting liquid on the surface.
  if (hasIceReservoir && subtype === 'ocean_world') return 'subsurface_water_ammonia';
  for (const liquid of ['liquid_methane', 'liquid_nitrogen', 'liquid_water', 'liquid_ammonia', 'liquid_co2'] as const) {
    if (fitsLiquidHabitat(liquid, t, pressure)) return liquid;
  }
  if (hasIceReservoir) return 'subsurface_water_ammonia';
  if (t >= 1200) return 'magma_silicate';
  if (acidClouds) return 'sulfuric_cloud';
  return pressure < 0.0005 ? 'radiosynthetic_vacuum' : 'dry_lithic';
}
