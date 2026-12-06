import { acgWorlds } from './fictional/acgWorlds';
import { animeExpansionWorlds } from './fictional/animeExpansionWorlds';
import { gameWorlds } from './fictional/gameWorlds';
import { legacyWorlds } from './fictional/legacyWorlds';
import { popularExpansionWorlds } from './fictional/popularExpansionWorlds';
import { scifiWorlds } from './fictional/scifiWorlds';
import type { FictionalCatalogEntry } from './fictional/helpers';

export type { FictionalCatalogEntry } from './fictional/helpers';

/** Append-only ranges. Each ID is part of the public share-code format. */
export const FICTIONAL_CATALOG: readonly FictionalCatalogEntry[] = [
  ...legacyWorlds,           // 1–20
  ...acgWorlds,              // 21–58
  ...gameWorlds,             // 59–92
  ...scifiWorlds,            // 93–120
  ...animeExpansionWorlds,   // 121–158
  ...popularExpansionWorlds, // 159–200
];

export const FICTIONAL_CATALOG_MAP: ReadonlyMap<number, FictionalCatalogEntry> =
  new Map(FICTIONAL_CATALOG.map(entry => [entry.catalogId, entry]));
