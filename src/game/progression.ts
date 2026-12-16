import type { MonsterTierId, PlayerState } from './types';

export interface LevelingFormulaConfig {
  readonly maxLevel: number;
  readonly basePointsToLevel2: number;
  readonly linearStep: number;
  readonly growthExponent: number;
  readonly exponentMultiplier: number;
}

/**
 * Easily tunable leveling formula configuration.
 * Level 1 -> 2 = 30 SM; scales smoothly across mid & high tiers.
 */
export const LEVELING_CONFIG: LevelingFormulaConfig = {
  maxLevel: 50,
  basePointsToLevel2: 30,
  linearStep: 20,
  growthExponent: 1.75,
  exponentMultiplier: 28,
};

/**
 * Soft level thresholds per monster tier to prevent infinite farming of weak mobs.
 * Players beyond a tier's soft cap receive diminishing Power Point rewards.
 */
export const TIER_SOFT_CAP_LEVEL: Record<MonsterTierId, number> = {
  low: 2,
  low_mid: 5,
  mid: 9,
  mid_high: 15,
  high: 24,
  very_high: 36,
  extreme: 50,
  overlord: 99,
};

export interface EvolutionStageSpec {
  readonly stage: number;
  readonly minLevel: number;
  readonly label: string;
}

export const EVOLUTION_STAGES: readonly EvolutionStageSpec[] = [
  { stage: 0, minLevel: 1, label: 'Tân Binh' },
  { stage: 1, minLevel: 4, label: 'Chiến Binh' },
  { stage: 2, minLevel: 8, label: 'Tinh Anh' },
  { stage: 3, minLevel: 14, label: 'Hộ Vệ Mùa' },
  { stage: 4, minLevel: 22, label: 'Tông Sư' },
  { stage: 5, minLevel: 35, label: 'Huyền Thoại' },
];

export interface CharacterLevelStats {
  level: number;
  maxHp: number;
  attackBonus: number;
  moveSpeed: number;
  defenseReduction: number;
  evolutionStage: number;
  evolutionLabel: string;
  /** Compatibility hooks for Part 5 skill system (no skills unlocked yet) */
  skillPowerBonus: number;
  skillSlotCapacity: number;
}

export interface ProgressionState {
  level: number;
  levelPoints: number;
  totalPowerPoints: number;
}

export interface PowerAwardResult {
  next: ProgressionState;
  gainedPoints: number;
  levelsGained: number;
  newLevel: number;
  reachedMaxLevel: boolean;
}

export function getPointsForNextLevel(
  level: number,
  config: LevelingFormulaConfig = LEVELING_CONFIG
): number {
  const safeLv = Math.max(1, Math.floor(level));
  if (safeLv >= config.maxLevel) return 0;
  const delta = safeLv - 1;
  return Math.round(
    config.basePointsToLevel2 +
      delta * config.linearStep +
      Math.pow(delta, config.growthExponent) * config.exponentMultiplier
  );
}

export function getEvolutionStageForLevel(level: number): EvolutionStageSpec {
  let matched = EVOLUTION_STAGES[0];
  for (let i = 0; i < EVOLUTION_STAGES.length; i++) {
    if (level >= EVOLUTION_STAGES[i].minLevel) {
      matched = EVOLUTION_STAGES[i];
    }
  }
  return matched;
}

export function computeCharacterStatsForLevel(
  level: number,
  hasStormAuthority = false
): CharacterLevelStats {
  const lv = Math.max(1, Math.min(LEVELING_CONFIG.maxLevel, Math.floor(level)));
  const d = lv - 1;
  const evo = getEvolutionStageForLevel(lv);

  return {
    level: lv,
    maxHp: 100 + d * 20 + Math.floor(Math.pow(d, 1.38) * 5),
    attackBonus: d * 6 + Math.floor(Math.pow(d, 1.48) * 2),
    moveSpeed: Math.min(220, 152 + d * 2),
    defenseReduction: Math.min(0.45, Number((d * 0.015).toFixed(3))),
    evolutionStage: evo.stage,
    evolutionLabel: evo.label,
    skillPowerBonus: Number((1 + d * 0.08).toFixed(2)),
    skillSlotCapacity: hasStormAuthority ? 6 : 4,
  };
}

/**
 * Computes effective Power Point reward from defeating a monster, applying
 * anti-exploitation diminishing returns when fighting monsters far below player level.
 */
export function computeMonsterPowerReward(
  baseReward: number,
  monsterTier: MonsterTierId,
  playerLevel: number
): number {
  const softCap = TIER_SOFT_CAP_LEVEL[monsterTier];
  const overLevel = Math.max(0, Math.floor(playerLevel) - softCap);
  if (overLevel === 0) {
    return baseReward;
  }
  const decayFactor = Math.max(0.1, Math.pow(0.55, overLevel));
  return Math.max(1, Math.round(baseReward * decayFactor));
}

/**
 * Applies Power Points to progression state and resolves 0, 1, or multiple consecutive level-ups.
 */
export function applyPowerPointsGain(
  current: ProgressionState,
  gainedPoints: number,
  config: LevelingFormulaConfig = LEVELING_CONFIG
): PowerAwardResult {
  const safeGain = Math.max(0, Math.round(gainedPoints));
  let level = Math.max(1, Math.min(config.maxLevel, Math.floor(current.level)));
  let levelPoints = Math.max(0, Math.round(current.levelPoints)) + safeGain;
  const totalPowerPoints = Math.max(0, Math.round(current.totalPowerPoints)) + safeGain;

  let levelsGained = 0;
  while (level < config.maxLevel) {
    const req = getPointsForNextLevel(level, config);
    if (req <= 0 || levelPoints < req) {
      break;
    }
    levelPoints -= req;
    level += 1;
    levelsGained += 1;
  }

  if (level >= config.maxLevel) {
    levelPoints = 0;
  }

  return {
    next: {
      level,
      levelPoints,
      totalPowerPoints,
    },
    gainedPoints: safeGain,
    levelsGained,
    newLevel: level,
    reachedMaxLevel: level >= config.maxLevel,
  };
}

/**
 * Synchronizes derived combat/movement stats onto PlayerState after a level change or save load.
 */
export function syncPlayerEvolutionStats(
  player: PlayerState,
  restoreFullHp: boolean,
  hasStormAuthority = false
): CharacterLevelStats {
  const stats = computeCharacterStatsForLevel(player.level, hasStormAuthority);
  const prevMaxHp = player.maxHp;

  player.maxHp = stats.maxHp;
  player.speed = stats.moveSpeed;
  player.defenseReduction = stats.defenseReduction;
  player.evolutionStage = stats.evolutionStage;
  player.evolutionLabel = stats.evolutionLabel;
  player.skillPowerBonus = stats.skillPowerBonus;
  player.skillSlotCapacity = stats.skillSlotCapacity;

  if (restoreFullHp) {
    player.hp = stats.maxHp;
  } else {
    const delta = Math.max(0, stats.maxHp - prevMaxHp);
    player.hp = Math.min(stats.maxHp, Math.max(1, player.hp + delta));
  }

  return stats;
}
