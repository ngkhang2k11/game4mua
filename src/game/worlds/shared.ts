import { CHUNK_TILES, TILE_SIZE } from '../constants';
import { hash2D } from '../noise';
import type { PropEntity, PropKind } from '../types';

interface PropTemplate {
  width: number;
  height: number;
  colliderOffset: { x: number; y: number; width: number; height: number } | null;
}

export const PROP_TEMPLATES: Record<PropKind, PropTemplate> = {
  spring_tree: {
    width: 48,
    height: 64,
    colliderOffset: { x: 14, y: 46, width: 20, height: 14 },
  },
  sakura_shrine: {
    width: 48,
    height: 56,
    colliderOffset: { x: 8, y: 34, width: 32, height: 18 },
  },
  summer_tree: {
    width: 48,
    height: 64,
    colliderOffset: { x: 14, y: 46, width: 20, height: 14 },
  },
  palm_tree: {
    width: 48,
    height: 68,
    colliderOffset: { x: 16, y: 50, width: 16, height: 14 },
  },
  sun_totem: {
    width: 36,
    height: 54,
    colliderOffset: { x: 7, y: 34, width: 22, height: 16 },
  },
  autumn_tree: {
    width: 48,
    height: 64,
    colliderOffset: { x: 14, y: 46, width: 20, height: 14 },
  },
  red_maple: {
    width: 48,
    height: 64,
    colliderOffset: { x: 14, y: 46, width: 20, height: 14 },
  },
  stump: {
    width: 28,
    height: 26,
    colliderOffset: { x: 4, y: 11, width: 20, height: 12 },
  },
  winter_pine: {
    width: 44,
    height: 64,
    colliderOffset: { x: 13, y: 46, width: 18, height: 14 },
  },
  frost_pine: {
    width: 44,
    height: 68,
    colliderOffset: { x: 13, y: 50, width: 18, height: 14 },
  },
  ice_crystal: {
    width: 34,
    height: 52,
    colliderOffset: { x: 6, y: 32, width: 22, height: 16 },
  },
  boulder: {
    width: 32,
    height: 32,
    colliderOffset: { x: 4, y: 14, width: 24, height: 15 },
  },
  snow_rock: {
    width: 32,
    height: 32,
    colliderOffset: { x: numberOrDefault(4), y: 14, width: 24, height: 15 },
  },
  ruin_pillar: {
    width: 32,
    height: 48,
    colliderOffset: { x: 6, y: 30, width: 20, height: 14 },
  },
  wooden_crate: {
    width: 28,
    height: 30,
    colliderOffset: { x: 2, y: 12, width: 24, height: 16 },
  },
  fence_h: {
    width: 32,
    height: 24,
    colliderOffset: { x: 0, y: 10, width: 32, height: 12 },
  },
  lantern: {
    width: 24,
    height: 40,
    colliderOffset: { x: 5, y: 26, width: 14, height: 12 },
  },
  flower_patch: {
    width: 24,
    height: 20,
    colliderOffset: null,
  },
  bush: {
    width: 28,
    height: 24,
    colliderOffset: { x: 4, y: 10, width: 20, height: 11 },
  },
};

function numberOrDefault(v: number): number {
  return v;
}

export function createPropAtTile(
  id: string,
  kind: PropKind,
  wx: number,
  wy: number
): PropEntity {
  const tpl = PROP_TEMPLATES[kind];
  const x = Math.round(wx * TILE_SIZE + TILE_SIZE * 0.5 - tpl.width * 0.5);
  const y = Math.round((wy + 1) * TILE_SIZE - tpl.height);

  return {
    id,
    kind,
    x,
    y,
    width: tpl.width,
    height: tpl.height,
    sortY: y + tpl.height - 2,
    collider: tpl.colliderOffset
      ? {
          x: x + tpl.colliderOffset.x,
          y: y + tpl.colliderOffset.y,
          width: tpl.colliderOffset.width,
          height: tpl.colliderOffset.height,
        }
      : null,
  };
}

export interface SpecialZoneCenter {
  cx: number;
  cy: number;
}

/**
 * Computes deterministic macro-region special centers so special areas
 * never break across chunk boundaries and appear regularly across the infinite map.
 */
export function getNearestSpecialCenter(
  wx: number,
  wy: number,
  regionSize: number,
  seed: number
): { center: SpecialZoneCenter; dist: number; dx: number; dy: number } {
  const rx = Math.floor(wx / regionSize);
  const ry = Math.floor(wy / regionSize);

  let bestDist = Infinity;
  let bestCenter: SpecialZoneCenter = { cx: 0, cy: 0 };
  let bestDx = 0;
  let bestDy = 0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const crx = rx + ox;
      const cry = ry + oy;
      let cx: number;
      let cy: number;

      if (crx === 0 && cry === 0) {
        // Place the starter region's special area within quick walking distance of (0,0)
        const angle = hash2D(0, 0, seed + 55) * Math.PI * 2;
        cx = Math.round(Math.cos(angle) * 9);
        cy = Math.round(Math.sin(angle) * 8);
      } else {
        const margin = 7;
        const span = Math.max(4, regionSize - margin * 2);
        cx =
          crx * regionSize +
          margin +
          Math.floor(hash2D(crx, cry, seed + 17) * span);
        cy =
          cry * regionSize +
          margin +
          Math.floor(hash2D(crx, cry, seed + 83) * span);
      }

      const dx = wx - cx;
      const dy = wy - cy;
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        bestCenter = { cx, cy };
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  return { center: bestCenter, dist: bestDist, dx: bestDx, dy: bestDy };
}

export function isInsideSpawnSafeRadius(wx: number, wy: number, radius = 3): boolean {
  return Math.abs(wx) <= radius && Math.abs(wy) <= radius;
}

export function isOnSpawnCenterPad(wx: number, wy: number): boolean {
  return Math.abs(wx) <= 1 && Math.abs(wy) <= 1;
}

export function iterateChunkTiles(
  cx: number,
  cy: number,
  cb: (wx: number, wy: number) => void
): void {
  const baseX = cx * CHUNK_TILES;
  const baseY = cy * CHUNK_TILES;
  for (let ly = 0; ly < CHUNK_TILES; ly++) {
    for (let lx = 0; lx < CHUNK_TILES; lx++) {
      cb(baseX + lx, baseY + ly);
    }
  }
}
