import type { CompactCardRecord } from '../types/celestial';

// Old v1 readers can still read the recent window. Older discoveries use the same compact
// records in column order, keeping names, stars, favorites and seeds without repeated JSON keys.
const RECENT_LIMIT = 1200;
const fields: readonly (keyof CompactCardRecord)[] = [
  'uid', 'isReal', 'realCatalogId', 'isFictional', 'fictionalCatalogId', 'fictionalWork', 'fictionalMedium',
  'seedHi', 'seedLo', 'timeSliceIndex', 'rarity', 'subtype', 'category', 'score', 'obtainedAt',
  'favorite', 'source', 'customName', 'lifeComplexity', 'solvent', 'biochemistry', 'hasDysonSwarm',
];

export function packCards(cards: CompactCardRecord[]) {
  if (cards.length <= RECENT_LIMIT) return { cards };
  const older = cards.slice(RECENT_LIMIT);
  const columns = fields.filter(k => older.some(c => c[k] != null));
  return {
    cards: cards.slice(0, RECENT_LIMIT),
    cardArchive: { columns, rows: older.map(c => columns.map(k => c[k] ?? null)) },
  };
}

export function unpackCards(cards: unknown, archive: unknown): CompactCardRecord[] {
  if (!Array.isArray(cards)) throw new Error('Missing card list');
  if (archive === undefined) return cards;
  const { columns, rows } = archive as { columns: (keyof CompactCardRecord)[]; rows: unknown[][] };
  if (!Array.isArray(columns) || !columns.every(k => fields.includes(k)) || new Set(columns).size !== columns.length ||
      !Array.isArray(rows)) throw new Error('Invalid card archive');
  return cards.concat(rows.map(row => {
    if (!Array.isArray(row) || row.length !== columns.length) throw new Error('Invalid archived card');
    const card: Record<string, unknown> = {};
    columns.forEach((key, i) => { if (row[i] !== null) card[key] = row[i]; });
    return card;
  }));
}
