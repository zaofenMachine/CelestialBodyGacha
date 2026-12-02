/** Stateless seed derivation. A stream belongs to one purpose (physics, paint, or draws). */
export type RandomSource = () => number;
const MASK64 = (1n << 64n) - 1n;
const STEP = 0x9e3779b97f4a7c15n;
const U32 = 0x100000000;

function mix64(x: bigint): bigint {
  x = ((x ^ (x >> 30n)) * 0xbf58476d1ce4e5b9n) & MASK64;
  x = ((x ^ (x >> 27n)) * 0x94d049bb133111ebn) & MASK64;
  return x ^ (x >> 31n);
}

export function splitMix64(seed: bigint): () => bigint {
  let state = seed & MASK64;
  return () => mix64((state = (state + STEP) & MASK64));
}

export function seed64(hi: number, lo: number): bigint {
  return (BigInt(hi >>> 0) << 32n) | BigInt(lo >>> 0);
}

export function idHex(hi: number, lo: number): string {
  return seed64(hi, lo).toString(16).padStart(16, '0').toUpperCase();
}

/** Xoshiro128** with four non-correlated words expanded by SplitMix64. */
export function createRng(seedHi: number, seedLo: number, salt = 0): RandomSource {
  const next = splitMix64(seed64(seedHi, seedLo) ^ mix64(BigInt(salt >>> 0)));
  const first = next(),
    second = next();
  let a = Number(first >> 32n),
    b = Number(first & 0xffffffffn);
  let c = Number(second >> 32n),
    d = Number(second & 0xffffffffn);
  return () => {
    const five = Math.imul(b, 5);
    const result = Math.imul((five << 7) | (five >>> 25), 9);
    const t = b << 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = (d << 11) | (d >>> 21);
    return (result >>> 0) / U32;
  };
}

export function hashStringToSeed64(input: string): { seedHi: number; seedLo: number; idHex: string } {
  const bytes = new TextEncoder().encode(input.normalize('NFC'));
  let hash = 0xcbf29ce484222325n;
  for (const byte of bytes) hash = ((hash ^ BigInt(byte)) * 0x100000001b3n) & MASK64;
  const mixed = mix64(hash ^ ((BigInt(bytes.length) * STEP) & MASK64));
  const seedHi = Number(mixed >> 32n),
    seedLo = Number(mixed & 0xffffffffn);
  return { seedHi, seedLo, idHex: idHex(seedHi, seedLo) };
}

// ECMAScript permits platform-specific libm results. Use binary64 arithmetic and
// integer powers of two for transcendental functions that enter a card identity.
const binary = new DataView(new ArrayBuffer(8));
const LN2 = 0.6931471805599453;
export function ln(value: number): number {
  if (!(value > 0 && Number.isFinite(value))) throw new RangeError('Logarithm requires a positive finite value');
  binary.setFloat64(0, value);
  let exponent = ((binary.getUint32(0) >>> 20) & 2047) - 1023;
  let mantissa = value / 2 ** exponent;
  if (mantissa > 1.4142135623730951) {
    mantissa *= 0.5;
    exponent++;
  }
  const z = (mantissa - 1) / (mantissa + 1),
    zz = z * z;
  let term = z,
    sum = z;
  for (let i = 3; i <= 25; i += 2) {
    term *= zz;
    sum += term / i;
  }
  return exponent * LN2 + 2 * sum;
}

export function exp(value: number): number {
  const exponent = Math.round(value / LN2);
  const rest = value - exponent * LN2;
  let series = 1;
  for (let i = 16; i > 0; i--) series = 1 + (rest * series) / i;
  return series * 2 ** exponent;
}

export const log10 = (n: number) => ln(n) / 2.302585092994046;
export const pow10 = (n: number) => exp(n * 2.302585092994046);
export const clamp = (n: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
export const lerp = (lo: number, hi: number, t: number) => lo + (hi - lo) * t;
export const significant = (n: number) => Number(n.toPrecision(12));

export const randFloat = (rng: RandomSource): number => rng();
export const randRange = (rng: RandomSource, min: number, max: number): number => lerp(min, max, rng());
export const randInt = (rng: RandomSource, min: number, max: number): number =>
  min + Math.floor(rng() * (max - min + 1));

export function randLogRange(rng: RandomSource, min: number, max: number): number {
  if (min === max) return min;
  if (min < 0 || max < min) throw new RangeError('Invalid logarithmic interval');
  if (min === 0 && rng() < 0.125) return 0;
  return exp(randRange(rng, ln(min || max * 1e-6), ln(max)));
}

export function pickOne<T>(rng: RandomSource, values: readonly T[]): T {
  if (!values.length) throw new RangeError('Empty sample');
  return values[randInt(rng, 0, values.length - 1)];
}

export function pickWeighted<T>(rng: RandomSource, values: readonly T[], weight: (item: T) => number): T {
  let sum = 0,
    last = -1;
  for (let i = 0; i < values.length; i++) {
    const w = weight(values[i]);
    if (w < 0 || !Number.isFinite(w)) throw new RangeError('Invalid sample weight');
    sum += w;
    if (w > 0) last = i;
  }
  if (last < 0) throw new RangeError('No positive sample weight');
  let draw = rng() * sum;
  for (const value of values) {
    draw -= weight(value);
    if (draw < 0) return value;
  }
  return values[last];
}
