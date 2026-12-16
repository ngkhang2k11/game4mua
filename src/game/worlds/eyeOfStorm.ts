import { CHUNK_TILES, TILE_SIZE } from '../constants';
import type { PropEntity, SeasonWorldId, WorldQueryProvider } from '../types';
import { createPropAtTile } from './shared';
import type { TileSample } from './types';

export const EYE_OF_STORM_TILE_X = 10_000;
export const EYE_OF_STORM_TILE_Y = 10_000;
export const EYE_OF_STORM_APPROACH_TILE_X = 9_982;
export const EYE_OF_STORM_APPROACH_TILE_Y = 10_000;

export const EYE_OF_STORM_WORLD_X =
  (EYE_OF_STORM_TILE_X + 0.5) * TILE_SIZE;
export const EYE_OF_STORM_WORLD_Y =
  (EYE_OF_STORM_TILE_Y + 0.5) * TILE_SIZE;

export const EYE_OF_STORM_ARENA_RADIUS_TILES = 14;
export const EYE_OF_STORM_ZONE_RADIUS_TILES = 24;

export const EYE_OF_STORM_CHUNK_MIN = Math.floor(
  (EYE_OF_STORM_TILE_X - EYE_OF_STORM_ARENA_RADIUS_TILES) / CHUNK_TILES
);
export const EYE_OF_STORM_CHUNK_MAX = Math.floor(
  (EYE_OF_STORM_TILE_X + EYE_OF_STORM_ARENA_RADIUS_TILES) / CHUNK_TILES
);

export function getDistanceToEyeOfStormTiles(tileX: number, tileY: number): number {
  return Math.hypot(tileX - EYE_OF_STORM_TILE_X, tileY - EYE_OF_STORM_TILE_Y);
}

export function isInsideEyeOfStormZone(tileX: number, tileY: number): boolean {
  return getDistanceToEyeOfStormTiles(tileX, tileY) <= EYE_OF_STORM_ZONE_RADIUS_TILES;
}

export function isInsideEyeOfStormArena(tileX: number, tileY: number): boolean {
  return getDistanceToEyeOfStormTiles(tileX, tileY) <= EYE_OF_STORM_ARENA_RADIUS_TILES;
}

export function isWorldPosNearEyeOfStorm(
  worldX: number,
  worldY: number,
  extraTiles = 2
): boolean {
  const limitPx = (EYE_OF_STORM_ARENA_RADIUS_TILES + extraTiles) * TILE_SIZE;
  return (
    Math.hypot(worldX - EYE_OF_STORM_WORLD_X, worldY - EYE_OF_STORM_WORLD_Y) <=
    limitPx
  );
}

export function getEyeOfStormCompassDirection(
  tileX: number,
  tileY: number
): { distanceTiles: number; arrow: string } {
  const dx = EYE_OF_STORM_TILE_X - tileX;
  const dy = EYE_OF_STORM_TILE_Y - tileY;
  const distanceTiles = Math.round(Math.hypot(dx, dy));
  if (distanceTiles <= 1) {
    return { distanceTiles: 0, arrow: '◎' };
  }
  const angle = Math.atan2(dy, dx);
  const dirs = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
  const octant = Math.round(angle / (Math.PI / 4));
  const idx = ((octant % 8) + 8) % 8;
  return { distanceTiles, arrow: dirs[idx] };
}

/**
 * Deterministic terrain overlay for Mắt Bão at (10000, 10000).
 * Ensures the arena is completely walkable inside with 4 cardinal entrances
 * and a clear outer approach apron.
 */
export function sampleEyeOfStormTile(
  wx: number,
  wy: number
): TileSample | null {
  const dx = wx - EYE_OF_STORM_TILE_X;
  const dy = wy - EYE_OF_STORM_TILE_Y;
  const dist = Math.hypot(dx, dy);

  if (dist > EYE_OF_STORM_ZONE_RADIUS_TILES) {
    return null;
  }

  const onCardinalCorridor = Math.abs(dx) <= 1.5 || Math.abs(dy) <= 1.5;

  // Inner Overlord Throne Dais
  if (dist <= 3.2) {
    return {
      tile: Math.abs(dx) <= 1 && Math.abs(dy) <= 1 ? 'sun_stone' : 'stone_path',
      biome: 'special',
    };
  }

  // Main Arena Floor
  if (dist <= 11.4) {
    if (dist >= 6.4 && dist <= 7.6 && !onCardinalCorridor) {
      return { tile: 'ice', biome: 'special' };
    }
    if (onCardinalCorridor) {
      return { tile: 'sun_stone', biome: 'special' };
    }
    return { tile: 'stone_path', biome: 'special' };
  }

  // Citadel Outer Ring with 4 open cardinal entrances
  if (dist <= EYE_OF_STORM_ARENA_RADIUS_TILES) {
    if (onCardinalCorridor) {
      return { tile: 'stone_path', biome: 'special' };
    }
    return { tile: 'cliff_wall', biome: 'special' };
  }

  // Outer storm transition apron: clear walkable paths so players are never walled off by water/cliffs
  if (onCardinalCorridor || dist <= 17.5) {
    return {
      tile: onCardinalCorridor ? 'stone_path' : 'dirt_path',
      biome: 'special',
    };
  }

  return null;
}

const ARENA_LANDMARK_OFFSETS: readonly {
  dx: number;
  dy: number;
  kind: 'ruin_pillar' | 'ice_crystal' | 'lantern';
}[] = [
  { dx: -9, dy: -4, kind: 'ruin_pillar' },
  { dx: -4, dy: -9, kind: 'ice_crystal' },
  { dx: 4, dy: -9, kind: 'ice_crystal' },
  { dx: 9, dy: -4, kind: 'ruin_pillar' },
  { dx: -9, dy: 4, kind: 'ruin_pillar' },
  { dx: -4, dy: 9, kind: 'ice_crystal' },
  { dx: 4, dy: 9, kind: 'ice_crystal' },
  { dx: 9, dy: 4, kind: 'ruin_pillar' },
  { dx: -3, dy: -3, kind: 'lantern' },
  { dx: 3, dy: -3, kind: 'lantern' },
  { dx: -3, dy: 3, kind: 'lantern' },
  { dx: 3, dy: 3, kind: 'lantern' },
];

export function generateEyeOfStormChunkProps(
  cx: number,
  cy: number
): PropEntity[] {
  if (
    cx < EYE_OF_STORM_CHUNK_MIN ||
    cx > EYE_OF_STORM_CHUNK_MAX ||
    cy < EYE_OF_STORM_CHUNK_MIN ||
    cy > EYE_OF_STORM_CHUNK_MAX
  ) {
    return [];
  }

  const baseWX = cx * CHUNK_TILES;
  const baseWY = cy * CHUNK_TILES;
  const result: PropEntity[] = [];

  for (let i = 0; i < ARENA_LANDMARK_OFFSETS.length; i++) {
    const spec = ARENA_LANDMARK_OFFSETS[i];
    const wx = EYE_OF_STORM_TILE_X + spec.dx;
    const wy = EYE_OF_STORM_TILE_Y + spec.dy;
    if (
      wx >= baseWX &&
      wx < baseWX + CHUNK_TILES &&
      wy >= baseWY &&
      wy < baseWY + CHUNK_TILES
    ) {
      result.push(createPropAtTile(`eye_storm_prop_${wx}_${wy}`, spec.kind, wx, wy));
    }
  }

  return result;
}

export function isChunkInsideEyeOfStormArena(cx: number, cy: number): boolean {
  return (
    cx >= EYE_OF_STORM_CHUNK_MIN &&
    cx <= EYE_OF_STORM_CHUNK_MAX &&
    cy >= EYE_OF_STORM_CHUNK_MIN &&
    cy <= EYE_OF_STORM_CHUNK_MAX
  );
}

export interface EyeBossSpawnSpec {
  id: string;
  species: 'storm_overlord' | 'yeti_brute' | 'oasis_golem' | 'bark_treant' | 'frost_wolf';
  tier: 'overlord' | 'extreme' | 'very_high' | 'high';
  tileX: number;
  tileY: number;
}

export const EYE_OF_STORM_BOSS_ROSTER: readonly EyeBossSpawnSpec[] = [
  {
    id: 'eye_storm_overlord',
    species: 'storm_overlord',
    tier: 'overlord',
    tileX: EYE_OF_STORM_TILE_X,
    tileY: EYE_OF_STORM_TILE_Y,
  },
  {
    id: 'eye_storm_guard_nw',
    species: 'yeti_brute',
    tier: 'very_high',
    tileX: EYE_OF_STORM_TILE_X - 5,
    tileY: EYE_OF_STORM_TILE_Y - 5,
  },
  {
    id: 'eye_storm_guard_ne',
    species: 'oasis_golem',
    tier: 'very_high',
    tileX: EYE_OF_STORM_TILE_X + 5,
    tileY: EYE_OF_STORM_TILE_Y - 5,
  },
  {
    id: 'eye_storm_guard_sw',
    species: 'bark_treant',
    tier: 'high',
    tileX: EYE_OF_STORM_TILE_X - 5,
    tileY: EYE_OF_STORM_TILE_Y + 5,
  },
  {
    id: 'eye_storm_guard_se',
    species: 'frost_wolf',
    tier: 'extreme',
    tileX: EYE_OF_STORM_TILE_X + 5,
    tileY: EYE_OF_STORM_TILE_Y + 5,
  },
];

export function getEyeOfStormBossSpecsForChunk(
  cx: number,
  cy: number
): EyeBossSpawnSpec[] {
  const baseTX = cx * CHUNK_TILES;
  const baseTY = cy * CHUNK_TILES;
  return EYE_OF_STORM_BOSS_ROSTER.filter(
    (b) =>
      b.tileX >= baseTX &&
      b.tileX < baseTX + CHUNK_TILES &&
      b.tileY >= baseTY &&
      b.tileY < baseTY + CHUNK_TILES
  );
}

export function isEyeOfStormBossId(id: string): boolean {
  return id.startsWith('eye_storm_');
}

export type EyeOfStormChunkHelper = {
  worldId: SeasonWorldId;
  world: WorldQueryProvider;
};
