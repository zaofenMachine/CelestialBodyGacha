import { generateBodyFromIdentity } from '../src/core/generator';
import { CelestialRenderer } from '../src/render/shaderRenderer';
import { stillFrame } from '../src/render/renderFrame';
import type { PackId } from '../src/types/celestial';

const catalog: Record<PackId, number> = {
  deep_basic: 1, solar_nostalgia: 14, deep_rare: 2, goldilocks_habitable: 9,
  fictional_multiverse: 4, compact_abyss: 8, legendary_gravwave: 3, market_orion: 19, market_exoplanet: 23,
  market_remnant: 22, market_local_group: 4, market_comet_swarm: 39, market_ancient_giants: 7,
};

export async function bakeCovers() {
  const canvas = document.createElement('canvas');
  const renderer = new CelestialRenderer(canvas, document.baseURI);
  const images: Record<string, string> = {};
  for (const [id, catalogId] of Object.entries(catalog)) {
    const fictional = id === 'fictional_multiverse';
    const { visual } = generateBodyFromIdentity({
      isReal: !fictional, isFictional: fictional, seedHi: 0, seedLo: catalogId, timeSliceIndex: fictional ? 0 : 4,
    });
    const inMarket = fictional || id.startsWith('market_') || ['goldilocks_habitable', 'deep_rare', 'solar_nostalgia'].includes(id);
    for (const size of inMarket ? [120, 220] : [220]) {
      const frame = stillFrame(visual, size, 'reference');
      const state = await renderer.prepare(frame);
      if (!state.complete) throw new Error('Missing cover textures for ' + id);
      renderer.draw(frame, state);
      images[id + '-' + size + '.png'] = canvas.toDataURL('image/png').split(',')[1];
    }
  }
  return images;
}
