import type {
  CelestialCategory,
  NightGlowMode,
  PlanetBiomeStyle,
  RingStyle,
  VisualParams,
} from '../types/celestial';
import { renderCelestial2D } from './canvasFallback';

const CATEGORY_TO_INT: Record<CelestialCategory, number> = {
  small_body: 0,
  terrestrial: 1,
  gas_giant: 2,
  star: 3,
  compact: 4,
  black_hole: 5,
};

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

const FRAGMENT_SHADER_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uTime;
uniform int uType;
uniform vec2 uOrbit;      // yaw (full 360), pitch (-1.53..+1.53 rad over poles!)
uniform float uZoom;
uniform float uSeed;

uniform vec3 uPrimary;
uniform vec3 uSecondary;
uniform vec3 uAccent;
uniform vec3 uAtmoColor;
uniform float uAtmoIntensity;

uniform float uHasRings;
uniform float uRingTilt;
uniform float uRingInner;
uniform float uRingOuter;
uniform float uRingDensity;
uniform int uRingStyle;

uniform float uCloudCover;
uniform float uOceanLevel;
uniform float uLavaLevel;
uniform float uIceLevel;
uniform float uCraterDepth;
uniform float uDeform;
uniform float uCometTail;
uniform float uSpinSpeed;
uniform float uAxialTilt;
uniform float uNoiseFreq;
uniform float uBandIntensity;
uniform float uStormSpot;
uniform float uCorona;
uniform float uTempK;
uniform float uJetIntensity;
uniform float uDipole;
uniform float uAccretion;
uniform float uDoppler;

uniform int uBiomeStyle;
uniform vec3 uOceanColor;
uniform vec3 uShallowOceanColor;
uniform vec3 uFloraColor;
uniform float uBiosphereCoverage;
uniform vec3 uCloudColor;
uniform int uNightGlowMode;
uniform vec3 uNightGlowColor;
uniform float uNightGlowIntensity;
uniform float uAuroraIntensity;
uniform vec3 uAuroraColor;
uniform float uIceLineae;
uniform float uRayleigh;
uniform float uDysonSwarm;
uniform float uSupercritical;

// Real NASA/JPL/SpaceEngine Solar System equirectangular textures
uniform sampler2D uSurfaceTex;
uniform sampler2D uNightTex;
uniform sampler2D uAuxTex;
uniform float uHasSurfaceTex;
uniform float uHasNightTex;
uniform float uHasAuxTex;

const float PI = 3.14159265359;

// ============================================================================
// SpaceEngineG Domain-Rotated Noise, FBM, Ridged & Voronoi
// ============================================================================
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);

  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbmRot(vec3 p, int octaves) {
  float value = 0.0;
  float amp = 0.5;
  float norm = 0.0;
  for (int i = 0; i < 6; i++) {
    if (i >= octaves) break;
    value += noise3(p) * amp;
    norm += amp;
    p = vec3(
      0.00 * p.x + 0.80 * p.y + 0.60 * p.z,
     -0.80 * p.x + 0.36 * p.y - 0.48 * p.z,
     -0.60 * p.x - 0.48 * p.y + 0.64 * p.z
    ) * 2.03 + 17.17;
    amp *= 0.51;
  }
  return value / max(0.001, norm);
}

float fbm(vec3 p) {
  return fbmRot(p, 5);
}

float ridgedFbm(vec3 p) {
  float v = 0.0;
  float a = 0.55;
  float norm = 0.0;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(noise3(p) * 2.0 - 1.0);
    v += a * n * n;
    norm += a;
    p = vec3(
      0.00 * p.x + 0.80 * p.y + 0.60 * p.z,
     -0.80 * p.x + 0.36 * p.y - 0.48 * p.z,
     -0.60 * p.x - 0.48 * p.y + 0.64 * p.z
    ) * 2.12 + 11.4;
    a *= 0.5;
  }
  return v / max(0.001, norm);
}

float voronoiGranules(vec3 p, float t) {
  vec3 cell = floor(p);
  vec3 f = fract(p);
  float first = 8.0;
  float second = 8.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 off = vec3(float(x), float(y), float(z));
        vec3 h = hash33(cell + off + fract(uSeed * 0.0123));
        vec3 centre = off + 0.5 + 0.36 * sin(t + 6.28318 * h);
        vec3 d = centre - f;
        float distSq = dot(d, d);
        if (distSq < first) {
          second = first;
          first = distSq;
        } else if (distSq < second) {
          second = distSq;
        }
      }
    }
  }
  return clamp((sqrt(second) - sqrt(first)) * 1.65, 0.0, 1.0);
}

mat2 rot2(float a) {
  float c = cos(a), s = sin(a);
  return mat2(c, -s, s, c);
}

vec3 rotateAbout(vec3 v, vec3 axis, float angle) {
  float c = cos(angle), s = sin(angle);
  return v * c + cross(axis, v) * s + axis * dot(axis, v) * (1.0 - c);
}

vec2 sphereToEquirect(vec3 p) {
  float lon = atan(p.z, p.x);
  float u = fract(0.5 - lon / (2.0 * PI));
  float v = clamp(0.5 - asin(clamp(p.y, -1.0, 1.0)) / PI, 0.002, 0.998);
  return vec2(u, v);
}

vec3 blackbodyColor(float kelvin) {
  float t = clamp(kelvin, 1800.0, 42000.0);
  if (t < 3600.0) {
    return mix(vec3(0.84, 0.16, 0.06), vec3(1.0, 0.56, 0.24), (t - 1800.0) / 1800.0);
  } else if (t < 5800.0) {
    return mix(vec3(1.0, 0.56, 0.24), vec3(1.0, 0.95, 0.85), (t - 3600.0) / 2200.0);
  } else if (t < 11000.0) {
    return mix(vec3(1.0, 0.95, 0.85), vec3(0.76, 0.89, 1.0), (t - 5800.0) / 5200.0);
  } else {
    return mix(vec3(0.76, 0.89, 1.0), vec3(0.46, 0.72, 1.0), clamp((t - 11000.0) / 26000.0, 0.0, 1.0));
  }
}

vec3 rotatePlanetSpin(vec3 v, float spinAngle) {
  vec3 p = v;
  p.xz = rot2(spinAngle) * p.xz;
  return p;
}

vec3 starfieldBackground(vec3 rd) {
  vec3 col = vec3(0.009, 0.014, 0.032);
  float neb = fbmRot(rd * 2.2 + uSeed * 0.13, 3);
  col += mix(uAtmoColor, uPrimary, 0.38) * smoothstep(0.46, 0.92, neb) * 0.05;

  // Spherical starfield so rotating camera smoothly pans across the deep sky!
  vec2 sp = sphereToEquirect(rd) * vec2(2.0, 1.0);
  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 42.0 : 84.0;
    vec2 gv = fract(sp * scale) - 0.5;
    vec2 id = floor(sp * scale) + vec2(uSeed * 19.3 + float(layer) * 41.0);
    float rnd = hash12(id);
    if (rnd > 0.945) {
      vec2 jitter = (vec2(hash12(id + 7.1), hash12(id + 13.7)) - 0.5) * 0.65;
      float d = length(gv - jitter);
      float tw = 0.72 + 0.28 * sin(uTime * (1.2 + rnd * 2.8) + rnd * 50.0);
      float star = smoothstep(0.11, 0.01, d) * tw;
      vec3 tint = mix(vec3(0.78, 0.90, 1.0), vec3(1.0, 0.91, 0.72), hash12(id + 23.0));
      col += tint * star * (layer == 0 ? 0.9 : 0.42);
    }
  }
  return col;
}

vec2 intersectSphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd);
  float c = dot(ro, ro) - r * r;
  float h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}

// ============================================================================
// 6 DIVERSE PLANETARY RING ARCHETYPES (No more overly fat uniform rings!)
// ============================================================================
float ringBandMask(float u, float a, float b) {
  return smoothstep(a - 0.012, a + 0.012, u) * (1.0 - smoothstep(b - 0.012, b + 0.012, u));
}

float diverseRingDensity(float dist, float rIn, float rOut, float angle, float seed) {
  float u = (dist - rIn) / max(0.001, rOut - rIn);
  if (u < 0.0 || u > 1.0) return 0.0;

  if (uRingStyle == 0) {
    // 0: DELICATE URANUS — 5 razor-thin crisp dark/icy ringlets with huge clear gaps!
    float d = 0.0;
    d += 0.55 * exp(-pow((u - 0.10) * 32.0, 2.0));
    d += 0.42 * exp(-pow((u - 0.28) * 36.0, 2.0));
    d += 0.68 * exp(-pow((u - 0.54) * 28.0, 2.0));
    d += 0.38 * exp(-pow((u - 0.74) * 40.0, 2.0));
    d += 0.92 * exp(-pow((u - 0.91) * 22.0, 2.0)); // bright Epsilon-style outer ringlet
    return clamp(d * (0.85 + 0.15 * sin(angle * 2.0 + seed)), 0.0, 1.0);
  }

  if (uRingStyle == 1) {
    // 1: FAINT GOSSAMER — wispy translucent Jupiter/Neptune dust ring with faint arc clumps
    float env = smoothstep(0.0, 0.22, u) * smoothstep(1.0, 0.65, u);
    float fine = 0.55 + 0.45 * sin(u * 26.0 + seed);
    float arc = 0.55 + 0.45 * sin(angle * 3.0 + u * 6.0 + seed);
    return clamp(env * fine * arc * 0.42, 0.0, 0.6);
  }

  if (uRingStyle == 2) {
    // 2: TWIN SHEPHERD — two crisp narrow bands separated by a wide clear middle gap
    float b1 = ringBandMask(u, 0.06, 0.27) * (0.72 + 0.28 * sin(u * 75.0 + seed));
    float b2 = ringBandMask(u, 0.68, 0.94) * (0.80 + 0.20 * sin(u * 90.0 - seed));
    float shepherdLine = 0.45 * exp(-pow((u - 0.48) * 42.0, 2.0));
    return clamp(b1 + b2 + shepherdLine, 0.0, 1.0);
  }

  if (uRingStyle == 4) {
    // 4: DUSTY DEBRIS — rocky clumpy Roche-limit disrupted moonlet belt
    float env = smoothstep(0.0, 0.14, u) * smoothstep(1.0, 0.82, u);
    float clump = 0.45 + 0.55 * fbmRot(vec3(cos(angle) * 3.5, sin(angle) * 3.5, u * 8.0 + seed), 3);
    float sub = 0.65 + 0.35 * sin(u * 48.0 + clump * 3.0);
    return clamp(env * clump * sub * 0.88, 0.0, 1.0);
  }

  if (uRingStyle == 5) {
    // 5: SUPER RING (J1407b) — dramatic sweeping multi-gap exoring system
    float g1 = 1.0 - 0.95 * ringBandMask(u, 0.24, 0.29);
    float g2 = 1.0 - 0.95 * ringBandMask(u, 0.51, 0.58);
    float g3 = 1.0 - 0.90 * ringBandMask(u, 0.78, 0.83);
    float ringlets = 0.48 + 0.26 * sin(u * 120.0 + seed) + 0.16 * sin(u * 290.0 + seed * 1.7) + 0.10 * cos(u * 540.0);
    float env = smoothstep(0.0, 0.06, u) * smoothstep(1.0, 0.94, u);
    return clamp(env * g1 * g2 * g3 * (0.55 + 0.55 * ringlets), 0.0, 1.0);
  }

  // 3: SATURN CLASSIC — balanced C ring, dense B ring, Cassini division, A ring w/ Encke gap, outer F ringlet
  float j1 = sin(seed * 1.37) * 0.03;
  float j2 = sin(seed * 2.91) * 0.02;
  float cEnd = 0.20 + j1;
  float bEnd = 0.56 + j2;
  float gapEnd = bEnd + 0.055;
  float aEnd = 0.90;
  float encke = aEnd - 0.075;

  float dens = 0.20 * ringBandMask(u, 0.0, cEnd);
  dens += (0.72 + 0.22 * smoothstep(cEnd, bEnd, u) + 0.08 * sin(u * 41.0 + seed)) * ringBandMask(u, cEnd, bEnd);
  dens += 0.04 * ringBandMask(u, bEnd, gapEnd);
  dens += (0.56 - 0.12 * smoothstep(gapEnd, aEnd, u)) * ringBandMask(u, gapEnd, aEnd)
        * (1.0 - 0.9 * ringBandMask(u, encke, encke + 0.015));
  dens += 0.46 * ringBandMask(u, 0.955, 0.972);
  float ringlets = 0.5 + 0.24 * sin(u * 137.0 + seed) + 0.14 * sin(u * 319.0 + seed * 2.3);
  return clamp(dens * (0.75 + 0.5 * ringlets), 0.0, 1.0);
}

// Ring lies neatly in the planet's equatorial plane (y = 0) so orbiting over poles views it face-on!
float ringShadowOnSurface(vec3 hit, vec3 lightDir, float sphereR) {
  if (uHasRings < 0.5) return 1.0;
  vec3 rn = vec3(0.0, 1.0, 0.0);
  float denom = dot(lightDir, rn);
  if (abs(denom) < 0.002) return 1.0;
  float t = -dot(hit, rn) / denom;
  if (t <= 0.001) return 1.0;
  vec3 rHit = hit + lightDir * t;
  float dist = length(rHit);
  float rIn = sphereR * max(1.12, uRingInner);
  float rOut = sphereR * max(rIn / sphereR + 0.08, uRingOuter);
  float ang = atan(rHit.z, rHit.x);
  float dens = diverseRingDensity(dist, rIn, rOut, ang, uSeed);
  float optical = dens * (0.35 + uRingDensity * 1.05);
  return exp(-optical / max(0.16, abs(denom)));
}

vec4 samplePlanetaryRing(vec3 ro, vec3 rd, vec3 lightDir, float sphereR, out float tRing) {
  tRing = -1.0;
  if (uHasRings < 0.5) return vec4(0.0);
  vec3 n = vec3(0.0, 1.0, 0.0);
  float denom = dot(rd, n);
  if (abs(denom) < 0.0005) return vec4(0.0);
  float t = -dot(ro, n) / denom;
  if (t <= 0.0) return vec4(0.0);

  vec3 hit = ro + rd * t;
  float dist = length(hit);
  float rIn = sphereR * max(1.12, uRingInner);
  float rOut = sphereR * max(rIn / sphereR + 0.08, uRingOuter);
  if (dist < rIn || dist > rOut) return vec4(0.0);

  tRing = t;
  float ang = atan(hit.z, hit.x);
  float dens = diverseRingDensity(dist, rIn, rOut, ang, uSeed);
  if (dens < 0.003) return vec4(0.0);

  float u = clamp((dist - rIn) / max(0.001, rOut - rIn), 0.0, 1.0);
  float viewElev = max(0.08, abs(dot(n, -rd)));
  float lightElev = abs(dot(n, lightDir));
  float opticalDepth = (uRingStyle == 1 ? 0.35 : 0.45) + uRingDensity * (uRingStyle == 0 ? 0.75 : 1.05);
  float alpha = clamp(1.0 - exp(-dens * opticalDepth / viewElev), 0.0, 0.94);

  vec3 baseRing = uRingStyle == 4
    ? mix(vec3(0.58, 0.45, 0.34), uSecondary, 0.4)
    : uRingStyle == 0
      ? mix(vec3(0.68, 0.78, 0.88), uAccent, 0.35)
      : mix(uSecondary, uAccent, 0.48);
  vec3 tint = mix(vec3(0.76, 0.74, 0.70), vec3(1.18, 1.14, 1.02), smoothstep(0.10, 0.32, u));
  tint *= mix(0.78, 1.24, clamp(dens * 1.2, 0.0, 1.0));

  float proj = -dot(hit, lightDir);
  float shadow = 1.0;
  if (proj > 0.0) {
    float dAxis = length(hit + lightDir * proj);
    shadow = smoothstep(sphereR * 0.97, sphereR * 1.045, dAxis);
  }
  float forward = pow(max(0.0, dot(lightDir, rd)), 8.0) * 0.32;
  float reflected = 0.26 + 0.74 * lightElev;
  vec3 col = baseRing * tint * (0.03 + 1.25 * shadow * (reflected + forward));
  return vec4(col, alpha);
}

// ============================================================================
// SpaceEngineG Physical Rayleigh + Mie Atmospheric Scattering
// ============================================================================
vec3 computePhysicalAtmosphere(
  vec3 ro,
  vec3 rd,
  vec3 lightDir,
  float R,
  float groundT,
  vec3 baseCol,
  out vec3 groundExtinction
) {
  groundExtinction = vec3(1.0);
  if (uRayleigh < 0.05) return baseCol;

  float shellThickness = R * (0.05 + 0.055 * clamp(uRayleigh, 0.0, 1.8));
  float outerR = R + shellThickness;
  vec2 shellHit = intersectSphere(ro, rd, outerR);
  if (shellHit.y <= 0.0) return baseCol;

  float tStart = max(0.0, shellHit.x);
  float tEnd = groundT > 0.0 ? min(shellHit.y, groundT) : shellHit.y;
  if (tEnd <= tStart) return baseCol;

  vec3 betaR = max(vec3(0.12), uAtmoColor) * (10.0 * clamp(uRayleigh, 0.15, 1.7));
  vec3 betaM = vec3(2.2) * clamp(uRayleigh, 0.15, 1.7);

  float ds = (tEnd - tStart) / 7.0;
  vec2 viewDepth = vec2(0.0);
  vec3 rayleighSum = vec3(0.0);
  vec3 mieSum = vec3(0.0);

  for (int i = 0; i < 7; i++) {
    vec3 pos = ro + rd * (tStart + (float(i) + 0.5) * ds);
    float alt = clamp((length(pos) - R) / shellThickness, 0.0, 1.0);
    float cutoff = clamp((1.0 - alt) * 8.0, 0.0, 1.0);
    vec2 localD = exp(-alt * vec2(4.6, 12.5)) * cutoff;

    vec2 sunGround = intersectSphere(pos, lightDir, R * 0.992);
    vec2 lightDepth = vec2(0.0);
    if (sunGround.x > 0.001 && sunGround.y > 0.0) {
      lightDepth = vec2(25.0);
    } else {
      float sunEdge = max(0.0, intersectSphere(pos, lightDir, outerR).y);
      float lds = sunEdge / 3.0;
      for (int j = 0; j < 3; j++) {
        vec3 lpos = pos + lightDir * ((float(j) + 0.5) * lds);
        float lalt = clamp((length(lpos) - R) / shellThickness, 0.0, 1.0);
        lightDepth += exp(-lalt * vec2(4.6, 12.5)) * clamp((1.0 - lalt) * 8.0, 0.0, 1.0) * lds;
      }
    }

    vec2 totalD = viewDepth + localD * ds * 0.5 + lightDepth;
    vec3 trans = exp(-(betaR * totalD.x + betaM * totalD.y));
    rayleighSum += localD.x * trans * ds;
    mieSum += localD.y * trans * ds;
    viewDepth += localD * ds;
  }

  groundExtinction = exp(-(betaR * viewDepth.x * 0.34 + betaM * viewDepth.y * 0.26));

  float mu = dot(rd, lightDir);
  float rayleighPhase = 3.0 * (1.0 + mu * mu) / (16.0 * PI);
  float g = 0.74;
  float miePhase = (1.0 - g * g) / (4.0 * PI * pow(max(0.005, 1.0 + g * g - 2.0 * g * mu), 1.5));

  vec3 inScatter = 2.5 * (betaR * rayleighSum * rayleighPhase + betaM * mieSum * miePhase);
  return baseCol * groundExtinction + inScatter;
}

float sampleCycloneClouds(vec3 dir, float windPhase) {
  if (uCloudCover < 0.03) return 0.0;
  vec3 p = dir;
  p.xz = rot2(windPhase) * p.xz;

  for (int k = 0; k < 4; k++) {
    float s = uSeed * 0.37 + float(k) * 57.3;
    float lat = (0.54 + 0.22 * sin(s * 1.7)) * (k % 2 == 0 ? 1.0 : -1.0);
    float lon = s * 2.13;
    float horiz = sqrt(max(0.0, 1.0 - lat * lat));
    vec3 centre = vec3(horiz * cos(lon), lat, horiz * sin(lon));
    vec3 off = p - centre;
    float sz = 0.18 + 0.06 * sin(s * 3.1);
    float swirl = exp(-dot(off, off) / (sz * sz)) * 3.8 * sign(lat);
    p = rotateAbout(p, centre, swirl);
  }

  vec3 seedOff = vec3(0.17, 0.31, 0.73) * uSeed;
  float front = fbmRot(p * 4.2 + seedOff, 4);
  float curl = noise3(p * 8.5 + seedOff + 43.1);
  vec3 warped = p + (vec3(front, curl, 1.0 - front) - 0.5) * 0.11;
  float billow = 1.0 - abs(2.0 * fbmRot(warped * 13.5 + seedOff + 5.1, 3) - 1.0);
  float wisps = fbmRot(warped * 26.0 + seedOff + 9.3, 3);

  float field = front + (billow - 0.72) * 0.24 + (wisps - 0.5) * 0.22;
  float y = abs(p.y);
  field += 0.10 * exp(-y * y / 0.015) - 0.11 * exp(-pow(y - 0.45, 2.0) / 0.022) + 0.06 * exp(-pow(y - 0.74, 2.0) / 0.03);

  float threshold = mix(0.76, 0.22, clamp(uCloudCover, 0.0, 1.0));
  return smoothstep(threshold - 0.04, threshold + 0.11, field);
}

void sampleCraterScale(vec3 dir, float cells, float seed, float density, inout vec3 slope, inout float ejecta, inout float floorFill) {
  vec3 p = dir * cells;
  vec3 base = floor(p);
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 cell = base + vec3(float(x), float(y), float(z));
        vec3 h = hash33(cell + seed);
        if (h.x > density) continue;
        vec3 centre = cell + 0.16 + 0.68 * hash33(cell + seed + 17.3);
        float radius = 0.13 + 0.44 * h.y * h.y * h.y;
        vec3 off = p - centre;
        float dist = length(off);
        float d = dist / radius;
        if (d > 2.2) continue;
        float age = h.z;
        float depth = mix(0.18, 0.06, age) * radius;
        float bowlSlope = d < 1.0 ? 2.0 * depth * d : 0.0;
        float rd = (d - 1.0) / 0.24;
        float rimSlope = depth * 0.42 * exp(-rd * rd) * (-2.0 * rd / 0.24);
        slope += (off / max(1e-4, dist)) * (bowlSlope + rimSlope) / radius;
        float fresh = (1.0 - age) * (1.0 - age);
        ejecta += fresh * exp(-max(0.0, d - 0.95) / 0.55) * smoothstep(0.75, 0.95, d);
        floorFill += age * (1.0 - smoothstep(0.78, 1.0, d));
      }
    }
  }
}

float sampleIceLineae(vec3 dir) {
  if (uIceLineae < 0.05) return 0.0;
  vec3 wobble = vec3(
    noise3(dir * 6.5 + uSeed * 1.1),
    noise3(dir * 6.5 + uSeed * 2.3 + 9.0),
    noise3(dir * 6.5 + uSeed * 3.7 + 19.0)
  ) - 0.5;
  vec3 bent = normalize(dir + wobble * 0.06);
  float lines = 0.0;
  for (int i = 0; i < 10; i++) {
    vec3 h = hash33(vec3(float(i) * 1.7, uSeed * 0.19, 31.0));
    float z = h.x * 2.0 - 1.0;
    float phi = h.y * 6.283185;
    vec3 n = vec3(sqrt(max(0.0, 1.0 - z * z)) * cos(phi), z, sqrt(max(0.0, 1.0 - z * z)) * sin(phi));
    float w = 0.008 + 0.012 * h.z;
    float d = abs(dot(bent, n));
    float stripe = 1.0 - smoothstep(w, w + 0.014, d);
    float seg = smoothstep(0.32, 0.62, noise3(dir * 2.0 + float(i) * 4.1 + uSeed));
    lines = max(lines, stripe * seg);
  }
  return lines * uIceLineae;
}

vec3 sampleAurora(vec3 sn, float ndl) {
  if (uAuroraIntensity < 0.05) return vec3(0.0);
  float lat = abs(sn.y);
  float lon = atan(sn.z, sn.x);
  float oval = exp(-pow((lat - 0.87 + 0.045 * sin(lon * 3.0 + uTime * 0.55 + uSeed)) * 18.0, 2.0));
  float curtains = 0.45 + 0.55 * sin(lon * 11.0 - uTime * 1.4 + noise3(sn * 6.0 + uTime * 0.2) * 5.0);
  float nightBoost = smoothstep(0.35, -0.25, ndl);
  return uAuroraColor * oval * curtains * uAuroraIntensity * (0.25 + 0.85 * nightBoost);
}

// ============================================================================
// 0: SMALL BODY
// ============================================================================
float asteroidSdf(vec3 p) {
  vec3 sp = p * vec3(1.0, 1.18, 0.92);
  float base = length(sp) - 0.84;
  vec3 q = normalize(p + 1e-4);
  float disp = (fbm(q * 2.1 + uSeed * 7.3) - 0.5) * (0.28 + uDeform * 0.9);
  float craters = (1.0 - ridgedFbm(q * (3.5 + uNoiseFreq * 0.5) + uSeed * 11.0)) * (0.06 + uCraterDepth * 0.14);
  return base - disp + craters;
}

vec3 calcAsteroidNormal(vec3 p) {
  float e = 0.004;
  return normalize(vec3(
    asteroidSdf(p + vec3(e, 0.0, 0.0)) - asteroidSdf(p - vec3(e, 0.0, 0.0)),
    asteroidSdf(p + vec3(0.0, e, 0.0)) - asteroidSdf(p - vec3(0.0, e, 0.0)),
    asteroidSdf(p + vec3(0.0, 0.0, e)) - asteroidSdf(p - vec3(0.0, 0.0, e))
  ));
}

vec3 renderSmallBody(vec3 ro, vec3 rd, vec2 uv, vec3 bg, vec3 lightDir) {
  vec3 col = bg;

  if (uCometTail > 0.05) {
    vec2 tailDir = normalize(vec2(0.86, -0.35));
    vec2 perp = vec2(-tailDir.y, tailDir.x);
    float along = dot(uv, tailDir);
    float across = dot(uv, perp);
    if (along > -0.15) {
      float tLen = max(0.0, along + 0.15);
      float ionSpread = 0.055 + tLen * 0.21;
      float ionMask = exp(-(across * across) / (ionSpread * ionSpread)) * exp(-tLen * 1.4);
      float wisps = 0.72 + 0.28 * fbm(vec3(uv * 5.0 - vec2(uTime * 0.65, 0.0), uSeed));
      col += vec3(0.30, 0.78, 1.0) * ionMask * wisps * uCometTail * 1.0;

      float dustAcross = across - tLen * tLen * 0.28 - tLen * 0.09;
      float dustSpread = 0.09 + tLen * 0.34;
      float dustMask = exp(-(dustAcross * dustAcross) / (dustSpread * dustSpread)) * exp(-tLen * 1.72);
      col += vec3(1.0, 0.90, 0.68) * dustMask * uCometTail * 0.68;
    }
    col += vec3(0.62, 0.88, 1.0) * exp(-length(uv) * 3.8) * uCometTail * 0.75;
  }

  float spin = uTime * clamp(uSpinSpeed, 0.08, 1.8) * 0.30;
  vec3 rRo = ro, rRd = rd, rLight = lightDir;
  rRo.xz = rot2(spin) * rRo.xz; rRd.xz = rot2(spin) * rRd.xz; rLight.xz = rot2(spin) * rLight.xz;

  vec2 bound = intersectSphere(rRo, rRd, 1.32);
  if (bound.x > 0.0) {
    float t = max(0.1, bound.x);
    bool hit = false;
    for (int i = 0; i < 44; i++) {
      vec3 p = rRo + rRd * t;
      float d = asteroidSdf(p);
      if (d < 0.0028) { hit = true; break; }
      t += d * 0.72;
      if (t > bound.y) break;
    }
    if (hit) {
      vec3 p = rRo + rRd * t;
      vec3 n = calcAsteroidNormal(p);
      float diff = max(dot(n, rLight), 0.0);
      float rim = pow(1.0 - max(dot(n, -rRd), 0.0), 3.0);
      float regolith = fbm(p * 5.2 + uSeed * 3.1);
      float craterMask = ridgedFbm(p * 4.5 + uSeed * 11.0);
      vec3 albedo = mix(uSecondary, uPrimary, regolith);
      albedo = mix(albedo, uAccent, smoothstep(0.66, 0.92, craterMask) * 0.45);
      vec3 h = normalize(rLight - rRd);
      float spec = pow(max(dot(n, h), 0.0), 26.0) * 0.32;
      col = albedo * (0.055 + 1.08 * diff) + vec3(spec) * mix(vec3(1.0), uAccent, 0.4) + uAtmoColor * rim * (0.14 + uCometTail * 0.48);
    }
  }
  return col;
}

// ============================================================================
// 1: TERRESTRIAL / REAL SOLAR SYSTEM TEXTURED WORLDS / EXOTIC BIOSPHERES
// ============================================================================
float planetHeightField(vec3 sn, float freq) {
  vec3 warp = vec3(
    fbmRot(sn * (freq * 0.65) + uSeed * 3.1, 3),
    fbmRot(sn * (freq * 0.65) + uSeed * 5.7 + 7.2, 3),
    fbmRot(sn * (freq * 0.65) + uSeed * 8.3 + 14.9, 3)
  ) - 0.5;
  vec3 wp = sn + warp * 0.22;
  float continents = fbmRot(wp * freq + vec3(uSeed * 9.1, uSeed * 3.7, 0.0), 5);
  float mountains = ridgedFbm(wp * (freq * 2.15) + uSeed * 6.0);
  return continents * 0.72 + mountains * 0.28;
}

vec3 renderTerrestrial(vec3 ro, vec3 rd, vec3 bg, vec3 lightDir) {
  float R = 0.94;
  vec3 col = bg;

  float tRing;
  vec4 ring = samplePlanetaryRing(ro, rd, lightDir, R, tRing);
  vec2 sph = intersectSphere(ro, rd, R);

  if (tRing > 0.0 && (sph.x < 0.0 || tRing > sph.x)) {
    col = mix(col, ring.rgb, ring.a);
  }

  float groundT = -1.0;
  if (sph.x > 0.0) {
    groundT = sph.x;
    vec3 hit = ro + rd * sph.x;
    vec3 n = normalize(hit);
    float spin = uTime * clamp(uSpinSpeed, 0.05, 1.4) * 0.16;
    vec3 sn = rotatePlanetSpin(n, spin);

    float sphereNdl = dot(n, lightDir);
    float dayMask = smoothstep(-0.10, 0.12, sphereNdl);
    float nightMask = smoothstep(0.06, -0.22, sphereNdl);
    float rShadow = ringShadowOnSurface(hit, lightDir, R);
    float twilight = exp(-pow((sphereNdl + 0.01) * 8.5, 2.0)) * clamp(uRayleigh, 0.0, 1.4);
    vec3 sunLightCol = mix(vec3(1.0, 0.96, 0.90), vec3(1.0, 0.46, 0.18), clamp(twilight * 0.85, 0.0, 0.85));

    // ---- REAL SOLAR SYSTEM PHOTOGRAPHIC TEXTURE PATH ----
    if (uHasSurfaceTex > 0.5) {
      vec2 eqUv = sphereToEquirect(sn);
      vec3 texCol = pow(texture(uSurfaceTex, eqUv).rgb, vec3(2.1));

      // Subtle bump from texture luminance gradient for crisp crater/mountain relief
      vec3 upRef = abs(sn.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 east = normalize(cross(upRef, sn));
      vec3 north = cross(sn, east);
      float lumC = dot(texCol, vec3(0.3, 0.59, 0.11));
      float lumE = dot(pow(texture(uSurfaceTex, sphereToEquirect(normalize(sn + east * 0.008))).rgb, vec3(2.1)), vec3(0.3, 0.59, 0.11));
      float lumN = dot(pow(texture(uSurfaceTex, sphereToEquirect(normalize(sn + north * 0.008))).rgb, vec3(2.1)), vec3(0.3, 0.59, 0.11));
      vec3 reliefSlope = (east * (lumE - lumC) + north * (lumN - lumC)) * 0.65;

      float waterMask = 0.0;
      float cloudAlpha = 0.0;
      float cloudShadow = 1.0;

      if (uHasAuxTex > 0.5) {
        // Earth packed aux texture: R = real clouds, G = real ocean specular mask
        vec2 cloudUv = vec2(fract(eqUv.x - uTime * 0.006), eqUv.y);
        vec3 aux = texture(uAuxTex, eqUv).rgb;
        float cSample = texture(uAuxTex, cloudUv).r;
        float cShadowSample = texture(uAuxTex, vec2(fract(cloudUv.x - 0.006), clamp(cloudUv.y + 0.004, 0.002, 0.998))).r;
        waterMask = aux.g;
        cloudAlpha = smoothstep(0.18, 0.92, cSample) * 0.86;
        cloudShadow = 1.0 - smoothstep(0.22, 0.90, cShadowSample) * 0.45;
      }

      reliefSlope *= (1.0 - waterMask);
      vec3 surfN = normalize(n - (reliefSlope - n * dot(n, reliefSlope)));
      float diff = max(0.0, dot(surfN, lightDir)) * dayMask;

      float roughness = mix(0.84, 0.12, waterMask);
      vec3 halfVec = normalize(lightDir - rd);
      float specPow = mix(10.0, 96.0, 1.0 - roughness);
      float spec = pow(max(0.0, dot(surfN, halfVec)), specPow) * (1.0 - roughness) * dayMask * rShadow * cloudShadow;

      vec3 emissive = vec3(0.0);
      if (uHasNightTex > 0.5) {
        vec3 nLights = pow(texture(uNightTex, eqUv).rgb, vec3(1.6));
        emissive += nLights * nightMask * 1.95;
      }

      vec3 groundLit = texCol * (0.022 + 1.24 * diff * rShadow * cloudShadow) * sunLightCol
        + sunLightCol * spec * 0.95
        + emissive;

      if (cloudAlpha > 0.01) {
        float cDay = smoothstep(-0.12, 0.08, sphereNdl);
        vec3 cCol = vec3(0.96, 0.97, 1.0) * sunLightCol * (0.02 + 1.12 * cDay * max(0.15, sphereNdl) * rShadow);
        groundLit = mix(groundLit, cCol, cloudAlpha);
      }

      groundLit += sampleAurora(sn, sphereNdl);
      col = groundLit;
    } else {
      // ---- PROCEDURAL SPACEENGINEG PLANET PATH ----
      float freq = clamp(uNoiseFreq * 0.62, 1.5, 4.2);
      float hC = planetHeightField(sn, freq);

      vec3 upRef = abs(sn.y) < 0.98 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 east = normalize(cross(upRef, sn));
      vec3 north = cross(sn, east);
      float eps = 0.012;
      float hE = planetHeightField(normalize(sn + east * eps), freq);
      float hN = planetHeightField(normalize(sn + north * eps), freq);
      float bumpScale = uBiomeStyle == 2 ? 0.35 : 0.78;
      vec3 reliefSlope = (east * (hE - hC) + north * (hN - hC)) / eps * (0.045 * bumpScale);

      vec3 craterSlope = vec3(0.0);
      float craterEjecta = 0.0, craterFill = 0.0;
      if (uCraterDepth > 0.14 && uOceanLevel < 0.45) {
        sampleCraterScale(sn, 5.5, uSeed * 0.71, uCraterDepth * 0.55, craterSlope, craterEjecta, craterFill);
        sampleCraterScale(sn, 14.0, uSeed * 1.37 + 19.0, uCraterDepth * 0.65, craterSlope, craterEjecta, craterFill);
      }

      float lat = abs(sn.y);
      float regional = noise3(sn * 11.0 + uSeed * 2.3);
      float moistureNoise = fbmRot(sn * 5.2 + uSeed * 7.7, 3);
      float ridge = ridgedFbm(sn * (freq * 2.5) + uSeed * 4.4);

      float seaThresh = uOceanLevel * 0.76;
      float subStellar = dot(n, lightDir);
      if (uBiomeStyle == 6) {
        seaThresh = mix(0.02, 0.68, smoothstep(-0.15, 0.55, subStellar));
      }
      float shoreWidth = mix(0.018, 0.058, clamp(uSupercritical, 0.0, 1.0));
      float waterMask = uOceanLevel > 0.04 ? 1.0 - smoothstep(seaThresh - shoreWidth, seaThresh + shoreWidth, hC) : 0.0;
      float seaDepth = clamp((seaThresh - hC) / max(0.06, seaThresh), 0.0, 1.0);

      vec3 landCol = mix(uSecondary, uPrimary, smoothstep(0.26, 0.78, hC));
      float roughness = 0.86;
      vec3 emissive = vec3(0.0);

      if (uBiomeStyle == 0 || uBiomeStyle == 5 || uBiomeStyle == 6) {
        float climateT = 1.0 - pow(lat, 1.3) * 1.12 - max(0.0, hC - seaThresh) * 0.45 + regional * 0.08;
        if (uBiomeStyle == 6) climateT = smoothstep(-0.35, 0.75, subStellar) * 1.05;
        float moistureBelts = 0.5 + 0.30 * cos(asin(clamp(lat, 0.0, 1.0)) * 6.2);
        float moisture = clamp(moistureBelts + (moistureNoise - 0.5) * 0.45 - max(0.0, hC - 0.62) * 0.4, 0.0, 1.0);

        float aridW = 1.0 - smoothstep(0.24, 0.44, moisture);
        float lushW = smoothstep(0.42, 0.72, moisture);
        float coldW = 1.0 - smoothstep(0.04, 0.24, climateT);

        vec3 desertCol = mix(vec3(0.56, 0.41, 0.24), uPrimary * 1.08, 0.45);
        vec3 steppeCol = mix(uSecondary, uPrimary, 0.55);
        vec3 bioCol = mix(uFloraColor * 0.68, uFloraColor * 1.25, smoothstep(0.25, 0.75, moistureNoise));

        vec3 vegetated = mix(steppeCol, bioCol, clamp(uBiosphereCoverage * (0.45 + 0.55 * lushW), 0.0, 0.96));
        landCol = mix(vegetated, desertCol, aridW * (1.0 - uBiosphereCoverage * 0.35));
        landCol = mix(landCol, vec3(0.24, 0.23, 0.21), coldW * 0.6);

        float rockMask = smoothstep(0.68, 0.86, hC);
        landCol = mix(landCol, vec3(0.32, 0.30, 0.28) * (0.85 + regional * 0.25), rockMask);
        float snowMask = smoothstep(0.78, 0.92, hC + coldW * 0.35);
        if (uBiomeStyle == 5 && uIceLevel > 0.5) {
          landCol = mix(landCol, vec3(0.76, 0.80, 0.88), snowMask * 0.8);
        } else {
          landCol = mix(landCol, vec3(0.86, 0.91, 0.95), snowMask * (uBiomeStyle == 6 ? smoothstep(0.25, -0.35, subStellar) : 1.0));
        }
      } else if (uBiomeStyle == 1) {
        float streaks = noise3(vec3(sn.x * 16.0, sn.y * 58.0, sn.z * 16.0) + uSeed);
        float sandSea = 1.0 - smoothstep(0.36, 0.48, hC + streaks * 0.06);
        vec3 highland = mix(uSecondary * 0.85, uPrimary * 1.15, smoothstep(0.35, 0.85, hC));
        vec3 darkSand = mix(vec3(0.16, 0.12, 0.09), uSecondary * 0.55, 0.5) * (0.85 + streaks * 0.3);
        landCol = mix(highland, darkSand, sandSea * 0.72);
        if (uBiosphereCoverage > 0.1) {
          float matMask = smoothstep(0.42, 0.78, ridge) * uBiosphereCoverage * 0.72;
          landCol = mix(landCol, uFloraColor * 1.15, matMask);
        }
      } else if (uBiomeStyle == 2) {
        float iceVar = smoothstep(0.25, 0.78, hC);
        landCol = mix(vec3(0.34, 0.52, 0.66), vec3(0.86, 0.93, 0.98), iceVar);
        float lineae = sampleIceLineae(sn);
        vec3 crackTint = uBiosphereCoverage > 0.2 ? mix(vec3(0.55, 0.28, 0.18), uFloraColor, 0.45) : vec3(0.56, 0.31, 0.20);
        landCol = mix(landCol, crackTint, lineae * 0.72);
        roughness = mix(0.32, 0.65, lineae);
      } else if (uBiomeStyle == 4) {
        landCol = mix(vec3(0.06, 0.05, 0.06), vec3(0.22, 0.17, 0.16), smoothstep(0.25, 0.75, hC));
      } else {
        float mare = 1.0 - smoothstep(0.36, 0.44, hC);
        landCol = mix(uPrimary * 1.1, uSecondary * 0.52, mare * 0.75);
        if (uBiosphereCoverage > 0.1) {
          landCol = mix(landCol, uFloraColor, smoothstep(0.58, 0.85, ridge) * uBiosphereCoverage * 0.55);
        }
      }

      landCol *= 1.0 + clamp(craterEjecta, 0.0, 1.0) * 0.35 - clamp(craterFill, 0.0, 1.0) * 0.22;

      vec3 surfCol = landCol;
      if (waterMask > 0.001) {
        vec3 seaCol = mix(uShallowOceanColor, uOceanColor, smoothstep(0.0, 0.58, seaDepth));
        if (uBiosphereCoverage > 0.3 && uBiomeStyle == 0) {
          float reef = smoothstep(0.25, 0.02, seaDepth) * smoothstep(0.45, 0.75, regional);
          seaCol = mix(seaCol, mix(uShallowOceanColor, uFloraColor, 0.45), reef * 0.45);
        }
        float packIce = smoothstep(0.76 - uIceLevel * 0.35, 0.90 - uIceLevel * 0.35, lat + (regional - 0.5) * 0.14);
        if (uBiomeStyle == 6) packIce = smoothstep(0.05, -0.30, subStellar);
        if (uBiomeStyle == 5) packIce *= 0.25;
        seaCol = mix(seaCol, vec3(0.78, 0.86, 0.92), packIce);
        if (uSupercritical > 0.05) {
          // Supercritical fluid ocean: opalescent critical-point thin-film sheen & continuous sea-sky mist
          float nvSc = max(0.0, dot(n, -rd));
          float opPhase = nvSc * 5.2 + fbmRot(sn * 7.2 + uTime * 0.06 + uSeed, 3) * 4.4 + seaDepth * 2.6;
          vec3 opalescent = 0.54 + 0.46 * cos(vec3(0.0, 1.85, 3.7) + opPhase);
          seaCol = mix(seaCol, mix(seaCol * 1.12, opalescent * 0.96, 0.46), uSupercritical * (0.42 + 0.58 * (1.0 - nvSc)));
          emissive += mix(uShallowOceanColor, opalescent, 0.52) * pow(1.0 - nvSc, 2.3) * waterMask * uSupercritical * 0.44 * dayMask;
        }
        surfCol = mix(landCol, seaCol, waterMask);
        float seaRough = mix(mix(0.11, 0.78, packIce), 0.24, clamp(uSupercritical, 0.0, 1.0));
        roughness = mix(roughness, seaRough, waterMask);
        reliefSlope *= (1.0 - waterMask);
        craterSlope *= (1.0 - waterMask);
      }

      if (uIceLevel > 0.08 && uBiomeStyle != 2 && uBiomeStyle != 4 && uBiomeStyle != 6) {
        float capEdge = 1.02 - uIceLevel * 0.72 + (regional - 0.5) * 0.16;
        float capMask = smoothstep(capEdge - 0.07, capEdge + 0.07, lat);
        surfCol = mix(surfCol, vec3(0.88, 0.93, 0.97), capMask * (1.0 - waterMask * 0.4));
      }

      if (uLavaLevel > 0.08 && uOceanLevel < 0.15) {
        float cracks = smoothstep(1.0 - uLavaLevel * 0.58, 0.96, ridge) * (1.0 - waterMask);
        vec3 magma = mix(vec3(1.0, 0.18, 0.02), vec3(1.0, 0.84, 0.28), smoothstep(0.80, 0.98, ridge));
        emissive += magma * cracks * (0.95 + uLavaLevel * 1.15);
        if (uBiosphereCoverage > 0.15 && uBiomeStyle == 4) {
          emissive += uNightGlowColor * smoothstep(0.65, 0.82, ridge) * (1.0 - cracks) * 0.45;
        }
      }

      vec3 worldRelief = reliefSlope + craterSlope * 0.35;
      vec3 surfN = normalize(n - (worldRelief - n * dot(n, worldRelief)));

      float windPhase = uTime * 0.055;
      float cloudDens = sampleCycloneClouds(sn, windPhase);
      vec3 sunOffsetSn = normalize(sn + rotatePlanetSpin(lightDir, spin) * 0.035);
      float cloudShadow = 1.0 - sampleCycloneClouds(sunOffsetSn, windPhase) * 0.52;

      float diff = max(0.0, dot(surfN, lightDir)) * dayMask;
      vec3 halfVec = normalize(lightDir - rd);
      float specPow = mix(10.0, 96.0, 1.0 - roughness);
      float spec = pow(max(0.0, dot(surfN, halfVec)), specPow) * (1.0 - roughness) * dayMask * rShadow * cloudShadow;

      if (uNightGlowMode == 2 && uNightGlowIntensity > 0.05) {
        // NASA Black Marble-style pinpoint metropolitan city light clusters (never lava-like veins!)
        float coastBias = uOceanLevel > 0.05 ? exp(-abs(hC - seaThresh) * 18.0) : 0.65;
        float latHabit = 1.0 - smoothstep(0.55, 0.85, lat);
        float macroUrban = smoothstep(0.50, 0.78, fbmRot(sn * 8.5 + uSeed * 4.1, 3));
        float metroCores = pow(noise3(sn * 62.0 + uSeed * 13.0), 6.2);
        float fineSprawl = pow(noise3(sn * 135.0 + uSeed * 27.0), 5.0);
        float landOnly = 1.0 - smoothstep(0.15, 0.45, waterMask);
        float cities = (metroCores * 3.8 + fineSprawl * 1.45) * (0.28 + 0.72 * macroUrban) * (0.35 + 1.05 * coastBias) * latHabit * landOnly;
        vec3 warmCity = mix(uNightGlowColor, vec3(1.0, 0.94, 0.78), smoothstep(0.3, 0.9, metroCores));
        emissive += warmCity * cities * nightMask * uNightGlowIntensity * 1.65;
      } else if (uNightGlowMode == 1 && uNightGlowIntensity > 0.05) {
        float pulse = 0.75 + 0.25 * sin(uTime * 1.2 + fbmRot(sn * 5.0, 2) * 7.0);
        float bioSpecks = smoothstep(0.56, 0.84, fbmRot(sn * 12.0 + uSeed * 2.7, 3)) * (0.45 + 0.55 * noise3(sn * 42.0 + uSeed));
        float glowMask = uBiomeStyle == 2 ? sampleIceLineae(sn) : max(waterMask * 0.78, uBiosphereCoverage * 0.45);
        emissive += uNightGlowColor * bioSpecks * glowMask * pulse * nightMask * uNightGlowIntensity * 0.58;
      } else if (uNightGlowMode == 4 && uNightGlowIntensity > 0.05) {
        // L6 Transcendent Computronium Ecumenopolis: crisp planetary cyan-gold geometric energy lattice!
        float lon = atan(sn.z, sn.x);
        float latAng = asin(clamp(sn.y, -0.999, 0.999));
        float ringLat = pow(max(0.0, cos(latAng * 18.0)), 22.0);
        float ringLon = pow(max(0.0, cos(lon * 18.0 + sign(sn.y) * 0.25)), 24.0);
        float diagA = pow(max(0.0, cos((lon + latAng) * 12.0)), 26.0);
        float diagB = pow(max(0.0, cos((lon - latAng) * 12.0)), 26.0);
        float lattice = max(max(ringLat, ringLon), max(diagA, diagB) * 0.78);
        float nodes = pow(max(0.0, cos(latAng * 18.0) * cos(lon * 18.0)), 14.0);
        float flow = 0.72 + 0.28 * sin(lon * 6.0 - uTime * 2.2 + latAng * 8.0);
        float regionalMask = smoothstep(0.28, 0.65, fbmRot(sn * 4.5 + uSeed * 2.1, 3));
        float visMask = mix(nightMask, 1.0, 0.22); // visible across night side and gleaming subtly in twilight!
        vec3 cyanLine = uNightGlowColor * (lattice * 0.95 + regionalMask * 0.16) * flow;
        vec3 goldNode = vec3(1.0, 0.84, 0.42) * nodes * 1.9;
        emissive += (cyanLine + goldNode) * (0.45 + 0.55 * regionalMask) * visMask * uNightGlowIntensity * 1.45;
      }

      vec3 groundLit = surfCol * (0.018 + 1.15 * diff * rShadow * cloudShadow) * sunLightCol
        + sunLightCol * spec * 0.95
        + emissive;

      if (cloudDens > 0.005) {
        float nv = max(0.18, dot(n, -rd));
        float optDepth = pow(cloudDens, 1.3) * 1.45;
        float cAlpha = clamp(1.0 - exp(-optDepth / nv), 0.0, 0.94);
        float cDay = smoothstep(-0.14, 0.06, sphereNdl);
        float cLight = cDay * (0.14 + 0.86 * max(0.0, sphereNdl)) * rShadow;
        vec3 cCol = uCloudColor * sunLightCol * (0.016 + 1.12 * cLight) * mix(0.72, 1.0, sqrt(cloudDens));
        groundLit = mix(groundLit, cCol, cAlpha);
      }

      groundLit += sampleAurora(sn, sphereNdl);
      col = groundLit;
    }
  }

  vec3 ext;
  col = computePhysicalAtmosphere(ro, rd, lightDir, R, groundT, col, ext);

  if (tRing > 0.0 && (sph.x < 0.0 || tRing < sph.x)) {
    col = mix(col, ring.rgb, ring.a);
  }
  return col;
}

// ============================================================================
// 2: GAS / ICE GIANT & BROWN DWARF (Real Jupiter/Saturn/Uranus/Neptune OR SpaceEngineG)
// ============================================================================
vec3 renderGasGiant(vec3 ro, vec3 rd, vec3 bg, vec3 lightDir) {
  float R = 0.93;
  vec3 col = bg;

  float tRing;
  vec4 ring = samplePlanetaryRing(ro, rd, lightDir, R, tRing);
  vec2 sph = intersectSphere(ro, rd, R);

  if (tRing > 0.0 && (sph.x < 0.0 || tRing > sph.x)) {
    col = mix(col, ring.rgb, ring.a);
  }

  float groundT = -1.0;
  if (sph.x > 0.0) {
    groundT = sph.x;
    vec3 hit = ro + rd * sph.x;
    vec3 n = normalize(hit);
    float spin = uTime * clamp(uSpinSpeed, 0.10, 1.8) * 0.16;
    vec3 p = rotatePlanetSpin(n, spin);

    float rShadow = ringShadowOnSurface(hit, lightDir, R);
    float ndl = dot(n, lightDir);
    float diff = smoothstep(-0.14, 0.88, ndl) * rShadow;
    float nv = max(0.0, dot(n, -rd));
    float limb = pow(1.0 - nv, 3.0);

    if (uHasSurfaceTex > 0.5) {
      vec2 eqUv = sphereToEquirect(p);
      vec3 albedo = pow(texture(uSurfaceTex, eqUv).rgb, vec3(2.1));
      col = albedo * (0.028 + 1.20 * diff) + uAtmoColor * limb * (0.24 + 0.40 * diff);
      col += sampleAurora(p, ndl);
    } else {
      float bandCount = 8.0 + uBandIntensity * 14.0;
      float lat = asin(clamp(p.y, -0.999, 0.999));
      float windPhase = uTime * 0.14;
      vec3 seedOff = vec3(uSeed * 0.17, uSeed * 0.31, uSeed * 0.73);

      float wind = sin(lat * bandCount * 0.65) * 0.22;
      vec3 advected = vec3(p.x * cos(wind) - p.z * sin(wind), p.y, p.x * sin(wind) + p.z * cos(wind));

      float stormMask = 0.0;
      float stormEye = 0.0;
      for (int storm = 0; storm < 3; storm++) {
        float s = uSeed + float(storm) * 131.71;
        float sLat = (0.20 + 0.30 * sin(s * 0.77)) * (storm == 0 ? -1.0 : 1.0);
        float sLon = s * 1.37 + sin(windPhase + s) * 0.12;
        vec3 center = vec3(cos(sLat) * cos(sLon), sin(sLat), cos(sLat) * sin(sLon));
        vec3 east = vec3(-sin(sLon), 0.0, cos(sLon));
        vec3 north = cross(center, east);
        float sz = (0.14 + 0.07 * uStormSpot) * (storm == 0 ? 1.0 : 0.56);
        vec2 local = vec2(dot(advected, east) * 0.58, dot(advected, north)) / sz;
        float r2 = dot(local, local);
        float mask = exp(-r2 * 0.85) * step(0.0, dot(center, advected));
        float ang = uStormSpot * mask * 5.2 * (storm == 0 ? 1.0 : -1.0);
        vec2 twisted = rot2(ang) * local;
        vec3 vortex = normalize(center + east * (twisted.x * sz / 0.58) + north * (twisted.y * sz));
        advected = normalize(mix(advected, vortex, smoothstep(0.015, 0.36, mask)));
        stormMask = max(stormMask, mask * uStormSpot);
        stormEye = max(stormEye, exp(-r2 * 4.8) * uStormSpot);
      }

      vec3 zonal = vec3(advected.x, advected.y * 4.0, advected.z);
      float broad = fbmRot(zonal * 3.0 + seedOff, 3);
      float shear = fbmRot(zonal * 8.5 + seedOff + 61.2, 4);
      vec3 warped = normalize(advected + (vec3(broad, shear, noise3(advected * 11.0 + seedOff + 31.0)) - 0.5) * 0.055);
      float wLat = asin(clamp(warped.y, -0.999, 0.999));

      float phase = wLat * bandCount * 1.2 + (shear - 0.5) * 2.6 + (broad - 0.5) * 0.55;
      float eddy = fbmRot(vec3(warped.x * 16.0, warped.y * 38.0, warped.z * 16.0) + seedOff + 5.1, 3);
      phase += (eddy - 0.5) * 2.1 * abs(cos(phase));

      float belt = smoothstep(0.14, 0.86, 0.5 + 0.5 * sin(phase));
      float subJet = sin(phase * 2.71 + shear * 4.5);
      float streaks = fbmRot(vec3(warped.x * 12.0, warped.y * 92.0, warped.z * 12.0) + seedOff, 3);
      float polar = smoothstep(0.72, 0.97, abs(p.y));
      float bandHue = noise3(vec3(wLat * bandCount * 0.4, uSeed * 0.29, 9.1));

      float pattern = 0.52 + (belt - 0.5) * (0.45 + uBandIntensity * 0.55) * mix(1.0, 0.22, polar);
      pattern += (streaks - 0.5) * 0.36 + subJet * 0.12 - stormEye * 0.22;
      pattern = clamp(pattern, 0.0, 1.0);

      vec3 albedo = mix(uSecondary, uPrimary, smoothstep(0.08, 0.92, pattern));
      float beltW = 1.0 - smoothstep(0.35, 0.75, pattern);
      albedo = mix(albedo, albedo * vec3(1.18, 0.90, 0.72), bandHue * (0.20 + 0.42 * beltW));
      albedo = mix(albedo, vec3(dot(albedo, vec3(0.3, 0.5, 0.2))) * vec3(0.84, 0.91, 1.05), polar * 0.62);
      vec3 warmStorm = mix(albedo, mix(uAccent, vec3(0.76, 0.32, 0.16), 0.55), 0.55);
      albedo = mix(albedo, warmStorm, stormMask);

      if (uBiosphereCoverage > 0.2) {
        float habBelt = exp(-pow(abs(p.y) - 0.28, 2.0) / 0.06) * smoothstep(0.35, 0.75, streaks);
        albedo = mix(albedo, mix(albedo, uFloraColor * 1.25, 0.55), habBelt * uBiosphereCoverage * 0.45);
      }

      float isBrownDwarf = smoothstep(320.0, 900.0, uTempK) * (1.0 - smoothstep(2400.0, 3100.0, uTempK));
      vec3 irGlow = vec3(1.0, 0.20, 0.06) * smoothstep(0.50, 0.86, shear) * isBrownDwarf * 0.95;

      float nightMask = smoothstep(0.08, -0.22, ndl);
      vec3 bioGlow = vec3(0.0);
      if (uNightGlowMode == 4 && uNightGlowIntensity > 0.05) {
        float lon = atan(p.z, p.x);
        float latAng = asin(clamp(p.y, -0.999, 0.999));
        float grid = max(pow(max(0.0, cos(latAng * 16.0)), 20.0), pow(max(0.0, cos(lon * 16.0)), 22.0));
        float pulse = 0.76 + 0.24 * sin(lon * 4.0 - uTime * 2.0);
        bioGlow = mix(uNightGlowColor, vec3(1.0, 0.86, 0.48), grid * 0.4) * grid * pulse * mix(nightMask, 1.0, 0.2) * uNightGlowIntensity * 1.35;
      } else if (uNightGlowMode != 0 && uNightGlowIntensity > 0.05) {
        float pulse = 0.75 + 0.25 * sin(uTime * 1.4 + phase * 2.0);
        float bandGlow = exp(-pow(abs(p.y) - 0.22, 2.0) / 0.08) * smoothstep(0.46, 0.82, streaks);
        bioGlow = uNightGlowColor * (bandGlow + stormMask * 0.65) * pulse * nightMask * uNightGlowIntensity * 0.85;
      }

      if (uSupercritical > 0.05) {
        float opPhase = nv * 4.8 + phase * 0.55 + uTime * 0.08;
        vec3 opalescent = 0.56 + 0.44 * cos(vec3(0.0, 1.9, 3.8) + opPhase);
        albedo = mix(albedo, mix(albedo, opalescent, 0.42), uSupercritical * (0.35 + 0.65 * limb));
      }

      col = albedo * (0.025 + 1.12 * diff) + uAtmoColor * limb * (0.28 + 0.45 * diff) + irGlow + bioGlow;
      col += sampleAurora(p, ndl);
    }
  }

  vec3 ext;
  col = computePhysicalAtmosphere(ro, rd, lightDir, R, groundT, col, ext);

  if (tRing > 0.0 && (sph.x < 0.0 || tRing < sph.x)) {
    col = mix(col, ring.rgb, ring.a);
  }
  return col;
}

// ============================================================================
// 3D DYSON SWARM / MATRIOSHKA BRAIN MEGASTRUCTURE SHELLS (Stars & Penrose BHs)
// ============================================================================
vec4 sampleDysonPlane(
  vec3 ro,
  vec3 rd,
  vec3 planeN,
  float rIn,
  float rOut,
  float spinRate,
  float segCount,
  float ringIdx,
  vec3 starTint,
  out float tHit
) {
  tHit = -1.0;
  float denom = dot(rd, planeN);
  if (abs(denom) < 0.001) return vec4(0.0);
  float t = -dot(ro, planeN) / denom;
  if (t <= 0.02) return vec4(0.0);

  vec3 hit = ro + rd * t;
  float dist = length(hit);
  if (dist < rIn || dist > rOut) return vec4(0.0);

  vec3 refAxis = abs(planeN.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 uAxis = normalize(cross(refAxis, planeN));
  vec3 vAxis = cross(planeN, uAxis);
  float lx = dot(hit, uAxis);
  float ly = dot(hit, vAxis);
  float ang = atan(ly, lx);
  float u = clamp((dist - rIn) / max(0.001, rOut - rIn), 0.0, 1.0);

  // Keplerian rotation of collector panels & orbital relays
  float rotAng = ang + uTime * spinRate + uSeed * (0.37 + ringIdx * 1.13);
  float sectorCoord = fract(rotAng * segCount / (2.0 * PI));
  float sectorId = floor(rotAng * segCount / (2.0 * PI));
  float sectorRnd = hash12(vec2(sectorId, ringIdx * 19.7 + uSeed * 3.1));

  // Coverage controls how many orbital slots carry collector plates
  float occupancy = clamp(0.42 + uDysonSwarm * 0.56, 0.35, 0.98);
  float hasPanel = step(sectorRnd, occupancy);

  // Crisp metallic collector panel geometry with slim inter-panel gaps
  float panelEdge = smoothstep(0.05, 0.13, sectorCoord) * (1.0 - smoothstep(0.87, 0.95, sectorCoord));
  float radialTracks = 1.0 - 0.55 * exp(-pow((u - 0.5) * 18.0, 2.0));
  float radialMask = smoothstep(0.0, 0.09, u) * (1.0 - smoothstep(0.91, 1.0, u));
  float collectorMask = hasPanel * panelEdge * radialMask * radialTracks;

  // Thin continuous structural rail & cyan laser power-relay ring
  float railMask = exp(-pow((u - 0.14) * 32.0, 2.0)) + exp(-pow((u - 0.86) * 32.0, 2.0));
  float alpha = clamp(collectorMask * 0.94 + railMask * 0.52, 0.0, 0.96);
  if (alpha < 0.02) return vec4(0.0);

  tHit = t;
  // Inner edge catches blazing starlight; outer faces gleam dark gunmetal + infrared radiator heat
  float innerGlow = exp(-u * 6.5);
  float pulse = 0.65 + 0.35 * sin(rotAng * 6.0 - uTime * 3.2 + ringIdx * 2.0);
  float beacon = smoothstep(0.86, 0.98, sin(rotAng * segCount * 2.0)) * smoothstep(0.38, 0.62, u) * hasPanel;

  vec3 metalDark = vec3(0.025, 0.038, 0.062) + starTint * (0.08 + 0.36 * innerGlow);
  vec3 cyanRelay = vec3(0.18, 0.92, 1.0) * (railMask * 0.88 + beacon * 1.35) * pulse;
  vec3 goldBeam = mix(starTint, vec3(1.0, 0.84, 0.42), 0.55) * innerGlow * (0.55 + 0.55 * collectorMask);
  vec3 col = metalDark * (0.45 + 0.55 * collectorMask) + cyanRelay + goldBeam * 0.65;
  return vec4(col, alpha);
}

vec3 compositeDysonSwarm(vec3 ro, vec3 rd, vec3 baseCol, float R, vec3 starTint, float splitT, bool frontPass) {
  if (uDysonSwarm < 0.05) return baseCol;

  vec3 col = baseCol;
  // Up to 4 inclined 3D orbital planes forming a live Dyson Swarm / Matrioshka Brain!
  int ringCount = uDysonSwarm > 0.52 ? 4 : 3;
  vec4 hitsCol[4];
  float hitsT[4];
  int count = 0;

  for (int i = 0; i < 4; i++) {
    if (i >= ringCount) break;
    vec3 pN;
    float rIn, rOut, vel, segs;
    if (i == 0) {
      pN = normalize(vec3(0.08, 0.99, 0.05));
      rIn = R * 1.15; rOut = R * 1.31; vel = 0.36; segs = 22.0;
    } else if (i == 1) {
      pN = normalize(vec3(0.66, 0.72, 0.21));
      rIn = R * 1.36; rOut = R * 1.56; vel = -0.25; segs = 28.0;
    } else if (i == 2) {
      pN = normalize(vec3(-0.46, 0.58, 0.67));
      rIn = R * 1.60; rOut = R * 1.84; vel = 0.18; segs = 34.0;
    } else {
      pN = normalize(vec3(0.26, -0.34, 0.90));
      rIn = R * 1.24; rOut = R * 1.42; vel = -0.31; segs = 26.0;
    }

    float tHit;
    vec4 s = sampleDysonPlane(ro, rd, pN, rIn, rOut, vel, segs, float(i), starTint, tHit);
    if (tHit > 0.0) {
      bool inPass = frontPass ? (tHit <= splitT) : (tHit > splitT);
      if (inPass) {
        hitsCol[count] = s;
        hitsT[count] = tHit;
        count++;
      }
    }
  }

  // Far-to-near painter composite (at most 4 items)
  for (int a = 0; a < 4; a++) {
    if (a >= count) break;
    int farIdx = a;
    for (int b = a + 1; b < 4; b++) {
      if (b >= count) break;
      if (hitsT[b] > hitsT[farIdx]) farIdx = b;
    }
    if (farIdx != a) {
      float tmpT = hitsT[a]; hitsT[a] = hitsT[farIdx]; hitsT[farIdx] = tmpT;
      vec4 tmpC = hitsCol[a]; hitsCol[a] = hitsCol[farIdx]; hitsCol[farIdx] = tmpC;
    }
    col = mix(col, hitsCol[a].rgb, hitsCol[a].a);
  }
  return col;
}

// ============================================================================
// 3: STAR (SpaceEngineG Voronoi Granulation + Sunspots + Faculae + Dyson Swarm)
// ============================================================================
vec3 renderStar(vec3 ro, vec3 rd, vec2 uv, vec3 bg) {
  float R = 0.86;
  vec3 bb = blackbodyColor(uTempK);
  vec3 col = bg;

  float dCenter = length(uv);
  float angle = atan(uv.y, uv.x);

  float rays = fbmRot(vec3(cos(angle) * 2.4, sin(angle) * 2.4, uTime * 0.24 + uSeed * 4.0), 4);
  float flares = pow(fbmRot(vec3(cos(angle * 3.0), sin(angle * 3.0), uTime * 0.42 + uSeed * 9.0), 3), 2.2);
  float coronaFalloff = exp(-max(0.0, dCenter - R * 0.64) * (3.2 - clamp(uCorona, 0.0, 1.2) * 0.9));
  col += bb * coronaFalloff * (0.55 + rays * 0.65 + flares * 0.55) * (0.65 + uCorona * 0.6);

  float promRing = exp(-pow((dCenter - R * 0.78) * 14.0, 2.0));
  float promMask = smoothstep(0.62, 0.86, fbmRot(vec3(cos(angle) * 3.8, sin(angle) * 3.8, uTime * 0.22 + uSeed), 3));
  col += mix(bb, vec3(1.0, 0.48, 0.22), 0.35) * promRing * promMask * uCorona * 0.90;

  vec2 sph = intersectSphere(ro, rd, R);
  float splitT = sph.x > 0.0 ? sph.x : length(ro);
  // Back half of Dyson Swarm megastructure rings (behind star photosphere)
  col = compositeDysonSwarm(ro, rd, col, R, bb, splitT, false);

  if (sph.x > 0.0) {
    vec3 hit = ro + rd * sph.x;
    vec3 n = normalize(hit);
    vec3 sn = rotatePlanetSpin(n, uTime * 0.14);

    float granules = voronoiGranules(sn * 16.0, uTime * 0.55);
    float superGran = fbmRot(sn * 4.8 + uTime * 0.08 + uSeed, 3);
    float surface = 1.0 + ((granules - 0.52) * 0.52 + (superGran - 0.5) * 0.35) * 0.85;

    float lat = abs(sn.y);
    float belt = smoothstep(0.06, 0.22, lat) * (1.0 - smoothstep(0.42, 0.62, lat));
    float spotField = noise3(sn * 7.0 + uSeed * 0.37) * 0.65 + noise3(sn * 19.0 + 11.3) * 0.35;
    float spotCov = smoothstep(14000.0, 3200.0, uTempK) * 0.55;
    float thresh = 1.0 - 0.32 * spotCov * belt;
    float penumbra = smoothstep(thresh - 0.05, thresh, spotField);
    float umbra = smoothstep(thresh + 0.015, thresh + 0.045, spotField);
    surface *= 1.0 - 0.45 * penumbra - 0.40 * umbra;

    float mu = max(dot(n, -rd), 0.0);
    float faculae = smoothstep(0.62, 0.84, noise3(sn * 14.0 + 5.7)) * pow(1.0 - mu, 1.5);
    surface += faculae * 0.34;

    float edge = 1.0 - mu;
    float limb = max(0.28, 1.0 - 0.48 * edge - 0.22 * edge * edge);
    vec3 limbTint = mix(vec3(1.0, 0.76, 0.56), vec3(1.0), sqrt(mu));

    float radiance = 2.65 * surface * limb;
    float display = radiance / (1.0 + 0.36 * radiance);
    vec3 starCol = mix(bb, vec3(1.0), 0.22 * mu) * display * limbTint * 1.45;
    starCol += bb * pow(edge, 3.0) * 0.65;
    col = starCol;
  }

  // Front half of Dyson Swarm megastructure rings (eclipsing the blazing photosphere!)
  col = compositeDysonSwarm(ro, rd, col, R, bb, splitT, true);
  return col;
}

// ============================================================================
// 4: COMPACT NEUTRON STAR / PULSAR / MAGNETAR
// ============================================================================
vec3 renderCompact(vec3 ro, vec3 rd, vec2 uv, vec3 bg) {
  vec3 col = bg;
  float spin = uTime * clamp(uSpinSpeed, 1.5, 9.0) * 1.45 + uOrbit.x;
  float magTilt = 0.42 + 0.32 * sin(spin);
  vec2 p = rot2(magTilt) * uv;

  float strobe = 0.65 + 0.45 * pow(max(0.0, cos(spin)), 2.0);
  float jetWidth = 0.025 + abs(p.y) * 0.14;
  float jetBeam = exp(-(p.x * p.x) / (jetWidth * jetWidth)) * exp(-abs(p.y) * 1.25);
  float jetNoise = 0.75 + 0.25 * fbm(vec3(p.x * 12.0, abs(p.y) * 6.0 - uTime * 4.5, uSeed));
  vec3 jetCol = mix(vec3(0.35, 0.85, 1.0), uAccent, 0.35);
  col += jetCol * jetBeam * jetNoise * strobe * (0.75 + uJetIntensity * 0.95);

  float r = length(p);
  if (r > 0.06 && uDipole > 0.1) {
    float sinT = abs(p.x) / max(r, 1e-4);
    float L = r / max(sinT * sinT, 0.04);
    float shells = exp(-pow((L - 0.55) * 20.0, 2.0))
                 + exp(-pow((L - 0.95) * 16.0, 2.0))
                 + exp(-pow((L - 1.38) * 13.0, 2.0));
    float arcPulse = 0.6 + 0.4 * sin(r * 18.0 - uTime * 5.0);
    col += mix(uAtmoColor, vec3(0.65, 0.52, 1.0), 0.4) * shells * arcPulse * smoothstep(1.15, 0.15, r) * uDipole * 0.68;
  }

  float coreR = 0.34;
  col += mix(vec3(0.65, 0.90, 1.0), uPrimary, 0.35) * exp(-length(uv) * 5.2) * (1.25 + strobe * 0.55);

  vec2 sph = intersectSphere(ro, rd, coreR);
  if (sph.x > 0.0) {
    vec3 hit = ro + rd * sph.x;
    vec3 n = normalize(hit);
    float mu = max(dot(n, -rd), 0.0);
    float hotspot = pow(abs(dot(rotatePlanetSpin(n, spin), vec3(0.0, 1.0, 0.0))), 6.0);
    col = mix(uPrimary, vec3(1.0), 0.55 + 0.45 * mu) + vec3(0.6, 0.95, 1.0) * hotspot * 0.9;
  }
  return col;
}

// ============================================================================
// 5: BLACK HOLE (+ Penrose Ergosphere Megastructure Rings)
// ============================================================================
vec3 renderBlackHole(vec3 ro, vec2 uv, vec3 rd, vec3 bg) {
  vec2 p = rot2(uAxialTilt * 0.35 + uOrbit.y * 0.45) * uv;
  float r = length(p);
  float rs = 0.36;

  vec3 col = bg;
  if (r > rs * 0.95) {
    float bend = (rs * rs) / (r * r + 0.02);
    vec3 warpedRd = normalize(rd - vec3(normalize(uv + 1e-5) * bend * 0.25, 0.0));
    col = starfieldBackground(warpedRd);
  }

  vec2 bhSph = intersectSphere(ro, rd, 0.62);
  float bhSplitT = bhSph.x > 0.0 ? bhSph.x : length(ro);
  if (uDysonSwarm > 0.05) {
    col = compositeDysonSwarm(ro, rd, col, 0.78, vec3(0.45, 0.85, 1.0), bhSplitT, false);
  }

  float swirlSpeed = uTime * 1.15;
  vec3 diskAccum = vec3(0.0);

  // Perspective disk tilt responds dynamically to vertical polar camera angle!
  float tiltFlat = mix(3.8, 1.2, abs(sin(uOrbit.y)));
  vec2 ep = vec2(p.x, p.y * tiltFlat);
  float er = length(ep);
  if (er > rs * 1.06 && er < rs * 3.35) {
    float ang = atan(ep.y, ep.x) + swirlSpeed + 2.4 / (er + 0.2);
    float rings = fbm(vec3(er * 7.5, cos(ang) * 2.2, sin(ang) * 2.2 + uSeed));
    float spiral = 0.55 + 0.45 * sin(er * 24.0 - ang * 2.0 + rings * 3.5);
    float radialFade = smoothstep(rs * 1.06, rs * 1.32, er) * smoothstep(rs * 3.35, rs * 1.75, er);
    float verticalThin = exp(-pow(p.y * (tiltFlat * 1.6), 2.0));

    float doppler = clamp(1.0 - (p.x / (rs * 2.4)) * (0.65 + uDoppler * 0.45), 0.18, 2.35);
    vec3 hotCol = mix(vec3(1.0, 0.32, 0.06), vec3(1.0, 0.88, 0.58), clamp((doppler - 0.35) * 0.72, 0.0, 1.0));
    hotCol = mix(hotCol, vec3(0.86, 0.95, 1.0), smoothstep(1.65, 2.35, doppler) * 0.65);

    float frontMask = (p.y < 0.0 || r > rs) ? 1.0 : 0.0;
    diskAccum += hotCol * radialFade * spiral * (0.45 + 0.55 * verticalThin) * doppler * frontMask * (0.82 + uAccretion * 0.55);
  }

  float lensedBand = exp(-pow((r - rs * 1.18) * 11.5, 2.0)) * smoothstep(0.02, 0.36, abs(p.y));
  float lensedOuter = exp(-pow((r - rs * 1.48) * 6.2, 2.0)) * smoothstep(0.08, 0.45, abs(p.y));
  float lAng = atan(p.y, p.x) + swirlSpeed * 0.8;
  float lTex = 0.62 + 0.38 * fbm(vec3(r * 9.0, cos(lAng) * 2.0, sin(lAng) * 2.0 + uSeed));
  float lDoppler = clamp(1.0 - (p.x / (rs * 1.8)) * (0.55 + uDoppler * 0.35), 0.25, 2.1);
  vec3 lCol = mix(vec3(0.95, 0.36, 0.08), vec3(1.0, 0.92, 0.74), clamp((lDoppler - 0.4) * 0.75, 0.0, 1.0));
  diskAccum += lCol * (lensedBand * 1.25 + lensedOuter * 0.55) * lTex * lDoppler * (0.75 + uAccretion * 0.45);

  float photonRing = exp(-pow((r - rs * 1.02) * 38.0, 2.0));
  vec3 photonCol = vec3(1.0, 0.94, 0.80) * photonRing * 1.72;

  float shadowMask = smoothstep(rs * 0.97, rs * 1.02, r);
  col = col * shadowMask + diskAccum + photonCol;

  if (p.y < 0.06 && p.y > -0.18 && abs(p.x) < rs * 1.25) {
    float frontBand = exp(-pow((p.y + 0.04) * 18.0, 2.0)) * smoothstep(rs * 1.25, rs * 0.2, abs(p.x));
    float fDoppler = clamp(1.0 - (p.x / (rs * 2.0)) * (0.65 + uDoppler * 0.4), 0.22, 2.25);
    vec3 fCol = mix(vec3(1.0, 0.35, 0.08), vec3(1.0, 0.93, 0.76), clamp((fDoppler - 0.35) * 0.75, 0.0, 1.0));
    float fTex = 0.65 + 0.35 * sin(p.x * 16.0 - swirlSpeed * 3.0);
    col += fCol * frontBand * fTex * fDoppler * (0.95 + uAccretion * 0.4);
  }
  if (uDysonSwarm > 0.05) {
    col = compositeDysonSwarm(ro, rd, col, 0.78, vec3(0.45, 0.85, 1.0), bhSplitT, true);
  }
  return col;
}

void main() {
  vec2 uv = (vUv * 2.0 - 1.0);
  uv.x *= uResolution.x / max(uResolution.y, 1.0);
  uv /= max(uZoom, 0.5);

  // TRUE 3D FULL SPHERICAL ORBIT CAMERA — drag vertically right over North & South Poles,
  // and horizontally 360° around both day and night hemispheres!
  float camDist = 2.85;
  float pitch = clamp(uOrbit.y, -1.53, 1.53);
  float yaw = uOrbit.x;
  vec3 ro = vec3(
    camDist * cos(pitch) * sin(yaw),
    camDist * sin(pitch),
    camDist * cos(pitch) * cos(yaw)
  );
  vec3 camForward = normalize(-ro);
  vec3 worldUp = vec3(0.0, 1.0, 0.0);
  vec3 camRight = normalize(cross(camForward, worldUp));
  vec3 camUp = cross(camRight, camForward);
  vec3 rd = normalize(camForward * 1.65 + camRight * uv.x + camUp * uv.y);

  vec3 bg = starfieldBackground(rd);

  // World-space fixed sun so orbiting horizontally reveals both sunny day side AND night city lights,
  // while polar views illuminate the polar caps cleanly!
  vec3 lightDir = normalize(vec3(-0.76, 0.36, 0.54));
  vec3 col = bg;

  if (uType == 0) {
    col = renderSmallBody(ro, rd, uv, bg, lightDir);
  } else if (uType == 1) {
    col = renderTerrestrial(ro, rd, bg, lightDir);
  } else if (uType == 2) {
    col = renderGasGiant(ro, rd, bg, lightDir);
  } else if (uType == 3) {
    col = renderStar(ro, rd, uv, bg);
  } else if (uType == 4) {
    col = renderCompact(ro, rd, uv, bg);
  } else {
    col = renderBlackHole(ro, uv, rd, bg);
  }

  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.15));

  fragColor = vec4(col, 1.0);
}
`;

// ============================================================================
// SINGLETON SHARED WEBGL2 ENGINE + REAL SOLAR SYSTEM TEXTURE LOADER
// ============================================================================
interface UniformLocations {
  uResolution: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uType: WebGLUniformLocation | null;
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
  uHasNightTex: WebGLUniformLocation | null;
  uHasAuxTex: WebGLUniformLocation | null;
}

const texReadyListeners = new Set<(texKey: string) => void>();
export function onTextureReady(cb: (texKey: string) => void): () => void {
  texReadyListeners.add(cb);
  return () => texReadyListeners.delete(cb);
}

class SharedWebGL2Core {
  public canvas: HTMLCanvasElement | null = null;
  public gl: WebGL2RenderingContext | null = null;
  public program: WebGLProgram | null = null;
  public vao: WebGLVertexArrayObject | null = null;
  public locs: UniformLocations | null = null;
  public dummyTex: WebGLTexture | null = null;
  public textures = new Map<string, WebGLTexture>();
  public loadingTextures = new Set<string>();
  public initialized = false;
  public available = false;
  public contextCount = 0;

  ensureInit(): boolean {
    if (this.initialized) return this.available;
    this.initialized = true;
    if (typeof document === 'undefined') return false;

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const gl = canvas.getContext('webgl2', {
        alpha: false,
        antialias: true,
        depth: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      });
      if (!gl) {
        this.available = false;
        return false;
      }

      const vs = this.compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      const fs = this.compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (!vs || !fs) {
        this.available = false;
        return false;
      }

      const prog = gl.createProgram();
      if (!prog) return false;
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.warn('WebGL2 program link error:', gl.getProgramInfoLog(prog));
        this.available = false;
        return false;
      }

      const vao = gl.createVertexArray();
      const dummy = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, dummy);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        1,
        1,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        new Uint8Array([0, 0, 0, 255]),
      );

      this.canvas = canvas;
      this.gl = gl;
      this.program = prog;
      this.vao = vao;
      this.dummyTex = dummy;
      this.contextCount = 1;

      const u = (name: string) => gl.getUniformLocation(prog, name);
      this.locs = {
        uResolution: u('uResolution'),
        uTime: u('uTime'),
        uType: u('uType'),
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
        uHasNightTex: u('uHasNightTex'),
        uHasAuxTex: u('uHasAuxTex'),
      };

      canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.available = false;
      });
      canvas.addEventListener('webglcontextrestored', () => {
        this.initialized = false;
        this.textures.clear();
        this.loadingTextures.clear();
        this.ensureInit();
      });

      this.available = true;
      return true;
    } catch {
      this.available = false;
      return false;
    }
  }

  private compile(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('WebGL2 shader compile error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  getOrLoadTexture(key?: string): WebGLTexture | null {
    if (!key || !this.gl) return null;
    const hit = this.textures.get(key);
    if (hit) return hit;

    if (!this.loadingTextures.has(key) && typeof Image !== 'undefined') {
      this.loadingTextures.add(key);
      const img = new Image();
      img.decoding = 'async';
      const base = (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) || './';
      img.src = `${base.replace(/\/$/, '')}/${key.replace(/^\//, '')}`;
      img.onload = () => {
        if (!this.gl) return;
        const gl = this.gl;
        const tex = gl.createTexture();
        if (!tex) return;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        this.textures.set(key, tex);
        this.loadingTextures.delete(key);
        // Clear cached procedural thumbnails for this texture so they immediately re-bake with real map!
        invalidateThumbnailsForTexture(key);
        texReadyListeners.forEach((cb) => cb(key));
      };
      img.onerror = () => {
        this.loadingTextures.delete(key);
      };
    }
    return null;
  }

  draw(
    v: VisualParams,
    width: number,
    height: number,
    timeSec: number,
    yaw = 0.25,
    pitch = 0.22,
    zoom = 1.0,
  ): HTMLCanvasElement | null {
    if (!this.ensureInit() || !this.gl || !this.canvas || !this.program || !this.locs) {
      return null;
    }
    const gl = this.gl;
    const w = Math.max(32, Math.min(1024, Math.round(width)));
    const h = Math.max(32, Math.min(1024, Math.round(height)));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    gl.viewport(0, 0, w, h);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    const l = this.locs;
    gl.uniform2f(l.uResolution, w, h);
    gl.uniform1f(l.uTime, timeSec);
    gl.uniform1i(l.uType, CATEGORY_TO_INT[v.shaderType] ?? 1);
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

    // Bind real Solar System equirectangular textures when available
    const surfTex = this.getOrLoadTexture(v.surfaceTextureKey);
    const nightTex = this.getOrLoadTexture(v.nightTextureKey);
    const auxTex = this.getOrLoadTexture(v.auxTextureKey);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, surfTex ?? this.dummyTex);
    gl.uniform1i(l.uSurfaceTex, 0);
    gl.uniform1f(l.uHasSurfaceTex, surfTex ? 1.0 : 0.0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, nightTex ?? this.dummyTex);
    gl.uniform1i(l.uNightTex, 1);
    gl.uniform1f(l.uHasNightTex, nightTex ? 1.0 : 0.0);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, auxTex ?? this.dummyTex);
    gl.uniform1i(l.uAuxTex, 2);
    gl.uniform1f(l.uHasAuxTex, auxTex ? 1.0 : 0.0);

    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return this.canvas;
  }
}

const sharedCore = new SharedWebGL2Core();

export function isWebGL2Supported(): boolean {
  return sharedCore.ensureInit();
}

export function getActiveWebGLContextCount(): number {
  return sharedCore.contextCount;
}

// ============================================================================
// LRU THUMBNAIL CACHE & BATCHED OFFSCREEN BAKER
// ============================================================================
const THUMB_LRU_LIMIT = 220;
const thumbCache = new Map<string, string>();
const thumbTexBinding = new Map<string, string>();
const inFlight = new Map<string, Promise<string>>();

interface BakeJob {
  key: string;
  visual: VisualParams;
  size: number;
  resolve: (url: string) => void;
}
const bakeQueue: BakeJob[] = [];
let bakeScheduled = false;

let fallbackCanvas2D: HTMLCanvasElement | null = null;

function invalidateThumbnailsForTexture(texKey: string): void {
  for (const [cacheKey, boundTex] of thumbTexBinding.entries()) {
    if (boundTex === texKey) {
      thumbCache.delete(cacheKey);
    }
  }
}

function setLru(key: string, value: string, texKey?: string): void {
  if (thumbCache.has(key)) thumbCache.delete(key);
  thumbCache.set(key, value);
  if (texKey) thumbTexBinding.set(key, texKey);
  if (thumbCache.size > THUMB_LRU_LIMIT) {
    const oldest = thumbCache.keys().next().value;
    if (oldest) {
      thumbCache.delete(oldest);
      thumbTexBinding.delete(oldest);
    }
  }
}

export function getCachedThumbnail(cacheKey: string): string | undefined {
  const hit = thumbCache.get(cacheKey);
  if (hit) {
    thumbCache.delete(cacheKey);
    thumbCache.set(cacheKey, hit);
  }
  return hit;
}

export function renderThumbnailSync(visual: VisualParams, size = 200): string {
  // Slight 3/4 polar-inclined camera so rings & hemispheres look sculpted in thumbnails!
  const glCanvas = sharedCore.draw(visual, size, size, 1.4, 0.35, 0.28, 1.04);
  if (glCanvas) {
    return glCanvas.toDataURL('image/png');
  }
  if (!fallbackCanvas2D && typeof document !== 'undefined') {
    fallbackCanvas2D = document.createElement('canvas');
  }
  if (!fallbackCanvas2D) return '';
  fallbackCanvas2D.width = size;
  fallbackCanvas2D.height = size;
  const ctx = fallbackCanvas2D.getContext('2d');
  if (ctx) {
    renderCelestial2D(ctx, size, size, visual, 1.4);
  }
  return fallbackCanvas2D.toDataURL('image/png');
}

function flushBakeQueue(): void {
  bakeScheduled = false;
  const budgetMs = 8;
  const start = performance.now();

  while (bakeQueue.length > 0 && performance.now() - start < budgetMs) {
    const job = bakeQueue.shift()!;
    const cached = getCachedThumbnail(job.key);
    if (cached) {
      job.resolve(cached);
      continue;
    }
    const url = renderThumbnailSync(job.visual, job.size);
    setLru(job.key, url, job.visual.surfaceTextureKey);
    inFlight.delete(job.key);
    job.resolve(url);
  }

  if (bakeQueue.length > 0) {
    bakeScheduled = true;
    requestAnimationFrame(flushBakeQueue);
  }
}

export function requestThumbnail(cacheKey: string, visual: VisualParams, size = 200): Promise<string> {
  const cached = getCachedThumbnail(cacheKey);
  if (cached) return Promise.resolve(cached);

  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const promise = new Promise<string>((resolve) => {
    bakeQueue.push({ key: cacheKey, visual, size, resolve });
    if (!bakeScheduled) {
      bakeScheduled = true;
      if (typeof requestAnimationFrame !== 'undefined') {
        requestAnimationFrame(flushBakeQueue);
      } else {
        setTimeout(flushBakeQueue, 0);
      }
    }
  });
  inFlight.set(cacheKey, promise);
  return promise;
}

// ============================================================================
// LIVE 60FPS INTERACTIVE VIEWPORT (Single shared WebGL2 context blitted to 2D)
// ============================================================================
export class LiveCelestialViewport {
  private targetCanvas: HTMLCanvasElement;
  private ctx2d: CanvasRenderingContext2D | null;
  private visual: VisualParams | null = null;
  private yaw = 0.25;
  private pitch = 0.26;
  private zoom = 1.0;
  private rafId = 0;
  private destroyed = false;
  private startTs = performance.now();

  constructor(canvas: HTMLCanvasElement) {
    this.targetCanvas = canvas;
    this.ctx2d = canvas.getContext('2d', { alpha: false });
    this.resize();
    this.loop();
  }

  setVisual(visual: VisualParams): void {
    this.visual = visual;
  }

  setOrbit(yaw: number, pitch: number): void {
    this.yaw = yaw;
    this.pitch = Math.max(-1.53, Math.min(1.53, pitch));
  }

  setZoom(zoom: number): void {
    this.zoom = Math.max(0.65, Math.min(1.85, zoom));
  }

  resize(): void {
    const rect = this.targetCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const w = Math.max(120, Math.round(rect.width * dpr));
    const h = Math.max(120, Math.round(rect.height * dpr));
    if (this.targetCanvas.width !== w || this.targetCanvas.height !== h) {
      this.targetCanvas.width = w;
      this.targetCanvas.height = h;
    }
  }

  private loop = (): void => {
    if (this.destroyed) return;
    const t = (performance.now() - this.startTs) * 0.001;
    if (this.visual && this.ctx2d) {
      const w = this.targetCanvas.width;
      const h = this.targetCanvas.height;
      const glCanvas = sharedCore.draw(this.visual, w, h, t, this.yaw, this.pitch, this.zoom);
      if (glCanvas) {
        this.ctx2d.drawImage(glCanvas, 0, 0, w, h);
      } else {
        renderCelestial2D(this.ctx2d, w, h, this.visual, t);
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  };

  destroy(): void {
    this.destroyed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
