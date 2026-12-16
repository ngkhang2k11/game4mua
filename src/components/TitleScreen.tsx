import type { FC } from 'react';
import { WORLD_META, WORLD_ORDER } from '../game/constants';
import type { SeasonWorldId } from '../game/types';

interface TitleScreenProps {
  selectedWorld: SeasonWorldId;
  onSelectWorld: (worldId: SeasonWorldId) => void;
  onStart: () => void;
}

export const TitleScreen: FC<TitleScreenProps> = ({
  selectedWorld,
  onSelectWorld,
  onStart,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-6 sm:px-6 sm:py-10"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(16, 20, 28, 0.36) 0%, rgba(14, 17, 24, 0.74) 72%, rgba(11, 13, 19, 0.88) 100%)',
      }}
    >
      <div className="h-2" aria-hidden="true" />

      <main className="flex w-full max-w-xl flex-col items-center text-center">
        {/* Custom pixel-art 4-seasons compass crest SVG */}
        <svg
          width="80"
          height="80"
          viewBox="0 0 22 22"
          shapeRendering="crispEdges"
          aria-hidden="true"
          className="mb-4 drop-shadow-[0_4px_0_rgba(11,13,19,0.9)]"
        >
          <rect x="4" y="1" width="14" height="1" fill="#f5ebd6" />
          <rect x="4" y="20" width="14" height="1" fill="#f5ebd6" />
          <rect x="1" y="4" width="1" height="14" fill="#f5ebd6" />
          <rect x="20" y="4" width="1" height="14" fill="#f5ebd6" />
          <rect x="2" y="2" width="2" height="2" fill="#f5ebd6" />
          <rect x="18" y="2" width="2" height="2" fill="#f5ebd6" />
          <rect x="2" y="18" width="2" height="2" fill="#f5ebd6" />
          <rect x="18" y="18" width="2" height="2" fill="#f5ebd6" />
          <rect x="2" y="2" width="18" height="18" fill="#1b2029" />

          <rect x="3" y="3" width="7" height="7" fill="#4f9448" />
          <rect x="4" y="4" width="3" height="3" fill="#f9b7d2" />
          <rect x="7" y="6" width="2" height="2" fill="#ffdceb" />

          <rect x="12" y="3" width="7" height="7" fill="#3278a8" />
          <rect x="14" y="4" width="3" height="3" fill="#f5c64f" />
          <rect x="13" y="7" width="4" height="2" fill="#72b543" />

          <rect x="3" y="12" width="7" height="7" fill="#b8652a" />
          <rect x="5" y="14" width="3" height="3" fill="#f08f3c" />
          <rect x="4" y="13" width="2" height="2" fill="#f7b54a" />

          <rect x="12" y="12" width="7" height="7" fill="#9bcfe8" />
          <rect x="14" y="14" width="3" height="3" fill="#ffffff" />
          <rect x="15" y="13" width="1" height="5" fill="#e2f6ff" />
          <rect x="13" y="15" width="5" height="1" fill="#e2f6ff" />

          <rect x="9" y="9" width="4" height="4" fill="#14181f" />
          <rect x="10" y="10" width="2" height="2" fill="#e5c16c" />
        </svg>

        <h1 className="text-balance text-3xl font-bold tracking-wide text-[#f7f0df] drop-shadow-[0_4px_0_#0b0d11] sm:text-5xl">
          FOUR SEASONS WORLD
        </h1>

        <p className="mt-2.5 max-w-md text-balance text-sm leading-relaxed text-[#f0e8d7] drop-shadow-[0_2px_0_#0b0d11] sm:text-base">
          Chọn một trong 4 thế giới mùa vô tận để khám phá.
        </p>

        {/* 4 Independent Seasonal World Selector */}
        <div
          role="group"
          aria-label="Chọn thế giới mùa"
          className="mt-5 grid w-full max-w-md grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {WORLD_ORDER.map((worldId, idx) => {
            const meta = WORLD_META[worldId];
            const active = selectedWorld === worldId;
            return (
              <button
                key={worldId}
                type="button"
                data-world-select={worldId}
                aria-pressed={active}
                onClick={() => onSelectWorld(worldId)}
                className={`pixel-btn flex min-h-[48px] cursor-pointer flex-col items-center justify-center px-3 py-2 text-center transition-colors ${
                  active
                    ? 'bg-[#2a3140] text-[#f7f0df]'
                    : 'bg-[#171b22]/90 text-[#b5ac9a] hover:bg-[#232934] hover:text-[#f5ebd6]'
                }`}
                style={{
                  borderColor: active ? meta.accent : '#6d6659',
                }}
              >
                <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-bold tracking-wide sm:text-sm">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-2.5 shrink-0 border border-[#0b0d11]"
                    style={{ backgroundColor: meta.accent }}
                  />
                  {idx + 1}. {meta.shortName}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-2.5 text-xs text-[#dfd6c3] drop-shadow-[0_2px_0_#0b0d11]">
          {WORLD_META[selectedWorld].name} · {WORLD_META[selectedWorld].subtitle}
        </p>

        <div className="mt-6 flex flex-col items-center">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="pixel-btn min-h-[48px] cursor-pointer whitespace-nowrap bg-[#d98736] px-10 py-3 text-base font-bold tracking-wider text-[#14181f] hover:bg-[#e89b48] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f5ebd6]"
          >
            BẮT ĐẦU
          </button>
        </div>
      </main>

      <p className="text-center text-xs tracking-wide text-[#d9d0be] drop-shadow-[0_2px_0_#0b0d11] sm:text-sm">
        WASD / Mũi tên di chuyển · Space / Click đánh thường · 1–4 đổi mùa · P / Esc tạm dừng
      </p>
    </div>
  );
};
