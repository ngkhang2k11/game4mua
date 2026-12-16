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
  MONSTER_TIER_ORDER,
  WORLD_SPECIES_POOL,
} from './catalog';
import {
  getEyeOfStormBossSpecsForChunk,
  isChunkInsideEyeOfStormArena,
  isInsideEyeOfStormArena,
} from '../worlds/eyeOfStorm';

/**
 * Returns normalized spawn probabilities across all 7 monster tiers.
 * Strictly decreasing from Tier I (low) to Tier VII (extreme) at every map depth:
 * P(I) > P(II) > P(III) > P(IV) > P(V) > P(VI) > P(VII) > 0.
 */
export function getTierProbabilities(
  cx: number,
  cy: number,
  isSpecialBiome: boolean
): Record<MonsterTierId, number> {
  const chunkDist = Math.hypot(cx, cy);
  const eff = Math.min(8, chunkDist + (isSpecialBiome ? 1.5 : 0));
  const depth = eff / 8;

  const rawWeights: readonly number[] = [
    56 - 16 * depth, // low (I):       56.0 -> 40.0
    24 + 4 * depth,  // low_mid (II):  24.0 -> 28.0
    11 + 5 * depth,  // mid (III):     11.0 -> 16.0
    5.2 + 4.3 * depth, // mid_high (IV): 5.2 -> 9.5
    2.3 + 2.6 * depth, // high (V):      2.3 -> 4.9
    1.0 + 1.1 * depth, // very_high (VI): 1.0 -> 2.1
    0.45 + 0.45 * depth, // extreme (VII): 0.45 -> 0.9
  ];

  const total = rawWeights.reduce((acc, w) => acc + w, 0);
  const probs = {} as Record<MonsterTierId, number>;
  for (let i = 0; i < MONSTER_TIER_ORDER.length; i++) {
    probs[MONSTER_TIER_ORDER[i]] = rawWeights[i] / total;
  }
  probs.overlord = 0;
  return probs;
}

export function pickTierForChunk(
  cx: number,
  cy: number,
  roll: number,
  isSpecialBiome: boolean
): MonsterTierId {
  const probs = getTierProbabilities(cx, cy, isSpecialBiome);
  const clamped = Number.isFinite(roll) ? Math.min(0.9999999, Math.max(0, roll)) : 0;
  let cumulative = 0;

  for (let i = 0; i < MONSTER_TIER_ORDER.length; i++) {
    const tier = MONSTER_TIER_ORDER[i];
    cumulative += probs[tier];
    if (clamped < cumulative) {
      return tier;
    }
  }
  return MONSTER_TIER_ORDER[MONSTER_TIER_ORDER.length - 1];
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
    leashRange:
      speciesId === 'storm_overlord'
        ? 680
        : Math.max(320, stats.detectRange * 2.0),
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
    slowTimer: 0,
    slowPct: 0,
    stunTimer: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    walkPhase: 0,
    koTimer: 0,
    dead: false,
    rewardClaimed: false,
  };
}

/**
 * Deterministically spawns 1-2 varied biome-appropriate monsters per chunk while keeping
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
  const eyeBossSpecs = getEyeOfStormBossSpecsForChunk(cx, cy);
  if (eyeBossSpecs.length > 0 || isChunkInsideEyeOfStormArena(cx, cy)) {
    const bossMonsters: MonsterEntity[] = [];
    for (let i = 0; i < eyeBossSpecs.length; i++) {
      const b = eyeBossSpecs[i];
      if (defeatedIds.has(b.id)) continue;
      const bx = b.tileX * TILE_SIZE + TILE_SIZE * 0.5;
      const by = b.tileY * TILE_SIZE + TILE_SIZE * 0.5;
      const boss = createMonsterInstance(
        b.id,
        b.species,
        b.tier,
        worldId,
        bx,
        by
      );
      if (b.species === 'storm_overlord') {
        boss.leashRange = 680;
      } else {
        boss.leashRange = 540;
        boss.detectRange = Math.max(boss.detectRange, 360);
      }
      bossMonsters.push(boss);
    }
    return bossMonsters;
  }

  const seed = rawSeed + WORLD_META[worldId].seedOffset;
  const countRoll = hash2D(cx, cy, seed + 503);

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

    for (let attempt = 0; attempt < 8; attempt++) {
      const rx = hash2D(cx * 11 + slot, cy * 17 + attempt, seed + 601);
      const ry = hash2D(cx * 23 + attempt, cy * 13 + slot, seed + 709);

      const lx = 2 + Math.floor(rx * (CHUNK_TILES - 4));
      const ly = 2 + Math.floor(ry * (CHUNK_TILES - 4));
      const tx = baseTX + lx;
      const ty = baseTY + ly;

      if (Math.hypot(tx, ty) < 5.5) continue;
      if (isInsideEyeOfStormArena(tx, ty)) continue;

      const x = tx * TILE_SIZE + TILE_SIZE * 0.5;
      const y = ty * TILE_SIZE + TILE_SIZE * 0.5;

      if (
        monsters.some((m) => Math.hypot(m.x - x, m.y - y) < TILE_SIZE * 4.5)
      ) {
        continue;
      }

      const biome = getBiomeAtTile(tx, ty);
      const isSpecial = biome === 'special';

      const speciesIdx =
        Math.floor(hash2D(tx + slot * 7, ty - attempt * 3, seed + 811) * pool.length) %
        pool.length;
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

/**
 * Spawns a brand-new replacement monster in a chunk after an earlier monster is slain,
 * rolling a fresh species, fresh tier, and unique ID (`_r{generation}`) so defeated IDs stay retired.
 */
export function spawnReplacementMonster(params: {
  worldId: SeasonWorldId;
  cx: number;
  cy: number;
  slot: number;
  generation: number;
  rawSeed: number;
  world: WorldQueryProvider;
  getBiomeAtTile: (tx: number, ty: number) => string;
  avoidX?: number;
  avoidY?: number;
}): MonsterEntity | null {
  const {
    worldId,
    cx,
    cy,
    slot,
    generation,
    rawSeed,
    world,
    getBiomeAtTile,
    avoidX,
    avoidY,
  } = params;

  const seed =
    rawSeed +
    WORLD_META[worldId].seedOffset +
    generation * 7919 +
    slot * 313;
  const pool = WORLD_SPECIES_POOL[worldId];
  const baseTX = cx * CHUNK_TILES;
  const baseTY = cy * CHUNK_TILES;
  const id = `${worldId}_${cx}_${cy}_${slot}_r${generation}`;

  for (let attempt = 0; attempt < 14; attempt++) {
    const rx = hash2D(cx * 19 + generation + attempt, cy * 29 + slot, seed + 613);
    const ry = hash2D(cx * 31 + slot, cy * 17 + generation + attempt, seed + 733);

    const lx = 2 + Math.floor(rx * (CHUNK_TILES - 4));
    const ly = 2 + Math.floor(ry * (CHUNK_TILES - 4));
    const tx = baseTX + lx;
    const ty = baseTY + ly;

    if (Math.hypot(tx, ty) < 5.5) continue;

    const x = tx * TILE_SIZE + TILE_SIZE * 0.5;
    const y = ty * TILE_SIZE + TILE_SIZE * 0.5;

    if (
      avoidX !== undefined &&
      avoidY !== undefined &&
      Math.hypot(x - avoidX, y - avoidY) < TILE_SIZE * 2.5
    ) {
      continue;
    }

    const biome = getBiomeAtTile(tx, ty);
    const isSpecial = biome === 'special';

    const speciesIdx =
      Math.floor(hash2D(tx + generation * 11, ty - attempt * 5, seed + 881) * pool.length) %
      pool.length;
    const speciesId = pool[speciesIdx];
    const tierRoll = hash2D(tx + generation, ty + attempt * 7, seed + 997);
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
      return candidate;
    }
  }

  return null;
}
