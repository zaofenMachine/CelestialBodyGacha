import { seed64 } from './prng';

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
const WORD = 0xffffffffn;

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
function checksum(payload: bigint): number {
  const bytes = new Uint8Array(14);
  for (let i = 13; i >= 0; i--) {
    bytes[i] = Number(payload & 255n);
    payload >>= 8n;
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
  const header = (1n << 5n) | (BigInt(isReal) << 4n) | (BigInt(Boolean(isFictional)) << 3n);
  const payload = (header << 100n) | (seed64(seedHi, low) << 36n) | (BigInt(timeSliceIndex) << 32n);
  let word = (payload << 16n) | BigInt(checksum(payload));
  let chars = '';
  for (let i = 0; i < 25; i++) {
    chars = ALPHABET[Number(word & 31n)] + chars;
    word >>= 5n;
  }
  return chars.match(/.{5}/g)!.join('-');
}

export function decodeShareCode(code: string): DecodeResult {
  if (typeof code !== 'string') return { ok: false, error: 'format' };
  const input = code.trim().toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');
  if (!/^(?:[0-9A-HJKMNP-TV-Z]{25}|[0-9A-HJKMNP-TV-Z]{5}(?:-[0-9A-HJKMNP-TV-Z]{5}){4})$/.test(input))
    return { ok: false, error: 'format' };
  let word = 0n;
  for (const char of input.replace(/-/g, '')) word = (word << 5n) | BigInt(ALPHABET.indexOf(char));
  const payload = word >> 16n;
  if (Number(word & 65535n) !== checksum(payload)) return { ok: false, error: 'checksum' };
  if (Number(payload >> 105n) !== 1) return { ok: false, error: 'version' };
  if ((payload >> 100n) & 7n || payload & WORD) return { ok: false, error: 'format' };
  const isReal = Boolean((payload >> 104n) & 1n);
  const isFictional = Boolean((payload >> 103n) & 1n);
  const seedHi = Number((payload >> 68n) & WORD),
    seedLo = Number((payload >> 36n) & WORD);
  if ((isReal && isFictional) || ((isReal || isFictional) && !seedLo)) return { ok: false, error: 'format' };
  const data = { isReal, seedHi, seedLo, timeSliceIndex: Number((payload >> 32n) & 15n) };
  if (isFictional) return { ok: true, data: { ...data, isFictional, fictionalCatalogId: seedLo } };
  return { ok: true, data: isReal ? { ...data, realCatalogId: seedLo } : data };
}
