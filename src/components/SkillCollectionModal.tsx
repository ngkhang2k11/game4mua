import { useMemo, useState, type FC } from 'react';
import {
  getSkillById,
  SKILL_SEASON_META,
  SKILL_SEASON_ORDER,
} from '../game/skills/catalog';
import {
  getCollectionSkills,
  SKILL_SLOT_KEYS,
  type LoadoutMutationResult,
} from '../game/skills/loadout';
import type { SkillSeasonId } from '../game/skills/types';
import {
  getEffectiveSkillDefinition,
  getSkillLevel,
  MAX_SKILL_RANK,
} from '../game/skills/upgrades';
import type { HudSnapshot } from '../game/types';
import { SkillIcon } from './SkillIcon';

interface SkillCollectionModalProps {
  hud: HudSnapshot;
  onEquipSkill: (skillId: string, slotIndex: number) => LoadoutMutationResult;
  onUnequipSkill: (slotIndex: number) => LoadoutMutationResult;
  onClose: () => void;
}

type SeasonFilter = 'all' | SkillSeasonId;

export const SkillCollectionModal: FC<SkillCollectionModalProps> = ({
  hud,
  onEquipSkill,
  onUnequipSkill,
  onClose,
}) => {
  const [seasonFilter, setSeasonFilter] = useState<SeasonFilter>('all');
  const [selectedSlot, setSelectedSlot] = useState<number>(0);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const slots = Array.from({ length: hud.maxSkillSlots }, (_, i) => i);

  const allUnlockedSkills = useMemo(
    () =>
      getCollectionSkills({
        season: 'all',
        hasStormAuthority: hud.hasStormAuthority,
        unlockedSkills: hud.unlockedSkills,
      }),
    [hud.hasStormAuthority, hud.unlockedSkills]
  );

  const countsBySeason = useMemo(() => {
    const counts: Record<SkillSeasonId, number> = {
      spring: 0,
      summer: 0,
      autumn: 0,
      winter: 0,
      storm: 0,
    };
    for (const s of allUnlockedSkills) {
      counts[s.season] += 1;
    }
    return counts;
  }, [allUnlockedSkills]);

  const visibleSkills = useMemo(
    () =>
      seasonFilter === 'all'
        ? allUnlockedSkills
        : allUnlockedSkills.filter((s) => s.season === seasonFilter),
    [allUnlockedSkills, seasonFilter]
  );

  const handleEquip = (skillId: string) => {
    if (hud.inCombat) {
      setFeedbackMsg('Không thể đổi kỹ năng khi đang trong trạng thái chiến đấu.');
      return;
    }
    const targetSlot =
      selectedSlot >= 0 && selectedSlot < hud.maxSkillSlots ? selectedSlot : 0;
    const res = onEquipSkill(skillId, targetSlot);
    if (!res.ok) {
      if (res.reason === 'in_combat') {
        setFeedbackMsg('Không thể đổi kỹ năng khi đang trong trạng thái chiến đấu.');
      } else if (res.reason === 'unauthorized_storm') {
        setFeedbackMsg('Kỹ năng này yêu cầu quyền sở hữu sức mạnh Bão Tố.');
      } else if (res.reason === 'locked_skill') {
        setFeedbackMsg('Kỹ năng này chưa được mở khóa.');
      } else {
        setFeedbackMsg('Không thể trang bị kỹ năng vào ô này.');
      }
      return;
    }
    setFeedbackMsg(null);
    const nextEmpty = res.equipped.findIndex((id) => id === null);
    if (nextEmpty !== -1) {
      setSelectedSlot(nextEmpty);
    } else {
      setSelectedSlot((targetSlot + 1) % hud.maxSkillSlots);
    }
  };

  const handleUnequip = (slotIdx: number) => {
    const res = onUnequipSkill(slotIdx);
    if (!res.ok && res.reason === 'in_combat') {
      setFeedbackMsg('Không thể tháo kỹ năng khi đang chiến đấu.');
      return;
    }
    setFeedbackMsg(null);
    setSelectedSlot(slotIdx);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="skill-collection-title"
      data-testid="skill-collection-modal"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0d11]/80 p-3 sm:p-6"
    >
      <div className="pixel-panel flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#3b352e] bg-[#161a22] px-4 py-3">
          <div className="min-w-0">
            <h2
              id="skill-collection-title"
              className="text-lg font-bold tracking-wide text-[#f5ebd6] sm:text-xl"
            >
              BỘ SƯU TẬP KỸ NĂNG
            </h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#cfc6b4]">
              <span>
                Ô trang bị:{' '}
                <strong className="font-pixel-mono text-[#ffd859]">
                  {hud.equippedSkills.filter(Boolean).length}/{hud.maxSkillSlots}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span
                data-testid="collection-combat-status"
                className={
                  hud.inCombat ? 'font-semibold text-[#ff7a87]' : 'text-[#7cf29c]'
                }
              >
                {hud.inCombat
                  ? 'Đang chiến đấu — Khóa đổi kỹ năng'
                  : 'Ngoài giao tranh — Có thể đổi kỹ năng'}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="close-skill-collection-btn"
            onClick={onClose}
            className="pixel-btn min-h-[40px] shrink-0 cursor-pointer whitespace-nowrap bg-[#2b323f] px-4 py-1.5 text-xs font-bold text-[#f5ebd6] hover:bg-[#394252]"
          >
            Đóng [Esc]
          </button>
        </div>

        {/* Equipped Loadout Strip */}
        <div className="border-b-2 border-[#3b352e] bg-[#14181f] px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-xs text-[#b5ac9a]">
            <span>
              Chọn ô trang bị đích ({SKILL_SLOT_KEYS[selectedSlot]}), sau đó bấm{' '}
              <strong className="text-[#f5ebd6]">Trang bị</strong> ở kỹ năng bên dưới.
            </span>
          </div>

          <div
            className={`grid grid-cols-2 gap-2 ${
              hud.maxSkillSlots > 4 ? 'sm:grid-cols-3' : 'sm:grid-cols-4'
            }`}
          >
            {slots.map((slotIdx) => {
              const skillId = hud.equippedSkills[slotIdx] ?? null;
              const skill = skillId ? getSkillById(skillId) : undefined;
              const active = selectedSlot === slotIdx;
              const keyLabel = SKILL_SLOT_KEYS[slotIdx] ?? `${slotIdx + 1}`;
              const accent = skill
                ? SKILL_SEASON_META[skill.season].accent
                : '#5c584f';

              return (
                <div
                  key={slotIdx}
                  className={`flex items-center justify-between gap-1.5 border p-2 ${
                    active
                      ? 'border-[#ffd859] bg-[#242a37]'
                      : 'border-[#3b352e] bg-[#1a1f28]'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`collection-slot-${slotIdx}`}
                    onClick={() => setSelectedSlot(slotIdx)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                  >
                    <span
                      className="font-pixel-mono flex h-6 w-6 shrink-0 items-center justify-center border text-[11px] font-bold text-[#f5ebd6]"
                      style={{ borderColor: accent }}
                    >
                      {keyLabel}
                    </span>
                    <span className="truncate text-xs font-semibold text-[#f5ebd6]">
                      {skill ? skill.name : 'Ô trống'}
                    </span>
                  </button>

                  {skill && (
                    <button
                      type="button"
                      disabled={hud.inCombat}
                      aria-label={`Gỡ ${skill.name} khỏi ô ${keyLabel}`}
                      onClick={() => handleUnequip(slotIdx)}
                      className="font-pixel-mono min-h-[28px] min-w-[28px] shrink-0 cursor-pointer border border-[#4a443b] bg-[#232934] px-1.5 text-xs text-[#cfc6b4] hover:bg-[#3a282c] hover:text-[#ff8a95] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {feedbackMsg && (
            <p
              role="alert"
              data-testid="collection-feedback"
              className="mt-2 text-xs font-semibold text-[#ff7a87]"
            >
              {feedbackMsg}
            </p>
          )}
        </div>

        {/* Season Filter Tabs */}
        <div
          role="tablist"
          aria-label="Lọc kỹ năng theo mùa"
          className="flex flex-wrap items-center gap-1.5 border-b-2 border-[#3b352e] bg-[#181c25] px-4 py-2.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={seasonFilter === 'all'}
            data-testid="season-tab-all"
            onClick={() => setSeasonFilter('all')}
            className={`min-h-[36px] cursor-pointer whitespace-nowrap border px-3 py-1 text-xs font-bold transition-colors ${
              seasonFilter === 'all'
                ? 'border-[#f5ebd6] bg-[#2a3140] text-[#f5ebd6]'
                : 'border-[#3b352e] bg-[#14181f] text-[#b5ac9a] hover:text-[#f5ebd6]'
            }`}
          >
            Đã mở ({allUnlockedSkills.length})
          </button>

          {SKILL_SEASON_ORDER.filter(
            (seasonId) => seasonId !== 'storm' || hud.hasStormAuthority
          ).map((seasonId) => {
            const meta = SKILL_SEASON_META[seasonId];
            const active = seasonFilter === seasonId;
            const count = countsBySeason[seasonId];
            return (
              <button
                key={seasonId}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`season-tab-${seasonId}`}
                onClick={() => setSeasonFilter(seasonId)}
                className={`flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap border px-3 py-1 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#2a3140] text-[#f5ebd6]'
                    : 'border-[#3b352e] bg-[#14181f] text-[#b5ac9a] hover:text-[#f5ebd6]'
                }`}
                style={{
                  borderColor: active ? meta.accent : undefined,
                }}
              >
                <span
                  aria-hidden="true"
                  className="inline-block h-2 w-2 shrink-0"
                  style={{ backgroundColor: meta.accent }}
                />
                <span>
                  {meta.shortLabel} ({count})
                </span>
              </button>
            );
          })}
        </div>

        {/* Skill Cards Grid */}
        <div className="flex-1 overflow-y-auto bg-[#12161d] p-4">
          {seasonFilter !== 'all' && (
            <p className="mb-3 text-xs text-[#cfc6b4]">
              <strong style={{ color: SKILL_SEASON_META[seasonFilter].accent }}>
                {SKILL_SEASON_META[seasonFilter].label}
              </strong>{' '}
              — {SKILL_SEASON_META[seasonFilter].identity}
            </p>
          )}

          {visibleSkills.length === 0 ? (
            <div
              data-testid="empty-unlocked-skills"
              className="border border-[#3b352e] bg-[#1a1f28] p-6 text-center text-xs text-[#cfc6b4]"
            >
              {allUnlockedSkills.length === 0
                ? 'Mở đầu chỉ có đòn đánh thường. Đạt cấp 2 trở lên để mở khóa ngẫu nhiên 1 kỹ năng mới mỗi cấp!'
                : 'Chưa mở khóa kỹ năng nào thuộc mùa này. Mỗi lần lên cấp sẽ mở khóa ngẫu nhiên 1 kỹ năng mới.'}
            </div>
          ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {visibleSkills.map((skill) => {
              const meta = SKILL_SEASON_META[skill.season];
              const equippedSlot = hud.equippedSkills.indexOf(skill.id);
              const isEquipped = equippedSlot !== -1;
              const rank = getSkillLevel(hud.skillLevels, skill.id);
              const eff = getEffectiveSkillDefinition(skill, rank);
              const areaPx = Math.max(eff.effect.range, eff.effect.radius ?? 0);
              const effDuration =
                eff.effect.duration ??
                eff.effect.portalDuration ??
                eff.effect.stunDuration ??
                eff.effect.slowDuration ??
                null;

              return (
                <div
                  key={skill.id}
                  data-testid={`skill-card-${skill.id}`}
                  className={`flex flex-col justify-between gap-2.5 border p-3 ${
                    skill.unlocked
                      ? 'border-[#3b352e] bg-[#1a1f28]'
                      : 'border-[#2f2b36] bg-[#151820] opacity-75'
                  }`}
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
                        <h3 className="truncate text-sm font-bold text-[#f5ebd6]">
                          {skill.name}
                        </h3>
                        <span className="font-pixel-mono shrink-0 text-[11px] font-bold text-[#ffd859]">
                          {eff.cooldown.toFixed(1)}s
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#b5ac9a]">
                        <span style={{ color: meta.accent }}>{meta.shortLabel}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{skill.role}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="font-pixel-mono font-bold text-[#ffd859]">
                          Cấp {rank}/{MAX_SKILL_RANK}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#d9d0be]">
                        {skill.description}
                      </p>
                      <div className="font-pixel-mono mt-1.5 text-[10px] text-[#9ec4b0]">
                        Phạm vi {areaPx}px · Sát thương{' '}
                        {Math.round(eff.effect.damageScale * 100)}%
                        {effDuration !== null
                          ? ` · Hiệu lực ${effDuration.toFixed(1)}s`
                          : ''}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-[#292e3a] pt-2">
                    <span className="text-[11px] text-[#9b9382]">
                      {!skill.unlocked
                        ? 'Yêu cầu sức mạnh Bão Tố'
                        : isEquipped
                        ? `Đang ở ô ${SKILL_SLOT_KEYS[equippedSlot]}`
                        : 'Sẵn sàng trang bị'}
                    </span>

                    <button
                      type="button"
                      disabled={!skill.unlocked || hud.inCombat}
                      data-testid={`equip-skill-${skill.id}`}
                      onClick={() => handleEquip(skill.id)}
                      className={`min-h-[34px] shrink-0 cursor-pointer whitespace-nowrap border px-3 py-1 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        isEquipped
                          ? 'border-[#7cf29c] bg-[#1e3126] text-[#7cf29c] hover:bg-[#263e30]'
                          : 'border-[#f5ebd6] bg-[#d98736] text-[#14181f] hover:bg-[#e89b48]'
                      }`}
                    >
                      {!skill.unlocked
                        ? 'Đã khóa'
                        : isEquipped
                        ? `Đổi sang ô ${SKILL_SLOT_KEYS[selectedSlot]}`
                        : `Trang bị (${SKILL_SLOT_KEYS[selectedSlot]})`}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      </div>
    </div>
  );
};
