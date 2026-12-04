function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

export function fbm2D(x, y, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + i * 31);
    norm += amp;
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum / norm;
}

function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hexRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

export function mixRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    Math.round(a[0] + (b[0] - a[0]) * k),
    Math.round(a[1] + (b[1] - a[1]) * k),
    Math.round(a[2] + (b[2] - a[2]) * k),
  ];
}

const heightmapCache = new Map();
const terrainCanvasCache = new Map();

export function bakeNebulaCanvas(width = 320, height = 200) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  const img = g.createImageData(width, height);
  const buf = img.data;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const ny = y / height;
      const w1 = fbm2D(nx * 2.8, ny * 2.2, 409, 4);
      const w2 = fbm2D(nx * 3.6 + 4.1, ny * 2.9, 977, 3);
      const idx = (y * width + x) * 4;
      const r = 8 + Math.max(0, w2 - 0.45) * 85 + Math.max(0, w1 - 0.52) * 32;
      const gr = 14 + Math.max(0, w1 - 0.44) * 78 + Math.max(0, w2 - 0.5) * 38;
      const b = 28 + Math.max(0, w1 - 0.35) * 75 + Math.max(0, w2 - 0.42) * 45;
      buf[idx] = Math.min(255, Math.round(r));
      buf[idx + 1] = Math.min(255, Math.round(gr));
      buf[idx + 2] = Math.min(255, Math.round(b));
      buf[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

export function buildBiomeHeightmap(planet, craters, cols = 320, rows = 206) {
  const cached = heightmapCache.get(planet.id);
  if (cached && cached.cols === cols && cached.rows === rows) return cached;
  const seed = hashStr(planet.id);
  const data = new Float32Array(cols * rows);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const nx = x / cols;
      const ny = y / rows;
      let e = fbm2D(nx * 5.0, ny * 3.4, seed, 4);
      if (planet.biome === 'canyon') {
        e = Math.round(e * 6.5) / 6.5 * 0.45 + e * 0.55;
      } else if (planet.biome === 'glacier') {
        const crack = Math.abs(fbm2D(nx * 6.8, ny * 4.5, seed + 91, 3) - 0.5);
        const t = Math.max(0, 1 - crack / 0.085);
        e -= t * t * (3 - 2 * t) * 0.2;
      } else if (planet.biome === 'basalt') {
        const rift = Math.abs(fbm2D(nx * 6.2, ny * 4.2, seed + 57, 3) - 0.5);
        const t = Math.max(0, 1 - rift / 0.09);
        e -= t * t * (3 - 2 * t) * 0.24;
      }
      for (const cr of craters) {
        const dx = nx * 960 - cr.x;
        const dy = ny * 620 - cr.y;
        const dist = Math.hypot(dx, dy);
        if (dist < cr.r * 1.45) {
          const u = dist / cr.r;
          if (u < 0.88) {
            const k = 1 - u / 0.88;
            e -= k * k * 0.2;
          } else {
            const k = Math.max(0, 1 - Math.abs(u - 1.1) / 0.35);
            e += k * k * 0.08;
          }
        }
      }
      data[y * cols + x] = Math.max(0.02, Math.min(0.98, e));
    }
  }
  const hm = { cols, rows, data, seed };
  heightmapCache.set(planet.id, hm);
  return hm;
}

export function sampleElevation(heightmap, nx, ny) {
  if (!heightmap) return 0.5;
  const cx = Math.max(0, Math.min(heightmap.cols - 1, Math.floor(nx * heightmap.cols)));
  const cy = Math.max(0, Math.min(heightmap.rows - 1, Math.floor(ny * heightmap.rows)));
  return heightmap.data[cy * heightmap.cols + cx];
}

export function bakeBiomeTerrainCanvas(planet, width, height, heightmap) {
  const cached = terrainCanvasCache.get(planet.id);
  if (cached && cached.width === width && cached.height === height) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = canvas.getContext('2d');
  const img = g.createImageData(width, height);
  const buf = img.data;

  const c0 = hexRgb(planet.colors[0]);
  const c1 = hexRgb(planet.colors[1]);
  const c2 = hexRgb(planet.colors[2]);
  const c3 = hexRgb(planet.colors[3]);
  const { cols, rows, data, seed } = heightmap;
  const xStep = (cols - 1) / width;
  const yStep = (rows - 1) / height;
  const isBasalt = planet.biome === 'basalt';
  const isGlacier = planet.biome === 'glacier';

  const sampleAt = (px, py) => {
    const gx = Math.min(cols - 1.001, px * xStep);
    const gy = Math.min(rows - 1.001, py * yStep);
    const x0 = gx | 0;
    const y0 = gy | 0;
    const fx = gx - x0;
    const fy = gy - y0;
    const rowOff = y0 * cols + x0;
    const i00 = data[rowOff];
    const i10 = data[rowOff + 1];
    const i01 = data[rowOff + cols];
    const i11 = data[rowOff + cols + 1];
    return i00 + (i10 - i00) * fx + (i01 - i00) * fy + (i00 - i10 - i01 + i11) * fx * fy;
  };

  for (let y = 0; y < height; y++) {
    const y2 = y + 2 < height ? y + 2 : height - 1;
    for (let x = 0; x < width; x++) {
      const e = sampleAt(x, y);
      const ex = sampleAt(x + 2 < width ? x + 2 : width - 1, y);
      const ey = sampleAt(x, y2);
      const shade = Math.max(-0.24, Math.min(0.24, (-(ex - e) - (ey - e)) * 4.5));

      let a, b, k;
      if (e < 0.34) { a = c0; b = c1; k = e / 0.34; }
      else if (e < 0.68) { a = c1; b = c2; k = (e - 0.34) / 0.34; }
      else { a = c2; b = c3; k = Math.min(1, (e - 0.68) / 0.32); }
      let r = a[0] + (b[0] - a[0]) * k;
      let gr = a[1] + (b[1] - a[1]) * k;
      let bl = a[2] + (b[2] - a[2]) * k;

      if (isBasalt && e < 0.21) {
        const t = Math.max(0, Math.min(1, (0.21 - e) * 4.5));
        r = 255; gr = 130 + 94 * t; bl = 48 + 92 * t;
      } else if (isGlacier && e < 0.24) {
        r += (130 - r) * 0.55; gr += (232 - gr) * 0.55; bl += (255 - bl) * 0.55;
      }

      const boost = 1 + shade - ((e * 11) % 1 < 0.055 ? 0.14 : 0);
      const micro = (hash2(x, y, seed) - 0.5) * 8;
      const idx = (y * width + x) * 4;
      buf[idx] = Math.max(0, Math.min(255, (r * boost + micro) | 0));
      buf[idx + 1] = Math.max(0, Math.min(255, (gr * boost + micro) | 0));
      buf[idx + 2] = Math.max(0, Math.min(255, (bl * boost + micro) | 0));
      buf[idx + 3] = 255;
    }
  }

  g.putImageData(img, 0, 0);

  // Cartographic hairline grid
  g.strokeStyle = 'rgba(244, 236, 220, 0.08)';
  g.lineWidth = 1;
  for (let gx = 160; gx < width; gx += 160) {
    g.beginPath(); g.moveTo(gx, 0); g.lineTo(gx, height); g.stroke();
  }
  for (let gy = 155; gy < height; gy += 155) {
    g.beginPath(); g.moveTo(0, gy); g.lineTo(width, gy); g.stroke();
  }

  terrainCanvasCache.set(planet.id, canvas);
  return canvas;
}
