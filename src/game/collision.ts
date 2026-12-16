import { SOLID_TILES } from './constants';
import { rectsOverlap } from './math';
import type { PropEntity, Rect, TileType, Vector2, WorldQueryProvider } from './types';

export function isTileSolid(tile: TileType | undefined): boolean {
  if (!tile) return true;
  return SOLID_TILES.has(tile);
}

export function makeCenterHitbox(
  cx: number,
  cy: number,
  width: number,
  height: number
): Rect {
  return {
    x: cx - width * 0.5,
    y: cy - height * 0.5,
    width,
    height,
  };
}

const nearbyPropsScratch: PropEntity[] = [];
const nearbyDynamicScratch: Rect[] = [];

export function hasCollisionAt(
  rect: Rect,
  world: WorldQueryProvider,
  includeDynamic = true
): boolean {
  const startCol = Math.floor(rect.x / world.tileSize);
  const endCol = Math.floor((rect.x + rect.width - 0.001) / world.tileSize);
  const startRow = Math.floor(rect.y / world.tileSize);
  const endRow = Math.floor((rect.y + rect.height - 0.001) / world.tileSize);

  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      if (isTileSolid(world.getTileAt(col, row))) {
        return true;
      }
    }
  }

  world.queryPropsInRect(rect, nearbyPropsScratch);
  for (let i = 0; i < nearbyPropsScratch.length; i++) {
    const collider = nearbyPropsScratch[i].collider;
    if (collider && rectsOverlap(rect, collider)) {
      return true;
    }
  }

  if (includeDynamic && world.queryDynamicObstacles) {
    nearbyDynamicScratch.length = 0;
    world.queryDynamicObstacles(rect, nearbyDynamicScratch);
    for (let i = 0; i < nearbyDynamicScratch.length; i++) {
      if (rectsOverlap(rect, nearbyDynamicScratch[i])) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Axis-separated AABB collision movement across infinite chunked terrain,
 * enabling smooth diagonal wall-sliding along water, cliffs, prop bases, and Ice Walls.
 */
export function moveWithCollision(
  x: number,
  y: number,
  hitboxWidth: number,
  hitboxHeight: number,
  dx: number,
  dy: number,
  world: WorldQueryProvider,
  includeDynamic = true
): Vector2 {
  let nextX = x + dx;
  let nextY = y;

  if (dx !== 0) {
    const rectX = makeCenterHitbox(nextX, nextY, hitboxWidth, hitboxHeight);
    if (hasCollisionAt(rectX, world, includeDynamic)) {
      nextX = resolveAxisX(
        x,
        nextX,
        nextY,
        hitboxWidth,
        hitboxHeight,
        dx,
        world,
        includeDynamic
      );
    }
  }

  const targetY = y + dy;
  if (dy !== 0) {
    const rectY = makeCenterHitbox(nextX, targetY, hitboxWidth, hitboxHeight);
    if (hasCollisionAt(rectY, world, includeDynamic)) {
      nextY = resolveAxisY(
        nextX,
        y,
        targetY,
        hitboxWidth,
        hitboxHeight,
        dy,
        world,
        includeDynamic
      );
    } else {
      nextY = targetY;
    }
  }

  return { x: nextX, y: nextY };
}

function resolveAxisX(
  oldX: number,
  targetX: number,
  y: number,
  hitboxWidth: number,
  hitboxHeight: number,
  dx: number,
  world: WorldQueryProvider,
  includeDynamic: boolean
): number {
  const halfW = hitboxWidth * 0.5;
  let resolved = targetX;
  const probeRect = makeCenterHitbox(targetX, y, hitboxWidth, hitboxHeight);

  const startCol = Math.floor(probeRect.x / world.tileSize);
  const endCol = Math.floor((probeRect.x + probeRect.width - 0.001) / world.tileSize);
  const startRow = Math.floor(probeRect.y / world.tileSize);
  const endRow = Math.floor((probeRect.y + probeRect.height - 0.001) / world.tileSize);

  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      if (!isTileSolid(world.getTileAt(col, row))) continue;
      const tileRect: Rect = {
        x: col * world.tileSize,
        y: row * world.tileSize,
        width: world.tileSize,
        height: world.tileSize,
      };
      if (!rectsOverlap(makeCenterHitbox(resolved, y, hitboxWidth, hitboxHeight), tileRect)) {
        continue;
      }
      if (dx > 0) {
        resolved = Math.min(resolved, tileRect.x - halfW);
      } else {
        resolved = Math.max(resolved, tileRect.x + tileRect.width + halfW);
      }
    }
  }

  world.queryPropsInRect(probeRect, nearbyPropsScratch);
  for (let i = 0; i < nearbyPropsScratch.length; i++) {
    const c = nearbyPropsScratch[i].collider;
    if (!c) continue;
    if (!rectsOverlap(makeCenterHitbox(resolved, y, hitboxWidth, hitboxHeight), c)) {
      continue;
    }
    if (dx > 0) {
      resolved = Math.min(resolved, c.x - halfW);
    } else {
      resolved = Math.max(resolved, c.x + c.width + halfW);
    }
  }

  if (includeDynamic && world.queryDynamicObstacles) {
    nearbyDynamicScratch.length = 0;
    world.queryDynamicObstacles(probeRect, nearbyDynamicScratch);
    for (let i = 0; i < nearbyDynamicScratch.length; i++) {
      const c = nearbyDynamicScratch[i];
      if (!rectsOverlap(makeCenterHitbox(resolved, y, hitboxWidth, hitboxHeight), c)) {
        continue;
      }
      if (dx > 0) {
        resolved = Math.min(resolved, c.x - halfW);
      } else {
        resolved = Math.max(resolved, c.x + c.width + halfW);
      }
    }
  }

  if (hasCollisionAt(makeCenterHitbox(resolved, y, hitboxWidth, hitboxHeight), world, includeDynamic)) {
    return oldX;
  }
  return resolved;
}

function resolveAxisY(
  x: number,
  oldY: number,
  targetY: number,
  hitboxWidth: number,
  hitboxHeight: number,
  dy: number,
  world: WorldQueryProvider,
  includeDynamic: boolean
): number {
  const halfH = hitboxHeight * 0.5;
  let resolved = targetY;
  const probeRect = makeCenterHitbox(x, targetY, hitboxWidth, hitboxHeight);

  const startCol = Math.floor(probeRect.x / world.tileSize);
  const endCol = Math.floor((probeRect.x + probeRect.width - 0.001) / world.tileSize);
  const startRow = Math.floor(probeRect.y / world.tileSize);
  const endRow = Math.floor((probeRect.y + probeRect.height - 0.001) / world.tileSize);

  for (let row = startRow; row <= endRow; row++) {
    for (let col = startCol; col <= endCol; col++) {
      if (!isTileSolid(world.getTileAt(col, row))) continue;
      const tileRect: Rect = {
        x: col * world.tileSize,
        y: row * world.tileSize,
        width: world.tileSize,
        height: world.tileSize,
      };
      if (!rectsOverlap(makeCenterHitbox(x, resolved, hitboxWidth, hitboxHeight), tileRect)) {
        continue;
      }
      if (dy > 0) {
        resolved = Math.min(resolved, tileRect.y - halfH);
      } else {
        resolved = Math.max(resolved, tileRect.y + tileRect.height + halfH);
      }
    }
  }

  world.queryPropsInRect(probeRect, nearbyPropsScratch);
  for (let i = 0; i < nearbyPropsScratch.length; i++) {
    const c = nearbyPropsScratch[i].collider;
    if (!c) continue;
    if (!rectsOverlap(makeCenterHitbox(x, resolved, hitboxWidth, hitboxHeight), c)) {
      continue;
    }
    if (dy > 0) {
      resolved = Math.min(resolved, c.y - halfH);
    } else {
      resolved = Math.max(resolved, c.y + c.height + halfH);
    }
  }

  if (includeDynamic && world.queryDynamicObstacles) {
    nearbyDynamicScratch.length = 0;
    world.queryDynamicObstacles(probeRect, nearbyDynamicScratch);
    for (let i = 0; i < nearbyDynamicScratch.length; i++) {
      const c = nearbyDynamicScratch[i];
      if (!rectsOverlap(makeCenterHitbox(x, resolved, hitboxWidth, hitboxHeight), c)) {
        continue;
      }
      if (dy > 0) {
        resolved = Math.min(resolved, c.y - halfH);
      } else {
        resolved = Math.max(resolved, c.y + c.height + halfH);
      }
    }
  }

  if (hasCollisionAt(makeCenterHitbox(x, resolved, hitboxWidth, hitboxHeight), world, includeDynamic)) {
    return oldY;
  }
  return resolved;
}
