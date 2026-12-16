import { makeCenterHitbox } from '../collision';
import {
  DEFAULT_WORLD_SEED,
  SOLID_TILES,
  TILE_SIZE,
  WORLD_META,
  WORLD_ORDER,
} from '../constants';
import { rectsOverlap } from '../math';
import { hash2D } from '../noise';
import type { SeasonWorldId } from '../types';
import { isInsideEyeOfStormZone } from './eyeOfStorm';
import { getWorldGenerator } from './registry';

export interface SeasonalGate {
  id: string;
  fromWorld: SeasonWorldId;
  targetWorld: SeasonWorldId;
  tileX: number;
  tileY: number;
  x: number;
  y: number;
  triggerRadius: number;
  interactRadius: number;
  label: string;
  targetWorldName: string;
  accent: string;
}

export const GATE_REGION_TILES = 16;

const REGION_GATE_CACHE = new Map<string, SeasonalGate | null>();

const INNER_GATE_REGIONS: readonly { rx: number; ry: number }[] = [
  { rx: 0, ry: -1 },
  { rx: -1, ry: 0 },
  { rx: 1, ry: 0 },
  { rx: 0, ry: 1 },
  { rx: 1, ry: 1 },
  { rx: -1, ry: -1 },
];

export function createRandomGateSalt(): number {
  return Math.floor(Math.random() * 900_000) + 100_000;
}

function getInnerTargetOrder(
  worldId: SeasonWorldId,
  seed: number,
  runGateSalt: number
): SeasonWorldId[] {
  const others = WORLD_ORDER.filter((w) => w !== worldId);
  const swapRoll = hash2D(runGateSalt & 0xff, seed & 0xff, runGateSalt + 71);
  if (swapRoll < 0.33) {
    return [others[1], others[2], others[0]];
  }
  if (swapRoll < 0.66) {
    return [others[2], others[0], others[1]];
  }
  return others;
}

function resolveRegionGate(
  worldId: SeasonWorldId,
  seed: number,
  runGateSalt: number,
  rx: number,
  ry: number
): SeasonalGate | null {
  const cacheKey = `${worldId}|${seed}|${runGateSalt}|${rx}|${ry}`;
  if (REGION_GATE_CACHE.has(cacheKey)) {
    return REGION_GATE_CACHE.get(cacheKey) ?? null;
  }

  if (REGION_GATE_CACHE.size > 600) {
    REGION_GATE_CACHE.clear();
  }

  const worldOffset = WORLD_META[worldId].seedOffset;
  const gateSeed = seed + runGateSalt * 13 + worldOffset;

  const innerIdx = INNER_GATE_REGIONS.findIndex(
    (r) => r.rx === rx && r.ry === ry
  );
  const isInner = innerIdx !== -1;

  // Inner regions guarantee discovery portals around player start; outer regions spawn randomly (~48%)
  if (!isInner) {
    if (rx === 0 && ry === 0) {
      REGION_GATE_CACHE.set(cacheKey, null);
      return null;
    }
    const spawnChance = hash2D(rx, ry, gateSeed + 409);
    if (spawnChance > 0.48) {
      REGION_GATE_CACHE.set(cacheKey, null);
      return null;
    }
  }

  const others = WORLD_ORDER.filter((w) => w !== worldId);
  let targetWorld: SeasonWorldId;
  if (isInner) {
    const ordered = getInnerTargetOrder(worldId, seed, runGateSalt);
    targetWorld = ordered[innerIdx % ordered.length];
  } else {
    const idx =
      Math.floor(hash2D(rx * 17, ry * 23, gateSeed + 919) * others.length) %
      others.length;
    targetWorld = others[idx];
  }

  const gen = getWorldGenerator(worldId);
  const baseTX = rx * GATE_REGION_TILES;
  const baseTY = ry * GATE_REGION_TILES;

  let chosenGate: SeasonalGate | null = null;
  for (let attempt = 0; attempt < 28; attempt++) {
    const ox = Math.floor(
      hash2D(rx * 31 + attempt, ry * 11, gateSeed + 607) * (GATE_REGION_TILES - 4)
    );
    const oy = Math.floor(
      hash2D(rx * 13, ry * 29 + attempt, gateSeed + 719) * (GATE_REGION_TILES - 4)
    );
    const tx = baseTX + 2 + ox;
    const ty = baseTY + 2 + oy;

    // Never spawn inside the immediate starter plaza or the Eye of the Storm zone
    if (Math.hypot(tx, ty) < 6.0 || isInsideEyeOfStormZone(tx, ty)) continue;

    const centerSample = gen.sampleTile(tx, ty, seed);
    if (
      SOLID_TILES.has(centerSample.tile) ||
      centerSample.biome === 'special'
    ) {
      continue;
    }

    // Ensure 4 neighboring tiles are also non-solid so archway sits on clean ground
    if (
      SOLID_TILES.has(gen.sampleTile(tx + 1, ty, seed).tile) ||
      SOLID_TILES.has(gen.sampleTile(tx - 1, ty, seed).tile) ||
      SOLID_TILES.has(gen.sampleTile(tx, ty + 1, seed).tile) ||
      SOLID_TILES.has(gen.sampleTile(tx, ty - 1, seed).tile)
    ) {
      continue;
    }

    const cx = Math.floor(tx / GATE_REGION_TILES);
    const cy = Math.floor(ty / GATE_REGION_TILES);
    const props = gen.generateChunkProps(cx, cy, seed, (px, py) =>
      gen.sampleTile(px, py, seed)
    );

    const x = (tx + 0.5) * TILE_SIZE;
    const y = (ty + 0.5) * TILE_SIZE;
    const gateBox = makeCenterHitbox(x, y, 28, 22);
    if (
      props.some((prop) => prop.collider && rectsOverlap(gateBox, prop.collider))
    ) {
      continue;
    }

    const meta = WORLD_META[targetWorld];
    chosenGate = {
      id: `gate_${worldId}_to_${targetWorld}_${rx}_${ry}`,
      fromWorld: worldId,
      targetWorld,
      tileX: tx,
      tileY: ty,
      x,
      y,
      triggerRadius: 17,
      interactRadius: 48,
      label: `Cửa ${meta.shortName}`,
      targetWorldName: meta.name,
      accent: meta.accent,
    };
    break;
  }

  REGION_GATE_CACHE.set(cacheKey, chosenGate);
  return chosenGate;
}

/**
 * Returns random procedural Seasonal Transition Gates around a world position `(centerX, centerY)`.
 * Gate positions vary across runs via `runGateSalt` and `seed` and are never fixed at spawn.
 */
export function getSeasonalGatesForWorld(
  worldId: SeasonWorldId,
  seed = DEFAULT_WORLD_SEED,
  runGateSalt = 0,
  centerX = 0,
  centerY = 0,
  radiusPx = TILE_SIZE * 28
): SeasonalGate[] {
  const minRX = Math.floor((centerX - radiusPx) / (GATE_REGION_TILES * TILE_SIZE));
  const maxRX = Math.floor((centerX + radiusPx) / (GATE_REGION_TILES * TILE_SIZE));
  const minRY = Math.floor((centerY - radiusPx) / (GATE_REGION_TILES * TILE_SIZE));
  const maxRY = Math.floor((centerY + radiusPx) / (GATE_REGION_TILES * TILE_SIZE));

  const gates: SeasonalGate[] = [];
  for (let ry = minRY; ry <= maxRY; ry++) {
    for (let rx = minRX; rx <= maxRX; rx++) {
      const gate = resolveRegionGate(worldId, seed, runGateSalt, rx, ry);
      if (gate) gates.push(gate);
    }
  }
  return gates;
}

export function findTriggeredGate(
  worldId: SeasonWorldId,
  x: number,
  y: number,
  seed = DEFAULT_WORLD_SEED,
  runGateSalt = 0
): SeasonalGate | null {
  const gates = getSeasonalGatesForWorld(
    worldId,
    seed,
    runGateSalt,
    x,
    y,
    TILE_SIZE * 4
  );
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    if (Math.hypot(x - g.x, y - g.y) <= g.triggerRadius) {
      return g;
    }
  }
  return null;
}

export function findNearestInteractableGate(
  worldId: SeasonWorldId,
  x: number,
  y: number,
  seed = DEFAULT_WORLD_SEED,
  runGateSalt = 0
): SeasonalGate | null {
  const gates = getSeasonalGatesForWorld(
    worldId,
    seed,
    runGateSalt,
    x,
    y,
    TILE_SIZE * 4
  );
  let best: SeasonalGate | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < gates.length; i++) {
    const g = gates[i];
    const d = Math.hypot(x - g.x, y - g.y);
    if (d <= g.interactRadius && d < bestDist) {
      bestDist = d;
      best = g;
    }
  }
  return best;
}
