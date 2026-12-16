import type { FC } from 'react';
import { getSkillById, SKILL_SEASON_META } from '../game/skills/catalog';
import { SKILL_SLOT_KEYS } from '../game/skills/loadout';
import {
  getEffectiveSkillDefinition,
  getSkillLevel,
} from '../game/skills/upgrades';
import type { HudSnapshot } from '../game/types';
import { SkillIcon } from './SkillIcon';

interface SkillBarProps {
  hud: HudSnapshot;
  onCastSlot: (slotIndex: number) => void;
  onOpenCollection: () => void;
}

export const SkillBar: FC<SkillBarProps> = ({
  hud,
  onCastSlot,
  onOpenCollection,
}) => {
  const slots = Array.from({ length: hud.maxSkillSlots }, (_, i) => i);

  return (
    <div
      data-testid="skill-bar"
      className="pointer-events-auto flex items-center gap-1 sm:gap-1.5"
    >
      <div className="pixel-panel-dark flex items-center gap-1 p-1 sm:gap-1.5 sm:p-1.5">
        {slots.map((slotIdx) => {
          const skillId = hud.equippedSkills[slotIdx] ?? null;
          const baseSkill = skillId ? getSkillById(skillId) : undefined;
          const skillLevel = baseSkill
            ? getSkillLevel(hud.skillLevels, baseSkill.id)
            : 1;
          const skill = baseSkill
            ? getEffectiveSkillDefinition(baseSkill, skillLevel)
            : undefined;
          const remaining = skill ? hud.skillCooldowns[skill.id] ?? 0 : 0;
          const onCooldown = remaining > 0;
          const keyLabel = SKILL_SLOT_KEYS[slotIdx] ?? `${slotIdx + 1}`;
          const accent = skill
            ? SKILL_SEASON_META[skill.season].accent
            : '#5c584f';

          return (
            <button
              key={slotIdx}
              type="button"
              tabIndex={-1}
              data-testid={`skill-slot-${slotIdx}`}
              aria-label={
                skill
                  ? `Kỹ năng ${keyLabel}: ${skill.name} (Cấp ${skillLevel})`
                  : `Ô kỹ năng ${keyLabel} trống`
              }
              title={
                skill
                  ? `${skill.name} Cấp ${skillLevel} (${skill.cooldown.toFixed(1)}s) [${keyLabel}]`
                  : `Ô ${keyLabel} trống`
              }
              disabled={!skill}
              onClick={(e) => {
                e.currentTarget.blur();
                if (skill) onCastSlot(slotIdx);
              }}
              className={`relative flex shrink-0 flex-col items-center justify-center border transition-colors ${
                hud.maxSkillSlots > 4
                  ? 'h-9 w-9 sm:h-12 sm:w-12'
                  : 'h-10 w-10 sm:h-12 sm:w-12'
              } ${
                skill
                  ? onCooldown
                    ? 'cursor-not-allowed bg-[#181c24] opacity-80'
                    : 'cursor-pointer bg-[#222834] hover:bg-[#2c3444] active:translate-y-0.5'
                  : 'cursor-default bg-[#151921]'
              }`}
              style={{ borderColor: accent }}
            >
              {skill ? (
                <SkillIcon
                  glyphId={skill.visual.glyphId}
                  primaryColor={skill.visual.primaryColor}
                  secondaryColor={skill.visual.secondaryColor}
                  size={22}
                />
              ) : (
                <span className="font-pixel-mono text-[10px] text-[#6d6659]">
                  --
                </span>
              )}

              <span className="font-pixel-mono absolute top-0.5 left-1 text-[9px] leading-none font-bold text-[#f5ebd6]">
                {keyLabel}
              </span>

              {skill && skillLevel > 1 && (
                <span
                  data-testid={`skill-slot-rank-${slotIdx}`}
                  className="font-pixel-mono absolute right-0.5 bottom-0.5 text-[8px] leading-none font-bold text-[#ffd859]"
                >
                  C{skillLevel}
                </span>
              )}

              {onCooldown && (
                <div className="font-pixel-mono absolute inset-0 flex items-center justify-center bg-[#0b0d11]/75 text-xs font-bold text-[#ffd859]">
                  {remaining < 1 ? remaining.toFixed(1) : Math.ceil(remaining)}
                </div>
              )}
            </button>
          );
        })}

        <button
          type="button"
          tabIndex={-1}
          data-testid="open-skill-collection-btn"
          aria-label="Mở bộ sưu tập kỹ năng"
          onClick={(e) => {
            e.currentTarget.blur();
            onOpenCollection();
          }}
          className={`pixel-btn flex shrink-0 cursor-pointer flex-col items-center justify-center bg-[#2a3140] text-[#f5ebd6] hover:bg-[#374053] ${
            hud.maxSkillSlots > 4
              ? 'h-9 px-1.5 sm:h-12 sm:px-2.5'
              : 'h-10 px-2 sm:h-12 sm:px-2.5'
          }`}
        >
          <span className="whitespace-nowrap text-[10px] font-bold tracking-wide sm:text-xs">
            Kỹ năng
          </span>
          <span className="font-pixel-mono text-[9px] text-[#ffd859]">[K]</span>
        </button>
      </div>
    </div>
  );
};
