import type { ChunkManager } from './chunkManager';
import { TILE_MINIMAP_COLORS } from './constants';
import { MONSTER_TIERS } from './monsters/catalog';
import {
  EYE_OF_STORM_WORLD_X,
  EYE_OF_STORM_WORLD_Y,
} from './worlds/eyeOfStorm';
import { getSeasonalGatesForWorld } from './worlds/gates';
import type {
  CameraState,
  PlayerState,
  PropEntity,
  SeasonWorldId,
  Vector2,
} from './types';

export const MINIMAP_WINDOW_COLS = 52;
export const MINIMAP_WINDOW_ROWS = 39;

export function worldToLocalMinimap(
  worldX: number,
  worldY: number,
  centerTileX: number,
  centerTileY: number,
  tileSize: number,
  minimapWidth: number,
  minimapHeight: number
): Vector2 {
  const worldTileX = worldX / tileSize;
  const worldTileY = worldY / tileSize;
  const halfCols = MINIMAP_WINDOW_COLS * 0.5;
  const halfRows = MINIMAP_WINDOW_ROWS * 0.5;

  const relX = (worldTileX - (centerTileX - halfCols)) / MINIMAP_WINDOW_COLS;
  const relY = (worldTileY - (centerTileY - halfRows)) / MINIMAP_WINDOW_ROWS;

  return {
    x: relX * minimapWidth,
    y: relY * minimapHeight,
  };
}

/**
 * Player-centered live minimap for infinite chunked worlds with monster threat dots.
 */
export class MinimapRenderer {
  private readonly terrainCache: HTMLCanvasElement;
  private readonly width: number;
  private readonly height: number;
  private readonly scratchProps: PropEntity[] = [];

  private lastTileX: number | null = null;
  private lastTileY: number | null = null;
  private lastWorldId: SeasonWorldId | null = null;
  private lastSeed: number | null = null;

  constructor(width = 160, height = 120) {
    this.width = width;
    this.height = height;
    this.terrainCache = document.createElement('canvas');
    this.terrainCache.width = width;
    this.terrainCache.height = height;
  }

  invalidate(): void {
    this.lastTileX = null;
    this.lastTileY = null;
  }

  private bakeAroundTile(
    chunks: ChunkManager,
    centerTileX: number,
    centerTileY: number
  ): void {
    const ctx = this.terrainCache.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const halfCols = Math.floor(MINIMAP_WINDOW_COLS / 2);
    const halfRows = Math.floor(MINIMAP_WINDOW_ROWS / 2);
    const startTX = centerTileX - halfCols;
    const startTY = centerTileY - halfRows;

    const pxW = this.width / MINIMAP_WINDOW_COLS;
    const pxH = this.height / MINIMAP_WINDOW_ROWS;

    for (let r = 0; r < MINIMAP_WINDOW_ROWS; r++) {
      const ty = startTY + r;
      for (let c = 0; c < MINIMAP_WINDOW_COLS; c++) {
        const tx = startTX + c;
        const tile = chunks.getTileAt(tx, ty);
        ctx.fillStyle = TILE_MINIMAP_COLORS[tile];
        ctx.fillRect(
          Math.floor(c * pxW),
          Math.floor(r * pxH),
          Math.ceil(pxW),
          Math.ceil(pxH)
        );
      }
    }

    const windowRect = {
      x: startTX * chunks.tileSize,
      y: startTY * chunks.tileSize,
      width: MINIMAP_WINDOW_COLS * chunks.tileSize,
      height: MINIMAP_WINDOW_ROWS * chunks.tileSize,
    };
    const props = chunks.queryPropsInRect(windowRect, this.scratchProps);
    ctx.fillStyle = 'rgba(18, 22, 29, 0.45)';
    for (let i = 0; i < props.length; i++) {
      const p = props[i];
      if (!p.collider) continue;
      const pos = worldToLocalMinimap(
        p.collider.x + p.collider.width * 0.5,
        p.collider.y + p.collider.height * 0.5,
        centerTileX,
        centerTileY,
        chunks.tileSize,
        this.width,
        this.height
      );
      ctx.fillRect(Math.round(pos.x) - 1, Math.round(pos.y) - 1, 2, 2);
    }

    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    for (let c = 0; c < MINIMAP_WINDOW_COLS; c++) {
      if ((startTX + c) % chunks.chunkTiles === 0) {
        ctx.fillRect(Math.floor(c * pxW), 0, 1, this.height);
      }
    }
    for (let r = 0; r < MINIMAP_WINDOW_ROWS; r++) {
      if ((startTY + r) % chunks.chunkTiles === 0) {
        ctx.fillRect(0, Math.floor(r * pxH), this.width, 1);
      }
    }
  }

  render(
    ctx: CanvasRenderingContext2D,
    chunks: ChunkManager,
    player: PlayerState,
    camera: CameraState,
    elapsedSec: number
  ): void {
    const centerTileX = Math.floor(player.x / chunks.tileSize);
    const centerTileY = Math.floor(player.y / chunks.tileSize);
    const worldId = chunks.getWorldId();
    const seed = chunks.getSeed();

    if (
      this.lastTileX !== centerTileX ||
      this.lastTileY !== centerTileY ||
      this.lastWorldId !== worldId ||
      this.lastSeed !== seed
    ) {
      this.lastTileX = centerTileX;
      this.lastTileY = centerTileY;
      this.lastWorldId = worldId;
      this.lastSeed = seed;
      this.bakeAroundTile(chunks, centerTileX, centerTileY);
    }

    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.drawImage(this.terrainCache, 0, 0);

    // Active nearby monster dots
    for (let i = 0; i < chunks.monsters.length; i++) {
      const m = chunks.monsters[i];
      if (m.dead) continue;
      const mp = worldToLocalMinimap(
        m.x,
        m.y,
        centerTileX,
        centerTileY,
        chunks.tileSize,
        this.width,
        this.height
      );
      if (mp.x < 1 || mp.x > this.width - 1 || mp.y < 1 || mp.y > this.height - 1) {
        continue;
      }
      const isElite = m.tierRank >= 5;
      const half = isElite ? 2 : 1;
      const size = half * 2;
      ctx.fillStyle = '#14181f';
      ctx.fillRect(Math.round(mp.x) - half - 1, Math.round(mp.y) - half - 1, size + 2, size + 2);
      ctx.fillStyle = MONSTER_TIERS[m.tier].color;
      ctx.fillRect(Math.round(mp.x) - half, Math.round(mp.y) - half, size, size);
    }

    // Seasonal Transition Gate markers
    const gates = getSeasonalGatesForWorld(
      worldId,
      seed,
      chunks.getGateSalt(),
      player.x,
      player.y,
      Math.max(MINIMAP_WINDOW_COLS, MINIMAP_WINDOW_ROWS) * chunks.tileSize * 0.75
    );
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const gp = worldToLocalMinimap(
        g.x,
        g.y,
        centerTileX,
        centerTileY,
        chunks.tileSize,
        this.width,
        this.height
      );
      if (gp.x < 2 || gp.x > this.width - 2 || gp.y < 2 || gp.y > this.height - 2) {
        continue;
      }
      const gx = Math.round(gp.x);
      const gy = Math.round(gp.y);
      ctx.fillStyle = '#0e1117';
      ctx.fillRect(gx - 3, gy - 3, 6, 6);
      ctx.fillStyle = g.accent;
      ctx.fillRect(gx - 2, gy - 2, 4, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(gx - 1, gy - 1, 2, 2);
    }

    // Eye of the Storm center marker when within minimap range
    const eyePos = worldToLocalMinimap(
      EYE_OF_STORM_WORLD_X,
      EYE_OF_STORM_WORLD_Y,
      centerTileX,
      centerTileY,
      chunks.tileSize,
      this.width,
      this.height
    );
    if (
      eyePos.x >= 2 &&
      eyePos.x <= this.width - 2 &&
      eyePos.y >= 2 &&
      eyePos.y <= this.height - 2
    ) {
      const ex = Math.round(eyePos.x);
      const ey = Math.round(eyePos.y);
      ctx.fillStyle = '#0e1117';
      ctx.fillRect(ex - 4, ey - 4, 8, 8);
      ctx.fillStyle = '#c985ff';
      ctx.fillRect(ex - 3, ey - 3, 6, 6);
      ctx.fillStyle = '#ffd859';
      ctx.fillRect(ex - 1, ey - 1, 2, 2);
    }

    // Camera viewport rectangle
    const topLeft = worldToLocalMinimap(
      camera.x,
      camera.y,
      centerTileX,
      centerTileY,
      chunks.tileSize,
      this.width,
      this.height
    );
    const viewW =
      (camera.viewWidth / (MINIMAP_WINDOW_COLS * chunks.tileSize)) * this.width;
    const viewH =
      (camera.viewHeight / (MINIMAP_WINDOW_ROWS * chunks.tileSize)) * this.height;

    ctx.strokeStyle = 'rgba(245, 235, 214, 0.72)';
    ctx.lineWidth = 1;
    ctx.strokeRect(
      Math.round(topLeft.x) + 0.5,
      Math.round(topLeft.y) + 0.5,
      Math.max(4, Math.round(viewW)),
      Math.max(4, Math.round(viewH))
    );

    // Player marker
    const pos = worldToLocalMinimap(
      player.x,
      player.y,
      centerTileX,
      centerTileY,
      chunks.tileSize,
      this.width,
      this.height
    );
    const px = Math.round(pos.x);
    const py = Math.round(pos.y);

    const pulse = Math.sin(elapsedSec * 5) > 0 ? 1 : 0;
    ctx.fillStyle = '#14181f';
    ctx.fillRect(px - 3 - pulse, py - 3 - pulse, 6 + pulse * 2, 6 + pulse * 2);
    ctx.fillStyle = '#ffe066';
    ctx.fillRect(px - 2, py - 2, 4, 4);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(px - 1, py - 1, 2, 2);
  }
}
