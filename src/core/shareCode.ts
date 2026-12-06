import integer from 'big-integer';
import { seedInteger } from './prng';

export interface BodyIdentity {
  isReal: boolean;
  realCatalogId?: number;
  isFictional?: boolean;
  fictionalCatalogId?: number;
  seedHi: number;
  seedLo: number;
  timeSliceIndex: number;
}
export type DecodeResult =
  { ok: true; data: BodyIdentity } | { ok: false; error: 'format' | 'checksum' | 'version' };

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const WORD = 0xffffffff;

export function crc16Ccitt(bytes: Uint8Array): number {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) crc = ((crc << 1) ^ (crc & 0x8000 ? 0x1021 : 0)) & 0xffff;
  }
  return crc;
}

// The 109 payload bits are right-aligned in fourteen big-endian bytes.
// The three leading zero bits belong only to the CRC input.
function checksum(payload: integer.BigInteger): number {
  const bytes = new Uint8Array(14);
  for (let i = 13; i >= 0; i--) {
    bytes[i] = payload.and(255).toJSNumber();
    payload = payload.shiftRight(8);
  }
  return crc16Ccitt(bytes);
}

function uint(value: number, max: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= max;
}

export function encodeShareCode(params: BodyIdentity): string {
  const { isReal, isFictional, seedHi, seedLo, timeSliceIndex } = params;
  const low = (isReal ? params.realCatalogId : isFictional ? params.fictionalCatalogId : undefined) ?? seedLo;
  if (
    !uint(seedHi, 0xffffffff) ||
    !uint(seedLo, 0xffffffff) ||
    !uint(low, 0xffffffff) ||
    (isReal && isFictional) ||
    ((isReal || isFictional) && low === 0) ||
    !uint(timeSliceIndex, 15)
  )
    throw new RangeError('Invalid card identity');
  const header = 32 | (isReal ? 16 : 0) | (isFictional ? 8 : 0);
  const payload = integer(header).shiftLeft(100).or(seedInteger(seedHi, low).shiftLeft(36)).or(integer(timeSliceIndex).shiftLeft(32));
  let word = payload.shiftLeft(16).or(checksum(payload));
  let chars = '';
  for (let i = 0; i < 25; i++) {
    chars = ALPHABET[word.and(31).toJSNumber()] + chars;
    word = word.shiftRight(5);
  }
  return chars.match(/.{5}/g)!.join('-');
}

export function decodeShareCode(code: string): DecodeResult {
  if (typeof code !== 'string') return { ok: false, error: 'format' };
  const input = code.trim().toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
  if (!/^(?:[0-9A-HJKMNP-TV-Z]{25}|[0-9A-HJKMNP-TV-Z]{5}(?:-[0-9A-HJKMNP-TV-Z]{5}){4})$/.test(input))
    return { ok: false, error: 'format' };
  let word = integer.zero;
  for (const char of input.replace(/-/g, '')) word = word.shiftLeft(5).or(ALPHABET.indexOf(char));
  const payload = word.shiftRight(16);
  if (word.and(65535).toJSNumber() !== checksum(payload)) return { ok: false, error: 'checksum' };
  const header = payload.shiftRight(100).toJSNumber();
  if ((header >>> 5) !== 1) return { ok: false, error: 'version' };
  if ((header & 7) || !payload.and(WORD).isZero()) return { ok: false, error: 'format' };
  const isReal = !!(header & 16), isFictional = !!(header & 8);
  const seedHi = payload.shiftRight(68).and(WORD).toJSNumber();
  const seedLo = payload.shiftRight(36).and(WORD).toJSNumber();
  if ((isReal && isFictional) || ((isReal || isFictional) && !seedLo)) return { ok: false, error: 'format' };
  const data = { isReal, seedHi, seedLo, timeSliceIndex: payload.shiftRight(32).and(15).toJSNumber() };
  if (isFictional) return { ok: true, data: { ...data, isFictional, fictionalCatalogId: seedLo } };
  return { ok: true, data: isReal ? { ...data, realCatalogId: seedLo } : data };
}
