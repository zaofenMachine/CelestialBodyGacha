import type { VisualParams } from '../types/celestial';

function rgbStr(c: [number, number, number], alpha = 1): string {
  const r = Math.max(0, Math.min(255, Math.round(c[0] * 255)));
  const g = Math.max(0, Math.min(255, Math.round(c[1] * 255)));
  const b = Math.max(0, Math.min(255, Math.round(c[2] * 255)));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export function renderCelestial2D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  v: VisualParams,
  timeSec = 0,
): void {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const minDim = Math.min(width, height);
  const radius = minDim * 0.34;

  // Deep space background
  ctx.fillStyle = '#03060f';
  ctx.fillRect(0, 0, width, height);

  // Seeded micro-starfield
  const starSeed = Math.floor(v.seedFloat * 10000);
  for (let i = 0; i < 36; i++) {
    const sx = hash2d(starSeed + i * 1.37, 1.9) * width;
    const sy = hash2d(starSeed + i * 2.13, 4.7) * height;
    const sr = 0.5 + hash2d(starSeed + i, 9.1) * 1.1;
    const a = 0.25 + 0.55 * hash2d(starSeed + i, 13.7);
    ctx.fillStyle = `rgba(226, 238, 255, ${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();

  if (v.specialShape === 'halo_ring') {
    ctx.translate(cx, cy);
    ctx.rotate(-0.31);
    ctx.scale(radius, radius);
    const band = (back: boolean) => {
      const start = back ? Math.PI : 0, end = start + Math.PI;
      ctx.beginPath();
      ctx.ellipse(0, -0.13, 1.06, 0.50, 0, start, end);
      ctx.ellipse(0, 0.13, 1.06, 0.50, 0, end, start, true);
      ctx.closePath();
    };
    band(true);
    const coast = ctx.createLinearGradient(-1, 0, 1, 0);
    coast.addColorStop(0, rgbStr(v.shallowOceanColor));
    coast.addColorStop(0.52, rgbStr(v.oceanColor));
    coast.addColorStop(1, rgbStr(v.shallowOceanColor));
    ctx.fillStyle = coast;
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = rgbStr(v.floraColor);
    ctx.beginPath();
    ctx.moveTo(-0.92, -0.52);
    ctx.bezierCurveTo(-0.57, -0.66, -0.35, -0.23, -0.12, -0.45);
    ctx.bezierCurveTo(0.10, -0.73, 0.21, -0.28, 0.61, -0.52);
    ctx.lineTo(0.74, -0.80);
    ctx.lineTo(-0.92, -0.80);
    ctx.fill();
    ctx.strokeStyle = rgbStr(v.cloudColor, 0.78);
    ctx.lineWidth = 0.022;
    ctx.setLineDash([0.22, 0.07, 0.09, 0.18]);
    ctx.beginPath();
    ctx.ellipse(0, -0.04, 0.92, 0.45, -0.04, Math.PI, 2 * Math.PI);
    ctx.stroke();
    ctx.restore();
    band(false);
    const hull = ctx.createLinearGradient(-1, 0, 1, 0.4);
    hull.addColorStop(0, rgbStr(v.primaryColor));
    hull.addColorStop(0.52, rgbStr(v.secondaryColor));
    hull.addColorStop(1, rgbStr(v.primaryColor));
    ctx.fillStyle = hull;
    ctx.fill();
    ctx.strokeStyle = rgbStr(v.accentColor, 0.85);
    ctx.lineWidth = 0.023;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0.01, 1.06, 0.50, 0, 0, Math.PI);
    ctx.setLineDash([0.10, 0.045]);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (v.shaderType === 'black_hole') {
    const bhR = radius * 0.62;
    if (v.accretionIntensity <= 0) {
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(cx, cy, bhR, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    // Gravitational lensed outer halo
    const halo = ctx.createRadialGradient(cx, cy, bhR * 0.9, cx, cy, bhR * 2.6);
    halo.addColorStop(0, 'rgba(255, 240, 200, 0.9)');
    halo.addColorStop(0.22, rgbStr(v.accentColor, 0.65));
    halo.addColorStop(0.55, rgbStr(v.primaryColor, 0.22));
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, bhR * 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Lensed upper & lower warped disk arcs
    ctx.strokeStyle = rgbStr(v.accentColor, 0.78);
    ctx.lineWidth = Math.max(2, bhR * 0.14);
    ctx.beginPath();
    ctx.arc(cx, cy, bhR * 1.12, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.strokeStyle = rgbStr(v.secondaryColor, 0.55);
    ctx.lineWidth = Math.max(1.5, bhR * 0.09);
    ctx.beginPath();
    ctx.arc(cx, cy, bhR * 1.08, Math.PI * 0.08, Math.PI * 0.92);
    ctx.stroke();

    // Back half of accretion disk
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(v.axialTilt * 0.45);
    ctx.scale(1, 0.28);
    const diskGrad = ctx.createLinearGradient(-bhR * 2.8, 0, bhR * 2.8, 0);
    diskGrad.addColorStop(0, 'rgba(255, 250, 235, 0.95)'); // Doppler brightened side
    diskGrad.addColorStop(0.35, rgbStr(v.accentColor, 0.85));
    diskGrad.addColorStop(0.7, rgbStr(v.primaryColor, 0.5));
    diskGrad.addColorStop(1, 'rgba(140, 32, 16, 0.22)'); // Receding dimmed side
    ctx.strokeStyle = diskGrad;
    ctx.lineWidth = bhR * 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 1.85, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Event horizon pure black shadow
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(cx, cy, bhR, 0, Math.PI * 2);
    ctx.fill();

    // Razor photon ring
    ctx.strokeStyle = 'rgba(255, 245, 220, 0.92)';
    ctx.lineWidth = Math.max(1.5, bhR * 0.055);
    ctx.beginPath();
    ctx.arc(cx, cy, bhR * 1.01, 0, Math.PI * 2);
    ctx.stroke();

    // Front half of accretion disk
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(v.axialTilt * 0.45);
    ctx.scale(1, 0.28);
    ctx.strokeStyle = diskGrad;
    ctx.lineWidth = bhR * 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, bhR * 1.85, 0, Math.PI);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    return;
  }

  if (v.shaderType === 'compact') {
    const coreR = radius * 0.42;
    const spin = timeSec * Math.max(1.8, v.spinSpeed * 2.5);
    const tilt = 0.45 + Math.sin(spin) * 0.28;

    // Relativistic twin polar jets
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);
    const jetLen = minDim * 0.48;
    const jetGrad = ctx.createLinearGradient(0, -jetLen, 0, jetLen);
    jetGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    jetGrad.addColorStop(0.35, rgbStr(v.accentColor, 0.65 * v.jetIntensity));
    jetGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.95)');
    jetGrad.addColorStop(0.65, rgbStr(v.accentColor, 0.65 * v.jetIntensity));
    jetGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = jetGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-coreR * 0.45, -jetLen);
    ctx.lineTo(coreR * 0.45, -jetLen);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-coreR * 0.45, jetLen);
    ctx.lineTo(coreR * 0.45, jetLen);
    ctx.closePath();
    ctx.fill();

    // Magnetic dipole loops
    ctx.strokeStyle = rgbStr(v.atmosphereColor, 0.52 * v.dipoleIntensity);
    ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      for (const scale of [1.1, 1.65]) {
        ctx.beginPath();
        ctx.ellipse(side * coreR * scale * 0.95, 0, coreR * scale, coreR * scale * 1.4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Ultra-bright core bloom
    const bloom = ctx.createRadialGradient(cx, cy, coreR * 0.1, cx, cy, coreR * 2.6);
    bloom.addColorStop(0, '#ffffff');
    bloom.addColorStop(0.28, rgbStr(v.primaryColor, 0.95));
    bloom.addColorStop(0.65, rgbStr(v.atmosphereColor, 0.35));
    bloom.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(cx, cy, coreR * 2.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    return;
  }

  if (v.shaderType === 'star') {
    const starR = radius * 0.9;
    // Corona glow
    const corona = ctx.createRadialGradient(cx, cy, starR * 0.78, cx, cy, starR * 1.9);
    corona.addColorStop(0, rgbStr(v.primaryColor, 0.92));
    corona.addColorStop(0.35, rgbStr(v.accentColor, 0.48));
    corona.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(cx, cy, starR * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Star photosphere with limb darkening
    const photo = ctx.createRadialGradient(cx - starR * 0.15, cy - starR * 0.15, starR * 0.08, cx, cy, starR);
    photo.addColorStop(0, '#ffffff');
    photo.addColorStop(0.38, rgbStr(v.primaryColor, 1));
    photo.addColorStop(0.84, rgbStr(v.secondaryColor, 1));
    photo.addColorStop(1, rgbStr(v.accentColor, 0.95));
    ctx.fillStyle = photo;
    ctx.beginPath();
    ctx.arc(cx, cy, starR, 0, Math.PI * 2);
    ctx.fill();

    // Convective granulation patches
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, starR, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < 24; i++) {
      const ang = hash2d(starSeed + i, 3.1) * Math.PI * 2 + timeSec * 0.15;
      const dist = hash2d(starSeed + i, 7.2) * starR * 0.85;
      const gx = cx + Math.cos(ang) * dist;
      const gy = cy + Math.sin(ang) * dist;
      const gr = starR * (0.09 + hash2d(starSeed + i, 11.4) * 0.14);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : rgbStr(v.secondaryColor, 0.24);
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2D fallback Dyson Swarm megastructure rings around star
    if ((v.dysonSwarmIntensity ?? 0) > 0.05) {
      const tilts = [-0.28, 0.52, -0.82];
      tilts.forEach((tilt, idx) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        ctx.scale(1, 0.34);
        ctx.setLineDash([8, 4, 14, 5]);
        ctx.lineDashOffset = -timeSec * (18 + idx * 8) * (idx % 2 === 0 ? 1 : -1);
        ctx.strokeStyle = 'rgba(18, 28, 44, 0.92)';
        ctx.lineWidth = starR * 0.14;
        ctx.beginPath();
        ctx.arc(0, 0, starR * (1.22 + idx * 0.22), 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(56, 224, 255, 0.72)';
        ctx.lineWidth = Math.max(1.2, starR * 0.03);
        ctx.beginPath();
        ctx.arc(0, 0, starR * (1.22 + idx * 0.22), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });
    }

    ctx.restore();
    return;
  }

  if (v.shaderType === 'small_body') {
    const bodyR = radius * 0.72;
    // Comet coma & twin tails
    if (v.cometTailIntensity > 0.05) {
      ctx.save();
      ctx.translate(cx, cy);
      // Blue ion tail
      const ion = ctx.createLinearGradient(0, 0, width * 0.48, -height * 0.26);
      ion.addColorStop(0, 'rgba(125, 211, 252, 0.75)');
      ion.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = ion;
      ctx.beginPath();
      ctx.moveTo(0, -bodyR * 0.5);
      ctx.lineTo(width * 0.48, -height * 0.34);
      ctx.lineTo(width * 0.46, -height * 0.14);
      ctx.lineTo(0, bodyR * 0.4);
      ctx.closePath();
      ctx.fill();

      // Warm dust tail
      const dust = ctx.createLinearGradient(0, 0, width * 0.44, height * 0.06);
      dust.addColorStop(0, 'rgba(254, 243, 199, 0.55)');
      dust.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = dust;
      ctx.beginPath();
      ctx.moveTo(0, -bodyR * 0.3);
      ctx.quadraticCurveTo(width * 0.24, -height * 0.08, width * 0.44, height * 0.02);
      ctx.lineTo(width * 0.42, height * 0.16);
      ctx.lineTo(0, bodyR * 0.5);
      ctx.closePath();
      ctx.fill();

      // Glowing coma
      const coma = ctx.createRadialGradient(0, 0, bodyR * 0.3, 0, 0, bodyR * 2.1);
      coma.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
      coma.addColorStop(0.5, 'rgba(56, 189, 248, 0.28)');
      coma.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = coma;
      ctx.beginPath();
      ctx.arc(0, 0, bodyR * 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Irregular potato silhouette
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(timeSec * v.spinSpeed * 0.35);
    ctx.beginPath();
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const deform =
        1 +
        v.deformAmount *
          (0.55 * Math.sin(a * 2 + v.seedFloat * 6) +
            0.35 * Math.cos(a * 3 - v.seedFloat * 9) +
            0.2 * Math.sin(a * 5 + 1.2));
      const px = Math.cos(a) * bodyR * deform;
      const py = Math.sin(a) * bodyR * deform * 0.84;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const rockGrad = ctx.createRadialGradient(-bodyR * 0.35, -bodyR * 0.35, bodyR * 0.1, 0, 0, bodyR * 1.25);
    rockGrad.addColorStop(0, rgbStr(v.primaryColor, 1));
    rockGrad.addColorStop(0.65, rgbStr(v.secondaryColor, 1));
    rockGrad.addColorStop(1, '#090b12');
    ctx.fillStyle = rockGrad;
    ctx.fill();

    // Craters
    ctx.clip();
    for (let i = 0; i < 8; i++) {
      const cx0 = (hash2d(starSeed + i, 2.2) - 0.5) * bodyR * 1.3;
      const cy0 = (hash2d(starSeed + i, 5.8) - 0.5) * bodyR * 1.1;
      const cr = bodyR * (0.09 + hash2d(starSeed + i, 8.5) * 0.16);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.arc(cx0, cy0, cr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // Terrestrial OR Gas Giant (with optional 3D perspective ring + planet shadow)
  const drawRings = (frontHalf: boolean) => {
    if (!v.hasRings) return;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(v.axialTilt);
    ctx.scale(1, Math.max(0.03, Math.abs(Math.sin(0.32 + v.ringTilt))));
    const startA = frontHalf ? 0 : Math.PI;
    const endA = frontHalf ? Math.PI : Math.PI * 2;
    const bandWidth = radius * (v.ringOuter - v.ringInner) / 4;
    for (let band = 0; band < 4; band++) {
      const rr = radius * v.ringInner + (band + 0.5) * bandWidth;
      ctx.strokeStyle = rgbStr(
        band % 2 === 0 ? v.accentColor : v.secondaryColor,
        (v.ringOpticalDepth ?? (0.28 + v.ringDensity * 0.42)) * (frontHalf ? 1 : 0.72),
      );
      ctx.lineWidth = bandWidth * 0.75;
      ctx.beginPath();
      ctx.arc(0, 0, rr, startA, endA);
      ctx.stroke();
    }
    ctx.restore();
  };

  drawRings(false);

  // Atmospheric outer Fresnel halo
  if (v.atmosphereIntensity > 0.08) {
    const atmo = ctx.createRadialGradient(cx, cy, radius * 0.88, cx, cy, radius * 1.24);
    atmo.addColorStop(0, rgbStr(v.atmosphereColor, 0.45 * v.atmosphereIntensity));
    atmo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = atmo;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main sphere clip
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.clip();

  const baseGrad = ctx.createRadialGradient(
    cx - radius * 0.38,
    cy - radius * 0.34,
    radius * 0.08,
    cx,
    cy,
    radius * 1.15,
  );
  baseGrad.addColorStop(0, rgbStr(v.primaryColor, 1));
  if (v.specialShape === 'death_star') baseGrad.addColorStop(0.42, rgbStr(v.primaryColor));
  baseGrad.addColorStop(0.68, rgbStr(v.secondaryColor, 1));
  baseGrad.addColorStop(1, '#04060d');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  if (v.specialShape === 'death_star') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(radius, radius);
    ctx.strokeStyle = rgbStr(v.secondaryColor, 0.88);
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.ellipse(0, -0.46, 0.88, 0.12, 0, 0, Math.PI);
    ctx.moveTo(0.99, 0.04);
    ctx.ellipse(0, 0.04, 0.99, 0.14, 0, 0, Math.PI);
    ctx.moveTo(0.89, 0.48);
    ctx.ellipse(0, 0.48, 0.89, 0.10, 0, 0, Math.PI);
    ctx.stroke();
    ctx.setLineDash([0.13, 0.02, 0.05, 0.03]);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.32, 1.03, -0.08, 0, 2 * Math.PI);
    ctx.moveTo(0.72, 0);
    ctx.ellipse(0, 0, 0.72, 1, 0, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.setLineDash([]);
    if (v.craterDepth > 0.25) {
      ctx.strokeStyle = '#272c32';
      ctx.lineWidth = 0.056;
      ctx.beginPath();
      ctx.ellipse(0, 0, 1, 0.16, 0, 0, Math.PI);
      ctx.stroke();
    }
    ctx.strokeStyle = rgbStr(v.nightGlowColor, 0.88);
    ctx.lineWidth = 0.012;
    ctx.setLineDash([0.027, 0.095, 0.014, 0.072]);
    ctx.beginPath();
    ctx.ellipse(0, 0.02, 1, 0.16, 0, 0, Math.PI);
    ctx.stroke();
    if (v.craterDepth > 0.3) {
      ctx.translate(0.17, -0.4);
      ctx.scale(1, 0.90);
      const bowl = ctx.createRadialGradient(0.12, 0.09, 0.015, -0.02, -0.03, 0.36);
      bowl.addColorStop(0, rgbStr(v.primaryColor));
      bowl.addColorStop(0.83, rgbStr(v.secondaryColor));
      bowl.addColorStop(0.96, '#263039');
      bowl.addColorStop(1, rgbStr(v.primaryColor));
      ctx.fillStyle = bowl;
      ctx.beginPath();
      ctx.arc(0, 0, 0.32, 0, 2 * Math.PI);
      ctx.fill();
      ctx.strokeStyle = rgbStr(v.primaryColor, 0.64);
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(0, 0, 0.22, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.fillStyle = rgbStr(v.accentColor);
      ctx.beginPath();
      ctx.arc(0, 0, 0.026, 0, 2 * Math.PI);
      ctx.fill();
    }
    ctx.restore();
  } else if (v.shaderType === 'gas_giant') {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(v.axialTilt);
    ctx.translate(-cx, -cy);
    // Zonal bands
    for (let b = 0; b < 9; b++) {
      const y = cy - radius + (b / 9) * radius * 2;
      const h = (radius * 2) / 9;
      ctx.fillStyle = b % 2 === 0 ? rgbStr(v.accentColor, 0.25) : rgbStr(v.secondaryColor, 0.22);
      ctx.fillRect(cx - radius, y, radius * 2, h * 0.65);
    }
    if (v.stormSpotIntensity > 0.25) {
      ctx.fillStyle = rgbStr(v.accentColor, 0.65);
      ctx.beginPath();
      ctx.ellipse(cx + radius * 0.22, cy + radius * 0.2, radius * 0.22, radius * 0.12, -0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(v.axialTilt);
    ctx.translate(-cx, -cy);
    // Continents / lava veins / cloud swirls
    for (let i = 0; i < 10; i++) {
      const px = cx + (hash2d(starSeed + i, 1.4) - 0.5) * radius * 1.5;
      const py = cy + (hash2d(starSeed + i, 6.9) - 0.5) * radius * 1.4;
      const pr = radius * (0.18 + hash2d(starSeed + i, 9.7) * 0.26);
      ctx.fillStyle =
        v.lavaLevel > 0.3
          ? rgbStr(v.accentColor, 0.55)
          : v.oceanLevel > 0.3
            ? rgbStr(v.secondaryColor, 0.65)
            : rgbStr(v.accentColor, 0.35);
      ctx.beginPath();
      ctx.ellipse(px, py, pr, pr * 0.68, hash2d(starSeed, i) * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    if (v.cloudCover > 0.15) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(v.cloudCover * 0.34).toFixed(2)})`;
      for (let i = 0; i < 6; i++) {
        const py = cy + (i - 2.5) * radius * 0.32;
        ctx.beginPath();
        ctx.ellipse(cx + Math.sin(timeSec + i) * 6, py, radius * 0.72, radius * 0.11, 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // Crisp day-night terminator shadow
  const term = ctx.createLinearGradient(cx - radius, cy - radius * 0.4, cx + radius * 0.95, cy + radius * 0.55);
  term.addColorStop(0, 'rgba(0,0,0,0)');
  term.addColorStop(0.55, 'rgba(0,0,0,0.08)');
  term.addColorStop(0.76, 'rgba(4,7,18,0.72)');
  term.addColorStop(1, 'rgba(2,4,10,0.95)');
  ctx.fillStyle = term;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

  // Night-side city lights, L6 ecumenopolis lattice, or alien bioluminescence in 2D fallback
  if (v.specialShape !== 'death_star' && (v.nightGlowMode === 'cities' || v.nightGlowMode === 'biolum' || v.nightGlowMode === 'ecumenopolis')) {
    const ngc = v.nightGlowColor ?? [1, 0.8, 0.4];
    for (let i = 0; i < 16; i++) {
      const gx = cx + radius * (0.18 + hash2d(starSeed + i, 4.1) * 0.65);
      const gy = cy + (hash2d(starSeed + i, 8.9) - 0.5) * radius * 1.15;
      const gr =
        v.nightGlowMode === 'cities'
          ? 1.4 + hash2d(starSeed, i) * 1.6
          : v.nightGlowMode === 'ecumenopolis'
            ? 2.2 + hash2d(starSeed, i) * 2.0
            : 3.5 + hash2d(starSeed, i) * 5;
      ctx.fillStyle = rgbStr(ngc, v.nightGlowMode === 'biolum' ? 0.42 : 0.88);
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Polar aurora ribbon in 2D fallback
  if ((v.auroraIntensity ?? 0) > 0.15) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(v.axialTilt);
    ctx.strokeStyle = rgbStr(v.auroraColor ?? [0.2, 0.95, 0.65], 0.55);
    ctx.lineWidth = Math.max(1.5, radius * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, -radius * 0.78, radius * 0.36, radius * 0.1, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Inner atmospheric Fresnel rim
  if (v.atmosphereIntensity > 0.1) {
    ctx.strokeStyle = rgbStr(v.atmosphereColor, Math.min(0.9, v.atmosphereIntensity * 0.65));
    ctx.lineWidth = Math.max(2, radius * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.98, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
  drawRings(true);
  ctx.restore();
}
