import { getSkillById, SKILL_CATALOG } from './catalog';
import { canUseSkill, getMaxSkillSlots, normalizeEquippedLoadout } from './loadout';
import type { SkillDefinition } from './types';

export function getEligibleSkills(hasStormAuthority: boolean): SkillDefinition[] {
  return SKILL_CATALOG.filter((skill) => canUseSkill(skill, hasStormAuthority));
}

export function pickRandomLockedSkill(
  unlockedSkillIds: readonly string[],
  hasStormAuthority: boolean,
  rng: () => number = Math.random
): SkillDefinition | null {
  const unlockedSet = new Set(unlockedSkillIds);
  const pool = SKILL_CATALOG.filter(
    (skill) => canUseSkill(skill, hasStormAuthority) && !unlockedSet.has(skill.id)
  );
  if (pool.length === 0) return null;

  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(0.9999999, Math.max(0, raw)) : 0;
  const idx = Math.floor(clamped * pool.length);
  return pool[idx] ?? pool[0];
}

/**
 * Starts a fresh Level 1 character with 0 unlocked skills (normal attack only).
 * Skills are unlocked randomly 1 per level gained starting from Level 2.
 */
export function createInitialUnlockedSkills(
  _hasStormAuthority: boolean,
  _rng: () => number = Math.random
): string[] {
  return [];
}

/**
 * Normalizes a persisted unlocked skill list, handling:
 * - stripping unauthorized Storm skills if authority is absent
 * - deduplicating / discarding unknown skill IDs
 * - migrating legacy saves without `unlockedSkills` (`level - 1` skills)
 */
export function normalizeUnlockedSkills(params: {
  rawUnlocked?: readonly string[] | null;
  level: number;
  hasStormAuthority: boolean;
  fallbackEquipped?: readonly (string | null | undefined)[];
  rng?: () => number;
}): string[] {
  const {
    rawUnlocked,
    level,
    hasStormAuthority,
    fallbackEquipped,
    rng = Math.random,
  } = params;

  const seen = new Set<string>();
  const result: string[] = [];

  const tryAdd = (id: string | null | undefined) => {
    if (!id || seen.has(id)) return;
    const skill = getSkillById(id);
    if (!skill || !canUseSkill(skill, hasStormAuthority)) return;
    seen.add(id);
    result.push(id);
  };

  if (Array.isArray(rawUnlocked)) {
    for (const id of rawUnlocked) {
      tryAdd(id);
    }
    return result;
  }

  // Legacy migration: keep any valid equipped skills, then grant `level - 1` skills
  if (Array.isArray(fallbackEquipped)) {
    for (const id of fallbackEquipped) {
      tryAdd(id);
    }
  }

  const targetCount = Math.max(0, Math.floor(level) - 1);
  while (result.length < targetCount) {
    const picked = pickRandomLockedSkill(result, hasStormAuthority, rng);
    if (!picked) break;
    result.push(picked.id);
  }

  return result;
}

export interface LevelUpUnlockResult {
  unlockedSkills: string[];
  equippedSkills: (string | null)[];
  newlyUnlocked: SkillDefinition[];
}

/**
 * Unlocks 1 random locked skill per newly gained level and auto-equips it into
 * the first open loadout slot if space is available.
 */
export function unlockRandomSkillsForLevelUp(params: {
  unlockedSkills: readonly string[];
  equippedSkills: readonly (string | null)[];
  levelsGained: number;
  hasStormAuthority: boolean;
  rng?: () => number;
}): LevelUpUnlockResult {
  const {
    unlockedSkills,
    equippedSkills,
    levelsGained,
    hasStormAuthority,
    rng = Math.random,
  } = params;

  const nextUnlocked = normalizeUnlockedSkills({
    rawUnlocked: unlockedSkills,
    level: 1,
    hasStormAuthority,
    rng,
  });
  const nextEquipped = normalizeEquippedLoadout(
    equippedSkills,
    hasStormAuthority,
    nextUnlocked
  );
  const maxSlots = getMaxSkillSlots(hasStormAuthority);
  const newlyUnlocked: SkillDefinition[] = [];

  const count = Math.max(0, Math.floor(levelsGained));
  for (let i = 0; i < count; i++) {
    const picked = pickRandomLockedSkill(nextUnlocked, hasStormAuthority, rng);
    if (!picked) break;
    nextUnlocked.push(picked.id);
    newlyUnlocked.push(picked);

    const openSlot = nextEquipped.findIndex(
      (id, idx) => idx < maxSlots && id === null
    );
    if (openSlot !== -1 && !nextEquipped.includes(picked.id)) {
      nextEquipped[openSlot] = picked.id;
    }
  }

  return {
    unlockedSkills: nextUnlocked,
    equippedSkills: nextEquipped,
    newlyUnlocked,
  };
}
