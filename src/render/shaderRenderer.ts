import type {
  CelestialCategory,
  NightGlowMode,
  PlanetBiomeStyle,
  RingStyle,
  SpecialShape,
  VisualParams,
} from '../types/celestial';
import fragment from './celestial.frag.glsl?raw';
import type { RenderFrame, RenderQuality } from './renderFrame';

const CATEGORY_TO_INT: Record<CelestialCategory, number> = {
  small_body: 0,
  terrestrial: 1,
  gas_giant: 2,
  star: 3,
  compact: 4,
  black_hole: 5,
};

const SPECIAL_SHAPE_TO_INT: Record<SpecialShape, number> = { none: 0, death_star: 1, halo_ring: 2 };

const BIOME_TO_INT: Record<PlanetBiomeStyle, number> = {
  temperate: 0,
  desert: 1,
  ice: 2,
  barren: 3,
  lava: 4,
  exotic_sea: 5,
  eyeball: 6,
};

const NIGHT_GLOW_TO_INT: Record<NightGlowMode, number> = {
  none: 0,
  biolum: 1,
  cities: 2,
  lava_vents: 3,
  ecumenopolis: 4,
};

const RING_STYLE_TO_INT: Record<RingStyle, number> = {
  delicate_uranus: 0,
  faint_gossamer: 1,
  twin_shepherd: 2,
  saturn_classic: 3,
  dusty_debris: 4,
  super_ring: 5,
};

const VERTEX_SHADER_SRC = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

interface UniformLocations {
  uResolution: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uType: WebGLUniformLocation | null;
  uSpecialShape: WebGLUniformLocation | null;
  uOrbit: WebGLUniformLocation | null;
  uZoom: WebGLUniformLocation | null;
  uSeed: WebGLUniformLocation | null;
  uPrimary: WebGLUniformLocation | null;
  uSecondary: WebGLUniformLocation | null;
  uAccent: WebGLUniformLocation | null;
  uAtmoColor: WebGLUniformLocation | null;
  uAtmoIntensity: WebGLUniformLocation | null;
  uHasRings: WebGLUniformLocation | null;
  uRingTilt: WebGLUniformLocation | null;
  uRingInner: WebGLUniformLocation | null;
  uRingOuter: WebGLUniformLocation | null;
  uRingDensity: WebGLUniformLocation | null;
  uRingOpticalDepth: WebGLUniformLocation | null;
  uRingStyle: WebGLUniformLocation | null;
  uCloudCover: WebGLUniformLocation | null;
  uOceanLevel: WebGLUniformLocation | null;
  uLavaLevel: WebGLUniformLocation | null;
  uIceLevel: WebGLUniformLocation | null;
  uCraterDepth: WebGLUniformLocation | null;
  uDeform: WebGLUniformLocation | null;
  uCometTail: WebGLUniformLocation | null;
  uSpinSpeed: WebGLUniformLocation | null;
  uAxialTilt: WebGLUniformLocation | null;
  uNoiseFreq: WebGLUniformLocation | null;
  uBandIntensity: WebGLUniformLocation | null;
  uStormSpot: WebGLUniformLocation | null;
  uCorona: WebGLUniformLocation | null;
  uTempK: WebGLUniformLocation | null;
  uJetIntensity: WebGLUniformLocation | null;
  uDipole: WebGLUniformLocation | null;
  uAccretion: WebGLUniformLocation | null;
  uDoppler: WebGLUniformLocation | null;
  uBiomeStyle: WebGLUniformLocation | null;
  uOceanColor: WebGLUniformLocation | null;
  uShallowOceanColor: WebGLUniformLocation | null;
  uFloraColor: WebGLUniformLocation | null;
  uBiosphereCoverage: WebGLUniformLocation | null;
  uCloudColor: WebGLUniformLocation | null;
  uNightGlowMode: WebGLUniformLocation | null;
  uNightGlowColor: WebGLUniformLocation | null;
  uNightGlowIntensity: WebGLUniformLocation | null;
  uAuroraIntensity: WebGLUniformLocation | null;
  uAuroraColor: WebGLUniformLocation | null;
  uIceLineae: WebGLUniformLocation | null;
  uRayleigh: WebGLUniformLocation | null;
  uDysonSwarm: WebGLUniformLocation | null;
  uSupercritical: WebGLUniformLocation | null;
  uSurfaceTex: WebGLUniformLocation | null;
  uNightTex: WebGLUniformLocation | null;
  uAuxTex: WebGLUniformLocation | null;
  uHasSurfaceTex: WebGLUniformLocation | null;
  uSurfaceMaterial: WebGLUniformLocation | null;
  uHasNightTex: WebGLUniformLocation | null;
  uHasAuxTex: WebGLUniformLocation | null;
}
interface Program {
  program: WebGLProgram;
  locations: UniformLocations;
}

type Surface = HTMLCanvasElement | OffscreenCanvas;
type Texture = { texture: WebGLTexture | null; retryAfter: number };

export class CelestialRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly dummy: WebGLTexture;
  private readonly vao: WebGLVertexArrayObject;
  private readonly programs = new Map<string, { pending: Promise<Program>; ready?: Program }>();
  private readonly textures = new Map<string, Promise<Texture>>();
  private lastCompileMs: number | undefined;

  consumeCompileMs(): number | undefined {
    const ms = this.lastCompileMs;
    this.lastCompileMs = undefined;
    return ms;
  }

  constructor(readonly canvas: Surface, private readonly assetBase: string) {
    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: true, depth: false, preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('WebGL2 unavailable');
    this.gl = gl;
    const dummy = gl.createTexture();
    const vao = gl.createVertexArray();
    if (!dummy || !vao) throw new Error('Unable to initialize WebGL2');
    this.dummy = dummy;
    this.vao = vao;
    gl.bindTexture(gl.TEXTURE_2D, dummy);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  }

  private async compileProgram(body: number, textured: boolean, compactLoops: boolean, analytic: boolean): Promise<Program> {
    const gl = this.gl;
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const textureCondition = body === -1 ? '(uHasSurfaceTex > 0.5)' : String(textured);
    const defines = [
      '#version 300 es', '#define BODY ' + body, '#define HAS_SURFACE_TEXTURE ' + textureCondition,
      compactLoops ? '#define THUMBNAIL_LOOPS' : '',
      analytic ? '#define ANALYTIC_SHAPES' : '',
    ].join('\n');
    const shader = (type: number, source: string) => {
      const sh = gl.createShader(type);
      if (!sh) throw new Error('Unable to create celestial shader');
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      return sh;
    };
    const prog = gl.createProgram();
    if (!prog) throw new Error('Unable to create celestial program');
    const vs = shader(gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
    const fs = shader(gl.FRAGMENT_SHADER, fragment.replace('#version 300 es', defines));
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    const parallel = gl.getExtension('KHR_parallel_shader_compile');
    if (parallel) {
      gl.flush();
      while (!gl.getProgramParameter(prog, parallel.COMPLETION_STATUS_KHR)) {
        if (gl.isContextLost()) throw new Error('Celestial context lost');
        await new Promise(resolve => setTimeout(resolve, 8));
      }
    }
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const error = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error(error || 'Unable to link celestial shader');
    }
    if (typeof performance !== 'undefined') {
      this.lastCompileMs = performance.now() - t0;
    }
    const u = (name: string) => gl.getUniformLocation(prog, name);
    const locations: UniformLocations = {
      uResolution: u('uResolution'),
      uTime: u('uTime'),
      uType: u('uType'),
      uSpecialShape: analytic ? u('uSpecialShape') : null,
      uOrbit: u('uOrbit'),
      uZoom: u('uZoom'),
      uSeed: u('uSeed'),
      uPrimary: u('uPrimary'),
      uSecondary: u('uSecondary'),
      uAccent: u('uAccent'),
      uAtmoColor: u('uAtmoColor'),
      uAtmoIntensity: u('uAtmoIntensity'),
      uHasRings: u('uHasRings'),
      uRingTilt: u('uRingTilt'),
      uRingInner: u('uRingInner'),
      uRingOuter: u('uRingOuter'),
      uRingDensity: u('uRingDensity'),
      uRingOpticalDepth: u('uRingOpticalDepth'),
      uRingStyle: u('uRingStyle'),
      uCloudCover: u('uCloudCover'),
      uOceanLevel: u('uOceanLevel'),
      uLavaLevel: u('uLavaLevel'),
      uIceLevel: u('uIceLevel'),
      uCraterDepth: u('uCraterDepth'),
      uDeform: u('uDeform'),
      uCometTail: u('uCometTail'),
      uSpinSpeed: u('uSpinSpeed'),
      uAxialTilt: u('uAxialTilt'),
      uNoiseFreq: u('uNoiseFreq'),
      uBandIntensity: u('uBandIntensity'),
      uStormSpot: u('uStormSpot'),
      uCorona: u('uCorona'),
      uTempK: u('uTempK'),
      uJetIntensity: u('uJetIntensity'),
      uDipole: u('uDipole'),
      uAccretion: u('uAccretion'),
      uDoppler: u('uDoppler'),
      uBiomeStyle: u('uBiomeStyle'),
      uOceanColor: u('uOceanColor'),
      uShallowOceanColor: u('uShallowOceanColor'),
      uFloraColor: u('uFloraColor'),
      uBiosphereCoverage: u('uBiosphereCoverage'),
      uCloudColor: u('uCloudColor'),
      uNightGlowMode: u('uNightGlowMode'),
      uNightGlowColor: u('uNightGlowColor'),
      uNightGlowIntensity: u('uNightGlowIntensity'),
      uAuroraIntensity: u('uAuroraIntensity'),
      uAuroraColor: u('uAuroraColor'),
      uIceLineae: u('uIceLineae'),
      uRayleigh: u('uRayleigh'),
      uDysonSwarm: u('uDysonSwarm'),
      uSupercritical: u('uSupercritical'),
      uSurfaceTex: u('uSurfaceTex'),
      uNightTex: u('uNightTex'),
      uAuxTex: u('uAuxTex'),
      uHasSurfaceTex: u('uHasSurfaceTex'),
      uSurfaceMaterial: u('uSurfaceMaterial'),
      uHasNightTex: u('uHasNightTex'),
      uHasAuxTex: u('uHasAuxTex'),
    };
    if (compactLoops) {
      gl.useProgram(prog);
      // Keep the exact sample counts while allowing the thumbnail compiler to share loop bodies.
      gl.uniform1i(u('uNoiseCorners'), 8);
      gl.uniform1i(u('uHeightSamples'), 3);
      gl.uniform1i(u('uNoiseOctaves'), 6);
      gl.uniform1i(u('uRidgeOctaves'), 4);
      gl.uniform1i(u('uNeighbourRadius'), 1);
    }
    return { program: prog, locations };
  }

  private programFor(v: VisualParams, quality: RenderQuality, textured: boolean) {
    // Both analytic materials share one small program across stills, export and live frames.
    const analytic = v.shaderType === 'terrestrial' && (v.specialShape === 'death_star' || v.specialShape === 'halo_ring');
    const body = quality === 'reference' && !analytic ? -1 : CATEGORY_TO_INT[v.shaderType];
    const usePhoto = (body === 1 || body === 2) && textured;
    // Small-body raymarching is sensitive to rounding in the noise field. Keep its live math for stills too.
    const compact = quality === 'thumbnail' && body !== 0 && !analytic;
    const key = analytic ? 'analytic' : [body, usePhoto, compact].join('/');
    let entry = this.programs.get(key);
    if (!entry) {
      const pending = this.compileProgram(body, usePhoto, compact, analytic);
      const next: { pending: Promise<Program>; ready?: Program } = { pending };
      pending.then(program => { next.ready = program; }, () => {});
      this.programs.set(key, next);
      entry = next;
    }
    // Continue displaying the same full-resolution scene while its faster live program links.
    if (quality === 'live' && !entry.ready && body !== 0 && !analytic) {
      const still = this.programs.get([body, usePhoto, true].join('/'));
      if (still?.ready) return Promise.resolve(still.ready);
      if (still) return Promise.race([entry.pending, still.pending]);
    }
    return entry.pending;
  }

  private async loadTexture(key: string): Promise<Texture> {
    const url = new URL(key, this.assetBase).href;
    const gl = this.gl;
    let image: ImageBitmap | HTMLImageElement | undefined;
    try {
      if (typeof Image !== 'undefined') {
        // Main-thread Image loading complies with strict CSP (connect-src 'none', img-src 'self').
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        await img.decode();
        image = img;
      } else if (typeof createImageBitmap === 'function') {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Missing texture ' + key);
        image = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none' });
      } else {
        throw new Error('No texture image loader available');
      }
      const tex = gl.createTexture();
      if (!tex) throw new Error('Unable to create texture');
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      return { texture: tex, retryAfter: Infinity };
    } catch {
      return { texture: null, retryAfter: performance.now() + 5000 };
    } finally {
      if (image && 'close' in image) image.close();
    }
  }

  private async textureFor(key?: string): Promise<WebGLTexture | null> {
    if (!key) return null;
    const cached = this.textures.get(key);
    if (cached) {
      const result = await cached;
      if (result.retryAfter > performance.now()) return result.texture;
      if (this.textures.get(key) !== cached) return this.textureFor(key);
    }
    const pending = this.loadTexture(key);
    this.textures.set(key, pending);
    return (await pending).texture;
  }

  async prepare(frame: RenderFrame) {
    const v = frame.visual;
    const mappedSphere = v.shaderType === 'gas_giant' ||
      (v.shaderType === 'terrestrial' && (!v.specialShape || v.specialShape === 'none'));
    const [surface, night, aux] = mappedSphere ? await Promise.all([
      this.textureFor(v.surfaceTextureKey), this.textureFor(v.nightTextureKey), this.textureFor(v.auxTextureKey),
    ]) : [null, null, null];
    const state = await this.programFor(v, frame.quality, !!surface);
    const complete = (!v.surfaceTextureKey || !!surface) && (!v.nightTextureKey || !!night) && (!v.auxTextureKey || !!aux);
    return { ...state, surface, night, aux, complete };
  }

  // Drawing and taking a snapshot must be consecutive on the shared surface.
  draw(frame: RenderFrame, state: Awaited<ReturnType<CelestialRenderer['prepare']>>): void {
    const gl = this.gl;
    if (gl.isContextLost()) throw new Error('Celestial context lost');
    const { visual: v, time: timeSec, yaw, pitch, zoom } = frame;
    const w = Math.max(32, Math.min(1024, Math.round(frame.width)));
    const h = Math.max(32, Math.min(1024, Math.round(frame.height)));
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    gl.viewport(0, 0, w, h);
    gl.useProgram(state.program);
    gl.bindVertexArray(this.vao);
    const l = state.locations;
    gl.uniform2f(l.uResolution, w, h);
    gl.uniform1f(l.uTime, timeSec);
    gl.uniform1i(l.uType, CATEGORY_TO_INT[v.shaderType] ?? 1);
    if (l.uSpecialShape) gl.uniform1i(l.uSpecialShape, SPECIAL_SHAPE_TO_INT[v.specialShape ?? 'none']);
    gl.uniform2f(l.uOrbit, yaw, pitch);
    gl.uniform1f(l.uZoom, zoom);
    gl.uniform1f(l.uSeed, v.seedFloat);

    gl.uniform3f(l.uPrimary, v.primaryColor[0], v.primaryColor[1], v.primaryColor[2]);
    gl.uniform3f(l.uSecondary, v.secondaryColor[0], v.secondaryColor[1], v.secondaryColor[2]);
    gl.uniform3f(l.uAccent, v.accentColor[0], v.accentColor[1], v.accentColor[2]);
    gl.uniform3f(l.uAtmoColor, v.atmosphereColor[0], v.atmosphereColor[1], v.atmosphereColor[2]);
    gl.uniform1f(l.uAtmoIntensity, v.atmosphereIntensity);

    gl.uniform1f(l.uHasRings, v.hasRings ? 1.0 : 0.0);
    gl.uniform1f(l.uRingTilt, v.ringTilt);
    gl.uniform1f(l.uRingInner, v.ringInner);
    gl.uniform1f(l.uRingOuter, v.ringOuter);
    gl.uniform1f(l.uRingDensity, v.ringDensity);
    gl.uniform1f(l.uRingOpticalDepth, v.ringOpticalDepth ?? -1);
    gl.uniform1i(l.uSurfaceMaterial, v.surfaceMaterial === 'regolith' ? 1 : v.surfaceMaterial === 'haze' ? 2 : 0);
    gl.uniform1i(l.uRingStyle, RING_STYLE_TO_INT[v.ringStyle ?? 'delicate_uranus'] ?? 0);

    gl.uniform1f(l.uCloudCover, v.cloudCover);
    gl.uniform1f(l.uOceanLevel, v.oceanLevel);
    gl.uniform1f(l.uLavaLevel, v.lavaLevel);
    gl.uniform1f(l.uIceLevel, v.iceLevel);
    gl.uniform1f(l.uCraterDepth, v.craterDepth);
    gl.uniform1f(l.uDeform, v.deformAmount);
    gl.uniform1f(l.uCometTail, v.cometTailIntensity);
    gl.uniform1f(l.uSpinSpeed, v.spinSpeed);
    gl.uniform1f(l.uAxialTilt, v.axialTilt);
    gl.uniform1f(l.uNoiseFreq, v.noiseFreq);
    gl.uniform1f(l.uBandIntensity, v.bandIntensity);
    gl.uniform1f(l.uStormSpot, v.stormSpotIntensity);
    gl.uniform1f(l.uCorona, v.coronaIntensity);
    gl.uniform1f(l.uTempK, v.surfaceTempK);
    gl.uniform1f(l.uJetIntensity, v.jetIntensity);
    gl.uniform1f(l.uDipole, v.dipoleIntensity);
    gl.uniform1f(l.uAccretion, v.accretionIntensity);
    gl.uniform1f(l.uDoppler, v.dopplerStrength);

    gl.uniform1i(l.uBiomeStyle, BIOME_TO_INT[v.biomeStyle ?? 'barren'] ?? 3);
    const oc = v.oceanColor ?? [0.01, 0.04, 0.12];
    const soc = v.shallowOceanColor ?? [0.03, 0.22, 0.28];
    const fc = v.floraColor ?? [0.09, 0.34, 0.15];
    const cc = v.cloudColor ?? [0.96, 0.97, 1.0];
    const ngc = v.nightGlowColor ?? [1.0, 0.78, 0.42];
    const ac = v.auroraColor ?? [0.2, 0.95, 0.65];
    gl.uniform3f(l.uOceanColor, oc[0], oc[1], oc[2]);
    gl.uniform3f(l.uShallowOceanColor, soc[0], soc[1], soc[2]);
    gl.uniform3f(l.uFloraColor, fc[0], fc[1], fc[2]);
    gl.uniform1f(l.uBiosphereCoverage, v.biosphereCoverage ?? 0);
    gl.uniform3f(l.uCloudColor, cc[0], cc[1], cc[2]);
    gl.uniform1i(l.uNightGlowMode, NIGHT_GLOW_TO_INT[v.nightGlowMode ?? 'none'] ?? 0);
    gl.uniform3f(l.uNightGlowColor, ngc[0], ngc[1], ngc[2]);
    gl.uniform1f(l.uNightGlowIntensity, v.nightGlowIntensity ?? 0);
    gl.uniform1f(l.uAuroraIntensity, v.auroraIntensity ?? 0);
    gl.uniform3f(l.uAuroraColor, ac[0], ac[1], ac[2]);
    gl.uniform1f(l.uIceLineae, v.iceLineaeStrength ?? 0);
    gl.uniform1f(l.uRayleigh, v.rayleighStrength ?? v.atmosphereIntensity);
    gl.uniform1f(l.uDysonSwarm, v.dysonSwarmIntensity ?? 0);
    gl.uniform1f(l.uSupercritical, v.supercriticalSheen ?? 0);
    const bind = (unit: number, texture: WebGLTexture | null, sampler: WebGLUniformLocation | null, enabled: WebGLUniformLocation | null) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, texture ?? this.dummy);
      gl.uniform1i(sampler, unit);
      gl.uniform1f(enabled, texture ? 1 : 0);
    };
    bind(0, state.surface, l.uSurfaceTex, l.uHasSurfaceTex);
    bind(1, state.night, l.uNightTex, l.uHasNightTex);
    bind(2, state.aux, l.uAuxTex, l.uHasAuxTex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
