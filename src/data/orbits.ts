// Representative semimajor axes and sidereal periods, at the catalog observation epoch.
// NASA planetary fact sheets: https://nssdc.gsfc.nasa.gov/planetary/factsheet/
// JPL satellite elements and small-body orbits: https://ssd.jpl.nasa.gov/sats/elem/
// https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html
export const DAYS_PER_YEAR = 365.25;
export const AU_KM = 149_597_870.7;

interface CatalogOrbit {
  au: number;
  days: number;
  tilt?: number;
  host?: string;
  luminosity?: number; // host in solar units, for the irradiation-zone estimate
}

export const CATALOG_ORBITS: Readonly<Partial<Record<number, CatalogOrbit>>> = {
  1:  { au: 1, days: 365.25, tilt: 23.4 }, // Earth
  13: { au: 5.20, days: 11.86 * DAYS_PER_YEAR, tilt: 3.1 },
  14: { au: 9.58, days: 29.45 * DAYS_PER_YEAR, tilt: 26.7 },
  18: { au: 2.92, days: 5 * DAYS_PER_YEAR }, // Psyche
  35: { au: 1.52, days: 687, tilt: 25.2 },
  36: { au: 0.72, days: 224.7, tilt: 177.4 },
  37: { au: 0.39, days: 88, tilt: 0.03 },
  38: { au: 39.5, days: 248 * DAYS_PER_YEAR, tilt: 119.5 },
  39: { au: 17.8, days: 75.3 * DAYS_PER_YEAR }, // Halley
  42: { au: 2.77, days: 4.60 * DAYS_PER_YEAR, tilt: 4 },
  45: { au: 44.6, days: 298 * DAYS_PER_YEAR, tilt: 98 }, // Arrokoth
  46: { au: 2.52, days: 4 * DAYS_PER_YEAR }, // 2024 YR4
  47: { au: 19.2, days: 84 * DAYS_PER_YEAR, tilt: 97.8 },
  48: { au: 30.1, days: 164.8 * DAYS_PER_YEAR, tilt: 28.3 },
  54: { au: 2.36, days: 3.63 * DAYS_PER_YEAR, tilt: 27.5 }, // Vesta
  55: { au: 1.13, days: 437, tilt: 178 }, // Bennu
  56: { au: 0.92, days: 324 }, // Apophis
  57: { au: 3.46, days: 6.44 * DAYS_PER_YEAR }, // 67P
  58: { au: 186, days: 2534 * DAYS_PER_YEAR }, // Hale-Bopp
  70: { au: 1.19, days: 474, tilt: 172 }, // Ryugu
  // Rounded published solutions from the NASA Exoplanet Archive (planetary obliquities unknown).
  // K2-18 b uses Cloutier et al. 2019: https://exoplanetarchive.ipac.caltech.edu/overview/K2-18
  9:  { au: 1.05, days: 385, host: 'Kepler-452 · G2V', luminosity: 1.2 },
  10: { au: 0.029, days: 6.1, host: 'TRAPPIST-1 · M8V', luminosity: 0.00055 },
  23: { au: 0.031, days: 2.22, host: 'HD 189733 A · K2V', luminosity: 0.33 },
  24: { au: 0.015, days: 17.7 / 24, host: '55 Cancri A · G8V', luminosity: 0.58 },
  30: { au: 0.159, days: 32.9, host: 'K2-18 · M2.5V', luminosity: 0.023 },
  31: { au: 0.049, days: 11.2, host: 'Proxima Centauri · M5.5V', luminosity: 0.00155 },
  32: { au: 0.023, days: 1.09, host: 'WASP-12 · G0V', luminosity: 3.4 },
  62: { au: 0.073, days: 12.9, host: 'Gliese 581 · M3V', luminosity: 0.013 },
  68: { au: 0.015, days: 1.58, host: 'Gliese 1214 · M4.5V', luminosity: 0.0033 },
  69: { au: 0.052, days: 4.23, host: '51 Pegasi · G5V', luminosity: 1.35 },
};

// The parent name comes from the same companion system used by the dossier.
export const CATALOG_MOONS: Readonly<Partial<Record<number, { km: number; days: number; tilt?: number }>>> = {
  15: { km: 671_100, days: 3.55 }, // Europa
  16: { km: 1_221_870, days: 15.9 }, // Titan
  34: { km: 384_400, days: 27.3, tilt: 6.7 }, // Moon, relative to its orbit
  43: { km: 9_376, days: 0.319 }, // Phobos
  44: { km: 238_020, days: 1.37 }, // Enceladus
  49: { km: 421_700, days: 1.77 }, // Io
  50: { km: 1_070_400, days: 7.15 }, // Ganymede
  51: { km: 1_882_700, days: 16.69 }, // Callisto
  52: { km: 354_759, days: 5.88 }, // Triton (retrograde orbit)
  53: { km: 19_591, days: 6.39 }, // Charon, center-to-center
};
