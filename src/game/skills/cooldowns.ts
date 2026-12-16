import type { SkillCooldownMap, SkillDefinition } from './types';

export function createCooldownMap(): SkillCooldownMap {
  return {};
}

export function tickCooldowns(cooldowns: SkillCooldownMap, dt: number): void {
  if (dt <= 0) return;
  for (const skillId of Object.keys(cooldowns)) {
    const next = cooldowns[skillId] - dt;
    if (next <= 0) {
      delete cooldowns[skillId];
    } else {
      cooldowns[skillId] = next;
    }
  }
}

export function getRemainingCooldown(
  cooldowns: SkillCooldownMap,
  skillId: string
): number {
  return Math.max(0, cooldowns[skillId] ?? 0);
}

export function isSkillReady(
  cooldowns: SkillCooldownMap,
  skillId: string
): boolean {
  return getRemainingCooldown(cooldowns, skillId) <= 0;
}

export function startSkillCooldown(
  cooldowns: SkillCooldownMap,
  skill: Pick<SkillDefinition, 'id' | 'cooldown'>,
  durationOverride?: number,
  effectiveCooldown?: number
): void {
  const duration = durationOverride ?? effectiveCooldown ?? skill.cooldown;
  if (duration > 0) {
    cooldowns[skill.id] = duration;
  }
}

export function resetAllCooldowns(cooldowns: SkillCooldownMap): void {
  for (const key of Object.keys(cooldowns)) {
    delete cooldowns[key];
  }
}
