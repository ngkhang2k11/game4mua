import { hasCollisionAt, makeCenterHitbox } from '../collision';
import { CHUNK_TILES, TILE_SIZE, WORLD_META } from '../constants';
import { hash2D } from '../noise';
import type {
  MonsterEntity,
  MonsterSpeciesId,
  MonsterTierId,
  SeasonWorldId,
  WorldQueryProvider,
} from '../types';
import {
  computeMonsterStats,
  MONSTER_SPECIES,
  WORLD_SPECIES_POOL,
} from './catalog';

export function pickTierForChunk(
  cx: number,
  cy: number,
  roll: number,
  isSpecialBiome: boolean
): MonsterTierId {
  const chunkDist = Math.hypot(cx, cy);
  const boost = isSpecialBiome ? 1.8 : 0;
  const eff = chunkDist + boost;

  if (eff < 0.8) {
    return 'low';
  }
  if (eff < 1.85) {
    return roll < 0.62 ? 'low' : 'low_mid';
  }
  if (eff < 3.1) {
    if (roll < 0.3) return 'low_mid';
    if (roll < 0.82) return 'mid';
    return 'mid_high';
  }
  if (eff < 4.8) {
    if (roll < 0.2) return 'mid';
    if (roll < 0.62) return 'mid_high';
    return 'high';
  }
  if (eff < 7.6) {
    if (roll < 0.18) return 'mid_high';
    if (roll < 0.68) return 'high';
    return 'very_high';
  }
  if (roll < 0.25) return 'high';
  if (roll < 0.72) return 'very_high';
  return 'extreme';
}

export function createMonsterInstance(
  id: string,
  speciesId: MonsterSpeciesId,
  tierId: MonsterTierId,
  worldId: SeasonWorldId,
  x: number,
  y: number
): MonsterEntity {
  const species = MONSTER_SPECIES[speciesId];
  const stats = computeMonsterStats(tierId, speciesId);

  return {
    id,
    species: speciesId,
    tier: tierId,
    tierRank: stats.tierRank,
    worldId,
    behavior: species.behavior,
    x,
    y,
    homeX: x,
    homeY: y,
    vx: 0,
    vy: 0,
    facing: 'down',
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    damage: stats.damage,
    speed: stats.speed,
    detectRange: stats.detectRange,
    leashRange: Math.max(320, stats.detectRange * 2.0),
    attackRange: species.attackRange,
    powerReward: stats.powerReward,
    spriteSize: stats.spriteSize,
    hitboxWidth: species.hitboxSize,
    hitboxHeight: Math.round(species.hitboxSize * 0.75),
    knockbackResist: stats.knockbackResist,
    aiState: 'idle',
    stateTimer: 0.6 + (id.length % 3) * 0.4,
    attackCooldownTimer: 0,
    skillCooldownTimer: 1.2,
    teleportCooldownTimer: 2.0,
    healCooldownTimer: 0,
    sprintCooldownTimer: 1.0,
    healCount: 0,
    healTickAccumulator: 0,
    activeSkillKind: 'none',
    teleportTargetX: x,
    teleportTargetY: y,
    isSprinting: false,
    patrolTargetX: x,
    patrolTargetY: y,
    chargeDirX: 0,
    chargeDirY: 1,
    hitFlashTimer: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    walkPhase: 0,
    koTimer: 0,
    dead: false,
    rewardClaimed: false,
  };
}

/**
 * Deterministically spawns 1-2 biome-appropriate monsters per chunk while keeping
 * spawn density fair and guaranteeing the player's (0,0) safe zone stays clear.
 */
export function generateChunkMonsters(
  cx: number,
  cy: number,
  worldId: SeasonWorldId,
  rawSeed: number,
  world: WorldQueryProvider,
  getBiomeAtTile: (tx: number, ty: number) => string,
  defeatedIds: ReadonlySet<string>
): MonsterEntity[] {
  const seed = rawSeed + WORLD_META[worldId].seedOffset;
  const countRoll = hash2D(cx, cy, seed + 503);

  // Sparse, natural density: 1-2 monsters per chunk (never dense crowds)
  let targetCount = 1;
  if (cx === 0 && cy === 0) {
    targetCount = 1;
  } else if (countRoll > 0.42) {
    targetCount = 2;
  } else if (countRoll < 0.14) {
    targetCount = 0;
  }

  if (targetCount === 0) return [];

  const pool = WORLD_SPECIES_POOL[worldId];
  const monsters: MonsterEntity[] = [];
  const baseTX = cx * CHUNK_TILES;
  const baseTY = cy * CHUNK_TILES;

  for (let slot = 0; slot < targetCount; slot++) {
    const id = `${worldId}_${cx}_${cy}_${slot}`;
    if (defeatedIds.has(id)) continue;

    // Try up to 8 deterministic candidate tiles inside the chunk to find walkable ground
    for (let attempt = 0; attempt < 8; attempt++) {
      const rx = hash2D(cx * 11 + slot, cy * 17 + attempt, seed + 601);
      const ry = hash2D(cx * 23 + attempt, cy * 13 + slot, seed + 709);

      const lx = 2 + Math.floor(rx * (CHUNK_TILES - 4));
      const ly = 2 + Math.floor(ry * (CHUNK_TILES - 4));
      const tx = baseTX + lx;
      const ty = baseTY + ly;

      // Never spawn right on top of player's (0,0) starter safe area
      if (Math.hypot(tx, ty) < 5.5) continue;

      const x = tx * TILE_SIZE + TILE_SIZE * 0.5;
      const y = ty * TILE_SIZE + TILE_SIZE * 0.5;

      // Avoid clustering two monsters right next to each other
      if (
        monsters.some((m) => Math.hypot(m.x - x, m.y - y) < TILE_SIZE * 4.5)
      ) {
        continue;
      }

      const biome = getBiomeAtTile(tx, ty);
      const isSpecial = biome === 'special';

      // Bias species selection to biome + chunk hash
      let speciesIdx = Math.floor(
        hash2D(tx, ty, seed + 811) * pool.length
      ) % pool.length;
      if (isSpecial) {
        speciesIdx = pool.length - 1; // Elite / guardian species at special sites
      } else if (biome === 'plains' && hash2D(tx, ty, seed + 823) < 0.65) {
        speciesIdx = 0;
      }

      const speciesId = pool[speciesIdx];
      const tierRoll = hash2D(tx + slot, ty + attempt, seed + 907);
      const tierId = pickTierForChunk(cx, cy, tierRoll, isSpecial);
      const candidate = createMonsterInstance(
        id,
        speciesId,
        tierId,
        worldId,
        x,
        y
      );

      const hitbox = makeCenterHitbox(
        candidate.x,
        candidate.y,
        candidate.hitboxWidth,
        candidate.hitboxHeight
      );
      if (!hasCollisionAt(hitbox, world)) {
        monsters.push(candidate);
        break;
      }
    }
  }

  return monsters;
}
