import {
  CHUNK_LOAD_RADIUS,
  CHUNK_PX,
  CHUNK_TILES,
  CHUNK_UNLOAD_RADIUS,
  DEFAULT_WORLD_SEED,
  TILE_SIZE,
} from './constants';
import { rectsOverlap } from './math';
import {
  generateChunkMonsters,
  spawnReplacementMonster,
} from './monsters/spawner';
import type {
  BiomeKind,
  MonsterEntity,
  PropEntity,
  Rect,
  SeasonWorldId,
  TileType,
  Vector2,
  WorldChunk,
  WorldQueryProvider,
} from './types';
import { getWorldGenerator } from './worlds/registry';
import {
  generateEyeOfStormChunkProps,
  isWorldPosNearEyeOfStorm,
  sampleEyeOfStormTile,
} from './worlds/eyeOfStorm';
import type { SeasonalWorldGenerator, TileSample } from './worlds/types';

export function makeChunkKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

interface MonsterRespawnTicket {
  sourceId: string;
  worldId: SeasonWorldId;
  cx: number;
  cy: number;
  slot: number;
  generation: number;
  timer: number;
}

export class ChunkManager implements WorldQueryProvider {
  readonly tileSize = TILE_SIZE;
  readonly chunkTiles = CHUNK_TILES;
  readonly chunkPx = CHUNK_PX;

  private worldId: SeasonWorldId;
  private seed: number;
  private gateSalt = 0;
  private generator: SeasonalWorldGenerator;
  private readonly chunks = new Map<string, WorldChunk>();
  private readonly sampleCache = new Map<string, TileSample>();

  /** Active monsters belonging to currently loaded chunks */
  readonly monsters: MonsterEntity[] = [];
  /** Tracks monsters slain per world during the session */
  private readonly defeatedByWorld = new Map<SeasonWorldId, Set<string>>();
  private readonly respawnQueue: MonsterRespawnTicket[] = [];
  private respawnGeneration = 0;
  private dynamicObstaclesProvider: ((rect: Rect, out: Rect[]) => void) | null = null;

  private lastCenterCX: number | null = null;
  private lastCenterCY: number | null = null;

  constructor(
    worldId: SeasonWorldId = 'spring',
    seed: number = DEFAULT_WORLD_SEED
  ) {
    this.worldId = worldId;
    this.seed = seed;
    this.generator = getWorldGenerator(worldId);
  }

  setDynamicObstaclesProvider(
    provider: ((rect: Rect, out: Rect[]) => void) | null
  ): void {
    this.dynamicObstaclesProvider = provider;
  }

  queryDynamicObstacles(rect: Rect, out: Rect[]): void {
    if (this.dynamicObstaclesProvider) {
      this.dynamicObstaclesProvider(rect, out);
    }
  }

  getWorldId(): SeasonWorldId {
    return this.worldId;
  }

  getSeed(): number {
    return this.seed;
  }

  getGateSalt(): number {
    return this.gateSalt;
  }

  setGateSalt(salt: number): void {
    this.gateSalt = salt;
  }

  getSpawnPoint(): Vector2 {
    return this.generator.getSpawnPoint(this.seed);
  }

  getLoadedChunkCount(): number {
    return this.chunks.size;
  }

  getLoadedChunks(): IterableIterator<WorldChunk> {
    return this.chunks.values();
  }

  getChunk(cx: number, cy: number): WorldChunk | undefined {
    return this.chunks.get(makeChunkKey(cx, cy));
  }

  private getDefeatedSet(worldId: SeasonWorldId): Set<string> {
    let set = this.defeatedByWorld.get(worldId);
    if (!set) {
      set = new Set<string>();
      this.defeatedByWorld.set(worldId, set);
    }
    return set;
  }

  markMonsterDefeated(
    monster: MonsterEntity,
    scheduleRespawn = true,
    respawnDelaySec = 6.5
  ): void {
    this.getDefeatedSet(monster.worldId).add(monster.id);
    if (!scheduleRespawn) return;
    if (this.respawnQueue.some((t) => t.sourceId === monster.id)) return;

    const cx = Math.floor(monster.homeX / this.chunkPx);
    const cy = Math.floor(monster.homeY / this.chunkPx);
    const gen = ++this.respawnGeneration;
    this.respawnQueue.push({
      sourceId: monster.id,
      worldId: monster.worldId,
      cx,
      cy,
      slot: gen % 4,
      generation: gen,
      timer: Math.max(0.1, respawnDelaySec + (gen % 3) * 0.6),
    });
  }

  updateMonsterRespawns(
    dt: number,
    playerX: number,
    playerY: number
  ): MonsterEntity[] {
    const spawned: MonsterEntity[] = [];
    for (let i = this.respawnQueue.length - 1; i >= 0; i--) {
      const ticket = this.respawnQueue[i];
      if (ticket.worldId !== this.worldId) continue;

      ticket.timer -= dt;
      if (ticket.timer > 0) continue;

      this.respawnQueue.splice(i, 1);
      if (!this.chunks.has(makeChunkKey(ticket.cx, ticket.cy))) continue;

      const replacement = spawnReplacementMonster({
        worldId: this.worldId,
        cx: ticket.cx,
        cy: ticket.cy,
        slot: ticket.slot,
        generation: ticket.generation,
        rawSeed: this.seed,
        world: this,
        getBiomeAtTile: (tx, ty) => this.getBiomeAtTile(tx, ty),
        avoidX: playerX,
        avoidY: playerY,
      });

      if (replacement) {
        this.monsters.push(replacement);
        spawned.push(replacement);
      }
    }
    return spawned;
  }

  exportDefeatedByWorld(): Partial<Record<SeasonWorldId, string[]>> {
    const out: Partial<Record<SeasonWorldId, string[]>> = {};
    for (const [w, ids] of this.defeatedByWorld.entries()) {
      if (ids.size > 0) {
        out[w] = Array.from(ids);
      }
    }
    return out;
  }

  restoreDefeatedByWorld(
    data: Partial<Record<SeasonWorldId, string[]>> | undefined
  ): void {
    this.defeatedByWorld.clear();
    if (!data) return;
    for (const [w, list] of Object.entries(data)) {
      if (Array.isArray(list) && list.length > 0) {
        this.defeatedByWorld.set(w as SeasonWorldId, new Set(list));
      }
    }
  }

  clearDefeatedHistory(): void {
    this.defeatedByWorld.clear();
    this.respawnQueue.length = 0;
  }

  switchWorld(nextWorldId: SeasonWorldId, nextSeed: number = this.seed): void {
    this.unloadAll();
    this.worldId = nextWorldId;
    this.seed = nextSeed;
    this.generator = getWorldGenerator(nextWorldId);
    this.lastCenterCX = null;
    this.lastCenterCY = null;
  }

  unloadAll(): void {
    for (const chunk of this.chunks.values()) {
      chunk.terrainCanvas = null;
    }
    this.chunks.clear();
    this.monsters.length = 0;
    this.respawnQueue.length = 0;
    this.sampleCache.clear();
    this.lastCenterCX = null;
    this.lastCenterCY = null;
  }

  updateAroundPosition(
    worldX: number,
    worldY: number,
    loadRadius = CHUNK_LOAD_RADIUS,
    unloadRadius = CHUNK_UNLOAD_RADIUS
  ): { loaded: number; unloaded: number; centerCX: number; centerCY: number } {
    const centerCX = Math.floor(worldX / this.chunkPx);
    const centerCY = Math.floor(worldY / this.chunkPx);

    if (
      this.lastCenterCX === centerCX &&
      this.lastCenterCY === centerCY &&
      this.chunks.size > 0
    ) {
      return { loaded: 0, unloaded: 0, centerCX, centerCY };
    }

    this.lastCenterCX = centerCX;
    this.lastCenterCY = centerCY;

    let unloaded = 0;
    for (const [key, chunk] of this.chunks.entries()) {
      const dist = Math.max(
        Math.abs(chunk.cx - centerCX),
        Math.abs(chunk.cy - centerCY)
      );
      if (dist > unloadRadius) {
        chunk.terrainCanvas = null;
        this.chunks.delete(key);
        unloaded++;
      }
    }

    // Remove monsters whose home chunk was unloaded
    if (unloaded > 0) {
      for (let i = this.monsters.length - 1; i >= 0; i--) {
        const m = this.monsters[i];
        const mcx = Math.floor(m.homeX / this.chunkPx);
        const mcy = Math.floor(m.homeY / this.chunkPx);
        if (!this.chunks.has(makeChunkKey(mcx, mcy))) {
          this.monsters.splice(i, 1);
        }
      }
    }

    let loaded = 0;
    const defeated = this.getDefeatedSet(this.worldId);
    for (let dy = -loadRadius; dy <= loadRadius; dy++) {
      for (let dx = -loadRadius; dx <= loadRadius; dx++) {
        const cx = centerCX + dx;
        const cy = centerCY + dy;
        const key = makeChunkKey(cx, cy);
        if (!this.chunks.has(key)) {
          const chunk = this.generateChunk(cx, cy, key);
          this.chunks.set(key, chunk);
          const spawned = generateChunkMonsters(
            cx,
            cy,
            this.worldId,
            this.seed,
            this,
            (tx, ty) => this.getBiomeAtTile(tx, ty),
            defeated
          );
          for (let i = 0; i < spawned.length; i++) {
            this.monsters.push(spawned[i]);
          }
          loaded++;
        }
      }
    }

    if (this.sampleCache.size > 8192) {
      this.sampleCache.clear();
    }

    return { loaded, unloaded, centerCX, centerCY };
  }

  private sampleWorldTile(wx: number, wy: number): TileSample {
    const key = `${wx},${wy}`;
    const cached = this.sampleCache.get(key);
    if (cached) return cached;
    const eyeOverlay = sampleEyeOfStormTile(wx, wy);
    const sample = eyeOverlay ?? this.generator.sampleTile(wx, wy, this.seed);
    this.sampleCache.set(key, sample);
    return sample;
  }

  private generateChunk(cx: number, cy: number, key: string): WorldChunk {
    const tiles: TileType[] = new Array(this.chunkTiles * this.chunkTiles);
    const waterTileIndices: number[] = [];
    const baseWX = cx * this.chunkTiles;
    const baseWY = cy * this.chunkTiles;

    for (let ly = 0; ly < this.chunkTiles; ly++) {
      const wy = baseWY + ly;
      const rowOffset = ly * this.chunkTiles;
      for (let lx = 0; lx < this.chunkTiles; lx++) {
        const wx = baseWX + lx;
        const tile = this.sampleWorldTile(wx, wy).tile;
        const idx = rowOffset + lx;
        tiles[idx] = tile;
        if (tile === 'water') {
          waterTileIndices.push(idx);
        }
      }
    }

    const rawProps = this.generator.generateChunkProps(
      cx,
      cy,
      this.seed,
      (wx, wy) => this.sampleWorldTile(wx, wy)
    );
    const props = rawProps.filter(
      (p) => !isWorldPosNearEyeOfStorm(p.x + p.width * 0.5, p.y + p.height * 0.5, 2)
    );
    const eyeProps = generateEyeOfStormChunkProps(cx, cy);
    for (let i = 0; i < eyeProps.length; i++) {
      props.push(eyeProps[i]);
    }

    return {
      cx,
      cy,
      key,
      tiles,
      waterTileIndices,
      props,
      terrainCanvas: null,
    };
  }

  getTileAt(tx: number, ty: number): TileType {
    const cx = Math.floor(tx / this.chunkTiles);
    const cy = Math.floor(ty / this.chunkTiles);
    const chunk = this.chunks.get(makeChunkKey(cx, cy));
    if (chunk) {
      const lx = ((tx % this.chunkTiles) + this.chunkTiles) % this.chunkTiles;
      const ly = ((ty % this.chunkTiles) + this.chunkTiles) % this.chunkTiles;
      return chunk.tiles[ly * this.chunkTiles + lx];
    }
    return this.sampleWorldTile(tx, ty).tile;
  }

  getBiomeAtTile(tx: number, ty: number): BiomeKind {
    return this.sampleWorldTile(tx, ty).biome;
  }

  queryPropsInRect(
    rect: Rect,
    out: PropEntity[],
    seenIds?: Set<string>
  ): PropEntity[] {
    out.length = 0;

    const margin = 32;
    const startCX = Math.floor((rect.x - margin) / this.chunkPx);
    const endCX = Math.floor((rect.x + rect.width + margin) / this.chunkPx);
    const startCY = Math.floor((rect.y - margin) / this.chunkPx);
    const endCY = Math.floor((rect.y + rect.height + margin) / this.chunkPx);

    if (seenIds) seenIds.clear();

    for (let cy = startCY; cy <= endCY; cy++) {
      for (let cx = startCX; cx <= endCX; cx++) {
        const chunk = this.chunks.get(makeChunkKey(cx, cy));
        if (!chunk) continue;
        for (let i = 0; i < chunk.props.length; i++) {
          const prop = chunk.props[i];
          if (!rectsOverlap(prop, rect)) continue;
          if (seenIds) {
            if (seenIds.has(prop.id)) continue;
            seenIds.add(prop.id);
          }
          out.push(prop);
        }
      }
    }

    return out;
  }
}
