import { useMemo, type FC } from 'react';
import { getSkillById, SKILL_SEASON_META } from '../game/skills/catalog';
import { canUseSkill } from '../game/skills/loadout';
import { pickRandomLockedSkill } from '../game/skills/unlocks';
import {
  getSkillLevel,
  getSkillUpgradePreview,
  MAX_SKILL_RANK,
} from '../game/skills/upgrades';
import type { HudSnapshot } from '../game/types';
import { SkillIcon } from './SkillIcon';

interface LevelUpChoiceModalProps {
  hud: HudSnapshot;
  onChooseRandom: () => void;
  onUpgradeSkill: (skillId: string) => void;
  onClose: () => void;
}

export const LevelUpChoiceModal: FC<LevelUpChoiceModalProps> = ({
  hud,
  onChooseRandom,
  onUpgradeSkill,
  onClose,
}) => {
  const hasLockedSkill = useMemo(
    () =>
      pickRandomLockedSkill(hud.unlockedSkills, hud.hasStormAuthority) !== null,
    [hud.unlockedSkills, hud.hasStormAuthority]
  );

  const upgradeCandidates = useMemo(() => {
    const list = [];
    for (const id of hud.unlockedSkills) {
      const skill = getSkillById(id);
      if (!skill || !canUseSkill(skill, hud.hasStormAuthority)) continue;
      const rank = getSkillLevel(hud.skillLevels, id);
      list.push(getSkillUpgradePreview(skill, rank));
    }
    return list;
  }, [hud.unlockedSkills, hud.hasStormAuthority, hud.skillLevels]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="levelup-choice-title"
      data-testid="levelup-choice-modal"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0d11]/85 p-3 sm:p-6"
    >
      <div className="pixel-panel flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#3b352e] bg-[#161a22] px-4 py-3">
          <div className="min-w-0">
            <h2
              id="levelup-choice-title"
              className="text-lg font-bold tracking-wide text-[#ffd859] sm:text-xl"
            >
              THĂNG CẤP {hud.level} — CHỌN SỨC MẠNH
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#cfc6b4]">
              <span>{hud.evolutionLabel}</span>
              <span aria-hidden="true">·</span>
              <span>
                Lượt chọn còn lại:{' '}
                <strong
                  data-testid="pending-skill-choices-count"
                  className="font-pixel-mono text-[#7cf29c]"
                >
                  {hud.pendingSkillChoices}
                </strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="defer-levelup-choice-btn"
            onClick={onClose}
            className="pixel-btn min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap bg-[#2b323f] px-4 py-1.5 text-xs font-bold text-[#f5ebd6] hover:bg-[#394252]"
          >
            Để sau [Esc]
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto bg-[#12161d] p-4">
          {/* Option 1: Unlock Random Skill */}
          <section className="border-2 border-[#4d4438] bg-[#191f2a] p-3.5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <div className="font-pixel-mono text-[11px] font-bold tracking-wider text-[#7cf29c]">
                  LỰA CHỌN 1 · CHIÊU MỚI
                </div>
                <h3 className="mt-0.5 text-sm font-bold text-[#f5ebd6] sm:text-base">
                  Mở khóa kỹ năng ngẫu nhiên
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#cfc6b4]">
                  {hasLockedSkill
                    ? 'Nhận ngẫu nhiên 1 kỹ năng mới chưa sở hữu và tự động lắp vào ô trống.'
                    : 'Bạn đã mở khóa toàn bộ kỹ năng khả dụng trong mùa hiện tại.'}
                </p>
              </div>

              <button
                type="button"
                disabled={!hasLockedSkill}
                data-testid="choose-random-skill-btn"
                onClick={onChooseRandom}
                className="pixel-btn min-h-[44px] shrink-0 cursor-pointer whitespace-nowrap bg-[#d98736] px-4 py-2 text-xs font-bold text-[#14181f] hover:bg-[#e89b48] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {hasLockedSkill ? 'Mở kỹ năng ngẫu nhiên' : 'Đã mở hết'}
              </button>
            </div>
          </section>

          {/* Option 2: Upgrade 1 Existing Skill */}
          <section>
            <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <div className="font-pixel-mono text-[11px] font-bold tracking-wider text-[#ffd859]">
                  LỰA CHỌN 2 · CƯỜNG HÓA CHIÊU ĐÃ CÓ
                </div>
                <h3 className="text-sm font-bold text-[#f5ebd6] sm:text-base">
                  Chọn 1 kỹ năng để nâng cấp (Giảm hồi chiêu · Mở rộng phạm vi · Tăng sát thương &amp; thời lượng)
                </h3>
              </div>
            </div>

            {upgradeCandidates.length === 0 ? (
              <div
                data-testid="empty-upgrade-skills"
                className="border border-[#3b352e] bg-[#1a1f28] p-5 text-center text-xs text-[#cfc6b4]"
              >
                Chưa có kỹ năng nào để nâng cấp — hãy mở khóa kỹ năng đầu tiên ở lựa chọn phía trên.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {upgradeCandidates.map((preview) => {
                  const { skill, currentRank, nextRank, canUpgrade, before, after } =
                    preview;
                  const meta = SKILL_SEASON_META[skill.season];
                  const beforeArea = Math.max(before.range, before.radius ?? 0);
                  const afterArea = Math.max(after.range, after.radius ?? 0);

                  return (
                    <div
                      key={skill.id}
                      data-testid={`upgrade-card-${skill.id}`}
                      className="flex flex-col justify-between gap-2.5 border border-[#3b352e] bg-[#1a1f28] p-3"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center border bg-[#11151c]"
                          style={{ borderColor: meta.accent }}
                        >
                          <SkillIcon
                            glyphId={skill.visual.glyphId}
                            primaryColor={skill.visual.primaryColor}
                            secondaryColor={skill.visual.secondaryColor}
                            size={28}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="truncate text-sm font-bold text-[#f5ebd6]">
                              {skill.name}
                            </h4>
                            <span className="font-pixel-mono shrink-0 text-[11px] font-bold text-[#ffd859]">
                              Cấp {currentRank}/{MAX_SKILL_RANK}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#b5ac9a]">
                            <span style={{ color: meta.accent }}>{meta.shortLabel}</span>
                            <span aria-hidden="true"> · </span>
                            <span>{skill.role}</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-[#292e3a] pt-2 text-[11px]">
                        <div className="text-[#b5ac9a]">
                          Hồi chiêu:{' '}
                          <span className="font-pixel-mono text-[#7cf29c]">
                            {before.cooldown.toFixed(1)}s
                            {canUpgrade ? ` → ${after.cooldown.toFixed(1)}s` : ''}
                          </span>
                        </div>
                        <div className="text-[#b5ac9a]">
                          Phạm vi:{' '}
                          <span className="font-pixel-mono text-[#f5ebd6]">
                            {beforeArea}px
                            {canUpgrade ? ` → ${afterArea}px` : ''}
                          </span>
                        </div>
                        <div className="text-[#b5ac9a]">
                          Sát thương:{' '}
                          <span className="font-pixel-mono text-[#f2b844]">
                            {before.damagePct}%
                            {canUpgrade ? ` → ${after.damagePct}%` : ''}
                          </span>
                        </div>
                        <div className="text-[#b5ac9a]">
                          Thời lượng:{' '}
                          <span className="font-pixel-mono text-[#8ad4f5]">
                            {before.duration !== null
                              ? `${before.duration.toFixed(1)}s${
                                  canUpgrade ? ` → ${after.duration!.toFixed(1)}s` : ''
                                }`
                              : 'Tức thời'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canUpgrade}
                        data-testid={`upgrade-skill-btn-${skill.id}`}
                        onClick={() => onUpgradeSkill(skill.id)}
                        className="pixel-btn min-h-[38px] w-full cursor-pointer bg-[#2a384f] px-3 py-1.5 text-xs font-bold text-[#f5ebd6] hover:bg-[#384b6b] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {canUpgrade ? `Nâng lên Cấp ${nextRank}` : 'Đã đạt cấp tối đa'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
