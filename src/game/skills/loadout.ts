import {
  DEFAULT_NORMAL_LOADOUT,
  getSkillById,
  SKILL_CATALOG,
} from './catalog';
import type { SkillDefinition, SkillSeasonId } from './types';

export const MAX_EQUIPPED_NORMAL = 4;
export const MAX_EQUIPPED_STORM = 6;

export const SKILL_SLOT_KEYS: readonly string[] = ['1', '2', '3', '4', '5', '6'];

export type LoadoutMutationError =
  | 'in_combat'
  | 'unauthorized_storm'
  | 'locked_skill'
  | 'unknown_skill'
  | 'invalid_slot';

export interface LoadoutMutationResult {
  ok: boolean;
  reason?: LoadoutMutationError;
  equipped: (string | null)[];
}

export function getMaxSkillSlots(hasStormAuthority: boolean): number {
  return hasStormAuthority ? MAX_EQUIPPED_STORM : MAX_EQUIPPED_NORMAL;
}

export function canUseSkill(
  skill: Pick<SkillDefinition, 'requiresStormAuthority'>,
  hasStormAuthority: boolean
): boolean {
  if (skill.requiresStormAuthority && !hasStormAuthority) {
    return false;
  }
  return true;
}

function toSkillIdSet(
  ids?: readonly string[] | ReadonlySet<string>
): ReadonlySet<string> | null {
  if (!ids) return null;
  return ids instanceof Set ? ids : new Set(ids);
}

/**
 * Returns only unlocked skills allowed for the player's authority and season filter.
 */
export function getCollectionSkills(options: {
  season?: SkillSeasonId | 'all';
  hasStormAuthority: boolean;
  unlockedSkills?: readonly string[] | ReadonlySet<string>;
}): (SkillDefinition & { unlocked: boolean })[] {
  const { season = 'all', hasStormAuthority, unlockedSkills } = options;
  const unlockedSet = toSkillIdSet(unlockedSkills);

  return SKILL_CATALOG.filter((skill) => {
    if (season !== 'all' && skill.season !== season) return false;
    if (!canUseSkill(skill, hasStormAuthority)) return false;
    if (unlockedSet && !unlockedSet.has(skill.id)) return false;
    return true;
  }).map((skill) => ({
    ...skill,
    unlocked: true,
  }));
}

/**
 * Normalizes a saved or initial loadout so it strictly obeys:
 * - slot cap (4 for normal, 6 for Storm Bearer)
 * - no unknown skill IDs
 * - no Storm skills unless player holds Storm authority
 * - no locked skills if an unlocked list is provided
 * - no duplicate equipped skill IDs
 */
export function normalizeEquippedLoadout(
  rawSkillIds: readonly (string | null | undefined)[],
  hasStormAuthority: boolean,
  unlockedSkills?: readonly string[] | ReadonlySet<string>
): (string | null)[] {
  const capacity = getMaxSkillSlots(hasStormAuthority);
  const result: (string | null)[] = Array.from({ length: capacity }, () => null);
  const seen = new Set<string>();
  const unlockedSet = toSkillIdSet(unlockedSkills);

  for (let i = 0; i < capacity; i++) {
    const id = rawSkillIds[i];
    if (!id || seen.has(id)) continue;
    const skill = getSkillById(id);
    if (!skill) continue;
    if (!canUseSkill(skill, hasStormAuthority)) continue;
    if (unlockedSet && !unlockedSet.has(id)) continue;
    result[i] = id;
    seen.add(id);
  }

  return result;
}

export function createInitialLoadout(
  hasStormAuthority: boolean,
  unlockedSkills?: readonly string[]
): (string | null)[] {
  const capacity = getMaxSkillSlots(hasStormAuthority);
  if (unlockedSkills) {
    return normalizeEquippedLoadout(
      unlockedSkills.slice(0, capacity),
      hasStormAuthority,
      unlockedSkills
    );
  }
  const seed = [...DEFAULT_NORMAL_LOADOUT];
  if (hasStormAuthority) {
    seed.push('storm_chain_lightning', 'storm_gale_dash');
  }
  return normalizeEquippedLoadout(seed.slice(0, capacity), hasStormAuthority);
}

export function equipSkillInLoadout(params: {
  equipped: readonly (string | null)[];
  skillId: string;
  slotIndex: number;
  hasStormAuthority: boolean;
  inCombat: boolean;
  unlockedSkills?: readonly string[] | ReadonlySet<string>;
}): LoadoutMutationResult {
  const {
    equipped,
    skillId,
    slotIndex,
    hasStormAuthority,
    inCombat,
    unlockedSkills,
  } = params;
  const capacity = getMaxSkillSlots(hasStormAuthority);
  const unlockedSet = toSkillIdSet(unlockedSkills);
  const current = normalizeEquippedLoadout(
    equipped,
    hasStormAuthority,
    unlockedSet ?? undefined
  );

  if (inCombat) {
    return { ok: false, reason: 'in_combat', equipped: current };
  }

  const skill = getSkillById(skillId);
  if (!skill) {
    return { ok: false, reason: 'unknown_skill', equipped: current };
  }

  if (!canUseSkill(skill, hasStormAuthority)) {
    return { ok: false, reason: 'unauthorized_storm', equipped: current };
  }

  if (unlockedSet && !unlockedSet.has(skillId)) {
    return { ok: false, reason: 'locked_skill', equipped: current };
  }

  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= capacity) {
    return { ok: false, reason: 'invalid_slot', equipped: current };
  }

  const existingIndex = current.indexOf(skillId);
  if (existingIndex === slotIndex) {
    return { ok: true, equipped: current };
  }

  const prevAtTarget = current[slotIndex];
  if (existingIndex !== -1) {
    current[existingIndex] = prevAtTarget;
  }
  current[slotIndex] = skillId;

  return { ok: true, equipped: current };
}

export function unequipSkillFromLoadout(params: {
  equipped: readonly (string | null)[];
  slotIndex: number;
  hasStormAuthority: boolean;
  inCombat: boolean;
  unlockedSkills?: readonly string[] | ReadonlySet<string>;
}): LoadoutMutationResult {
  const {
    equipped,
    slotIndex,
    hasStormAuthority,
    inCombat,
    unlockedSkills,
  } = params;
  const capacity = getMaxSkillSlots(hasStormAuthority);
  const current = normalizeEquippedLoadout(
    equipped,
    hasStormAuthority,
    unlockedSkills
  );

  if (inCombat) {
    return { ok: false, reason: 'in_combat', equipped: current };
  }

  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= capacity) {
    return { ok: false, reason: 'invalid_slot', equipped: current };
  }

  current[slotIndex] = null;
  return { ok: true, equipped: current };
}
