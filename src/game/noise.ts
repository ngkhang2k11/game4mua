/**
 * Deterministic seeded hashing & 2D multi-octave value noise.
 * Guarantees identical terrain across chunk unloads, reloads, and infinite coordinates.
 */

export function hash2D(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth continuous 2D value noise in [0, 1] */
export function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);

  const v00 = hash2D(ix, iy, seed);
  const v10 = hash2D(ix + 1, iy, seed);
  const v01 = hash2D(ix, iy + 1, seed);
  const v11 = hash2D(ix + 1, iy + 1, seed);

  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
}

/** Fractal Brownian Motion noise in [0, 1] */
export function fbm2D(
  x: number,
  y: number,
  seed: number,
  octaves = 3,
  lacunarity = 2,
  gain = 0.5
): number {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let maxAmp = 0;

  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2D(x * freq, y * freq, seed + i * 97) * amp;
    maxAmp += amp;
    amp *= gain;
    freq *= lacunarity;
  }

  return maxAmp > 0 ? sum / maxAmp : 0;
}

/** Ridged noise in [0, 1], great for rivers, streams, and glacial cracks */
export function ridgedNoise2D(x: number, y: number, seed: number, octaves = 2): number {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let maxAmp = 0;

  for (let i = 0; i < octaves; i++) {
    const n = valueNoise2D(x * freq, y * freq, seed + i * 131);
    const ridge = 1 - Math.abs(n * 2 - 1);
    sum += ridge * ridge * amp;
    maxAmp += amp;
    amp *= 0.5;
    freq *= 2;
  }

  return maxAmp > 0 ? sum / maxAmp : 0;
}
