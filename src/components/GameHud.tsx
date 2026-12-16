import { useEffect, useState, type FC, type RefObject } from 'react';
import { WORLD_META, WORLD_ORDER } from '../game/constants';
import type { HudSnapshot, SeasonWorldId } from '../game/types';
import { TouchDpad } from './TouchDpad';

interface GameHudProps {
  hud: HudSnapshot;
  minimapCanvasRef: RefObject<HTMLCanvasElement | null>;
  onPause: () => void;
  onToggleMute: () => void;
  onAttack: () => void;
  onSwitchWorld: (worldId: SeasonWorldId) => void;
  onTouchVector: (x: number, y: number) => void;
}

const WorldPixelIcon: FC<{ worldId: SeasonWorldId }> = ({ worldId }) => {
  const accent = WORLD_META[worldId].accent;
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="1" y="1" width="6" height="6" fill="#14181f" />
      <rect x="2" y="2" width="4" height="4" fill={accent} />
      <rect x="3" y="3" width="2" height="2" fill="#f7f0df" />
    </svg>
  );
};

export const GameHud: FC<GameHudProps> = ({
  hud,
  minimapCanvasRef,
  onPause,
  onToggleMute,
  onAttack,
  onSwitchWorld,
  onTouchVector,
}) => {
  const [showTouchPad, setShowTouchPad] = useState(false);

  useEffect(() => {
    const detectTouchOrNarrow = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      const narrow = window.innerWidth < 768;
      setShowTouchPad(coarse || narrow);
    };
    detectTouchOrNarrow();
    window.addEventListener('resize', detectTouchOrNarrow);
    return () => window.removeEventListener('resize', detectTouchOrNarrow);
  }, []);

  const hpPct = Math.max(0, Math.min(100, Math.round((hud.hp / hud.maxHp) * 100)));
  const lowHp = hpPct <= 30;
  const xpPct = hud.isMaxLevel
    ? 100
    : hud.nextLevelPoints > 0
    ? Math.max(
        0,
        Math.min(100, Math.round((hud.levelPoints / hud.nextLevelPoints) * 100))
      )
    : 0;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Subtle low-HP peripheral border cue */}
      {lowHp && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 border-4 border-[#e64555]/45"
        />
      )}

      {/* Level-Up Celebration Banner (non-blocking, clears playfield) */}
      {hud.levelUpBannerLevel !== null && (
        <div
          role="status"
          aria-live="polite"
          data-testid="levelup-banner"
          className="pixel-panel pointer-events-none fixed top-[176px] left-1/2 z-20 -translate-x-1/2 border-[#ffd859] px-4 py-2 text-center sm:top-4"
        >
          <div className="font-pixel-mono text-xs font-bold tracking-wider text-[#ffd859] sm:text-sm">
            THĂNG CẤP {hud.levelUpBannerLevel} · {hud.levelUpBannerStage}
          </div>
          <div className="text-[11px] text-[#f5ebd6]">
            Tăng Máu · Sát thương · Tốc độ
          </div>
        </div>
      )}

      {/* Top Perimeter Bar */}
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Level, Vitality, Power Progress, and Location */}
        <div className="flex min-w-0 flex-col gap-2">
          {/* Player Level, Vitality & Power Panel */}
          <div
            data-testid="hud-combat"
            className="pixel-panel pointer-events-auto flex w-40 flex-col gap-1 px-2.5 py-1.5 sm:w-52 sm:gap-1.5 sm:px-3 sm:py-2"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-baseline gap-1 whitespace-nowrap">
                <span
                  data-testid="hud-level"
                  className="font-pixel-mono text-[11px] font-bold text-[#ffd859] sm:text-xs"
                >
                  CẤP {hud.level}
                </span>
                <span className="truncate text-[10px] text-[#cfc6b4] sm:text-[11px]">
                  · {hud.evolutionLabel}
                </span>
              </div>
              <span className="font-pixel-mono shrink-0 whitespace-nowrap text-[10px] font-bold text-[#f2b844] sm:text-[11px]">
                ATK {hud.attackDamage}
              </span>
            </div>

            {/* HP Bar */}
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] sm:text-[11px]">
              <span className="font-bold tracking-wide text-[#f5ebd6]">
                MÁU
              </span>
              <span
                data-testid="hud-hp"
                className="font-pixel-mono font-bold text-[#f5ebd6]"
              >
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
            <div className="h-2.5 w-full border border-[#0b0d11] bg-[#2a2f3a]">
              <div
                className={`h-full transition-all duration-150 ${
                  lowHp ? 'bg-[#e64555]' : 'bg-[#5ec76d]'
                }`}
                style={{ width: `${hpPct}%` }}
              />
            </div>

            {/* Power Points & Level-Up Progress Bar */}
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px] sm:text-[11px]">
              <span className="whitespace-nowrap text-[#cfc6b4]">
                SM:{' '}
                <strong
                  data-testid="hud-power"
                  className="font-pixel-mono text-[#7cf29c]"
                >
                  {hud.powerPoints}
                </strong>
              </span>
              <span
                data-testid="hud-level-progress"
                className="font-pixel-mono whitespace-nowrap text-[10px] text-[#ffd859]"
              >
                {hud.isMaxLevel
                  ? 'TỐI ĐA'
                  : `${hud.levelPoints}/${hud.nextLevelPoints}`}
              </span>
            </div>
            <div
              data-testid="hud-xp-bar"
              aria-label="Tiến độ lên cấp"
              className="h-2 w-full border border-[#0b0d11] bg-[#212631]"
            >
              <div
                className="h-full bg-[#f2c94c] transition-all duration-150"
                style={{ width: `${xpPct}%` }}
              />
            </div>
          </div>

          {/* World & Coordinates */}
          <div
            data-testid="hud-location"
            className="pixel-panel-dark pointer-events-auto flex max-w-[196px] items-center gap-2 px-2 py-1.5 sm:max-w-none sm:px-2.5"
          >
            <WorldPixelIcon worldId={hud.worldId} />
            <div className="flex min-w-0 flex-col leading-tight">
              <span className="truncate text-[11px] font-bold tracking-wide text-[#f5ebd6] sm:text-xs">
                {hud.worldLabel} · {hud.biomeLabel}
              </span>
              <span className="font-pixel-mono truncate text-[10px] text-[#b5ac9a] sm:text-[11px]">
                X:{hud.tileX} Y:{hud.tileY} · C({hud.chunkX},{hud.chunkY})
              </span>
            </div>
          </div>
        </div>

        {/* Top-Right: Minimap + Mute + Pause */}
        <div className="flex shrink-0 items-start gap-1.5 sm:gap-2">
          <div
            data-testid="minimap-frame"
            aria-label="Bản đồ nhỏ"
            className="pixel-panel-dark pointer-events-auto p-1"
          >
            <canvas
              ref={minimapCanvasRef}
              width={160}
              height={120}
              data-testid="minimap-canvas"
              className="pixel-canvas block h-[76px] w-[100px] sm:h-[120px] sm:w-[160px]"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Tạm dừng"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="pixel-btn pointer-events-auto flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center bg-[#232934] text-[#f5ebd6] hover:bg-[#323a48] sm:h-10 sm:w-10"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 12 12"
                shapeRendering="crispEdges"
                aria-hidden="true"
              >
                <rect x="2" y="2" width="3" height="8" fill="#f5ebd6" />
                <rect x="7" y="2" width="3" height="8" fill="#f5ebd6" />
              </svg>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={hud.muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="pixel-btn pointer-events-auto flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center bg-[#232934] text-[#f5ebd6] hover:bg-[#323a48] sm:h-10 sm:w-10"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 12 12"
                shapeRendering="crispEdges"
                aria-hidden="true"
              >
                <rect x="2" y="4" width="2" height="4" fill="#f5ebd6" />
                <rect x="4" y="3" width="2" height="6" fill="#f5ebd6" />
                <rect x="6" y="2" width="1" height="8" fill="#f5ebd6" />
                {hud.muted ? (
                  <>
                    <rect x="8" y="4" width="1" height="1" fill="#ff6b7a" />
                    <rect x="10" y="4" width="1" height="1" fill="#ff6b7a" />
                    <rect x="9" y="5" width="1" height="2" fill="#ff6b7a" />
                    <rect x="8" y="7" width="1" height="1" fill="#ff6b7a" />
                    <rect x="10" y="7" width="1" height="1" fill="#ff6b7a" />
                  </>
                ) : (
                  <>
                    <rect x="8" y="4" width="1" height="4" fill="#7cf29c" />
                    <rect x="10" y="3" width="1" height="6" fill="#7cf29c" />
                  </>
                )}
              </svg>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Perimeter: Touch Controls (mobile) & World Switcher */}
      <div className="flex items-end justify-between gap-2">
        {showTouchPad ? (
          <div className="pb-1 pl-1">
            <TouchDpad onVectorChange={onTouchVector} />
          </div>
        ) : (
          <div />
        )}

        <div className="flex flex-col items-end gap-2">
          {showTouchPad && (
            <button
              type="button"
              tabIndex={-1}
              data-testid="mobile-attack-btn"
              aria-label="Đánh thường"
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onAttack();
              }}
              className="pixel-btn pointer-events-auto flex h-14 w-14 cursor-pointer items-center justify-center bg-[#d98736] text-xs font-bold text-[#14181f] active:bg-[#e89b48]"
            >
              ĐÁNH
            </button>
          )}

          <div
            role="group"
            aria-label="Chuyển thế giới mùa"
            className="pixel-panel-dark pointer-events-auto grid grid-cols-2 gap-1 p-1 sm:flex sm:items-center"
          >
            {WORLD_ORDER.map((worldId, idx) => {
              const meta = WORLD_META[worldId];
              const active = hud.worldId === worldId;
              return (
                <button
                  key={worldId}
                  type="button"
                  tabIndex={-1}
                  data-world-switch={worldId}
                  aria-pressed={active}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSwitchWorld(worldId);
                  }}
                  className={`min-h-[34px] cursor-pointer whitespace-nowrap border px-2 py-1 text-xs font-bold tracking-wide transition-colors ${
                    active
                      ? 'bg-[#2a3140] text-[#f7f0df]'
                      : 'border-transparent bg-transparent text-[#b5ac9a] hover:bg-[#232934] hover:text-[#f5ebd6]'
                  }`}
                  style={{
                    borderColor: active ? meta.accent : 'transparent',
                  }}
                >
                  <span
                    aria-hidden="true"
                    className="mr-1.5 inline-block h-2 w-2"
                    style={{ backgroundColor: meta.accent }}
                  />
                  {idx + 1}.{meta.shortName}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
