import type { SkillDefinition } from './types';

export const MAX_SKILL_RANK = 5;

export interface SkillUpgradeMultipliers {
  rank: number;
  cooldownScale: number;
  rangeScale: number;
  damageScale: number;
  durationScale: number;
  sustainScale: number;
}

export interface SkillEffectiveSummary {
  rank: number;
  cooldown: number;
  range: number;
  radius: number | null;
  damagePct: number;
  duration: number | null;
}

export interface SkillUpgradePreview {
  skill: SkillDefinition;
  currentRank: number;
  nextRank: number;
  canUpgrade: boolean;
  before: SkillEffectiveSummary;
  after: SkillEffectiveSummary;
}

export function clampSkillRank(rank: number | undefined): number {
  if (typeof rank !== 'number' || !Number.isFinite(rank)) return 1;
  return Math.max(1, Math.min(MAX_SKILL_RANK, Math.trunc(rank)));
}

export function getSkillLevel(
  skillLevels: Readonly<Record<string, number>> | undefined,
  skillId: string
): number {
  if (!skillLevels) return 1;
  return clampSkillRank(skillLevels[skillId]);
}

export function normalizeSkillLevels(
  rawLevels: Readonly<Record<string, number>> | undefined,
  unlockedSkills: readonly string[]
): Record<string, number> {
  const normalized: Record<string, number> = {};
  for (const id of unlockedSkills) {
    normalized[id] = getSkillLevel(rawLevels, id);
  }
  return normalized;
}

export function getSkillUpgradeMultipliers(rank: number): SkillUpgradeMultipliers {
  const safeRank = clampSkillRank(rank);
  const steps = safeRank - 1;
  return {
    rank: safeRank,
    cooldownScale: Math.max(0.55, Number((1 - 0.1 * steps).toFixed(2))),
    rangeScale: Number((1 + 0.15 * steps).toFixed(2)),
    damageScale: Number((1 + 0.25 * steps).toFixed(2)),
    durationScale: Number((1 + 0.22 * steps).toFixed(2)),
    sustainScale: Number((1 + 0.12 * steps).toFixed(2)),
  };
}

export function getEffectiveSkillDefinition(
  skill: SkillDefinition,
  rank: number
): SkillDefinition {
  const safeRank = clampSkillRank(rank);
  if (safeRank <= 1) return skill;

  const mult = getSkillUpgradeMultipliers(safeRank);
  const steps = safeRank - 1;
  const eff = skill.effect;

  return {
    ...skill,
    cooldown: Number(Math.max(0.4, skill.cooldown * mult.cooldownScale).toFixed(1)),
    effect: {
      ...eff,
      damageScale: Number((eff.damageScale * mult.damageScale).toFixed(2)),
      range: Math.round(eff.range * mult.rangeScale),
      ...(eff.radius !== undefined
        ? { radius: Math.round(eff.radius * mult.rangeScale) }
        : {}),
      ...(eff.dashDistance !== undefined
        ? { dashDistance: Math.round(eff.dashDistance * mult.rangeScale) }
        : {}),
      ...(eff.angleSpread !== undefined
        ? {
            angleSpread: Math.min(
              Math.PI * 1.45,
              Number((eff.angleSpread * (1 + 0.08 * steps)).toFixed(2))
            ),
          }
        : {}),
      ...(eff.projectileCount !== undefined
        ? { projectileCount: eff.projectileCount + Math.floor(steps / 2) }
        : {}),
      ...(eff.chainCount !== undefined
        ? { chainCount: eff.chainCount + Math.floor(steps / 2) }
        : {}),
      ...(eff.wallSegments !== undefined
        ? { wallSegments: eff.wallSegments + (steps >= 2 ? 1 : 0) }
        : {}),
      ...(eff.partyTeleportRadius !== undefined
        ? {
            partyTeleportRadius: Math.round(
              eff.partyTeleportRadius * mult.rangeScale
            ),
          }
        : {}),
      ...(eff.duration !== undefined
        ? {
            duration: Number((eff.duration * mult.durationScale).toFixed(2)),
          }
        : {}),
      ...(eff.portalDuration !== undefined
        ? {
            portalDuration: Number(
              (eff.portalDuration * mult.durationScale).toFixed(1)
            ),
          }
        : {}),
      ...(eff.slowDuration !== undefined
        ? {
            slowDuration: Number(
              (eff.slowDuration * mult.durationScale).toFixed(2)
            ),
          }
        : {}),
      ...(eff.stunDuration !== undefined
        ? {
            stunDuration: Number(
              (eff.stunDuration * mult.durationScale).toFixed(2)
            ),
          }
        : {}),
      ...(eff.healRatio !== undefined
        ? { healRatio: Number((eff.healRatio * mult.sustainScale).toFixed(3)) }
        : {}),
      ...(eff.lifestealRatio !== undefined
        ? {
            lifestealRatio: Math.min(
              0.65,
              Number((eff.lifestealRatio * mult.sustainScale).toFixed(3))
            ),
          }
        : {}),
      ...(eff.shieldAmount !== undefined
        ? { shieldAmount: Math.round(eff.shieldAmount * mult.sustainScale) }
        : {}),
    },
  };
}

function summarizeEffectiveSkill(
  skill: SkillDefinition,
  rank: number
): SkillEffectiveSummary {
  const effSkill = getEffectiveSkillDefinition(skill, rank);
  const durationVal =
    effSkill.effect.duration ??
    effSkill.effect.portalDuration ??
    effSkill.effect.stunDuration ??
    effSkill.effect.slowDuration ??
    null;

  return {
    rank: clampSkillRank(rank),
    cooldown: effSkill.cooldown,
    range: effSkill.effect.range,
    radius: effSkill.effect.radius ?? null,
    damagePct: Math.round(effSkill.effect.damageScale * 100),
    duration: durationVal !== null ? Number(durationVal.toFixed(1)) : null,
  };
}

export function getSkillUpgradePreview(
  skill: SkillDefinition,
  currentRank: number
): SkillUpgradePreview {
  const safeRank = clampSkillRank(currentRank);
  const canUpgrade = safeRank < MAX_SKILL_RANK;
  const nextRank = canUpgrade ? safeRank + 1 : safeRank;

  return {
    skill,
    currentRank: safeRank,
    nextRank,
    canUpgrade,
    before: summarizeEffectiveSkill(skill, safeRank),
    after: summarizeEffectiveSkill(skill, nextRank),
  };
}

export function canUpgradeAnyUnlockedSkill(
  unlockedSkills: readonly string[],
  skillLevels: Readonly<Record<string, number>>
): boolean {
  return unlockedSkills.some((id) => getSkillLevel(skillLevels, id) < MAX_SKILL_RANK);
}

export interface UpgradeSkillResult {
  ok: boolean;
  reason?: 'not_unlocked' | 'max_rank';
  skillId: string;
  previousRank: number;
  newRank: number;
  skillLevels: Record<string, number>;
}

export function upgradeExistingSkill(params: {
  skillId: string;
  unlockedSkills: readonly string[];
  skillLevels: Readonly<Record<string, number>>;
}): UpgradeSkillResult {
  const { skillId, unlockedSkills, skillLevels } = params;
  const normalized = normalizeSkillLevels(skillLevels, unlockedSkills);
  if (!unlockedSkills.includes(skillId)) {
    return {
      ok: false,
      reason: 'not_unlocked',
      skillId,
      previousRank: 0,
      newRank: 0,
      skillLevels: normalized,
    };
  }

  const prev = getSkillLevel(normalized, skillId);
  if (prev >= MAX_SKILL_RANK) {
    return {
      ok: false,
      reason: 'max_rank',
      skillId,
      previousRank: prev,
      newRank: prev,
      skillLevels: normalized,
    };
  }

  const next = prev + 1;
  normalized[skillId] = next;
  return {
    ok: true,
    skillId,
    previousRank: prev,
    newRank: next,
    skillLevels: normalized,
  };
}
